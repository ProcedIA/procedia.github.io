// Dossier de terrain : ce que le téléphone remplit, fait signer et renvoie au poste.
// Partagé par le poste et le téléphone. Tout dossier reçu passe par controlerDossier avant d'être montré ou rangé.
import { CADRES } from "../requisitions/cadres.js";
import { CATEGORIES_ATT, CATEGORIE_PAR_TYPE, MAX_METIER, cleMetier } from "../requisitions/categories-att.js";
import { controlerSaisie, titrePv } from "../pv-interpellation/regles.js";
import { GENRES, STYLES } from "../requisitions/pieces.js";

const CHAMPS = ["presta", "adresse", "mail", "tel", "statut", "type", "txt", "date", "heure", "fin", "ref", "pages", "lieu", "gavType", "expType",
  "jur", "autorite", "service", "sign", "faitA", "dateDoc"];
const MAX_TEXTE = 500, MAX_PDF = 10 * 1024 * 1024;
// Réquisitions : une procédure, une signature de l'enquêteur, un document par organisme.
export const FAMILLES_REQ = { environnement: "Environnement", telephonie: "Téléphonie", chu: "CHU, médecins et pompes funèbres", scelles: "Scellés et laboratoires", traduction: "Interprétariat", gav: "Garde à vue", video: "Vidéoprotection" };
const CHAMPS_REQ = ["cadre", "pv", "annee", "date", "heure", "dossier", "unite", "code", "crRef", "crDate", "crContre", "crPour", "enq", "qualite", "mail", "mag", "compagnie", "redacteur", "lieu", "residence", "nom", "prenom", "naissance", "adresse", "periode", "coordAdresse", "coordTel", "coordMail"];
const CASES_REQ = ["naissInc", "adrInc", "chorus"], CHAMPS_ORG = ["id", "court", "titre", "requerons", "envoi", "mission", "apres"];
export const REPONSES = ["sans", "avec", "refus"], REPONSES_CODE = ["communique", "refuse"];
export const MAX_DOCUMENTS = 40, MAX_TOTAL = 12 * 1024 * 1024;
const MAX_LONG = 5000;
const nouvelId = () => crypto.randomUUID();

// Documents que la personne concernée est en droit de recevoir. Les autres ne partent en clair que dans le service.
export const REMIS_A_LA_PERSONNE = ["attestation", "requisition"];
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
export const corrigerDossier = d => (d.nature === "interpellation" ? nouveauDossierPv(d.pre) : d.nature === "requisition"
  ? nouveauDossierRequisition(d.famille, d.pre, d.documents.map(x => ({ org: x.org, reception: null, pdf: null })))
  : { ...nouveauDossier(d.pre), categorie: d.categorie, ...(d.metier ? { metier: d.metier } : {}) });

export function nouveauDossierRequisition(famille, pre, documents = []) {
  return { v: 1, id: nouvelId(), nature: "requisition", famille, cree: new Date().toISOString(), pre: { ...pre }, documents, etat: "brouillon" };
}
// documents : [{ org, reception, pdf: { nom, base64 } }]
export function figerDossierRequisition(d, documents) {
  if (d.etat !== "brouillon") throw new Error("deja-signe");
  return { ...d, documents, etat: "signe", signe: new Date().toISOString() };
}
// PV d'interpellation : la saisie seule, sans PDF ni signature. « signe » porte la date où elle a été terminée.
export function nouveauDossierPv(saisie) {
  const quand = new Date().toISOString();
  return { v: 1, id: nouvelId(), nature: "interpellation", cree: quand, signe: quand, pre: { ...saisie }, etat: "signe" };
}
export const documentsDe = d => (d.nature === "interpellation" ? [] : d.nature === "requisition" ? d.documents.map(x => x.pdf) : [d.pdf]);
export const titreDossier = d => (d.nature === "interpellation" ? titrePv(d.pre) : d.nature === "requisition" ? [["telephonie", "scelles", "traduction"].includes(d.famille) ? d.pre.nom : d.pre.nom.toUpperCase(), d.pre.prenom].filter(Boolean).join(" ") : d.pre.presta.split(",")[0]) || "(sans nom)";
// « 3 réquisitions », ou « 3 documents » quand un serment ou un procès-verbal s'y trouve.
export const compteDe = d => { const n = d.documents.length, mot = d.documents.every(x => !x.org.genre || x.org.genre === "requisition") ? "réquisition" : "document"; return `${n} ${mot}${n > 1 ? "s" : ""}`; };
export const procedureDe = d => (d.nature !== "attestation" ? [d.pre.code, d.pre.pv, d.pre.annee].filter(Boolean).join("/") : d.pre.ref);

const iso = v => typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v));

const refuser = () => { throw new Error("dossier-invalide"); };
function textes(o, cles, max) {
  if (!o || typeof o !== "object") refuser();
  const r = {};
  for (const k of cles) {
    const v = o[k] ?? "";
    if (typeof v !== "string" || v.length > max) refuser();
    r[k] = v;
  }
  return r;
}
const caseDe = v => (v === undefined ? false : typeof v === "boolean" ? v : refuser());
const jour = d => { if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) refuser(); };
function controlerPdf(p) {
  if (!p || typeof p.nom !== "string" || !/^[^/\\:*?"<>|\u0000-\u001f]{1,150}\.pdf$/i.test(p.nom) || p.nom.startsWith(".")) refuser();
  if (typeof p.base64 !== "string" || p.base64.length > Math.ceil(MAX_PDF / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(p.base64)) refuser();
  let debut = "";
  try { debut = atob(p.base64.slice(0, 8)); } catch { refuser(); }
  if (!debut.startsWith("%PDF-")) refuser();
  return { nom: p.nom, base64: p.base64 };
}
// Demande du code d'un téléphone : la réponse seule. Le code communiqué ne se lit que dans le PDF, jamais dans le dossier.
function controlerReception(r, org) {
  if (r == null) return null;
  const t = textes(r, ["nom", "reponse", "quand"], MAX_TEXTE);
  if (!(org.code ? REPONSES_CODE : REPONSES).includes(t.reponse) || (t.quand && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t.quand))) refuser();
  return t;
}
// Pièce (pieces.js) : tout le texte d'un document, que le poste recompose. Rien d'autre que ces données simples n'entre.
const chaine = v => (typeof v === "string" && v.length <= MAX_LONG ? v : refuser());
const liste = (l, max, lire = chaine) => (Array.isArray(l) && l.length <= max ? l.map(lire) : refuser());
const BLOCS = {
  titre: b => ({ ...(b.t === undefined ? {} : { t: chaine(b.t) }), ...(b.n === undefined ? {} : { n: b.n === "OBJET" ? b.n : refuser() }) }), ligne: b => ({ t: chaine(b.t) }),
  boite: b => ({ p: liste(b.p, 400, l => liste(l, 20, x => (Array.isArray(x) && x.length <= 2 && STYLES.includes(x[1] ?? "") ? x.map(chaine) : refuser()))) }),
  fiche: b => ({ l: liste(b.l, 40, l => (Array.isArray(l) && l.length === 2 ? l.map(chaine) : refuser())) }),
  ip: b => ({ l: liste(b.l, 400, l => (Array.isArray(l) && l.length === 3 ? l.map(chaine) : refuser())) }),
};
function controlerPiece(o) {
  const r = { ...textes(o, ["id", "court", "titre", "fichier"], MAX_LONG), genre: GENRES.includes(o.genre) ? o.genre : refuser() };
  if (!r.court.trim() || !/^[A-Za-z0-9_-]{1,400}$/.test(r.fichier)) refuser();
  if (o.genre === "serment") return { ...r, entete: liste(o.entete, 20), ...textes(o, ["lieuDate", "ref"], MAX_LONG), paras: liste(o.paras, 40) };
  if (o.genre === "saisie") {
    const t = textes(o, ["band", "jour", "heure", "lieu"], MAX_LONG);
    jour(t.jour); if (t.heure && !/^\d{2}:\d{2}$/.test(t.heure)) refuser();
    return { ...r, ...t, intro: liste(o.intro, 40), scelles: liste(o.scelles, 200), fin: liste(o.fin, 40) };
  }
  return { ...r, ...textes(o, ["band", "requerons", "envoi", "retour", "art", "lieu"], MAX_LONG), refus: caseDe(o.refus), telco: caseDe(o.telco), ...(o.sousTitre === undefined ? {} : { sousTitre: chaine(o.sousTitre) }),
    ...(o.code === undefined ? {} : { code: { ...textes(o.code, ["visa"], MAX_LONG), considerant: liste(o.code.considerant, 20), rappels: liste(o.code.rappels, 20) } }),
    corps: liste(o.corps, 200, b => (b && typeof b === "object" && Object.hasOwn(BLOCS, b.b) ? { b: b.b, ...BLOCS[b.b](b) } : refuser())) };
}
// Attestation de mission que la réquisition appelle : le poste la met en attente, comme s'il avait fait la réquisition.
const CHAMPS_ATTENDUE = ["presta", "adresse", "mail", "tel", "statut", "type", "txt", "date", "heure", "fin", "expType", "gavType", "from", "ref"];
function controlerAttendue(a) {
  if (a == null) return {};
  const t = textes(a, ["categorie", "cle", "ref"], MAX_LONG), pre = textes(a.pre, CHAMPS_ATTENDUE, MAX_LONG);
  if (!CATEGORIES_ATT.some(c => c.id === t.categorie) || !Object.hasOwn(CATEGORIE_PAR_TYPE, pre.type)) refuser();
  jour(pre.date); if (pre.gavType && !["init", "prol"].includes(pre.gavType)) refuser();
  return { att: { ...t, pre: Object.fromEntries(Object.entries(pre).filter(([, v]) => v)) } };
}
function controlerRequisition(o) {
  if (!Object.hasOwn(FAMILLES_REQ, o.famille)) refuser();
  const pre = { ...textes(o.pre, CHAMPS_REQ, MAX_LONG), ...Object.fromEntries(CASES_REQ.map(k => [k, caseDe(o.pre[k])])),
    ...(o.pre.magOn === undefined ? {} : { magOn: caseDe(o.pre.magOn) }) };   // absente : dossier d'avant la case « Magistrat », sa ligne reste
  if (!Object.hasOwn(CADRES, pre.cadre)) refuser();
  jour(pre.date); jour(pre.crDate);
  if (pre.heure && !/^\d{2}:\d{2}$/.test(pre.heure)) refuser();
  if (!Array.isArray(o.documents) || !o.documents.length || o.documents.length > MAX_DOCUMENTS) refuser();
  const documents = o.documents.map(x => {
    if (!x || typeof x !== "object") refuser();
    const org = o.famille === "environnement" ? { ...textes(x.org, CHAMPS_ORG, MAX_LONG), adresse: caseDe(x.org.adresse), refus: caseDe(x.org.refus) } : controlerPiece(x.org);
    return { org, reception: controlerReception(x.reception, org), pdf: controlerPdf(x.pdf), ...controlerAttendue(x.att) };
  });
  if (new Set(documents.map(x => x.pdf.nom.toLowerCase())).size < documents.length) refuser();
  if (documents.reduce((n, x) => n + x.pdf.base64.length, 0) > Math.ceil(MAX_TOTAL / 3) * 4) refuser();
  return { v: 1, id: o.id, nature: o.nature, famille: o.famille, cree: o.cree, signe: o.signe, pre, documents, etat: "signe" };
}

export function controlerDossier(o) {
  if (!o || typeof o !== "object" || o.v !== 1 || !["attestation", "requisition", "interpellation"].includes(o.nature) || !o.pre || typeof o.pre !== "object") refuser();
  if (typeof o.id !== "string" || !/^[\w-]{8,60}$/.test(o.id) || !iso(o.cree) || !iso(o.signe)) refuser();
  if (o.nature === "requisition") return controlerRequisition(o);
  if (o.nature === "interpellation") {
    let pre; try { pre = controlerSaisie(o.pre); } catch { refuser(); }
    return { v: 1, id: o.id, nature: o.nature, cree: o.cree, signe: o.signe, pre, etat: "signe" };
  }
  if (!CATEGORIES_ATT.some(c => c.id === o.categorie) || !Object.hasOwn(CATEGORIE_PAR_TYPE, o.pre.type)) refuser();
  // Titre du métier quand ce n'est pas une catégorie du formulaire ; absent des téléphones plus anciens.
  if (o.metier !== undefined && (typeof o.metier !== "string" || o.metier.length > MAX_METIER || !cleMetier(o.metier))) refuser();
  const pre = textes(o.pre, CHAMPS, MAX_TEXTE);
  jour(pre.date); jour(pre.dateDoc);
  return { v: 1, id: o.id, nature: o.nature, categorie: o.categorie, ...(o.metier ? { metier: o.metier } : {}), cree: o.cree, signe: o.signe, pre, pdf: controlerPdf(o.pdf), etat: "signe" };
}
