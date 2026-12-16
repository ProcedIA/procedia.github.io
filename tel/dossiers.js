// Dossiers signés, gardés tant que leur envoi n'est pas confirmé par l'utilisateur.
import { lire, ecrire } from "/js/stockage.js";

export const lister = async () => (await lire("dossiers")) || [];
export async function ranger(d) {
  const l = await lister();
  await ecrire("dossiers", l.some(x => x.id === d.id) ? l.map(x => (x.id === d.id ? d : x)) : [...l, d]);
}
export const trouver = async id => (await lister()).find(d => d.id === id) || null;
export const retirer = async id => ecrire("dossiers", (await lister()).filter(d => d.id !== id));
// Partage lancé vers le poste, sans réponse à « est-il bien parti ? ».
export const aPartager = async () => (await lister()).find(d => d.partage && !d.envoye) || null;
export const aEnvoyer = async () => (await lister()).filter(d => !d.envoye).length;
