// Réquisitions d'un dossier de terrain : de la saisie au document. Partagé par le téléphone (PDF signé) et le poste (.odt à l'import).
import { CADRES } from "./cadres.js";
import { composerOdt, odtRequisition, odtBlob, fileName } from "./odt.js";
import { odtEnvironnement } from "./environnement.js";

const TEXTES = { environnement: odtEnvironnement };
// images : { marianne: { png, w, h }, sigOpj: { url, w, h }, sigReq: { url, w, h } } ; aucune par défaut.
export const etatDe = (pre, doc, images = {}) => ({ ...pre, cadre: CADRES[pre.cadre], marianne: null, sigOpj: null, sigReq: null, ...images, reception: doc.reception || null });
const requisition = (pre, doc, images, famille) => { const s = etatDe(pre, doc, images); return odtRequisition(s, TEXTES[famille](doc.org, s)); };

export const composerDocument = (pre, doc, images, famille = "environnement") => composerOdt([requisition(pre, doc, images, famille)]);
export const composerTout = (pre, docs, images, famille = "environnement") => composerOdt(docs.map(d => requisition(pre, d, images, famille)));
// .odt de travail : ni signature, ni Marianne, ni réponse de la personne requise.
export const odtDuDocument = (pre, doc, famille = "environnement") => odtBlob([requisition(pre, { org: doc.org }, {}, famille)]);

// Mêmes noms que sur le poste ; deux organismes au même nom court reçoivent un numéro.
export function nomsDocuments(pre, docs, extension) {
  const vus = new Map();
  return docs.map(d => {
    const base = fileName(["Requisition", d.org.court.slice(0, 40), pre.nom.slice(0, 40), pre.pv && "PV" + pre.pv]), cle = base.toLowerCase(), n = (vus.get(cle) || 0) + 1;
    vus.set(cle, n);
    return `${base}${n > 1 ? "_" + n : ""}.${extension}`;
  });
}
