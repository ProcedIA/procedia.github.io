// Ordinateurs reliés et pack de réglages, gardés dans le coffre du téléphone.
// Tous les ordinateurs reliés ont les mêmes droits : chacun peut envoyer son pack. Le principal (clé « lien ») est celui
// dont le pack est en place ; un pack venu d'un autre le fait passer principal. Les autres sont dans « autres-liens ».
import { lire, ecrire, effacer } from "/js/stockage.js";
import { appliquer, purger } from "./carnet.js";
import { lireQr, codeConfirmation, ouvrirPack, nomOrdinateur } from "/js/terrain/liaison.js";

export const lien = () => lire("lien");
// Tous les ordinateurs reliés, le principal d'abord.
export async function liens() {
  const p = await lien();
  return p ? [p, ...((await lire("autres-liens")) || []).filter(l => l.id !== p.id)] : [];
}
const garderAutres = l => ecrire("autres-liens", l);
export const nomDe = l => l?.nom || "Mon poste";
// Pack en place, complété par les ajouts faits sur ce téléphone.
export const pack = async () => { const p = await lire("pack"); return p ? appliquer(p) : p; };
// Ce qu'un ordinateur sait recevoir (« accepte ») : son QR code le dit, puis chacun de ses packs et de ses fichiers de
// synchronisation, principal ou non. vu : date du dernier qui l'a dit ; absent, on n'en sait que ce que disait le QR code.
// Un ordinateur trop ancien ignorerait les ajouts ou les notes sans le dire : ils ne partent que s'il annonce les attendre,
// quoi : « ajouts » ou « notes » ; l : le principal sans précision.
export async function accepte(quoi, l = null) {
  const { dit } = await capacites(l || (await lien()));
  return Array.isArray(dit) && dit.includes(quoi);
}
async function capacites(l) {
  if (l?.vu) return { dit: l.accepte, vu: l.vu };
  // Relié avant que ce soit noté avec l'ordinateur : le pack en place, s'il vient de lui.
  const p = await lire("pack");
  return p && (await lien())?.id === l?.id && (!p.de || p.de === l.id) ? { dit: p.accepte, vu: p.creeLe } : { dit: l?.accepte, vu: null };
}
export async function noterCapacites(id, dit, quand) {
  if (!Array.isArray(dit)) return;
  const [p, ...autres] = await liens(), noter = l => (l.id === id && (!l.vu || l.vu <= quand) ? { ...l, accepte: dit, vu: quand } : l);
  if (p?.id === id) await ecrire("lien", noter(p)); else if (autres.some(l => l.id === id)) await garderAutres(autres.map(noter));
}
// Pourquoi rien ne part vers cet ordinateur, et quoi faire. quoi : « les notes » ; l : le principal sans précision.
export async function pourquoiPas(quoi, l = null) {
  const o = l || (await lien()), { vu } = await capacites(o), plusieurs = (await liens()).length > 1, nom = plusieurs ? `« ${nomDe(o)} »` : "votre poste", la = plusieurs ? "sur " + nom : "sur le poste";
  return `${nom[0].toUpperCase() + nom.slice(1)} ne sait pas encore recevoir ${quoi}, d'après ` + (vu ? `ce qu'il a dit à ce téléphone le ${new Date(vu).toLocaleDateString("fr-FR")}.` : "son QR code : ce téléphone n'a pas importé de pack de cet ordinateur depuis.")
    + ` Votre clé GitHub n'est pas en cause. À faire : ${la}, mettez Procédia à jour, puis Réglages › Téléphone › Envoyer le pack au téléphone. Importez ensuite ce pack ici.${plusieurs ? " Le pack d'un autre ordinateur ne suffit pas." : ""}`;
}

// Ordinateur vers qui partent les dossiers et les notes : le dernier choisi, sinon le principal.
export async function destination() {
  const l = await liens(), id = l.length > 1 ? await lire("destination") : null;
  return l.find(x => x.id === id) || l[0] || null;
}
export const choisirDestination = id => ecrire("destination", id);

export async function examinerLiaison(texte) {
  const l = lireQr(texte), tous = await liens();
  return { lien: l, code: await codeConfirmation(l), deja: tous.length > 0 && !tous.some(x => x.id === l.id), ordinateurs: tous };
}

// Deux ordinateurs ne portent jamais le même nom : on ne saurait pas vers lequel on envoie.
function nomLibre(nom, pris) {
  const voulu = nomOrdinateur(nom) || "Ordinateur", deja = new Set(pris.map(l => nomDe(l).toLowerCase()));
  let n = voulu;
  for (let i = 2; deja.has(n.toLowerCase()); i++) n = `${voulu} (${i})`;
  return n;
}
// Remplace le principal : ses réglages partent, les dossiers et le brouillon restent.
export async function relier(l) {
  const [actuel, ...autres] = await liens();
  if (!actuel || actuel.id !== l.id) await effacer("pack");
  await ecrire("lien", autres.length && l.nom ? { ...l, nom: nomLibre(l.nom, autres) } : l);
}
// Ordinateur en plus, ou à la place d'un autre qui n'est pas le principal : les réglages restent.
export async function relierEnPlus(l, { remplace = null } = {}) {
  const [p, ...autres] = await liens();
  if (!p) return relier(l);
  if (l.id === p.id) return;
  if (!p.nom) { p.nom = nomDe(p); await ecrire("lien", p); }   // à deux, chacun a un nom
  const reste = autres.filter(x => x.id !== l.id && x.id !== remplace);
  await garderAutres([...reste, { ...l, nom: nomLibre(l.nom || "Autre ordinateur", [p, ...reste]) }]);
}
export async function renommer(id, nom) {
  const tous = await liens(), neuf = nomLibre(nom, tous.filter(l => l.id !== id));
  if (tous[0]?.id === id) await ecrire("lien", { ...tous[0], nom: neuf });
  else await garderAutres(tous.slice(1).map(l => (l.id === id ? { ...l, nom: neuf } : l)));
}
export async function retirerLien(id) { const [, ...autres] = await liens(); await garderAutres(autres.filter(l => l.id !== id)); }
// Les réglages viendront de cet ordinateur. Ceux en place servent jusqu'à son premier pack.
export async function rendrePrincipal(id) {
  const tous = await liens(), neuf = tous.find(l => l.id === id);
  if (!neuf || neuf === tous[0]) return;
  const p = await lire("pack"), vient = p && (!p.de || p.de === tous[0].id), ancien = { ...tous[0], nom: nomDe(tous[0]), ...(vient && p.accepte && !tous[0].vu ? { accepte: p.accepte, vu: p.creeLe } : {}) };
  if (vient && !p.de) await ecrire("pack", { ...p, de: tous[0].id });
  // L'ancien d'abord : interrompu entre les deux, aucun ordinateur n'est perdu.
  await garderAutres([ancien, ...tous.slice(1)]);
  await ecrire("lien", neuf);
}

export async function examinerPack(texte) {
  const tous = await liens();
  if (!tous.length) throw new Error("pas-relie");
  // Le pack porte la liaison de l'ordinateur qui l'a fait : n'importe lequel des ordinateurs reliés.
  let id = null; try { id = JSON.parse(texte).liaison; } catch { /* ouvrirPack dira le fichier illisible */ }
  const l = tous.find(x => x.id === id) || tous[0];
  const ouvert = await ouvrirPack(l, texte);
  const { objet, creeLe } = ouvert;
  if (!objet || typeof objet !== "object") throw new Error("fichier-illisible");
  if (objet.v !== 1) throw new Error("version-inconnue");
  if (!objet.modele || typeof objet.modele.pdf !== "string" || !objet.modele.meta || !Array.isArray(objet.fiches) || Number.isNaN(Date.parse(creeLe))) throw new Error("fichier-illisible");
  const actuel = await pack();
  // Les dates de deux ordinateurs ne se comparent pas : un pack n'est « plus ancien » que face au même.
  return { objet, creeLe, de: l.id, plusAncien: !!actuel && (!actuel.de || actuel.de === l.id) && Date.parse(creeLe) < Date.parse(actuel.creeLe) };
}

export async function importerPack(texte, { ancien = false } = {}) {
  const p = typeof texte === "string" ? await examinerPack(texte) : texte;
  if (p.plusAncien && !ancien) throw new Error("plus-ancien");
  if ((await lien())?.id !== p.de) await rendrePrincipal(p.de);   // pack d'un autre ordinateur relié : ses réglages remplacent les précédents
  await ecrire("pack", { ...p.objet, creeLe: p.creeLe, de: p.de });
  await noterCapacites(p.de, p.objet.accepte, p.creeLe);
  const l = await lien(), nom = nomOrdinateur(p.objet.ordinateur);
  if (nom && (!l.nom || l.nom === nomDe(null))) await renommer(l.id, nom);   // relié avant que le QR code ne porte un nom
  await purger(p.objet);
}

export const MESSAGES = {
  "qr-inconnu": "Ce n'est pas le QR code de Procédia. Sur le poste : Réglages › Téléphone › Afficher le QR code.",
  "fichier-illisible": "Ce fichier n'est pas un pack de Procédia.",
  "version-inconnue": "Le poste et le téléphone n'ont pas la même version. Mettez à jour les deux, puis refaites le pack.",
  "autre-telephone": "Ce pack a été fait pour un autre téléphone. Sur le poste, choisissez ce téléphone puis renvoyez le pack.",
  "fichier-modifie": "Ce pack est abîmé ou a été modifié. Renvoyez-le depuis le poste.",
  "trop-gros": "Ce fichier est trop gros.", "pas-relie": "Reliez d'abord ce téléphone à votre poste.",
  "navigateur-trop-ancien": "Ce téléphone est trop ancien pour ouvrir le pack : mettez à jour son système ou son navigateur.",
};
