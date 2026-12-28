// « Synchroniser » sur le téléphone avec un ordinateur relié, par internet ou par fichier : gardes à vue et caméras.
import { demander } from "./ui.js";
import { accepte, liens, nomDe, destination, choisirDestination, noterCapacites, pourquoiPas } from "./liaison.js";
import { choisirFichier, partager } from "./fichiers.js";
import { RETOURS } from "./envois.js";
import { reglage, depotSynchro, parInternet } from "./internet.js";
import { chiffrerPourPoste, ouvrirSynchro, natureFichier } from "/js/terrain/liaison.js";
import { message } from "/js/terrain/internet.js";
import { monterSynchro } from "/js/synchro/ecran.js";

export const enFichier = async (o, vers) => new File([await chiffrerPourPoste(vers, o)], `Procedia_${o.cree.slice(0, 10)}_${o.id.slice(0, 8)}.json`, { type: "application/json" });
export const lienDe = async id => (await liens()).find(l => l.id === id);
export const nomme = async l => ((await liens()).length > 1 || l.nom ? `« ${nomDe(l)} »` : "votre poste");
// Un ordinateur qui reçoit ces fiches sans savoir les fusionner : l'envoi simple reste proposé.
export const envoiSimple = async (nature, l) => !(await accepte("synchro", l)) && (await accepte(nature, l));
const LIEUX = { gav: "Outils › Garde à vue", cameras: "Outils › Carte des caméras" };
const ERREURS = { "code-incorrect": "Votre code n'ouvre pas ce fichier : il doit être le même que sur l'ordinateur.", "autre-telephone": "Ce fichier a été fait pour un autre téléphone.", "trop-gros": "Ce fichier est trop gros." };

// Envoi simple d'un fichier déjà chiffré : par internet, sinon par partage. Rend vrai s'il est parti.
export async function envoyerSimple(zone, e, fichier, vers) {
  const net = await parInternet(zone, fichier, vers, (t, rouge) => e.dire(t, rouge));
  if (net !== "courriel") return net === "envoye";
  const r = await partager(fichier);
  if (r === "annule") { e.dire("Envoi annulé. Tout reste à envoyer."); return false; }
  e.dire(RETOURS[r]);
  return !!(await demander(zone, "Le fichier est-il bien parti ?", "Oui, il est parti"));
}

// magasin : les fiches de l'écran ; enPlus(ordinateur) : ce qui s'ajoute sous l'encart.
export function synchroTelephone(zone, magasin, { enPlus = async () => null } = {}) {
  const { nature, mots } = magasin.genre;
  return monterSynchro({
    magasin, ici: "ce téléphone", aucun: "Aucun ordinateur relié.", dialogue: () => zone, enPlus: async id => enPlus(await lienDe(id)),
    sansInternet: "L'envoi par internet n'est pas réglé sur ce téléphone (Réglages › Envoi par internet). Vous pouvez passer par un fichier.",
    appareils: async () => Promise.all((await liens()).map(async l => ({ id: l.id, nom: await nomme(l) }))), defaut: async () => (await destination())?.id, retenir: choisirDestination,
    ou: nom => `sur ${nom}, ouvrez ${LIEUX[nature]} et cliquez sur Synchroniser`,
    internet: async () => ((await reglage()) ? { code: false } : null),
    depot: async id => {
      const d = await depotSynchro(nature, id), l = await lienDe(id);
      return { lister: d.lister, supprimer: d.supprimer, lire: async x => ouvrirSynchro(l, await d.lire(x)), deposer: async o => d.deposer(await chiffrerPourPoste(l, o)) };
    },
    empeche: async id => {
      const l = await lienDe(id);
      if (await accepte("synchro", l)) return null;
      return (await accepte(nature, l)) ? `${await pourquoiPas("une synchronisation", l)} D'ici là, vous pouvez lui envoyer vos ${mots.des}, mais pas reprendre les siennes.` : `${await pourquoiPas("les " + mots.des, l)} D'ici là, tout reste ici.`;
    },
    options: () => ({}),
    recu: async (id, messages) => { for (const m of messages) if (m.synchro?.accepte) await noterCapacites(id, m.synchro.accepte, m.cree); },
    message: x => (x.message === "autre-sorte" ? `Ce n'est pas un fichier de ${mots.des}. Un pack s'importe dans Réglages › Importer un nouveau pack.` : ERREURS[x.message]) || message(x),
    fichiers: async (id, objets) => { const l = await lienDe(id); return Promise.all(objets.map(o => enFichier(o, l))); },
    livrer: async l => {
      const r = await partager(l); if (r === "annule") return null;
      return (await demander(zone, l.length > 1 ? "Les fichiers sont-ils bien partis ?" : "Le fichier est-il bien parti ?", "Oui")) ? RETOURS[r] || "Fichier parti." : null;
    },
    choisir: () => choisirFichier(".json,application/json,text/plain", { plusieurs: true }),
    ouvrir: async texte => {
      if (natureFichier(texte) !== "synchro") throw new Error("autre-sorte");
      const l = await lienDe(JSON.parse(texte).liaison); if (!l) throw new Error("autre-telephone");
      const o = await ouvrirSynchro(l, texte); if (o?.nature !== nature) throw new Error("autre-sorte");
      return { id: l.id, lu: magasin.fusion.lireMessage(o) };
    },
  });
}
