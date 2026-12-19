// Cloche de l'en-tête : signale un pack déposé sur internet par un ordinateur relié, comme la cloche du poste.
// Vérifie à l'ouverture, à chaque écran (au plus toutes les 30 s), au retour dans l'application et toutes les 2 min.
// Sans réglage d'envoi par internet, elle n'apparaît pas. Un toucher ouvre l'écran du pack, qui dit aussi les erreurs.
import { el, bouton } from "./ui.js";
import { estOuvert } from "/js/stockage.js";
import { reglage, packEnAttente } from "./internet.js";
import { message } from "/js/terrain/internet.js";

const INTERVALLE = 120000, ECART_MIN = 30000;
let etat = { regle: false, pack: null, erreur: null, quand: 0 };
let enCours = null, minuteur = null;
const abonnes = new Set();
const prevenir = () => abonnes.forEach(f => { try { f(etat); } catch (e) { console.error(e); } });

export const etatCloche = () => etat;
export function surCloche(f) { abonnes.add(f); f(etat); return () => abonnes.delete(f); }

// force : sans attendre l'écart minimal (retour dans l'application, après un import).
export function verifierPack({ force = false } = {}) {
  if (!estOuvert()) return Promise.resolve(etat);
  if (enCours) return enCours;
  if (!force && etat.quand && Date.now() - etat.quand < ECART_MIN) return Promise.resolve(etat);
  enCours = (async () => {
    let suivant;
    try {
      const regle = !!(await reglage());
      suivant = regle ? { regle, pack: await packEnAttente(), erreur: null } : { regle, pack: null, erreur: null };
    } catch (e) {
      console.error(e);
      suivant = { regle: true, pack: null, erreur: message(e) };
    }
    etat = { ...suivant, quand: Date.now() };
    prevenir();
    return etat;
  })().finally(() => { enCours = null; });
  return enCours;
}

// Après un verrouillage : rien ne reste en mémoire.
export function oublierCloche() { etat = { regle: false, pack: null, erreur: null, quand: 0 }; prevenir(); }

let branche = false;
export function demarrerCloche() {
  if (branche) return;
  branche = true;
  document.addEventListener("visibilitychange", () => { if (!document.hidden) verifierPack({ force: true }).catch(() => {}); });
  minuteur = setInterval(() => { if (!document.hidden) verifierPack({ force: true }).catch(() => {}); }, INTERVALLE);
}
export function arreterCloche() { clearInterval(minuteur); minuteur = null; branche = false; }

const DESSIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';

// Le bouton de l'en-tête ; retirer() le détache de l'état quand l'écran change.
export function cloche(ouvrir) {
  const pastille = el("span", { classe: "pastille", texte: "1" });
  const b = bouton("cloche", "", ouvrir, "lien icone cloche");
  b.innerHTML = DESSIN; b.append(pastille);
  const peindre = e => {
    b.hidden = !e.regle;
    b.classList.toggle("en-attente", !!e.pack);
    b.classList.toggle("en-erreur", !e.pack && !!e.erreur);
    pastille.hidden = !e.pack && !e.erreur;
    pastille.textContent = e.pack ? "1" : "!";
    const t = e.pack ? "Un nouveau pack de votre ordinateur vous attend" : e.erreur ? "Envoi par internet : " + e.erreur : "Aucun pack en attente sur internet";
    b.title = t; b.setAttribute("aria-label", t);
  };
  b.retirer = surCloche(peindre);
  return b;
}
