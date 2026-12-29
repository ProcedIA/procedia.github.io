// Réquisitions de garde à vue : examen médical (placement ou prolongation) et communication du code d'un téléphone.
// Textes communs au poste et au téléphone. Module pur : les cases du formulaire arrivent par leur nom (« rg_nom »…).
// Aucun nom de lieu ici : l'établissement du médecin de permanence vient des réglages (s.R.gavUrg).
import { manquesCommuns } from "./environnement.js";
import { fileName } from "./odt.js";
import { net, artExamen, article, personneDe, refProcedure } from "./textes.js";
import { CADRES } from "./cadres.js";
import { coordonnees } from "./destinataire.js";
import { dateEcrite } from "../gav/message.js";
import { procedureDe } from "../gav/registre.js";

const MAIN = "Remise en main propre";
export const DUREES = [["24", "PGAV 24 (24 heures)"], ["48", "PGAV 48 (48 heures)"]];
export const REPONSES_CODE = [["communique", "Accepte et communique le code"], ["refuse", "Refuse de communiquer"]];

// ---------- Phrases à relire : elles se changent ici, et nulle part ailleurs ----------
// Point 2 de la mission du médecin.
export const APTITUDE = {
  placement: "Se prononcer sur l'aptitude au maintien en garde à vue de la personne examinée et à son placement en chambre de sûreté,",
  24: "Se prononcer sur l'aptitude au maintien en garde à vue de la personne examinée et à son placement en chambre de sûreté, dans le cadre de la prolongation de sa mesure pour une durée de 24 heures.",
  48: "Se prononcer sur l'aptitude au maintien en garde à vue de la personne examinée et à son placement en chambre de sûreté, dans le cadre de la prolongation de sa mesure pour une durée de 48 heures.",
};
const SUITE_MISSION = [
  "Signaler l'existence d'éventuelles lésions traumatiques visibles récentes,",
  "En cas de troubles mentaux patents, dire si la personne examinée relève d'une hospitalisation d'office,",
  "Indiquer les autres actes ou examens médicaux nécessaires à la détermination de l'aptitude de cette personne à son maintien en garde à vue,",
  "Procéder à toutes constatations utiles,",
  "Rédiger un certificat médical et le remettre à l'autorité requérante.",
];
// Code d'un téléphone. s : état rendu par etatGav.
const CONSIDERANT = [
  s => `- ${s.telephone} dont ${s.civ} ${s.ident} est ${s.g("détenteur", "détentrice")} a été utilisé pour préparer, faciliter ou commettre un crime ou un délit, ou contient des éléments permettant la manifestation de la vérité ;`,
  () => "- Ce téléphone est chiffré et la non-communication de son code de déverrouillage rend impossible l'exploitation des données qu'il contient ;",
  () => "- La documentation du fabricant indique que le code de déverrouillage entraîne le chiffrement des données.",
];
const IOS = "Pour les téléphones fonctionnant sous iOS, en configurant un code de verrouillage de l'appareil, l'utilisateur active automatiquement la protection des données. En plus de déverrouiller l'appareil, le code de verrouillage fournit l'entropie pour certaines clés de chiffrement. Sans ce dernier, il est impossible d'accéder aux données que ce téléphone contient.";
const OBJET = s => `Communiquer le code ou le schéma de déverrouillage ainsi que le code PIN du téléphone dont ${s.g("il", "elle")} est dépositaire.`;
const VISA = "Vu l'article 434-15-2 du Code pénal.";
const RAPPELS = [
  "- Selon l'article 434-15-2 du Code pénal, est puni de trois ans d'emprisonnement et de 270 000 € d'amende le fait, pour quiconque ayant connaissance de la convention secrète de déchiffrement d'un moyen de cryptologie susceptible d'avoir été utilisé pour préparer, faciliter ou commettre un crime ou un délit, de refuser de remettre ladite convention aux autorités judiciaires ou de la mettre en œuvre, sur les réquisitions de ces autorités.",
  "- Si le refus est opposé alors que la remise ou la mise en œuvre de la convention aurait permis d'éviter la commission d'un crime ou d'un délit ou d'en limiter les effets, la peine est portée à cinq ans d'emprisonnement et à 450 000 € d'amende.",
];

// ---------- Médecin requis : seul endroit qui le lit ----------
export const ROLE_MEDECIN = { k: "rg_med", titre: "Médecin requis", metiers: ["medecin"], exemple: "Docteur Prénom NOM, médecin urgentiste à …" };
// fiche : { court, requerons } d'une liste ou d'une saisie ; null : médecin de permanence, dont le nom reste à écrire à la main.
export function requisMedecin(fiche, R) {
  if (!fiche) return net(R.gavUrg?.requerons);
  const t = net(fiche.requerons || fiche.court), [nom, ...suite] = t.split(/\s*,\s*/);
  return /médecin|urgentiste/i.test(t) ? t : [nom, "médecin urgentiste", ...suite].filter(Boolean).join(", ");
}
// Attestation : l'établissement, puis le nom que la personne requise donnera.
function prestataire(s) {
  if (s.med) return s.med.presta || s.requis.replace(/\.$/, "");
  if (s.medVide) return "";
  const lieu = s.requis.replace(/^.*?médecin urgentiste\s*(au\s+|à la\s+|à\s+|aux\s+)?/i, "").replace(/\.$/, "");
  return lieu ? `${lieu[0].toUpperCase()}${lieu.slice(1)} - Docteur ` : "";
}

export const estIphone = c => /iphone|\bapple\b/i.test(`${net(c.rg_marque)} ${net(c.rg_modele)}`);
// commun : procédure, enquêteur, cadre. med : fiche du médecin, ou null (médecin de permanence). medVide : choix à compléter,
// le destinataire reste alors vide : il ne redevient jamais le médecin de permanence en silence.
export function etatGav(commun, c, med, R, { medVide = false } = {}) {
  const p = personneDe(c, "rg"), n = k => net(c["rg_" + k]);
  return { ...commun, ...p, civ: p.fem ? "Mme" : "M.", R, med, medVide, requis: medVide ? "" : requisMedecin(med, R), neLe: dateEcrite(n("neLe")), neA: n("neA"), adresse: n("adresse"),
    duree: c.rg_prol ? (c.rg_duree === "48" ? "48" : "24") : "", wMed: !!c.rg_wMed, wCode: !!c.rg_wCode, ios: estIphone(c),
    marque: n("marque"), modele: n("modele"), serie: n("serie"), imei: n("imei"), sim: n("sim"), tel: n("tel"), telephone: ["Le téléphone", n("marque"), n("modele")].filter(Boolean).join(" ") };
}
const fichier = (s, quoi) => fileName(["Requisition", quoi, s.nom, s.pv && "PV" + s.pv]);

export function pieceExamen(s) {
  const band = `${s.duree ? "Prolongation de la Garde à vue" : "Placement en GAV"} - ${s.nom || "NOM"}`;
  const [deux, ...reste] = [APTITUDE[s.duree || "placement"], ...SUITE_MISSION].map((t, i) => ({ b: "ligne", t: `${i + 2} - ${t}` }));
  return { id: "examen", genre: "requisition", court: "Examen médical", titre: "Examen médical", fichier: fichier(s, s.duree ? "Examen_medical_PGAV" + s.duree : "Examen_medical_GAV"), sousTitre: "EXAMEN MÉDICAL", band,
    requerons: s.requis, envoi: MAIN, retour: MAIN, refus: true, telco: false, art: article(artExamen(s.cadre)),
    corps: [{ b: "titre" }, { b: "ligne", t: `1 - Examiner ${s.g("le nommé", "la nommée")} :` }, { b: "fiche", l: [["Identité", s.nom || s.prenom ? s.ident : ""], ["Date de naissance", s.neLe], ["Lieu de naissance", s.neA]] }, deux, ...reste] };
}

// Remise d'informations par une personne : 60-1 en flagrance et ses équivalents dans les autres cadres.
const artCode = c => ({ P2: "77-1-1", P3: "77-1-1", F2: "60-1", F3: "60-1", CR: "99-3", CR2: "99-3" })[Object.keys(CADRES).find(k => CADRES[k] === c)] || c.art;
export function pieceCode(s) {
  const naiss = [s.neLe && `${s.g("né", "née")} le ${s.neLe}`, s.neA && (/^(au|aux|en|à|a)\s/i.test(s.neA) ? s.neA : "à " + s.neA)].filter(Boolean).join(" ");
  const appareil = [["Marque", s.marque], ["Modèle", s.modele], ["N° de série", s.serie], ["IMEI", s.imei], ["N° SIM", s.sim], ["N° de téléphone", s.tel]];
  return { id: "code", genre: "requisition", court: "Code de déverrouillage", titre: "Code de déverrouillage d'un téléphone", fichier: fichier(s, "Code_telephone"),
    band: "COMMUNICATION DU CODE DE DÉVERROUILLAGE ET DU CODE PIN D'UN TÉLÉPHONE PORTABLE",
    requerons: s.nom ? [`${s.civ} ${s.ident}`, naiss, s.adresse && (/^(sans|demeurant|domicili)/i.test(s.adresse) ? s.adresse : "demeurant " + s.adresse), `${s.g("détenteur", "détentrice")} du téléphone`].filter(Boolean).join(", ") + " :" : "",
    envoi: MAIN, retour: MAIN, refus: false, telco: false, art: article(artCode(s.cadre)),
    // Marque et modèle se voient toujours ; ce que l'on ne connaît pas (n° de série, SIM…) ne laisse pas de ligne vide.
    corps: [{ b: "fiche", l: appareil.filter(([, v], i) => v || i < 2) }, { b: "titre", n: "OBJET", t: OBJET(s) }],
    code: { visa: VISA, considerant: [...CONSIDERANT.map(f => f(s)), ...(s.ios ? [IOS] : [])], rappels: RAPPELS } };
}
export const piecesGav = s => [...(s.wMed ? [pieceExamen(s)] : []), ...(s.wCode ? [pieceCode(s)] : [])];

export function manquesGav(s) {
  const m = manquesCommuns(s), si = (manque, texte) => { if (manque) m.push(texte); };
  si(!s.wMed && !s.wCode, "au moins un document à produire");
  si(!s.nom, "nom de la personne gardée à vue"); si(!s.prenom, "prénom"); si(!s.neLe, "date de naissance"); si(!s.neA, "lieu de naissance");
  if (s.wCode) { si(!s.adresse, "adresse de la personne"); si(!s.marque, "marque du téléphone"); si(!s.modele, "modèle du téléphone"); }
  return m;
}

// Examen médical seul : le code d'un téléphone n'appelle aucune attestation de mission.
export function attestationGav(p, s) {
  if (p.id !== "examen") return null;
  const ref = refProcedure(s);
  return { categorie: "medecin", cle: [ref, "gav", s.nom, s.duree || "init", s.date].join("|"), ref,
    pre: { presta: prestataire(s), ...(s.med ? coordonnees(s.med) : { adresse: "", mail: "", tel: "" }), type: "gav", gavType: s.duree ? "prol" : "init", date: s.date, from: `Examen médical – ${p.band}`, ref } };
}

// ---------- Reprise d'une fiche de garde à vue ----------
export const libelleFiche = f => [[f.nom.trim().toUpperCase(), f.prenom.trim()].filter(Boolean).join(" ") || f.message?.personne || "Personne à préciser", f.debutJour && "début le " + f.debutJour.split("-").reverse().join("/")].filter(Boolean).join(" – ");
export const depuisFiche = f => ({ cases: { rg_nom: f.nom.trim(), rg_prenom: f.prenom.trim(), rg_neLe: dateEcrite(f.neLe), rg_neA: f.neA.trim(), rg_adresse: f.domicile.replace(/\s*\n\s*/g, ", ").trim() }, procedure: procedureDe(f.una) });
// « 06832 » de la fiche et « 6832 » des réglages désignent la même unité.
export const memeCode = (a, b) => !!a && !!b && String(a).replace(/\D/g, "").replace(/^0+/, "") === String(b).replace(/\D/g, "").replace(/^0+/, "");
