// Scellés relevés sur les lieux : forme d'une liste, numéros, contrôle, lots envoyés au poste, et ce qu'un scellé devient dans
// chaque document. Partagé par le poste et le téléphone ; ne touche ni à la page, ni au stockage, ni au réseau.
// Une liste a la forme d'une série de photos (chaque photo dit son « scelle ») : elle voyage dans les mêmes lots.
import { MAX_PHOTOS, controlerPhoto, faireLot, lireLot, heureLocale, nomSur } from "./photos.js";

export const MAX_SCELLES = 200;
export const LONGUEURS = { numero: 40, description: 500, lieu: 200, personne: 200, observations: 2000, pv: 60, annee: 4 };
// Champs d'un scellé, dans l'ordre de lecture.
export const CHAMPS = [
  { k: "numero", titre: "Numéro" }, { k: "description", titre: "Description" }, { k: "lieu", titre: "Lieu de découverte" }, { k: "date", titre: "Date de découverte", type: "date" },
  { k: "heure", titre: "Heure de découverte", type: "time" }, { k: "personne", titre: "Découvert chez ou sur" }, { k: "observations", titre: "Observations" }];
export const CHAMPS_LISTE = [{ k: "pv", titre: "N° de PV" }, { k: "annee", titre: "Année" }];

const t = v => String(v ?? "").trim();
const memeTexte = v => t(v).replace(/\s+/g, " ").toLocaleUpperCase("fr");

// ---------- Numéros ----------
// « 4 » → « 5 », « 04 » → « 05 », « 1/TOX/AUT » → « 2/TOX/AUT », « A1 » → « A2 ». Sans chiffre : null.
export function numeroApres(n) {
  const m = /^(\d+)(.*)$/s.exec(t(n)), f = m ? null : /^(.*?)(\d+)(\D*)$/s.exec(t(n));
  const plus = c => String(BigInt(c) + 1n).padStart(c.length, "0");
  return m ? plus(m[1]) + m[2] : f ? f[1] + plus(f[2]) + f[3] : null;
}
// Numéro proposé au scellé suivant : jamais un numéro déjà pris.
export function numeroSuivant(scelles) {
  const pris = new Set(scelles.map(s => memeTexte(s.numero)));
  let n = scelles.length ? numeroApres(scelles.at(-1).numero) || String(scelles.length + 1) : "1";
  while (pris.has(memeTexte(n))) n = numeroApres(n);
  return n.slice(0, LONGUEURS.numero);
}
// Changements qu'apporterait une numérotation à la suite, à partir du numéro du premier : [{ id, avant, apres }].
export function renumeroter(scelles) {
  const r = []; let n = scelles.length && /\d/.test(scelles[0].numero) ? t(scelles[0].numero) : "1";
  for (const s of scelles) { if (t(s.numero) !== n) r.push({ id: s.id, avant: t(s.numero), apres: n }); n = numeroApres(n); }
  return r;
}
// Numéros portés par plusieurs scellés, tels qu'ils sont écrits.
export function numerosEnDouble(scelles) {
  const vus = new Map();
  for (const s of scelles) if (t(s.numero)) { const c = memeTexte(s.numero); vus.set(c, [...(vus.get(c) || []), t(s.numero)]); }
  return [...vus.values()].filter(l => l.length > 1).map(l => l[0]);
}

// ---------- Création ----------
export function nouvelleListe(d = new Date()) {
  const quand = d.toISOString();
  return { id: crypto.randomUUID(), pv: "", annee: "", cree: quand, modifie: quand, scelles: [], photos: [], envois: {} };
}
export function nouveauScelle(scelles, d = new Date()) {
  const quand = d.toISOString(), ici = heureLocale(d);
  return { id: crypto.randomUUID(), numero: numeroSuivant(scelles), description: "", lieu: "", date: ici.slice(0, 10), heure: ici.slice(11, 16), personne: "", observations: "", cree: quand, modifie: quand };
}
export const photosDe = (liste, scelle) => liste.photos.filter(p => p.scelle === scelle);
// Rien n'a été saisi : le numéro, la date et l'heure sont proposés d'office.
export const vide = (liste, s) => !["description", "lieu", "personne", "observations"].some(k => t(s[k])) && !photosDe(liste, s.id).length;

// ---------- Contrôle ----------
const refuser = () => { throw new Error("dossier-invalide"); };
const texte = (v, max) => (v == null ? "" : typeof v === "string" && v.length <= max ? v : refuser());
const forme = (v, re) => (!v || re.test(v) ? v : refuser());
const id = v => (typeof v === "string" && /^[\w-]{8,60}$/.test(v) ? v : refuser());
const iso = v => (typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : refuser());
const unique = l => (new Set(l.map(x => x.id)).size === l.length ? l : refuser());
export function controlerScelle(s) {
  if (!s || typeof s !== "object") refuser();
  return { id: id(s.id), ...Object.fromEntries(["numero", "description", "lieu", "personne", "observations"].map(k => [k, texte(s[k], LONGUEURS[k])])),
    date: forme(texte(s.date, 10), /^\d{4}-\d{2}-\d{2}$/), heure: forme(texte(s.heure, 5), /^\d{2}:\d{2}$/), cree: iso(s.cree), modifie: iso(s.modifie) };
}
export const controlerPhotoScelle = p => ({ ...controlerPhoto({ ...p, o: null, position: null }), scelle: id(p?.scelle) });
// La liste telle qu'elle voyage : rien de ce que le téléphone garde pour lui (envois) n'en fait partie.
export function controlerListe(l) {
  if (!l || typeof l !== "object" || !Array.isArray(l.scelles) || !l.scelles.length || l.scelles.length > MAX_SCELLES || !Array.isArray(l.photos) || l.photos.length > MAX_PHOTOS) refuser();
  const scelles = unique(l.scelles.map(controlerScelle)), photos = unique(l.photos.map(controlerPhotoScelle)), connus = new Set(scelles.map(s => s.id));
  if (photos.some(p => !connus.has(p.scelle))) refuser();
  return { id: id(l.id), pv: texte(l.pv, LONGUEURS.pv), annee: texte(l.annee, LONGUEURS.annee), cree: iso(l.cree), modifie: iso(l.modifie), scelles, photos };
}

// ---------- Lots ----------
export const composerLotScelles = ({ serie, ...lot }) => faireLot("scelles", { liste: controlerListe(serie) }, lot);
export function controlerLotScelles(o) {
  const liste = controlerListe(o?.liste);
  return { ...lireLot(o, "scelles", liste.photos), liste };
}

// ---------- Libellés ----------
export const dateFr = v => t(v).split("-").reverse().join("/");
const jour = l => dateFr(heureLocale(new Date(l.cree)).slice(0, 10));
export const refPv = l => { const pv = t(l.pv), a = t(l.annee); return pv && a && !pv.includes("/") ? `${pv}/${a}` : pv; };
export const titreListe = l => (refPv(l) ? `PV ${refPv(l)}` : `Liste du ${jour(l)}`);
export const nomScelle = s => (t(s.numero) ? `Scellé n° ${t(s.numero)}` : "Scellé sans numéro");
export const quandScelle = s => [s.date && dateFr(s.date), s.heure].filter(Boolean).join(" à ");
const uneLigne = v => t(v).replace(/\s*[\r\n]+\s*/g, ", ").replace(/\s+/g, " ");

// ---------- Ce qu'un scellé devient dans chaque document ----------
// Réquisitions de scellés : « n° ; contenu ». Un point-virgule, une barre ou une tabulation y couperait la ligne.
const sansSeparateur = v => t(v).replace(/\s*[;|\t\r\n]+\s*/g, ", ").replace(/\s+/g, " ").replace(/^,\s*|,$/g, "");
export const numeroRequisition = s => sansSeparateur(s.numero);
export const ligneRequisition = s => [numeroRequisition(s), sansSeparateur(s.description)].filter(Boolean).join(" ; ");
// Bordereau d'envoi : libellé d'une pièce.
export const libelleBordereau = s => [nomScelle(s), uneLigne(s.description)].filter(Boolean).join(" : ");
// PV de transport : un paragraphe du corps du délit. Ce qui n'a pas été relevé n'est pas écrit.
export const texteScelle = s => [t(s.description), t(s.lieu) && `Lieu de découverte : ${uneLigne(s.lieu)}`, quandScelle(s) && `Découvert le ${quandScelle(s)}`, t(s.personne) && `Chez ou sur : ${uneLigne(s.personne)}`, t(s.observations) && `Observations : ${t(s.observations)}`].filter(Boolean).join("\n");
export const legendeScelle = s => [nomScelle(s), uneLigne(s.description)].filter(Boolean).join(" – ").slice(0, 500);
export const texteListe = l => [titreListe(l), ...l.scelles.map(s => `${nomScelle(s)}\n${texteScelle(s)}`)].join("\n\n");
// « Scelle_3_Couteau_1.jpg ». rang : à partir de 1, parmi les photos de ce scellé.
export const nomPhotoScelle = (s, rang) => ["Scelle", nomSur(s.numero, 20) || "sans_numero", nomSur(s.description), rang].filter(Boolean).join("_") + ".jpg";
