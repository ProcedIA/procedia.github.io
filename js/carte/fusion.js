// Caméras : ce dont une fiche est faite, pour la fusion sans perte entre plusieurs appareils (../synchro/fusion.js).
import { controlerSuivi } from "../synchro/suivi.js";
import { creerFusion } from "../synchro/fusion.js";
import { TYPES, DIRECTIONS, CHAMPS, normaliserCamera, titreCamera } from "./cameras.js";

const TITRES = { type: "Détenue par", direction: "Direction", conservation: "Images gardées", verifie: "Fiche vérifiée le", ...Object.fromEntries(CHAMPS.map(([k, t]) => [k, t])) };
const LISIBLES = { type: v => TYPES[v].titre, direction: v => (v ? DIRECTIONS[v] : ""), conservation: v => (v ? `${v} jour${+v > 1 ? "s" : ""}` : ""), verifie: v => v.split("-").reverse().join("/") };
const lu = (c, k) => (c[k] == null ? "" : String(c[k]));
const position = c => `${c.lat}, ${c.lon}`;

// Fiche contrôlée, avec ses marques de modification ; null sans position valable.
export function controlerCamera(d) {
  let c; try { c = normaliserCamera(d); } catch { return null; }
  const suivi = controlerSuivi(d.suivi); if (suivi) c.suivi = suivi;
  return c;
}
// Fiche saisie, à garder à la place de celle d'ici (ou neuve). base : la fiche à l'ouverture de la saisie ; seul ce qui a changé
// depuis est repris, et les marques d'ici restent.
export function corriger(ici, saisie, base = null, maintenant = new Date()) {
  const neuve = { ...normaliserCamera({ ...saisie, modifie: maintenant.toISOString() }, maintenant) };
  if (!ici) return neuve;
  const c = structuredClone(ici), depart = valeurs(base ? normaliserCamera(base) : ici), v = valeurs(neuve);
  for (const k of new Set([...depart.keys(), ...v.keys()])) if (depart.get(k) !== v.get(k)) recopier(c, neuve, k);
  c.modifie = neuve.modifie;
  return c;
}
export const sansSuivi = ({ suivi, ...c }) => c;

function valeurs(c) {
  const v = new Map([["c:position", position(c)]]);
  for (const k of Object.keys(TITRES)) if (lu(c, k)) v.set("c:" + k, lu(c, k));
  if (c.photo) v.set("c:photo", c.photo);
  return v;
}
function recopier(vers, de, k) {
  if (k === "c:position") { vers.lat = de.lat; vers.lon = de.lon; } else if (k === "c:photo" || Object.hasOwn(TITRES, k.slice(2))) vers[k.slice(2)] = de[k.slice(2)];
}
function montrer(c, k) {
  if (k === "c:photo") return c.photo ? { photo: c.photo } : { texte: "Pas de photo" };
  const v = lu(c, k.slice(2));
  return { texte: k === "c:position" ? position(c) : LISIBLES[k.slice(2)]?.(v) ?? v };
}
function trancher(k, ici, venue, r) {
  // Vérifiée des deux côtés : la date la plus récente.
  if (k === "c:verifie" && ici && venue) return ici > venue ? "ici" : "venu";
  // Une fiche sans photo n'efface jamais une photo : retirée exprès là-bas, on demande ici.
  if (k === "c:photo" && ici && !venue && r === "venu") return "conflit";
  return r;
}
function finir(f, ici, venue) {
  f.cree = ici.cree < venue.cree ? ici.cree : venue.cree;
  f.modifie = ici.modifie > venue.modifie ? ici.modifie : venue.modifie;
}

export const fusion = creerFusion({
  nature: "cameras", liste: "cameras", mots: { un: "caméra", des: "caméras" }, max: 5000, parFichier: 100, controler: controlerCamera,
  lisible: (brut, c) => ["type", "direction"].every(k => typeof brut[k] !== "string" || brut[k] === c[k]),
  valeurs, recopier, montrer, titre: k => (k === "c:position" ? "Position" : k === "c:photo" ? "Photo" : TITRES[k.slice(2)] || "Fiche"),
  longs: { "c:remarques": 1000 }, poser: (c, k, t) => { c[k.slice(2)] = t; }, nomDe: titreCamera, trancher, finir,
});
