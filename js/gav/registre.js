// Registre de garde à vue : une fiche par personne. Déroulement, temps de repos, durée et texte du registre.
import { nouveauMessage, controlerMessage, dateEcrite } from "./message.js";
import { controlerSuivi } from "../synchro/suivi.js";
import { nouvellesHeures, controlerHeures } from "./heures.js";

// Ce que l'enquêteur inscrit ; tout le reste du temps est du repos.
export const TYPES = [["droits", "Notification des droits"], ["droits-prolongation", "Notification des droits (prolongation)"], ["droits-requalification", "Notification des droits (requalification)"],
  ["droits-distincts", "Notification des droits (faits distincts)"], ["anthropo", "Anthropométrie"], ["anthropo-adn", "Anthropométrie et ADN"], ["audition", "Audition"],
  ["perquisition-dom", "Perquisition domicile"], ["perquisition-vl", "Perquisition véhicule"], ["perquisition-tph", "Perquisition téléphone"], ["medical", "Examen médical"], ["libre", "Zone libre"]];
export const REPOS = "Temps de repos";
// Motifs de l'article 62-2 du code de procédure pénale, tels qu'ils figurent au registre du service.
export const MOTIFS = ["de permettre l'exécution des investigations impliquant la présence ou la participation de la personne",
  "de garantir la présentation de la personne devant le procureur de la République afin que ce magistrat puisse apprécier la suite à donner à l'enquête",
  "d'empêcher que la personne ne modifie les preuves ou indices matériels",
  "d'empêcher que la personne ne fasse pression sur les témoins ou les victimes ainsi que sur leur famille ou leurs proches",
  "d'empêcher que la personne ne se concerte avec d'autres personnes susceptibles d'être ses coauteurs ou complices",
  "de garantir la mise en oeuvre des mesures destinées à faire cesser le crime ou le délit"];
export const FOUILLES = ["Oui (fouille sûreté par palpation)", "Oui (fouille intégrale)", "Non"];

export const TEXTES = { numero: 100, una: 60, nom: 100, prenom: 100, neLe: 20, neA: 200, profession: 200, domicile: 400, cpp: 300, qualification: 6000, lieu: 200, debutJour: 10, debutHeure: 5, finJour: 10, finHeure: 5, fouille: 200, ici: 10, opj: 200, observations: 4000,
  // Fiche de surveillance
  particularites: 600, motif: 300, opjTel: 40, enqueteurs: 300, enqTel: 40, chambreJour: 10, chambreHeure: 5 };
const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, PHOTO_MAX = 600000;
const JOUR = /^\d{4}-\d\d-\d\d$/, HEURE = /^\d\d:\d\d$/, MOMENT = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
const id = () => crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);

// modele : la fiche précédente, dont on reprend ce qui change rarement (articles, lieu, OPJ, fouille).
export function nouvelleFiche(modele) {
  const f = { id: id(), cree: new Date().toISOString(), ...Object.fromEntries(Object.keys(TEXTES).map(k => [k, ""])), motifs: [], periodes: [], message: nouveauMessage(), heures: nouvellesHeures() };
  f.photo = null;
  if (modele) for (const k of ["cpp", "lieu", "opj", "fouille", "opjTel", "enqueteurs", "enqTel"]) f[k] = modele[k];
  return f;
}
const periode = p => (p && typeof p === "object" && TYPES.some(([k]) => k === p.type) && MOMENT.test(p.du) && MOMENT.test(p.au)
  ? { id: typeof p.id === "string" && p.id.length <= 60 ? p.id : id(), type: p.type, texte: p.type === "libre" ? String(p.texte || "").slice(0, 300) : "", du: p.du, au: p.au } : null);
// Fiche relue du coffre : seules les valeurs attendues sont gardées.
export function controlerFiche(v) {
  const f = nouvelleFiche(); if (!v || typeof v !== "object") return f;
  if (typeof v.id === "string" && v.id.length <= 60) f.id = v.id; if (typeof v.cree === "string") f.cree = v.cree.slice(0, 40);
  for (const [k, max] of Object.entries(TEXTES)) if (typeof v[k] === "string") f[k] = v[k].slice(0, max);
  for (const k of ["debutJour", "finJour", "chambreJour"]) if (!JOUR.test(f[k])) f[k] = ""; for (const k of ["debutHeure", "finHeure", "chambreHeure"]) if (!HEURE.test(f[k])) f[k] = "";
  if (!["", "Oui", "Non"].includes(f.ici)) f.ici = "";
  f.motifs = Array.isArray(v.motifs) ? [...new Set(v.motifs.filter(i => Number.isInteger(i) && i >= 0 && i < MOTIFS.length))].sort() : [];
  f.periodes = Array.isArray(v.periodes) ? v.periodes.slice(0, 300).map(periode).filter(Boolean) : [];
  f.message = controlerMessage(v.message); f.heures = controlerHeures(v.heures);
  f.photo = v.photo && typeof v.photo === "object" && typeof v.photo.donnees === "string" && v.photo.donnees.length <= PHOTO_MAX && PHOTO.test(v.photo.donnees) && v.photo.largeur > 0 && v.photo.hauteur > 0
    ? { donnees: v.photo.donnees, largeur: Math.round(v.photo.largeur), hauteur: Math.round(v.photo.hauteur) } : null;
  const suivi = controlerSuivi(v.suivi); if (suivi) f.suivi = suivi;   // marques de modification (synchronisation)
  return f;
}
// Gardes à vue saisies sur le téléphone, envoyées au poste (photo comprise).
export const MAX_ENVOI_GAV = 50;
export const envoiGav = l => ({ v: 1, id: crypto.randomUUID(), nature: "gav", cree: new Date().toISOString(), fiches: (Array.isArray(l) ? l : []).slice(0, MAX_ENVOI_GAV).map(controlerFiche) });
export const ajouterPeriode = (f, p) => { const x = periode(p); if (x) f.periodes.push(x); return x; };
export const nomComplet = f => [f.nom.trim().toUpperCase(), f.prenom.trim()].filter(Boolean).join(" ");

export const libelle = p => (p.type === "libre" ? p.texte.trim() || "Zone libre" : TYPES.find(([k]) => k === p.type)[1]);
const moment = (j, h) => (j && h ? `${j}T${h}` : "");
export const court = m => `${m.slice(8, 10)}/${m.slice(5, 7)}/${m.slice(0, 4)} à ${m.slice(11)}`;
const minutes = m => Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, +m.slice(8, 10), +m.slice(11, 13), +m.slice(14, 16)) / 6e4;
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"], MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
// « Le mercredi 09 décembre 2026 à 17 heures 20 minutes »
export function dateLongue(m) {
  if (!MOMENT.test(m || "")) return "";
  const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, +m.slice(8, 10)));
  return `Le ${JOURS[d.getUTCDay()]} ${m.slice(8, 10)} ${MOIS[d.getUTCMonth()]} ${m.slice(0, 4)} à ${m.slice(11, 13)} heures ${m.slice(14, 16)} minutes`;
}
export function dureeTexte(n) {
  const h = Math.floor(n / 60), m = n % 60;
  return [h && `${h} heure${h > 1 ? "s" : ""}`, (m || !h) && `${m} minute${m > 1 ? "s" : ""}`].filter(Boolean).join(" ");
}

// Lignes du registre, repos compris, et ce qui cloche. Les périodes sont rangées par heure de début.
export function deroulement(f) {
  const debut = moment(f.debutJour, f.debutHeure), fin = moment(f.finJour, f.finHeure), alertes = [];
  const ps = [...f.periodes].sort((a, b) => a.du.localeCompare(b.du) || a.au.localeCompare(b.au)), lignes = [];
  let curseur = debut;
  for (const p of ps) {
    const t = libelle(p);
    if (p.au <= p.du) alertes.push({ id: p.id, texte: `${t}, du ${court(p.du)} : la fin n'est pas après le début.` });
    if (debut && p.du < debut) alertes.push({ id: p.id, texte: `${t}, du ${court(p.du)} : avant le début de la garde à vue.` });
    if (fin && p.au > fin) alertes.push({ id: p.id, texte: `${t}, au ${court(p.au)} : après la fin de la garde à vue.` });
    if (lignes.length && p.du < curseur) alertes.push({ id: p.id, texte: `${t}, du ${court(p.du)} : chevauche la ligne précédente.` });
    if (curseur && p.du > curseur) { lignes.push({ du: curseur, au: p.du, texte: REPOS, repos: true }); if (minutes(p.du) - minutes(curseur) > 24 * 60) alertes.push({ id: p.id, texte: `Plus de 24 heures sans rien d'inscrit avant le ${court(p.du)} : vérifiez les dates.` }); }
    lignes.push({ du: p.du, au: p.au, texte: t, id: p.id });
    if (!curseur || p.au > curseur) curseur = p.au;
  }
  if (fin && curseur && fin > curseur) lignes.push({ du: curseur, au: fin, texte: REPOS, repos: true });
  if (debut && fin && fin <= debut) alertes.push({ texte: "La fin de la garde à vue n'est pas après son début." });
  return { lignes, alertes, duree: debut && fin && fin > debut ? minutes(fin) - minutes(debut) : null };
}
export const texteLigne = l => `Du ${court(l.du)} au ${court(l.au)} : ${l.texte}`;

// Le registre en blocs de paragraphes, dans l'ordre du modèle : [style, texte]. Commun à l'aperçu et au .odt.
export function blocsRegistre(f) {
  const d = deroulement(f), lignes = t => String(t || "").split("\n").map(x => x.trim()).filter(Boolean), naissance = [dateEcrite(f.neLe), f.neA.trim()].filter(Boolean).join(" à ");
  return {
    NUMERO: `Numéro annuel de garde : ${f.numero.trim()}`, UNA: `UNA : ${f.una.trim()}`, OPJ: f.opj.trim(),
    IDENTITE: [["P4", `Nom : ${f.nom.trim().toUpperCase()}`], ["P4", `Prénom : ${f.prenom.trim()}`], ["P4", ""], ["P2", `Date et lieu de naissance : ${naissance}`], ["P2", `Profession : ${f.profession.trim()}`], ["P2", `Domicile : ${f.domicile.trim()}`], ["P2", ""],
      ["P2", `Références au CPP, à la procédure d'enquête et qualification des faits : ${f.cpp.trim()}`], ...lignes(f.qualification).map(t => ["P2", t]), ["P2", ""],
      ["P2", "Motif de la garde à vue : "], ...f.motifs.map(i => ["P2", "- " + MOTIFS[i]]), ["P2", ""], ["P2", `Lieu de la garde à vue : ${f.lieu.trim()}`]],
    DEBUT: [["P5", dateLongue(moment(f.debutJour, f.debutHeure))], ["P6", `UNA : ${f.una.trim()}`]],
    DEROULEMENT: d.lignes.map(l => ["P2", texteLigne(l)]),
    FIN: [["P2", dateLongue(moment(f.finJour, f.finHeure))]],
    DUREE: [["P2", d.duree === null ? "" : dureeTexte(d.duree)], ["P2", `Fouille : ${f.fouille.trim()}`], ["P2", `Investigation corporelle interne : ${f.ici}`]],
    OBSERVATIONS: [["P2", "Observations et mentions diverses : "], ...lignes(f.observations).map(t => ["P9", t]), ["P10", ""], ["P10", ""], ["P10", ""]],
  };
}
export const BANDEAUX = [["IDENTITE", "Identité de la personne gardée à vue"], ["DEBUT", "Début de la garde à vue"], ["DEROULEMENT", "Déroulement de la garde à vue"], ["FIN", "Fin de la garde à vue"], ["DUREE", "Durée de la garde à vue"], ["OBSERVATIONS", ""]];

export function manquesRegistre(f) {
  return [["numero", "le n° annuel de garde"], ["una", "l'UNA"], ["nom", "le nom"], ["prenom", "le prénom"], ["neLe", "la date de naissance"], ["cpp", "les articles du CPP"], ["qualification", "la qualification des faits"], ["lieu", "le lieu"], ["debutJour", "le début"], ["finJour", "la fin"], ["fouille", "la fouille"], ["ici", "l'investigation corporelle interne"], ["opj", "l'OPJ"]]
    .filter(([k]) => !f[k].trim()).map(x => x[1]).concat(f.motifs.length ? [] : ["les motifs"]);
}
// Fiche de surveillance : valeurs des lignes, vides si rien n'est connu (le blanc du modèle reste alors à remplir à la main).
const jourHeure = (j, h) => (j ? `${j.split("-").reverse().join("/")}${h ? `, ${h.slice(0, 2)} h ${h.slice(3)}` : ""}` : "");
// Âge en années révolues au début de la garde à vue (ou aujourd'hui).
export function age(neLe, au) {
  const m = dateEcrite(neLe).match(/^(\d\d)\/(\d\d)\/(\d{4})$/), d = au ? new Date(au + "T12:00") : new Date(); if (!m || isNaN(d)) return "";
  let a = d.getFullYear() - +m[3]; if (d.getMonth() + 1 < +m[2] || (d.getMonth() + 1 === +m[2] && d.getDate() < +m[1])) a--;
  return a >= 0 && a < 130 ? `${a} an${a > 1 ? "s" : ""}` : "";
}
export function valeursSurveillance(f) {
  const lignes = String(f.qualification || "").split("\n").map(x => x.trim()).filter(Boolean);
  return { NOM: f.nom.trim().toUpperCase(), PRENOM: f.prenom.trim(), AGE: age(f.neLe, f.debutJour), OBSERVATIONS: f.particularites.trim(), REGISTRE: f.numero.trim(), PROCEDURE: f.una.trim(),
    MOTIF: f.motif.trim() || lignes.map(l => l.replace(/^.*?:\s*/, "")).join(" ; "), PLACEMENT: jourHeure(f.debutJour, f.debutHeure), OPJ: f.opj.trim(), OPJ_TEL: f.opjTel.trim(),
    ENQUETEURS: f.enqueteurs.trim(), ENQ_TEL: f.enqTel.trim(), CHAMBRE: jourHeure(f.chambreJour, f.chambreHeure), FIN: jourHeure(f.finJour, f.finHeure) };
}
export const nomFichierSurveillance = f => nomFichier(f).replace(/^Registre_GAV_/, "Fiche_surveillance_GAV_");

// UNA « 06832 / 05691 / 2026 » : la procédure où ranger le document, ou null.
export function procedureDe(una) {
  const m = String(una || "").match(/(\d{4,6})\D+(\d{1,6})\D+(\d{4})/);
  return m ? { code: m[1], pv: String(+m[2]), annee: m[3] } : null;
}
export const nomFichier = f => `Registre_GAV_${(nomComplet(f) || "sans_nom").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "_").slice(0, 60)}.odt`;

// Une fiche commencée d'un côté nourrit l'autre : un champ vide prend la valeur connue, rien n'est écrasé.
export function accorder(f) {
  const m = f.message, nom = nomComplet(f);
  if (!m.personne && nom) m.personne = nom;
  if (!m.neLe && f.neLe) m.neLe = dateEcrite(f.neLe);
  if (!m.jour && f.debutJour) { m.jour = f.debutJour; m.heure = m.heure || f.debutHeure; }
  if (!m.reference && f.una) m.reference = f.una.trim();
  if (!f.nom && !f.prenom && m.personne) { const mots = m.personne.trim().split(/\s+/), i = mots.findIndex(w => w !== w.toUpperCase() || !/\p{L}/u.test(w)); const k = i < 0 ? mots.length : i || 1; f.nom = mots.slice(0, k).join(" "); f.prenom = mots.slice(k).join(" "); }
  if (!f.neLe && m.neLe) f.neLe = m.neLe;
  if (!f.debutJour && m.jour) { f.debutJour = m.jour; f.debutHeure = f.debutHeure || m.heure; }
  if (!f.una && m.reference) f.una = m.reference;
  return f;
}
