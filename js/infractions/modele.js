// Infractions : vos repères par NATINF (page du Crocq, notes), et la formule de qualification proposée pour le PV.
// La liste NATINF elle-même est servie par serveur.py ; rien ici ne vient d'ailleurs, et rien n'est inventé.
export const NON_RENSEIGNE = "non renseigné";
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
// « 2026-10 » → « octobre 2026 » ; « 2027-01-15 » → « 15 janvier 2027 ».
export function dateVersion(v) {
  const m = String(v || "").match(/^(\d{4})-(\d\d)(?:-(\d\d))?$/); if (!m || +m[2] < 1 || +m[2] > 12) return NON_RENSEIGNE;
  return `${m[3] ? +m[3] + " " : ""}${MOIS[+m[2] - 1]} ${m[1]}`;
}
export const nouveauxReperes = () => ({});
// « de juin 2026 », « d'octobre 2026 », « du 15 janvier 2027 ».
export function deVersion(v) { const d = dateVersion(v); return d === NON_RENSEIGNE ? d : /^\d/.test(d) ? "du " + d : /^[aeiouéè]/.test(d) ? "d'" + d : "de " + d; }
// Repères relus du coffre ou d'une sauvegarde : { "7990": { page, notes, modifie } }.
export function controlerReperes(v) {
  const r = {}; if (!v || typeof v !== "object") return r;
  for (const [k, x] of Object.entries(v).slice(0, 20000)) {
    if (!/^\d{1,8}$/.test(k) || !x || typeof x !== "object") continue;
    const page = typeof x.page === "string" ? x.page.replace(/[^\d\-– ,]/g, "").slice(0, 20) : "", notes = typeof x.notes === "string" ? x.notes.slice(0, 10000) : "";
    const elements = typeof x.elements === "string" ? x.elements.slice(0, 20000) : "", valide = elements && typeof x.valide === "string" && /^\d{4}-\d\d-\d\d/.test(x.valide) ? x.valide.slice(0, 40) : "";
    if (page || notes || elements) r[k] = { page, notes, elements, valide, modifie: typeof x.modifie === "string" ? x.modifie.slice(0, 40) : "" };
  }
  return r;
}
// « C.PENAL 222-37 » → « article 222-37 du code pénal » ; « C.SANTE.PUB L3421-1 » → « article L. 3421-1 du code de la santé publique ».
const CODES = { "C.PENAL": "code pénal", "C.SANTE.PUB": "code de la santé publique" };
export function nomArticle(cle) {
  const [code, num = ""] = String(cle).split(" "), n = num.replace(/^([LRDA])(\d)/, "$1. $2");
  return `article ${n} ${CODES[code] ? "du " + CODES[code] : "(" + code + ")"}`;
}
// Le brouillon en texte, chaque passage cité entre guillemets avec son article. Rien d'autre que ce que porte le brouillon.
export function texteElements(b) {
  if (!b) return "";
  const ligne = x => "– " + x.texte + (x.citations?.length ? " : " + x.citations.map(c => `« ${c.passage} » (${nomArticle(c.article)})`).join(" ; ") : "");
  const partie = l => l.map(ligne).map((x, i, t) => x + (i === t.length - 1 ? "." : " ;")).join("\n");
  return [`Élément légal : ${(b.legal || []).map(nomArticle).join(" ; ")}${b.classement?.length ? ` ; classement des stupéfiants : ${b.classement.map(nomArticle).join(", ")}` : ""}.`,
    "Élément matériel :", partie(b.materiel || []), "Élément moral :", partie(b.moral || []),
    ...(b.a_completer?.length ? [`À compléter : ${b.a_completer.map(nomArticle).join(", ")}, cité${b.a_completer.length > 1 ? "s" : ""} par la fiche mais non repris dans ce brouillon.`] : [])].join("\n");
}
// Fusion d'une sauvegarde : un repère plus récent l'emporte ; en « remplacer », la sauvegarde seule.
export function fusionnerReperes(actuels, recus, remplacer) {
  const r = remplacer ? {} : { ...actuels }; let ajoutes = 0;
  for (const [k, x] of Object.entries(controlerReperes(recus))) if (!r[k] || (x.modifie || "") > (r[k].modifie || "")) { r[k] = x; ajoutes++; }
  return { reperes: r, ajoutes };
}
// Le texte officiel tel qu'il figure dans la liste, sans ponctuation finale doublée.
const net = t => String(t || "").trim().replace(/\s*\.$/, "");
// Formule proposée, à relire et à modifier avant de la coller dans un PV.
export function formulePv(i) {
  if (!i) return "";
  const q = net(i.qualification) || NON_RENSEIGNE;
  return `${q}, faits prévus par ${net(i.definie) || NON_RENSEIGNE} et réprimés par ${net(i.reprimee) || NON_RENSEIGNE} (NATINF ${i.numero}).`;
}
