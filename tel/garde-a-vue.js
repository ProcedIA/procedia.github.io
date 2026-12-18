// Garde à vue sur le téléphone : l'écran du poste (une fiche par personne : registre, fiche de surveillance avec photo, message),
// gardé chiffré ici ; documents produits ici (modèles venus du pack) ; fiches envoyées chiffrées au poste pour y être reprises.
import { el, ajouter, bouton, etat, demander, dateFr } from "./ui.js";
import { lire, ecrire } from "/js/stockage.js";
import { pack, accepte, nomDe } from "./liaison.js";
import { choixDestination } from "./ordinateurs.js";
import { choisirFichier, partager } from "./fichiers.js";
import { RETOURS } from "./envois.js";
import { reperesDuPack } from "./infractions.js";
import { chiffrerPourPoste } from "/js/terrain/liaison.js";
import { brancherGav, chargerGav, fichesGav } from "/js/gav/poste.js";
import { envoiGav, MAX_ENVOI_GAV } from "/js/gav/registre.js";

const ENVOIS = "gav-envois";   // { [id de fiche]: date d'envoi }
const nomJson = o => `Procedia_${o.cree.slice(0, 10)}_${o.id.slice(0, 8)}.json`;
export async function fichierGav(fiches, vers) {
  const o = envoiGav(fiches);
  return new File([await chiffrerPourPoste(vers, o)], nomJson(o), { type: "application/json" });
}

export async function ecranGardeAVue(zone, { aller }) {
  await chargerGav(); await reperesDuPack().catch(() => {});
  const p = await pack(), choix = await choixDestination(() => aller("garde-a-vue")), recoit = await accepte("gav", choix.vers);
  const envois = (await lire(ENVOIS)) || {}, e = etat(), corps = el("div");
  const modele = k => async () => { if (!p?.gav?.[k]) throw new Error("gabarit"); return p.gav[k]; };
  // Document : partagé (Fichiers, messagerie…). Il se relit dans une application qui ouvre les .odt, ou sur le poste.
  async function livrer(doc, quoi) {
    const r = await partager(new File([doc.blob], doc.nom, { type: doc.blob.type }));
    if (r === "annule") return "Partage annulé.";
    return `${quoi === "registre" ? "Registre" : "Fiche de surveillance"} : ${doc.nom}. ${RETOURS[r] || ""}`.trim();
  }
  async function envoyer(fiches) {
    let f; try { f = await fichierGav(fiches, choix.vers); } catch (x) { console.error(x); return e.dire("Le fichier n'a pas pu être préparé.", true); }
    const r = await partager(f);
    if (r === "annule") return e.dire("Envoi annulé.");
    e.dire(RETOURS[r]);
    if (await demander(zone, "Le fichier est-il bien parti ?", "Oui, il est parti")) {
      const quand = new Date().toISOString(); for (const x of fiches) envois[x.id] = quand; await ecrire(ENVOIS, envois); await aller("garde-a-vue");
    }
  }
  const pied = fiches => {
    if (!fiches.length) return null;
    const derniers = fiches.map(f => envois[f.id]).filter(Boolean).sort().at(-1);
    return el("div", { classe: "gav-envoi" }, [el("h2", { texte: "Envoyer au poste" }), ...choix.vue,
      recoit ? bouton("envoyer-gav", `Envoyer ${fiches.length > 1 ? `les ${Math.min(fiches.length, MAX_ENVOI_GAV)} gardes à vue` : "la garde à vue"} à ${choix.nom}`, () => envoyer(fiches.slice(0, MAX_ENVOI_GAV)))
        : el("p", { classe: "info", texte: `${choix.plusieurs ? `« ${nomDe(choix.vers)} »` : "Votre poste"} ne sait pas encore recevoir les gardes à vue. Mettez-y Procédia à jour, puis renvoyez un pack au téléphone. D'ici là, tout reste ici.` }),
      el("p", { classe: "aide", texte: (recoit ? "Fichier chiffré, photo comprise. Le poste remplace sa fiche par celle-ci. " : "") + (derniers ? `Dernier envoi le ${dateFr(derniers, true)}.` : "") })]);
  };
  ajouter(zone, el("h1", { texte: "Garde à vue" }),
    p?.gav ? null : el("p", { classe: "info", texte: "Le registre et la fiche de surveillance se produisent avec les modèles du poste : cochez « Garde à vue » dans le pack du téléphone. La saisie et le message marchent déjà." }),
    e, corps);
  const r = brancherGav(corps, { gabarits: { registre: modele("registre"), surveillance: modele("surveillance") }, livrer, pied, ici: "ce téléphone",
    choisirFichier: () => choisirFichier("image/*") });
  zone.fiches = fichesGav;   // pour les essais
  return () => r.fermer();
}
