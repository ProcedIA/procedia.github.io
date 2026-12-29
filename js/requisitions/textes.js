// Petits outils de texte communs aux réquisitions du poste et du téléphone. Module pur.
import { CADRES } from "./cadres.js";
import { dateLongue, dateCourte, heureLongue } from "./odt.js";

export const lignes = t => String(t || "").split("\n").map(x => x.trim()).filter(Boolean);
export const net = v => String(v ?? "").trim();
// « 1, 2 et 3 »
export const enListe = l => (l.length > 1 ? l.slice(0, -1).join(", ") + " et " + l[l.length - 1] : l[0] || "");
export const numeroter = l => l.filter(Boolean).map((t, i) => `${i + 1}- ${t}`);
export function dateClose(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}
export const momentLong = dt => (dt ? dateLongue(dt.slice(0, 10)) + heureLongue(dt.slice(11, 16)) : "");
export const heuresMinutes = dt => (dt ? `${dt.slice(11, 13)} heures ${dt.slice(14, 16)}` : "…");
export const jourCourt = dt => dateCourte((dt || "").slice(0, 10));

// Article des examens techniques, et des autres actes, selon le cadre (un objet de CADRES).
const cleCadre = c => Object.keys(CADRES).find(k => CADRES[k] === c);
export const artDeux = c => ({ P: "77-1-2", P2: "77-1-2", P3: "77-1-2", F: "60-2", F2: "60-2", F3: "60-2", CR: "99-4", CR3: "99-4", CR2: "99-4" })[cleCadre(c)] || c.art;
export const artExamen = c => ({ P: "77-1", P2: "77-1", F: "60", F2: "60" })[cleCadre(c)] || c.art;
export const article = n => `Article ${n} du code de procédure pénale`;
export const refProcedure = s => (s.pv ? `${s.code}/${s.pv}/${s.annee}` : "");
export const signataire = s => (s.qualite.startsWith("Agent") ? "L'Agent de Police Judiciaire" : "L'Officier de Police Judiciaire");

// Personne décrite par des cases « <p>_sexe, _nom, _prenom, _neLe, _neA » : accords, identité, naissance.
export function personneDe(c, p) {
  const fem = c[p + "_sexe"] === "F", g = (m, f) => (fem ? f : m);
  const nom = net(c[p + "_nom"]).toUpperCase(), prenom = net(c[p + "_prenom"]), neLe = net(c[p + "_neLe"]), neA = net(c[p + "_neA"]);
  const naiss = (neLe ? ` ${g("né", "née")} le ${neLe}` : "") + (neA ? " " + (/^(au|aux|en|à|a)\s/i.test(neA) ? neA : "à " + neA) : "");
  return { fem, g, nom, prenom, naiss, ident: `${nom || "NOM"} ${prenom || "Prénom"}`, identPN: `${prenom || "Prénom"} ${nom || "NOM"}` };
}

// Numéros : les neuf chiffres après l'indicatif, groupés, l'indicatif devant.
const DOM_CC = ["594", "590", "596", "262", "269", "508", "681", "687", "689"];
const DOM_PREFIX = { 694: "594", 594: "594", 690: "590", 691: "590", 590: "590", 696: "596", 697: "596", 596: "596", 692: "262", 693: "262", 262: "262", 639: "262", 269: "262" };
const paires = s => (s.match(/.{1,2}/g) || []).join(".");
export function fmtTel(brut) {
  const t = net(brut); if (!t) return "";
  let d = t.replace(/[^\d+]/g, ""), cc = "", nat = "";
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (d.startsWith("+")) {
    const n = d.slice(1);
    cc = DOM_CC.find(c => n.startsWith(c)) || (n.startsWith("33") ? "33" : "");
    if (!cc) return t;
    nat = n.slice(cc.length);
  } else if (/^0\d{9}$/.test(d)) { nat = d.slice(1); cc = DOM_PREFIX[nat.slice(0, 3)] || "33"; } else return t;
  return cc === "33" ? `+33.${nat[0]}.${paires(nat.slice(1))}` : `+${cc}.${nat.slice(0, 3)}.${paires(nat.slice(3))}`;
}
