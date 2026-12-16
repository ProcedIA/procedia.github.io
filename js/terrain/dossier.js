// Dossier de terrain : ce que le téléphone remplit, fait signer et renvoie au poste.
// Partagé par le poste et le téléphone. Tout dossier reçu passe par controlerDossier avant d'être montré ou rangé.
import { CATEGORIES_ATT, CATEGORIE_PAR_TYPE } from "../requisitions/categories-att.js";

const CHAMPS = ["presta", "adresse", "mail", "tel", "statut", "type", "txt", "date", "heure", "fin", "ref", "pages", "lieu", "gavType", "expType",
  "jur", "autorite", "service", "sign", "faitA", "dateDoc"];
const MAX_TEXTE = 500, MAX_PDF = 10 * 1024 * 1024;
const nouvelId = () => crypto.randomUUID();

// Documents que la personne concernée est en droit de recevoir. Les autres ne partent en clair que dans le service.
export const REMIS_A_LA_PERSONNE = ["attestation"];
const DOMAINE_SERVICE = "gendarmerie.interieur.gouv.fr";
const RE_ADRESSE = /^[^\s@<>()",;:'\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

export function destinataireAutorise(saisie, nature) {
  const adresse = String(saisie ?? "").trim().toLowerCase();
  if (!RE_ADRESSE.test(adresse)) return { ok: false, adresse, interne: false };
  const interne = adresse.split("@")[1] === DOMAINE_SERVICE;
  return { ok: interne || REMIS_A_LA_PERSONNE.includes(nature), adresse, interne };
}

export function nouveauDossier(pre) {
  return { v: 1, id: nouvelId(), nature: "attestation", categorie: CATEGORIE_PAR_TYPE[pre.type] || "autre", cree: new Date().toISOString(), pre: { ...pre }, pdf: null, etat: "brouillon" };
}

export function figerDossier(d, { nom, base64 }) {
  if (d.etat !== "brouillon") throw new Error("deja-signe");
  return { ...d, pdf: { nom, base64 }, etat: "signe", signe: new Date().toISOString() };
}

// Un document signé ne se modifie pas : la correction repart d'un nouveau dossier, à signer de nouveau.
export const corrigerDossier = d => ({ ...nouveauDossier(d.pre), categorie: d.categorie });

const iso = v => typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v));

export function controlerDossier(o) {
  const refuser = () => { throw new Error("dossier-invalide"); };
  if (!o || typeof o !== "object" || o.v !== 1 || o.nature !== "attestation" || !o.pre || typeof o.pre !== "object") refuser();
  if (typeof o.id !== "string" || !/^[\w-]{8,60}$/.test(o.id) || !iso(o.cree) || !iso(o.signe)) refuser();
  if (!CATEGORIES_ATT.some(c => c.id === o.categorie) || !Object.hasOwn(CATEGORIE_PAR_TYPE, o.pre.type)) refuser();
  const pre = {};
  for (const k of CHAMPS) {
    const v = o.pre[k] ?? "";
    if (typeof v !== "string" || v.length > MAX_TEXTE) refuser();
    pre[k] = v;
  }
  if ([pre.date, pre.dateDoc].some(d => d && !/^\d{4}-\d{2}-\d{2}$/.test(d))) refuser();
  const p = o.pdf;
  if (!p || typeof p.nom !== "string" || !/^[^/\\:*?"<>|\u0000-\u001f]{1,150}\.pdf$/i.test(p.nom) || p.nom.startsWith(".")) refuser();
  if (typeof p.base64 !== "string" || p.base64.length > Math.ceil(MAX_PDF / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(p.base64)) refuser();
  let debut = "";
  try { debut = atob(p.base64.slice(0, 8)); } catch { refuser(); }
  if (!debut.startsWith("%PDF-")) refuser();
  return { v: 1, id: o.id, nature: o.nature, categorie: o.categorie, cree: o.cree, signe: o.signe, pre, pdf: { nom: p.nom, base64: p.base64 }, etat: "signe" };
}
