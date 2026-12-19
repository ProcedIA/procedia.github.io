// Infractions sur le téléphone : l'écran du poste, sur la liste NATINF livrée avec l'application (publique), sans serveur.
// Les repères personnels (page du Crocq, notes, éléments validés) arrivent avec le pack et restent chiffrés ici.
import { el, ajouter } from "./ui.js";
import { pack } from "./liaison.js";
import { brancherInfractions, chargerInfractions, reprendreInfractions } from "/js/infractions/poste.js";
import { reglerRecherche } from "/js/infractions/choisir.js";
import { rechercheLocale } from "/js/infractions/locale.js";

const f = rechercheLocale();
reglerRecherche(f);   // les boutons « Choisir dans les infractions » de la garde à vue cherchent aussi ici

// Repères du poste reçus avec le pack : le plus récent l'emporte, ceux d'ici restent.
export async function reperesDuPack() {
  await chargerInfractions();
  const p = await pack();
  if (p?.infractions?.reperes) await reprendreInfractions(p.infractions, "ajouter");
}

export async function ecranInfractions(zone) {
  await reperesDuPack().catch(e => console.error(e));
  const corps = el("div");
  ajouter(zone, el("h1", { texte: "Infractions" }), corps);
  const r = brancherInfractions(corps, { f, importable: false, ici: "ce téléphone", replier: true });
  zone.chercher = r.chercher;   // pour les essais
  return () => r.fermer();
}
