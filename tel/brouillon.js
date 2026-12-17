// Saisies en cours, gardées à mesure : un appel, une mise en veille ou une application tuée ne perd rien.
// Une case par sorte de document : commencer une réquisition n'efface pas l'attestation en cours, et inversement.
import { lire, ecrire, effacer, estOuvert } from "/js/stockage.js";
import { avantVerrou, surEffacement } from "./verrou.js";

const CLES = { attestation: "brouillon", requisition: "brouillon-req", pv: "brouillon-pv", note: "brouillon-note", gav: "brouillon-gav" }, DERNIERE = "brouillon-dernier";
const cases = Object.fromEntries(Object.entries(CLES).map(([nature, cle]) => [nature, creerCase(nature, cle)]));

function creerCase(nature, cle) {
  let courant = null, aEcrire = false, minuteur = null, derniere = Promise.resolve();
  function ecrireMaintenant() {
    clearTimeout(minuteur);
    if (!aEcrire || !estOuvert()) return derniere;
    aEcrire = false;
    // La clé est prise ici, avant le verrouillage. Écriture ratée : la saisie reste en mémoire et sera réessayée.
    derniere = Promise.all([ecrire(cle, courant), ecrire(DERNIERE, nature)]).catch(e => { aEcrire = courant !== null; console.error(e); });
    return derniere;
  }
  async function abandonner() {
    clearTimeout(minuteur); aEcrire = false; courant = null;
    await derniere.catch(() => {});   // une écriture déjà partie finit avant l'effacement
  }
  return {
    ecrireMaintenant, abandonner,
    garder(saisie) { courant = saisie; aEcrire = true; clearTimeout(minuteur); minuteur = setTimeout(() => ecrireMaintenant().catch(e => console.error(e)), 300); },
    async reprendre() { await ecrireMaintenant(); return aEcrire ? courant : lire(cle); },
    async oublier() { await abandonner(); await effacer(cle); },
  };
}
export const garder = (saisie, nature = "attestation") => cases[nature].garder(saisie);
export const reprendre = (nature = "attestation") => cases[nature].reprendre();
export const oublier = (nature = "attestation") => cases[nature].oublier();
// Sorte de la dernière saisie encore en cours, ou null.
export async function derniereSaisie() {
  const presentes = [];
  for (const n of Object.keys(CLES)) { const x = await reprendre(n); if (x && !x.fini) presentes.push(n); }   // fini : message de GAV déjà envoyé
  const d = await lire(DERNIERE);
  return presentes.includes(d) ? d : presentes[0] || null;
}
export function brancherBrouillon() {
  const l = Object.values(cases).flatMap(c => [avantVerrou(c.ecrireMaintenant), surEffacement(c.abandonner)]);
  return () => l.forEach(f => f());
}
