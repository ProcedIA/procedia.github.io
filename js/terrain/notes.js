// Notes de terrain : leur forme, leur contrôle et ce qu'elles proposent à un PV. Partagé par le poste et le téléphone.
import { CHAMPS as QUESTIONS, MAX } from "../pv-interpellation/regles.js";

const CIVILITES = [["", "Non précisée"], ["M", "Monsieur"], ["Mme", "Madame"]];
// plus : champ rangé sous « Plus de détails ». texte : titre de la zone libre.
export const TYPES = {
  personne: { titre: "Personne", texte: "Description, propos, observations", champs: [
    { k: "civilite", titre: "Civilité", options: CIVILITES }, { k: "nom", titre: "Nom" }, { k: "prenom", titre: "Prénom" }, { k: "naissance", titre: "Date de naissance", type: "date" },
    { k: "adresse", titre: "Adresse" }, { k: "communeResidence", titre: "Commune et code postal" }, { k: "portable", titre: "Téléphone", type: "tel" },
    { k: "identiteVerifiee", titre: "Identité vérifiée au vu d'une pièce présentée", type: "case" },
    { k: "communeNaissance", titre: "Commune de naissance et code postal", plus: true }, { k: "paysNaissance", titre: "Pays de naissance", plus: true }, { k: "nationalite", titre: "Nationalité", plus: true },
    { k: "pere", titre: "Nom et prénom du père", plus: true }, { k: "mere", titre: "Nom et prénom de la mère", plus: true }, { k: "profession", titre: "Profession", plus: true }, { k: "courriel", titre: "Courriel", type: "email", plus: true }] },
  vehicule: { titre: "Véhicule", texte: "Observations", champs: [{ k: "immatriculation", titre: "Immatriculation" }, { k: "marque", titre: "Marque et modèle" }, { k: "couleur", titre: "Couleur" }] },
  lieu: { titre: "Lieu", texte: "Description", champs: [{ k: "lieu", titre: "Lieu précis", aide: "Exemple : au 12 rue des Essais à VILLE." }] },
  constatation: { titre: "Constatation", texte: "Ce que vous constatez", champs: [] },
  libre: { titre: "Note libre", texte: "Votre note", champs: [] },
};
export const MAX_NOTES = 300;
const MAX_CHAMP = 500, MAX_TEXTE = 5000;
export const LONGUEURS = { champ: MAX_CHAMP, texte: MAX_TEXTE };

const deux = n => String(n).padStart(2, "0");
export function nouvelleNote(type, d = new Date()) {
  const quand = d.toISOString();
  return { id: crypto.randomUUID(), type, date: `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`, heure: `${deux(d.getHours())}:${deux(d.getMinutes())}`, pv: "",
    valeurs: Object.fromEntries(TYPES[type].champs.map(c => [c.k, c.type === "case" ? false : ""])), texte: "", cree: quand, modifie: quand };
}

const refuser = () => { throw new Error("dossier-invalide"); };
const texte = (v, max) => (v == null ? "" : typeof v === "string" && v.length <= max ? v : refuser());
const forme = (v, re) => (!v || re.test(v) ? v : refuser());
const DATE = /^\d{4}-\d{2}-\d{2}$/, HEURE = /^\d{2}:\d{2}$/;
const iso = v => (typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : refuser());
// Note venue d'un fichier : seuls les champs connus passent, chacun dans sa forme.
export function controlerNote(n) {
  if (!n || typeof n !== "object" || !Object.hasOwn(TYPES, n.type) || typeof n.id !== "string" || !/^[\w-]{8,60}$/.test(n.id) || (n.valeurs != null && typeof n.valeurs !== "object")) refuser();
  const v = n.valeurs || {};
  return { id: n.id, type: n.type, date: forme(texte(n.date, 10), DATE), heure: forme(texte(n.heure, 5), HEURE), pv: texte(n.pv, 60),
    valeurs: Object.fromEntries(TYPES[n.type].champs.map(c => {
      if (c.type === "case") return [c.k, v[c.k] === undefined ? false : typeof v[c.k] === "boolean" ? v[c.k] : refuser()];
      const x = texte(v[c.k], MAX_CHAMP);
      if (c.options && !c.options.some(o => o[0] === x)) refuser();
      return [c.k, c.type === "date" ? forme(x, DATE) : x];
    })), texte: texte(n.texte, MAX_TEXTE), cree: iso(n.cree), modifie: iso(n.modifie) };
}
export function controlerNotes(l) {
  if (!Array.isArray(l) || !l.length || l.length > MAX_NOTES) refuser();
  const r = l.map(controlerNote);
  return new Set(r.map(n => n.id)).size === r.length ? r : refuser();
}
// Envoi au poste : les notes, et rien d'autre de ce que le téléphone garde à leur sujet.
export const envoiNotes = l => ({ v: 1, id: crypto.randomUUID(), nature: "notes", cree: new Date().toISOString(), notes: controlerNotes(l) });

const t = v => String(v || "").trim();
export const vide = n => !t(n.pv) && !t(n.texte) && !Object.values(n.valeurs).some(v => (typeof v === "string" ? t(v) : v));
export function titreNote(n) {
  const v = n.valeurs, ligne = t(n.texte).split(/\r?\n/)[0];
  return { personne: [t(v.nom).toLocaleUpperCase("fr"), t(v.prenom)].filter(Boolean).join(" "), vehicule: [t(v.immatriculation).toUpperCase(), t(v.marque)].filter(Boolean).join(" – "), lieu: t(v.lieu) }[n.type]
    || (ligne.length > 60 ? ligne.slice(0, 59) + "…" : ligne) || "(sans titre)";
}
const dateFr = v => v.split("-").reverse().join("/");
export const quandNote = n => [n.date && dateFr(n.date), n.heure].filter(Boolean).join(" à ");
const montre = (c, v) => (c.type === "case" ? "oui" : c.type === "date" ? dateFr(v) : c.options ? c.options.find(o => o[0] === v)?.[1] || v : v);
// [[titre, valeur]] : ce qui est rempli, pour la lecture et la copie.
export const lignesNote = n => [["Date", quandNote(n)], ["N° de PV", t(n.pv)], ...TYPES[n.type].champs.map(c => [c.titre, n.valeurs[c.k] ? montre(c, n.valeurs[c.k]) : ""]), [TYPES[n.type].texte, t(n.texte)]].filter(l => l[1]);
export const texteNote = n => [TYPES[n.type].titre, ...lignesNote(n).map(([a, b]) => `${a} : ${b}`)].join("\n");

// ---------- Reprise dans le PV d'interpellation ----------
const QUESTION = Object.fromEntries(QUESTIONS.map(c => [c.k, c]));
export const vehicule = v => [["Véhicule", t(v.marque)].filter(Boolean).join(" "), t(v.couleur) && `de couleur ${t(v.couleur)}`, t(v.immatriculation) && `immatriculé ${t(v.immatriculation).toUpperCase()}`].filter(Boolean).join(", ") + ".";
// Réponses posées d'office par un nouveau PV : les remplacer n'efface rien de ce qui a été saisi.
const DOFFICE = { paysNaissance: () => "France", nationalite: () => "Française", civilite: () => "M", communeResidence: s => s.residence };
const libre = (k, s) => !t(s[k]) || s[k] === DOFFICE[k]?.(s);
function numeros(pv) {
  const p = t(pv).split("/").map(x => x.trim());
  if (p.length === 3 && /^\d{4}$/.test(p[2])) return { code: p[0], pv: p[1], annee: p[2] };
  return p.length === 1 && p[0] ? { pv: p[0] } : {};
}
// [{ k, titre, valeur, texte, avant, ajout, coche }] : ce que la note peut apporter à cette saisie.
// coche : proposé d'office. Jamais sur une réponse déjà saisie, ni sur une date ou une heure des faits.
export function propositions(n, s) {
  const v = n.valeurs, r = [];
  const valeur = (k, x, sur = true) => {
    const q = QUESTION[k];
    if (!x || x === s[k] || (typeof x === "string" && x.length > MAX.texte)) return;
    const dit = y => (y ? montre(q.type === "liste" ? { options: q.options } : { type: q.type }, y) : "");
    r.push({ k, titre: q.titre, valeur: x, texte: dit(x), avant: dit(s[k]), ajout: false, coche: sur && libre(k, s) });
  };
  const recit = (x, sur) => { if (t(x) && !t(s.recit).includes(t(x))) r.push({ k: "recit", titre: "Ajouter au récit", valeur: t(x), texte: t(x), avant: "", ajout: true, coche: sur }); };
  for (const [k, x] of Object.entries(numeros(n.pv))) valeur(k, x);
  if (n.type === "personne") { for (const c of TYPES.personne.champs) valeur(c.k, typeof v[c.k] === "string" ? t(v[c.k]) : v[c.k]); recit(n.texte, false); }
  if (n.type === "vehicule") recit([t(v.immatriculation) || t(v.marque) || t(v.couleur) ? vehicule(v) : "", t(n.texte)].filter(Boolean).join(" "), true);
  if (n.type === "lieu") { valeur("lieuControle", t(v.lieu)); valeur("dateMission", n.date, false); valeur("heureControle", n.heure, false); recit(n.texte, false); }
  if (n.type === "constatation") { recit(n.texte, true); valeur("dateInterpellation", n.date, false); valeur("heureInterpellation", n.heure, false); }
  if (n.type === "libre") recit(n.texte, false);
  return r;
}
// Saisie complétée. Le récit s'allonge, il n'est jamais remplacé ; trop long, rien n'est reporté.
export function reporter(s, choisies) {
  const r = { ...s };
  for (const p of choisies) r[p.k] = p.ajout ? [String(r[p.k] || "").trimEnd(), p.valeur].filter(Boolean).join("\n") : p.valeur;
  if (r.recit.length > MAX.long) throw new Error("recit-plein");
  return r;
}
