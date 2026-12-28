// Une pièce : tout le texte d'un document, en données simples. Le poste et le téléphone la composent de la même façon,
// et le téléphone la renvoie telle quelle au poste, qui refait le .odt.
//   commun       { id, genre, court, titre, fichier }
//   requisition  { band, requerons, envoi, retour, art, lieu, refus, telco, corps, sousTitre?, code? }
//                code (demande du code d'un téléphone, gav.js) : { visa, considerant: [textes], rappels: [textes] }
//   serment      { entete: [lignes], lieuDate, ref, paras: [textes] }
//   saisie       { band, jour, heure, lieu, intro, scelles, fin : [textes] }
// corps : blocs { b: "titre", t, n? } (n : « OBJET » au lieu de « MISSION »), { b: "fiche", l: [[intitulé, valeur]…] }, { b: "ligne", t }, { b: "boite", p: [[[texte, style]…]…] }, { b: "ip", l: [[ip, date, port]…] }.
import { xe, vo, sp, P, cell, COV, numeroTable, odtRequisition, cartoucheODT, signatureRequise, signatureOpj, dateLongue, heureLongue } from "./odt.js";
import { signataire } from "./textes.js";

export const GENRES = ["requisition", "serment", "saisie"];
export const enCorps = (textes, titre) => [{ b: "titre", ...(titre == null ? {} : { t: titre }) }, ...textes.map(t => ({ b: "ligne", t }))];

// Styles d'un passage : g gras, i italique, m à compléter (jaune), e décalé de trois espaces.
export const STYLES = ["", "g", "i", "m", "gm", "e"];
const passage = ([t, s = ""]) => {
  const x = s.includes("m") ? vo("", t) : xe(t);
  return s.includes("g") ? sp("Tb", x) : s === "i" ? sp("Ti", x) : s === "e" ? '<text:s text:c="3"/>' + x : x;
};
const BLOCS = {
  titre: b => P("Pind", sp("Tb", (b.n || "MISSION") + " :") + (b.t == null ? "" : " " + xe(b.t))),
  ligne: b => P("Pind", xe(b.t)),
  fiche: b => b.l.map(([t, v]) => P("Pid", sp("Tbu", xe(t)) + " : " + vo(v, t.toLowerCase()))).join(""),
  boite: (b, n) => `<table:table table:name="Mission_${n}" table:style-name="TBox"><table:table-column table:style-name="TBox.A"/><table:table-row><table:table-cell table:style-name="CB" office:value-type="string">${b.p.map(p => P("Pbox", p.map(passage).join(""))).join("")}</table:table-cell></table:table-row></table:table>`,
  ip: (b, n) => `<table:table table:name="IP_${n}" table:style-name="TBox"><table:table-column table:style-name="TIP.A"/><table:table-column table:style-name="TIP.B"/><table:table-column table:style-name="TIP.C"/>
          <table:table-row>${["IP", "DATE CIBLE", "PORT"].map(t => cell("CHd", "Pipb", t)).join("")}</table:table-row>
          ${b.l.map(l => `<table:table-row>${l.map(t => cell("CB", "Pip", xe(t))).join("")}</table:table-row>`).join("")}</table:table>`,
};
export const corpsOdt = (corps, n) => corps.map(b => BLOCS[b.b](b, n)).join("");
// Options attendues par le gabarit commun (odtRequisition).
export const optionsOdt = p => ({ ...p, band: xe(p.band), mission: n => corpsOdt(p.corps, n) });

// Signature tracée, sous la mention de qui signe.
const signature = (dessin, style) => (dessin ? P(style, dessin) : "");

export const sermentOdt = (s, p) => first => {
  const n = numeroTable();
  return `<table:table table:name="Serment_${n}" table:style-name="${first ? "TSer" : "TSerBreak"}"><table:table-column table:style-name="TSig.A" table:number-columns-repeated="2"/>
  <table:table-row>${cell("CN", "PserL", p.entete.map(xe).join("<text:line-break/>"))}${cell("CN", "PserR", xe(p.lieuDate) + "<text:line-break/>" + xe(p.ref))}</table:table-row></table:table>
${P("PserGap")}${P("PserT", "PRESTATION DE SERMENT")}${P("PserT", "DE PERSONNE QUALIFIÉE")}${P("PserGap")}
${p.paras.map(t => P("PindJ", xe(t))).join(P("Pgap"))}
${P("Pgap")}${P("Psig2", "La personne prêtant serment")}${signature(signatureRequise(s, n), "Pc")}`;
};

export const saisieOdt = (s, p) => first => {
  const c = s.cadre, n = numeroTable();
  const gauche = [sp("Tb", "GENDARMERIE NATIONALE"), xe(s.compagnie), xe(s.redacteur)].concat(s.unite ? ["Au profit de la", xe(s.unite)] : []).join("<text:line-break/>");
  return `
<table:table table:name="Entete_${n}" table:style-name="${first ? "THd" : "THdBreak"}">
  ${"ABCDEFG".split("").map(k => `<table:table-column table:style-name="THd.${k}"/>`).join("")}
  <table:table-row>${cell("CB", "Pc", gauche, ' table:number-columns-spanned="4"')}${COV}${COV}${COV}${cell("CN", "Pct", `${c.entete}<text:line-break/><text:line-break/>PROCÈS-VERBAL DE SAISIE`, ' table:number-columns-spanned="3"')}${COV}${COV}</table:table-row>
  <table:table-row>${cell("CB", "Pcl", "Code unité")}${cell("CB", "Pcl", "Nmr P.V.")}${cell("CB", "Pcl", "Année")}${cell("CB", "Pcl", "Nmr dossier justice")}${cell("CN", "Pc", "", ' table:number-rows-spanned="2"')}${cell("CB", "Pcl", "Nmr pièce")}${cell("CB", "Pcl", "N° feuillet")}</table:table-row>
  <table:table-row>${cell("CB", "Pcv", xe(s.code))}${cell("CB", "Pcv", vo(s.pv, "N° PV"))}${cell("CB", "Pcv", xe(s.annee))}${cell("CB", "Pcv", xe(s.dossier))}${COV}${cell("CB", "Pcv", "")}${cell("CB", "Pcv", "1")}</table:table-row>
</table:table>
<table:table table:name="Titre_${n}" table:style-name="TBand"><table:table-column table:style-name="TBand.A"/><table:table-row>${cell("CBand", "Pcb", xe(p.band))}</table:table-row></table:table>
${P("Pn", "Le " + vo(dateLongue(p.jour), "date") + xe(heureLongue(p.heure)) + ".")}
${P("Pn", `Nous soussigné ${sp("Tbi", xe(s.enq) + ", " + xe(s.qualite))} en résidence à la ${xe(s.residence)}`)}
${P("Pn", `Vu les articles 16 à 19 et ${c.gen} du Code de Procédure Pénale.`)}
${P("Pn", `Nous trouvant ${xe(p.lieu || "…")}, rapportons les opérations suivantes${c.cr ? ", que nous avons effectuées en exécution de la commission rogatoire jointe." : " :"}`)}
${c.cr ? P("Pgap") + cartoucheODT(s, n) : ""}
${P("Pgap")}
${p.intro.map(t => P("PindJ", xe(t))).join("")}
${p.scelles.map(t => P("Pid", xe(t))).join("") || P("Pind", vo("", "liste des prélèvements et scellés"))}
${p.fin.map(t => P("PindJ", xe(t))).join("")}
${P("Psigr", xe(signataire(s)))}${signature(signatureOpj(s, n), "PserR")}`;
};

// s : état commun (cadre, procédure, enquêteur, images éventuelles). reglages : { chorus, coordAdresse, coordTel, coordMail }.
export const composerPiece = (s, p, reglages = {}) => (p.genre === "serment" ? sermentOdt(s, p) : p.genre === "saisie" ? saisieOdt(s, p) : odtRequisition(s, optionsOdt(p), reglages));
