// Saisie en cours, gardée à mesure : un appel, une mise en veille ou une application tuée ne perd rien.
import { lire, ecrire, effacer, estOuvert } from "/js/stockage.js";
import { avantVerrou, surEffacement } from "./verrou.js";

let courant = null, aEcrire = false, minuteur = null, derniere = Promise.resolve();

function ecrireMaintenant() {
  clearTimeout(minuteur);
  if (!aEcrire || !estOuvert()) return derniere;
  aEcrire = false;
  // La clé est prise ici, avant le verrouillage. Écriture ratée : la saisie reste en mémoire et sera réessayée.
  derniere = ecrire("brouillon", courant).catch(e => { aEcrire = courant !== null; console.error(e); });
  return derniere;
}
export function garder(dossier) {
  courant = dossier; aEcrire = true;
  clearTimeout(minuteur); minuteur = setTimeout(() => ecrireMaintenant().catch(e => console.error(e)), 300);
}
export const reprendre = async () => { await ecrireMaintenant(); return aEcrire ? courant : lire("brouillon"); };
async function abandonner() {
  clearTimeout(minuteur); aEcrire = false; courant = null;
  await derniere.catch(() => {});   // une écriture déjà partie finit avant l'effacement
}
export async function oublier() { await abandonner(); await effacer("brouillon"); }
export function brancherBrouillon() {
  const a = avantVerrou(ecrireMaintenant), b = surEffacement(abandonner);
  return () => { a(); b(); };
}
