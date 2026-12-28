// Réquisition à interprète et prestation de serment. Commun au poste et au téléphone. Module pur.
import { manquesCommuns } from "./environnement.js";
import { dateCourte, fileName } from "./odt.js";
import { lignes, net, enListe, dateClose, artExamen, article, refProcedure } from "./textes.js";
import { enCorps } from "./pieces.js";
import { STATUTS } from "./categories-att.js";
import { fichesRequises } from "./destinataire.js";

export const MISSIONS = {
  aud: "Assistance lors d'audition(s) nommées", audpp: "Audition avec explications sur le dossier et pièces de procédure", gav: "Garde à vue (traduction, relecture des auditions)",
  proc: "Auditions de la présente procédure (sans nom)", ecrit: "Traduction écrite d'un document", libre: "Mission libre",
};
export const nomInterprete = it => [it.civ, it.prenom, it.nom].filter(Boolean).join(" ").trim();
export const languesDe = it => String(it?.langues || "").split(/[,;/]+/).map(x => x.trim()).filter(Boolean);

// it : fiche { civ, prenom, nom, langues, adresse, tel, mail, statut, genre } ou null. R : réglages (en-tête du serment). L : LOCAUX.
export const etatTr = (commun, c, it, R, L) => ({ ...commun, R, L, it: it || null, langue: net(c.tr_langue), mission: c.tr_mission, expert: !!c.tr_expert, personnes: lignes(c.tr_pers), gavLieu: net(c.tr_gavLieu), du: c.tr_du || "", au: c.tr_au || "",
  doc: net(c.tr_doc), libre: net(c.tr_libre), lieuRedac: net(c.tr_lieuRedac), serDate: c.tr_serDate || commun.date, h1: c.tr_h1 || "", h2: c.tr_h2 || "", wantReq: !!c.tr_wReq, wantSer: !!c.tr_wSer });

function mission(s) {
  const langue = s.langue || "…", un = (a, b) => (s.personnes.length > 1 ? b : a), noms = enListe(s.personnes) || "…";
  const pre = s.expert ? `En l'absence d'interprète expert inscrit près la cour d'appel de ${s.L.courAppel}, bien vouloir` : "Bien vouloir";
  const out = {
    audpp: () => [`${pre} traduire fidèlement, en langue ${langue}, nos propos, nos questions et les réponses apportées par ${noms} pendant nos explications sur le dossier, ${un("son audition", "leurs auditions")} et les différentes pièces de procédure que nous ${un("lui", "leur")} présenterons.`],
    aud: () => [`${pre} nous assister durant ${un("l'audition de", "les auditions de")} ${noms} et traduire fidèlement nos questions posées et les réponses formulées par ${un("l'intéressé(e)", "les intéressé(e)s")}, en langue ${langue} ${un("qu'il/elle déclare", "qu'ils/elles déclarent")} parler et comprendre parfaitement.`],
    gav: () => [`${pre} ${s.gavLieu ? `nous accompagner ${s.gavLieu} afin de ` : ""}nous assister dans le temps de la garde à vue de ${noms} et traduire fidèlement ses déclarations à nos questions, lui faire la relecture de ses auditions et traduire toutes ses observations, en langue ${langue}.`],
    proc: () => [`${pre} traduire fidèlement, en langue ${langue}, nos propos, nos questions et les réponses lors des auditions de la présente procédure.`],
    ecrit: () => [`${pre} traduire fidèlement ${s.doc || "le texte fourni"} en langue ${langue}, et nous remettre une copie numérique de cette traduction.`],
    libre: () => (s.libre ? s.libre.split("\n") : ["…"]),
  }[s.mission]();
  if (s.du) out.push(`Mission prévue ${s.au && s.au !== s.du ? `du ${dateClose(s.du)} au ${dateClose(s.au)} au plus tard` : `le ${dateClose(s.du)}`}.`);
  return out;
}
const fichier = (s, quoi) => fileName([quoi, s.it ? s.it.nom : "", s.pv && "PV" + s.pv]);
export function pieceInterprete(s) {
  const it = s.it, main = "Remise en main propre", band = "Interprète – " + (it ? nomInterprete(it) : "…");
  return { id: "req", genre: "requisition", court: "Réquisition à interprète", titre: band, fichier: fichier(s, "Requisition_interprete"), band, requerons: it ? `${nomInterprete(it)}, interprète en langue ${s.langue || it.langues || "…"}${it.adresse ? ", à " + it.adresse : ""}` : "",
    envoi: main, retour: main, refus: true, telco: false, lieu: s.lieuRedac, art: article(artExamen(s.cadre)), corps: enCorps(mission(s)) };
}
export const genreInterprete = it => it?.genre ?? ({ "M.": "M", Mme: "F" }[it?.civ] || "");
export function pieceSerment(s) {
  const it = s.it || {}, genre = genreInterprete(it), g = (m, f, inconnu) => (genre === "M" ? m : genre === "F" ? f : inconnu);
  const nom = s.it ? [it.prenom, it.nom].filter(Boolean).join(" ").replace(/^(m\.|mr\.?|monsieur|mme\.?|madame|mlle\.?|mademoiselle)\s+/i, "") : "…";
  return { id: "ser", genre: "serment", court: "Prestation de serment", titre: "Prestation de serment", fichier: fichier(s, "Prestation_de_serment"),
    entete: [s.R.redacteur, s.R.coordAdresse, s.R.coordTel ? "Tph : " + s.R.coordTel : ""].filter(Boolean),
    lieuDate: `${(s.R.faitA || s.lieu).toUpperCase()}, le ${dateClose(s.serDate)}`, ref: `N° ${s.code}/${s.pv || "…"}/${s.annee}`,
    paras: [`Vu l'article ${artExamen(s.cadre)} du Code de Procédure Pénale,`,
      `Vu la réquisition en date du ${dateCourte(s.date)}, de l'${s.enq.replace(/^l'/i, "")}, ${s.qualite.startsWith("Agent") ? "agent de police judiciaire" : "officier de police judiciaire"}, en résidence à ${s.lieu},`,
      `et, après avoir pris connaissance de la mission fixée, nous estimant ${g("compétent", "compétente", "compétent(e)")} pour procéder aux actes requis, nous ${g("soussigné monsieur", "soussignée madame", "soussigné(e)")} ${nom} acceptons ladite mission, prêtons serment d'apporter notre concours à la justice en notre honneur et conscience.`,
      `A ${s.lieu}, le ${dateCourte(s.serDate)}`] };
}
export const piecesTr = s => [...(s.wantReq ? [pieceInterprete(s)] : []), ...(s.wantSer ? [pieceSerment(s)] : [])];

export function manquesTr(s) {
  const m = manquesCommuns(s), k = s.mission;
  if (!s.it) m.push("interprète");
  else if (s.wantSer && !(s.it.genre ?? s.it.civ)) m.push("civilité de l'interprète (fiche dans Attestations de mission › Interprète)");
  if (!s.langue) m.push("langue");
  if (["aud", "audpp", "gav"].includes(k) && !s.personnes.length) m.push(k === "gav" ? "personne gardée à vue" : "personne(s) entendue(s)");
  if (k === "libre" && !s.libre) m.push("texte de la mission");
  return m;
}
export function attestationTr(s) {
  const it = s.it || {}, ecrit = s.mission === "ecrit", ref = refProcedure(s);
  return { categorie: ecrit ? "traducteur" : "interprete", cle: [ref, "tr", s.it ? nomInterprete(it) : "", s.du || s.date, s.h1].join("|"), ref,
    pre: { presta: s.it ? `${nomInterprete(it)}, interprète en langue ${s.langue || it.langues || "…"}` : "", adresse: it.adresse || "", mail: it.mail || "", tel: it.tel || "", statut: it.statut || "", type: ecrit ? "trad" : "interp",
      date: s.du || s.date, heure: s.h1, fin: s.h2, from: "Réquisition à interprète", ref } };
}

// ---------- Fiches d'interprète ----------
// « M » ou « F », d'après la civilité de la fiche, sinon celle écrite devant le nom ; « » si rien ne le dit.
const RE_CIVILITE = /^(?:(m\.|mr\.?|monsieur)|mme\.?|madame|mlle\.?|mademoiselle)\s+/i;
const genreDe = i => { const m = /^(M\.|Mme)$/.test(i.civilite || "") ? [0, i.civilite === "M."] : String(i.nom).trim().match(RE_CIVILITE); return m ? (m[1] ? "M" : "F") : ""; };

export function interpretesPourRequisitions(donnees = {}) {
  return (donnees.espaces || [])
    .map(e => e.identite || {})
    .filter(i => String(i.nom || "").trim())
    .map(i => ({
      civ: "", prenom: "", nom: String(i.nom).trim(), langues: i.langues || "",
      adresse: [i.adresse1, i.adresse2].filter(Boolean).join(", "), tel: i.telephone || "", mail: i.courriel || "",
      statut: STATUTS[i.statut] || "", genre: genreDe(i),
    }));
}
// Interprètes et traducteurs enregistrés comme prestataires, quand ils n'ont pas déjà leur espace (connus).
export function interpretesPrestataires(R, connus = []) {
  const cle = n => String(n).replace(RE_CIVILITE, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(), pris = new Set(connus.map(i => cle(nomInterprete(i)))), l = [];
  for (const f of fichesRequises(R, ["interprete", "traducteur"]).siens) {
    const [, nom, langues = ""] = f.nom.match(/^(.*?)(?:,\s*(?:interprète|traduct(?:eur|rice))(?:\s+en\s+langues?)?\s*(.*))?$/i);
    if (!nom || pris.has(cle(nom))) continue;
    pris.add(cle(nom)); l.push({ civ: "", prenom: "", nom, langues, adresse: f.adresse, tel: f.tel, mail: f.mail, statut: f.statut, genre: genreDe({ nom }) });
  }
  return l;
}
// Interprète saisi à la main, sans fiche : sa civilité se lit devant son nom.
export function interpreteLibre(texte, adresse = "", mail = "", tel = "") {
  const nom = net(texte), m = nom.match(/^(m\.|mr\.?|monsieur|mme|madame|mlle|mademoiselle)\s+/i);
  return nom ? { civ: !m ? "" : /^(m\.|mr|monsieur)/i.test(m[1]) ? "M." : "Mme", prenom: "", nom: m ? nom.slice(m[0].length) : nom, langues: "", adresse, tel, mail, statut: "", libre: true } : null;
}
