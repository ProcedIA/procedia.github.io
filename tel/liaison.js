// Liaison au poste et pack de réglages, gardés dans le coffre du téléphone.
import { lire, ecrire, effacer } from "/js/stockage.js";
import { appliquer, purger } from "./carnet.js";
import { lireQr, codeConfirmation, ouvrirPack } from "/js/terrain/liaison.js";

export const lien = () => lire("lien");
// Pack en place, complété par les ajouts faits sur ce téléphone.
export const pack = async () => { const p = await lire("pack"); return p ? appliquer(p) : p; };
// Un poste trop ancien ignorerait les ajouts sans le dire : ils ne partent que si son pack annonce qu'il les attend.
export const accepteAjouts = p => Array.isArray(p?.accepte) && p.accepte.includes("ajouts");
export const accepteNotes = p => Array.isArray(p?.accepte) && p.accepte.includes("notes");

export async function examinerLiaison(texte) {
  const l = lireQr(texte), actuel = await lien();
  return { lien: l, code: await codeConfirmation(l), deja: !!actuel && actuel.id !== l.id };
}

// Autre liaison : les réglages de l'ancien poste partent, les dossiers et le brouillon restent.
export async function relier(l) {
  const actuel = await lien();
  if (!actuel || actuel.id !== l.id) await effacer("pack");
  await ecrire("lien", l);
}

export async function examinerPack(texte) {
  const l = await lien();
  if (!l) throw new Error("pas-relie");
  const { objet, creeLe } = await ouvrirPack(l, texte);
  if (!objet || typeof objet !== "object") throw new Error("fichier-illisible");
  if (objet.v !== 1) throw new Error("version-inconnue");
  if (!objet.modele || typeof objet.modele.pdf !== "string" || !objet.modele.meta || !Array.isArray(objet.fiches) || Number.isNaN(Date.parse(creeLe))) throw new Error("fichier-illisible");
  const actuel = await pack();
  return { objet, creeLe, plusAncien: !!actuel && Date.parse(creeLe) < Date.parse(actuel.creeLe) };
}

export async function importerPack(texte, { ancien = false } = {}) {
  const p = typeof texte === "string" ? await examinerPack(texte) : texte;
  if (p.plusAncien && !ancien) throw new Error("plus-ancien");
  await ecrire("pack", { ...p.objet, creeLe: p.creeLe });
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
