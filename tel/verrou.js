// Code d'accès du téléphone. Tout est chiffré par ce code ; l'application se referme dès qu'elle passe en arrière-plan,
// sauf le temps d'une action qui masque la page (choix d'un fichier, partage).
import { creerCoffre, ouvrirAvecCode, genererCleSecours } from "/js/coffre.js";
import { lireEntete, creerEntete, ouvrirStockage, fermerStockage, estOuvert, effacerTout, utiliserBase } from "/js/stockage.js";
import { attenteRestanteDepuis } from "/js/delais-code.js";

utiliserBase("procedia-terrain");
const ECHECS = "procedia-terrain-echecs";
export const DUREE_ACTION = 2 * 60 * 1000;
export const INACTIVITE = 5 * 60 * 1000;
// Android répond au partage avant que la messagerie ne couvre la page : l'exception attend ce passage quelques secondes.
const SURSIS = 5000;

const avant = new Set(), apres = new Set(), oublis = new Set();
let limite = 0, sursis = Infinity, masquee = false, minuteur = null;

// À écrire avant de fermer (brouillon en cours de frappe) : la fonction lance son écriture, la clé reste à elle.
export const avantVerrou = fn => { avant.add(fn); return () => avant.delete(fn); };
// Saisie encore en mémoire, à oublier quand tout est effacé.
export const surEffacement = fn => { oublis.add(fn); return () => oublis.delete(fn); };
export const surVerrou = fn => { apres.add(fn); return () => apres.delete(fn); };

const echecs = () => { try { return JSON.parse(localStorage.getItem(ECHECS)) || { n: 0, dernier: 0 }; } catch { return { n: 0, dernier: 0 }; } };
export const attente = (maintenant = Date.now()) => attenteRestanteDepuis(echecs(), maintenant);
export const existe = async () => !!(await lireEntete());

export async function creer(code) {
  // La clé de secours exigée par le coffre est tirée au hasard puis oubliée : ici, un code perdu veut dire tout effacer.
  const { entete, cle } = await creerCoffre(code, genererCleSecours());
  await creerEntete(entete);
  ouvrirStockage(cle);
  // Demande au navigateur de ne pas effacer les données faute de place.
  try { await navigator.storage?.persist?.(); } catch { /* refus sans conséquence */ }
}

export async function ouvrir(code) {
  if (attente() > 0) throw new Error("attendre");
  try { ouvrirStockage(await ouvrirAvecCode(await lireEntete(), code)); }
  catch (e) {
    if (e.message === "code-incorrect") try { localStorage.setItem(ECHECS, JSON.stringify({ n: echecs().n + 1, dernier: Date.now() })); } catch { /* stockage indisponible */ }
    throw e;
  }
  try { localStorage.removeItem(ECHECS); } catch { /* idem */ }
}

// Ouverture par le visage ou l'empreinte : la clé vient d'ailleurs, le reste est pareil.
export function ouvrirAvecCle(cle) {
  ouvrirStockage(cle);
  try { localStorage.removeItem(ECHECS); } catch { /* idem */ }
}

export function verrouiller() {
  if (!estOuvert()) return;
  for (const fn of avant) try { Promise.resolve(fn()).catch(e => console.error(e)); } catch (e) { console.error(e); }
  limite = 0; clearTimeout(minuteur);
  fermerStockage();
  for (const fn of apres) fn();
}

export function surVisibilite(cachee, maintenant = Date.now()) {
  masquee = cachee; clearTimeout(minuteur);
  if (!estOuvert()) return;
  if (cachee ? maintenant >= limite || maintenant > sursis : limite && maintenant > limite) return verrouiller();
  if (cachee) minuteur = setTimeout(verrouiller, Math.max(0, limite - maintenant));
  else if (sursis !== Infinity) limite = 0;   // action finie et page revenue : l'exception s'arrête
}

export async function pendantAction(fn, maintenant = Date.now()) {
  const debut = Date.now();
  limite = maintenant + DUREE_ACTION; sursis = Infinity;
  try { const r = await fn(); sursis = masquee ? limite : maintenant + (Date.now() - debut) + SURSIS; return r; }
  catch (e) { if (masquee) sursis = limite; else limite = 0; throw e; }
}

export async function toutEffacer() {
  for (const fn of oublis) await fn();
  verrouiller();
  await effacerTout();
  try { localStorage.removeItem(ECHECS); } catch { /* idem */ }
}

// Envoi en cours, écran allumé : il compte comme une activité, le verrouillage par inactivité attend sa fin.
let derniere = Date.now();
export const signalerActivite = () => { derniere = Date.now(); };

export function surveiller() {
  document.addEventListener("visibilitychange", () => surVisibilite(document.hidden));
  window.addEventListener("pagehide", () => { limite = 0; verrouiller(); });
  signalerActivite();
  for (const t of ["pointerdown", "keydown", "input", "scroll"]) document.addEventListener(t, signalerActivite, { passive: true, capture: true });
  setInterval(() => { if (Date.now() > limite && Date.now() - derniere > INACTIVITE) verrouiller(); }, 10000);
}
