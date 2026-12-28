// Listes de scellés gardées sur le téléphone (clé « scelles-listes », images sous « scelle-photo:… »), et leur envoi.
// Une liste a la forme d'une série de photos : tout le rangement et l'envoi sont ceux des photos de terrain.
import { lire, ecrire, effacer, estOuvert, effacerNoms } from "/js/stockage.js";
import { avantVerrou, surVerrou, surEffacement } from "./verrou.js";
import { creerRangement } from "./rangement.js";
import { creerEnvoi } from "./lots.js";
import { MAX_SCELLES, nouvelleListe, nouveauScelle, photosDe, composerLotScelles, vide } from "/js/terrain/scelles.js";

const PREFIXE = "scelle-photo";
export const rangement = creerRangement({ cle: "scelles-listes", prefixe: PREFIXE, nouvelle: () => nouvelleListe(), originaux: false, accueille: (l, { scelle }) => l.scelles.some(s => s.id === scelle) });
export const envoi = creerEnvoi({ rangement, composer: composerLotScelles, remplie: l => l.scelles.length > 0 });
export const { lister, trouver, creer, changer, changerBientot, supprimerPhoto, lireImage, nettoyer } = rangement;
export const supprimerListe = rangement.supprimerSerie;
export const ajouterPhotos = (id, scelle, fichiers, suivi) => rangement.ajouter(id, fichiers, { plus: { scelle }, suivi });

// Rend le scellé créé, ou null si la liste est pleine.
export async function creerScelle(id) {
  let neuf = null;
  await changer(id, l => { if (l.scelles.length >= MAX_SCELLES) return l; neuf = nouveauScelle(l.scelles); return { ...l, scelles: [...l.scelles, neuf] }; });
  return neuf;
}
const surScelle = (fn, scelle) => l => ({ ...l, scelles: l.scelles.map(s => (s.id === scelle ? { ...s, ...fn(s), modifie: new Date(Math.max(Date.now(), Date.parse(s.modifie) + 1)).toISOString() } : s)) });
export const corriger = (id, scelle, champs) => changer(id, surScelle(() => champs, scelle));
export const corrigerBientot = (id, scelle, champs) => changerBientot(id, surScelle(() => champs, scelle));
export async function supprimerScelle(id, scelle) {
  const l = await trouver(id), partantes = l ? photosDe(l, scelle) : [];
  await changer(id, x => ({ ...x, scelles: x.scelles.filter(s => s.id !== scelle), photos: x.photos.filter(p => p.scelle !== scelle) }));
  await effacerNoms(partantes.flatMap(p => ["l", "v"].map(f => `${PREFIXE}:${p.id}:${f}`)));
}
// changements : [{ id, avant, apres }], tels que montrés à l'utilisateur.
export const appliquerNumeros = (id, changements) => changer(id, l => changements.reduce((x, c) => surScelle(() => ({ numero: c.apres }), c.id)(x), l));
// Scellé ouvert puis laissé sans rien y écrire : il ne compte pas.
export async function retirerVides(id) {
  const l = await trouver(id), vides = l ? l.scelles.filter(s => vide(l, s)) : [];
  for (const s of vides) await supprimerScelle(id, s.id);
}

// ---------- Scellé resté à l'écran : on y revient après une fermeture ----------
const CLE = "scelle-en-cours";
let courant = null, file = Promise.resolve();
const aLaSuite = fn => { file = file.then(fn).catch(e => { if (estOuvert()) console.error(e); }); return file; };
export function retenir(x) { courant = x; return aLaSuite(() => (courant === x ? ecrire(CLE, x) : null)); }
// Écran quitté par l'utilisateur ; au verrouillage, la mention reste.
export function oublierCourant() { if (!estOuvert()) return file; courant = null; return aLaSuite(() => (courant ? null : effacer(CLE))); }
avantVerrou(() => (courant ? ecrire(CLE, courant) : null));
surVerrou(() => { courant = null; });
surEffacement(async () => { courant = null; await file; });
// Rend { liste, scelle, bilan } : photos revenues pendant le verrouillage, sinon le scellé resté ouvert. null : rien à reprendre.
export async function aReprendre() {
  const ph = await rangement.reprendreEnAttente(), c = ph ? { liste: ph.id, scelle: ph.plus.scelle } : await lire(CLE), l = c && (await trouver(c.liste));
  return l?.scelles.some(s => s.id === c.scelle) ? { ...c, bilan: ph?.bilan || null } : null;
}
