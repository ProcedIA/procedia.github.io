// Écran « Importer le pack ».
import { el, ajouter, bouton, etat, demander, dateFr } from "./ui.js";
import { examinerPack, importerPack, pack, MESSAGES } from "./liaison.js";
import { choisirFichier } from "./fichiers.js";

export async function ecranPack(zone, { aller }) {
  const e = etat(), actuel = await pack();
  async function recevoir(f) {
    if (!f) return;
    e.dire("Ouverture du pack…");
    try {
      const p = await examinerPack(await f.text());
      if (p.plusAncien && !(await demander(zone, `Ce pack date du ${dateFr(p.creeLe, true)}, il est plus ancien que celui en place. Le prendre quand même ?`, "Prendre l'ancien"))) return e.dire("Rien n'a changé.");
      await importerPack(p, { ancien: true });
      await aller("accueil");
    } catch (err) { e.dire(MESSAGES[err.message] || "Ce pack n'a pas pu être ouvert. Rien n'a changé.", true); }
  }
  ajouter(zone, el("h1", { texte: "Importer le pack" }),
    el("p", { texte: "Le pack contient vos réglages et vos fiches. Sur le poste : Réglages › Téléphone › Envoyer le pack au téléphone." }),
    el("p", { texte: "Ouvrez le message reçu, enregistrez la pièce jointe dans les fichiers du téléphone, puis choisissez-la ici." }),
    actuel ? el("p", { classe: "aide", texte: `Pack en place : ${dateFr(actuel.creeLe, true)}.` }) : null,
    e, el("div", { classe: "actions" }, [bouton("choisir", "Choisir le fichier du pack", async () => recevoir(await choisirFichier(".json,application/json,text/plain"))),
      actuel ? bouton("retour", "Retour", () => aller("accueil"), "sec") : bouton("relier", "Relier à un autre poste", () => aller("liaison"), "lien")]));
  zone.recevoirPack = recevoir;
}
