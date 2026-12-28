// Garde à vue : ce dont une fiche est faite, pour la fusion sans perte entre plusieurs appareils (../synchro/fusion.js).
import * as message from "./message.js";
import { RE_ELEMENT } from "../synchro/suivi.js";
import { creerFusion } from "../synchro/fusion.js";
import { AVIS, OBS_MAX, dire } from "./heures.js";
import { TEXTES, MOTIFS, controlerFiche, libelle, court } from "./registre.js";

const a = (o, k) => Object.hasOwn(o, k);
const TITRES = { numero: "Numéro annuel de garde", una: "UNA", nom: "Nom", prenom: "Prénom", neLe: "Date de naissance", neA: "Lieu de naissance", profession: "Profession", domicile: "Domicile", cpp: "Articles du CPP",
  qualification: "Qualification des faits", lieu: "Lieu de la garde à vue", fouille: "Fouille", ici: "Investigation corporelle interne", opj: "OPJ", observations: "Observations et mentions diverses", particularites: "Observations particulières",
  motif: "Motif du placement", opjTel: "Téléphone de l'OPJ", enqueteurs: "Enquêteurs", enqTel: "Téléphone des enquêteurs" };
const TITRES_MESSAGE = { personne: "Message : personne", neLe: "Message : date de naissance", faits: "Message : faits", dateFaits: "Message : date des faits", reference: "Message : référence", cadre: "Message : cadre d'enquête" };
const jourHeure = ([j, h]) => [j && j.split("-").reverse().join("/"), h].filter(Boolean).join(" à ");
const groupe = (cles, titre) => ({ cles, titre, lisible: jourHeure });
const GROUPES = { "c:debut": groupe(["debutJour", "debutHeure"], "Début de la garde à vue"), "c:fin": groupe(["finJour", "finHeure"], "Fin de la garde à vue"), "c:chambre": groupe(["chambreJour", "chambreHeure"], "Entrée en chambre de sûreté"),
  "m:placement": { ...groupe(["jour", "heure"], "Message : date et heure du placement"), message: true } };
// Heures clés : ce qui est dit ici, jamais ce qui se déduit du registre ou du message.
const ETATS = { fait: "Fait", sans: "Sans objet", afaire: "À faire" };
const HEURES = [["h:duree", { cles: ["duree"], ou: f => f.heures, titre: "Heures clés : durée de la mesure", lisible: ([v]) => v && v + " h" }],
  ["h:prolongations", { cles: ["prolongations"], ou: f => f.heures, titre: "Heures clés : prolongations", lisible: ([v]) => v.split(",").filter(Boolean).map(x => `+ ${x} h`).join(", ") }],
  ...AVIS.flatMap(([k, t]) => [["h:" + k, { cles: ["etat", "jour", "heure"], ou: f => f.heures.avis[k], titre: `Heures clés : ${t}`, lisible: ([e, j, h]) => [ETATS[e], j && "le " + dire(h ? `${j}T${h}` : j)].filter(Boolean).join(" ") }],
    [`h:${k}-obs`, { cles: ["obs"], ou: f => f.heures.avis[k], titre: `Heures clés : ${t}, observation`, lisible: ([v]) => v }]])];
const LONGS = { ...Object.fromEntries(AVIS.map(([k]) => [`h:${k}-obs`, OBS_MAX])), "c:qualification": TEXTES.qualification, "c:observations": TEXTES.observations, "c:particularites": TEXTES.particularites, "m:faits": message.TEXTES.faits };
const groupees = m => new Set(Object.values(GROUPES).filter(g => !!g.message === m).flatMap(g => g.cles));
const cadre = v => message.CADRES.find(([k]) => k === v)?.[1] || v, ouiNon = v => (v ? v[0].toUpperCase() + v.slice(1) : "");
// Champs simples : tous ceux de la fiche et du message ; un champ ajouté plus tard est suivi sans rien écrire ici.
// Voir cependant « version » dans creerFusion : un appareil non à jour ne le connaît pas.
const CHAMPS = new Map([
  ...Object.keys(TEXTES).filter(k => !groupees(false).has(k)).map(k => ["c:" + k, { cles: [k], titre: TITRES[k] || k, lisible: ([v]) => v }]),
  ...[...Object.keys(message.TEXTES).filter(k => !groupees(true).has(k)), "cadre", ...message.DROITS.map(([k]) => k)]
    .map(k => ["m:" + k, { cles: [k], message: true, titre: TITRES_MESSAGE[k] || "Message : " + (message.DROITS.find(x => x[0] === k)?.[1] || k), lisible: ([v]) => (k === "cadre" ? cadre(v) : message.DROITS.some(x => x[0] === k) ? ouiNon(v) : v) }]),
  ...Object.entries(GROUPES), ...HEURES,
]);
const contenant = (f, c) => (c.ou ? c.ou(f) : c.message ? f.message : f);
const texteLigne = p => JSON.stringify([p.type, p.texte, p.du, p.au]);

// { [élément]: valeur } ; un vide n'y figure pas.
function valeurs(f) {
  const v = new Map();
  for (const [k, c] of CHAMPS) { const o = contenant(f, c), l = c.cles.map(x => o[x] || ""); if (l.some(Boolean)) v.set(k, l.length > 1 ? JSON.stringify(l) : l[0]); }
  for (const i of f.motifs) v.set("o:" + i, "1");
  for (const p of f.periodes) if (RE_ELEMENT.test("p:" + p.id)) v.set("p:" + p.id, texteLigne(p));
  if (f.photo) v.set("c:photo", f.photo.donnees);
  return v;
}
// Recopie un élément d'une fiche dans une autre (absent : il est retiré).
function recopier(vers, de, k) {
  const c = CHAMPS.get(k), nom = k.slice(2);
  if (c) for (const x of c.cles) contenant(vers, c)[x] = contenant(de, c)[x];
  else if (k === "c:photo") vers.photo = de.photo ? { ...de.photo } : null;
  else if (k[0] === "o") vers.motifs = [...vers.motifs.filter(i => i !== +nom), ...(de.motifs.includes(+nom) ? [+nom] : [])].sort();
  else if (k[0] === "p") {
    const p = de.periodes.find(x => x.id === nom), i = vers.periodes.findIndex(x => x.id === nom);
    if (!p) vers.periodes = vers.periodes.filter(x => x.id !== nom); else if (i < 0) vers.periodes.push({ ...p }); else vers.periodes[i] = { ...p };
  }
}

function montrer(f, k) {
  const c = CHAMPS.get(k);
  if (c) return { texte: c.lisible(c.cles.map(x => contenant(f, c)[x] || "")) };
  if (k === "c:photo") return f.photo ? { photo: f.photo.donnees } : { texte: "" };
  if (k[0] === "o") return { texte: f.motifs.includes(+k.slice(2)) ? "Coché" : "Non coché" };
  const p = f.periodes.find(x => x.id === k.slice(2));
  return p ? { texte: `${libelle(p)}, du ${court(p.du)} au ${court(p.au)}` } : { texte: "", supprimee: true };
}
const titreElement = k => CHAMPS.get(k)?.titre || (k === "c:photo" ? "Photo" : k[0] === "o" ? "Motif : " + (MOTIFS[+k.slice(2)] || "") : "Ligne du déroulement");
// La même ligne saisie des deux côtés, sous deux numéros : une seule reste, la même partout.
function finir(f, ici, venue, retirer) {
  const vi = valeurs(ici), vv = valeurs(venue);
  for (const p of ici.periodes) for (const q of venue.periodes) {
    if (p.id === q.id || texteLigne(p) !== texteLigne(q) || vv.has("p:" + p.id) || vi.has("p:" + q.id)) continue;
    const enTrop = p.id < q.id ? q.id : p.id;
    if (!f.periodes.some(x => x.id === p.id) || !f.periodes.some(x => x.id === q.id)) continue;
    f.periodes = f.periodes.filter(x => x.id !== enTrop); retirer("p:" + enTrop, texteLigne(p));
  }
}
const nomDe = f => [f.nom.trim().toUpperCase(), f.prenom.trim()].filter(Boolean).join(" ") || f.message.personne.trim() || "Personne à préciser";

// version 2 : heures clés (2026-12-28). Un appareil en 3.11.0 les viderait : il refuse nos fichiers et demande sa mise à jour.
export const fusion = creerFusion({
  version: 2, lues: [1, 2],
  nature: "gav", liste: "fiches", mots: { un: "garde à vue", des: "gardes à vue" }, max: 200, parFichier: 50,
  controler: controlerFiche, lisible: (brut, f) => !Array.isArray(brut.periodes) || brut.periodes.length === f.periodes.length,
  valeurs, recopier, montrer, titre: titreElement, longs: LONGS, poser: (f, k, t) => { const c = CHAMPS.get(k); contenant(f, c)[c.cles[0]] = t; }, nomDe, finir,
});
export const { empreinteFiche, lireMessage } = fusion;
