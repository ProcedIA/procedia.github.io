// Écran « Importer le pack ».
import { el, ajouter, bouton, etat, demander, dateFr } from "./ui.js";
import { examinerPack, importerPack, pack, MESSAGES } from "./liaison.js";
import { choisirFichier } from "./fichiers.js";
import { reglage, telechargerPack, effacerPacks } from "./internet.js";
import { verifierPack } from "./cloche.js";
import { message } from "/js/terrain/internet.js";

export async function ecranPack(zone, { aller }) {
  const e = etat(), actuel = await pack();
  // apres() : appelé une fois le pack en place (effacer le pack du dépôt).
  async function recevoirTexte(texte, apres = async () => {}) {
    e.dire("Ouverture du pack…");
    try {
      const p = await examinerPack(texte);
      if (p.plusAncien && !(await demander(zone, `Ce pack date du ${dateFr(p.creeLe, true)}, il est plus ancien que celui en place. Le prendre quand même ?`, "Prendre l'ancien"))) return e.dire("Rien n'a changé.");
      await importerPack(p, { ancien: true });
      await apres().catch(err => console.error(err));
      await aller("accueil");
    } catch (err) { e.dire(MESSAGES[err.message] || "Ce pack n'a pas pu être ouvert. Rien n'a changé.", true); }
  }
  const recevoir = async f => { if (f) await recevoirTexte(await f.text()); };
  // Par internet : le dernier pack déposé par un ordinateur relié.
  const zNet = el("div", { "data-b": "zone-pack-internet" });
  async function regarderInternet() {
    if (!(await reglage())) return;
    zNet.replaceChildren(el("p", { classe: "aide", texte: "Recherche d'un pack sur internet…" }));
    let x;
    const s = await verifierPack({ force: true });
    if (s.erreur) return zNet.replaceChildren(el("p", { classe: "erreur", texte: "Envoi par internet : " + s.erreur }));
    x = s.pack;
    zNet.replaceChildren(...(x ? [el("p", { texte: `Un pack vous attend sur internet (déposé le ${dateFr(x.quand, true)}).` }), el("div", { classe: "actions" }, bouton("pack-internet", "Récupérer le pack par internet", async () => {
      e.dire("Téléchargement…");
      let texte; try { texte = await telechargerPack(x); } catch (err) { return e.dire(err.message === "code-incorrect" ? "Votre code d'envoi par internet n'ouvre pas ce pack : il doit être le même que sur l'ordinateur." : message(err), true); }
      await recevoirTexte(texte, () => effacerPacks(x).finally(() => verifierPack({ force: true }).catch(() => {})));
    }))] : [el("p", { classe: "aide", texte: "Aucun pack en attente sur internet." })]));
  }
  ajouter(zone, el("h1", { texte: "Importer le pack" }),
    el("p", { texte: "Le pack contient vos réglages et vos fiches. Sur le poste : Réglages › Téléphone › Envoyer le pack au téléphone." }),
    el("p", { texte: "Ouvrez le message reçu, enregistrez la pièce jointe dans les fichiers du téléphone, puis choisissez-la ici." }),
    actuel ? el("p", { classe: "aide", texte: `Pack en place : ${dateFr(actuel.creeLe, true)}.` }) : null,
    zNet, e, el("div", { classe: "actions" }, [bouton("choisir", "Choisir le fichier du pack", async () => recevoir(await choisirFichier(".json,application/json,text/plain"))),
      actuel ? null : bouton("relier", "Mes ordinateurs", () => aller("ordinateurs"), "lien")]));
  zone.recevoirPack = recevoir;
  regarderInternet().catch(err => console.error(err));
}
