// Ajouts faits sur ce téléphone dans les listes, gardés dans le coffre à côté du pack : un nouveau pack ne les efface pas.
import { lire, ecrire } from "/js/stockage.js";
import { controlerAjouts, poserSurPack, cleDe } from "/js/terrain/ajouts.js";

const CLE = "carnet";
export const lister = async () => (await lire(CLE)) || [];
const ecrireTout = l => ecrire(CLE, l);
const contenu = ({ liste, avant, valeur }) => ({ liste, avant, valeur });

export async function garder({ liste, valeur, avant = "" }) {
  const [propre] = controlerAjouts([{ liste, valeur, avant }]), l = await lister();
  // Correction d'une entrée née ou déjà corrigée ici : la même ligne du carnet, qui sera à renvoyer.
  const i = propre.avant ? l.findIndex(a => a.liste === liste && cleDe(liste, a.valeur) === propre.avant) : -1;
  if (i >= 0 && typeof propre.valeur === "object") propre.valeur = { ...l[i].valeur, ...propre.valeur };
  const a = { id: i < 0 ? crypto.randomUUID() : l[i].id, ...propre, avant: i < 0 ? propre.avant : l[i].avant, envoye: null };
  if (i < 0) l.push(a); else l[i] = a;
  await ecrireTout(l);
  return a;
}
export const retirer = async id => ecrireTout((await lister()).filter(a => a.id !== id));
export const aEnvoyer = async () => (await lister()).filter(a => !a.envoye);
export const pourEnvoi = l => controlerAjouts(l.map(contenu));
export async function noterEnvoi(ids) {
  const quand = new Date().toISOString();
  await ecrireTout((await lister()).map(a => (ids.includes(a.id) ? { ...a, envoye: quand } : a)));
}
export const appliquer = async pack => { const l = await lister(); return l.length ? poserSurPack(pack, l).objet : pack; };
// Nouveau pack : ce que le poste a repris n'a plus à être gardé ici.
export async function purger(pack) {
  const l = await lister(); if (!l.length) return;
  const { faits } = poserSurPack(pack, l);
  const reste = l.filter((_, i) => faits[i].fait !== "deja");
  if (reste.length < l.length) await ecrireTout(reste);
}
