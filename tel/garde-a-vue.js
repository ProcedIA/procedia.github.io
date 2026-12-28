// Garde à vue sur le téléphone : l'écran du poste (une fiche par personne : registre, fiche de surveillance avec photo, message),
// gardé chiffré ici ; documents produits ici (modèles venus du pack) ; fiches synchronisées avec un ordinateur relié, sur un appui.
import { el, ajouter, bouton, etat, dateFr } from "./ui.js";
import { lire, ecrire } from "/js/stockage.js";
import { pack } from "./liaison.js";
import { choisirFichier, partager } from "./fichiers.js";
import { RETOURS } from "./envois.js";
import { reperesDuPack } from "./infractions.js";
import { synchroTelephone, envoiSimple, envoyerSimple, enFichier, nomme } from "./synchro.js";
import { brancherGav, chargerGav, fichesGav } from "/js/gav/poste.js";
import { magasin } from "/js/gav/donnees.js";
import { envoiGav, MAX_ENVOI_GAV } from "/js/gav/registre.js";

const ENVOIS = "gav-envois";   // { [id de fiche]: date d'envoi } vers un ordinateur qui ne sait pas synchroniser
export const fichierGav = (fiches, vers) => enFichier(envoiGav(fiches), vers);

export async function ecranGardeAVue(zone, { aller }) {
  await chargerGav(); await reperesDuPack().catch(() => {});
  const p = await pack(), e = etat(), corps = el("div"), envois = (await lire(ENVOIS)) || {};
  const modele = k => async () => { if (!p?.gav?.[k]) throw new Error("gabarit"); return p.gav[k]; };
  // Document : partagé (Fichiers, messagerie…). Il se relit dans une application qui ouvre les .odt, ou sur le poste.
  async function livrer(doc, quoi) {
    const r = await partager(new File([doc.blob], doc.nom, { type: doc.blob.type }));
    if (r === "annule") return "Partage annulé.";
    return `${quoi === "registre" ? "Registre" : "Fiche de surveillance"} : ${doc.nom}. ${RETOURS[r] || ""}`.trim();
  }
  async function envoyer(fiches, vers) {
    let f; try { f = await fichierGav(fiches, vers); } catch (x) { console.error(x); return e.dire("Le fichier n'a pas pu être préparé.", true); }
    if (!(await envoyerSimple(zone, e, f, vers))) return;
    const quand = new Date().toISOString(); for (const x of fiches) envois[x.id] = quand; await ecrire(ENVOIS, envois); await aller("garde-a-vue");
  }
  const synchro = synchroTelephone(zone, magasin, { enPlus: async vers => {
    const fiches = fichesGav().slice(0, MAX_ENVOI_GAV);
    if (!fiches.length || !(await envoiSimple("gav", vers))) return null;
    const derniers = fiches.map(f => envois[f.id]).filter(Boolean).sort().at(-1);
    return el("div", { classe: "gav-envoi" }, [bouton("envoyer-gav", `Envoyer ${fiches.length > 1 ? `les ${fiches.length} gardes à vue` : "la garde à vue"} à ${await nomme(vers)}`, () => envoyer(fiches, vers)),
      el("p", { classe: "aide", texte: "Fichier chiffré, photo comprise. Attention : cet ordinateur remplacera sa fiche par celle-ci, y compris ce qui y aurait été écrit." + (derniers ? ` Dernier envoi le ${dateFr(derniers, true)}.` : "") })]);
  } });
  await synchro.pret;   // avant d'afficher : jamais un écran sans ses boutons
  ajouter(zone, el("h1", { texte: "Garde à vue" }),
    p?.gav ? null : el("p", { classe: "info", texte: "Le registre et la fiche de surveillance se produisent avec les modèles du poste : cochez « Garde à vue » dans le pack du téléphone. La saisie et le message marchent déjà." }),
    e, corps);
  const r = brancherGav(corps, { gabarits: { registre: modele("registre"), surveillance: modele("surveillance") }, livrer, ici: "ce téléphone",
    pied: () => { synchro.rafraichir(); return synchro.noeud; }, choisirFichier: () => choisirFichier("image/*") });
  zone.fiches = fichesGav;   // pour les essais
  return () => { synchro.fermer(); r.fermer(); };
}
