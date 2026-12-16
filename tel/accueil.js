// Accueil, sites et réglages du téléphone.
import { el, ajouter, bouton, etat, demander, dateFr } from "./ui.js";
import { pack } from "./liaison.js";
import { aEnvoyer } from "./dossiers.js";
import { reprendre } from "./brouillon.js";
import { toutEffacer } from "./verrou.js";
import { majPrete } from "./maj.js";
import { VERSION } from "./version.js";

const tuile = (nom, titre, texte, fn) => { const b = el("button", { type: "button", classe: "tuile", "data-b": nom }, [el("b", { texte: titre }), el("small", { texte })]); b.addEventListener("click", fn); return b; };

export async function ecranAccueil(zone, { aller }) {
  const p = await pack(), n = await aEnvoyer(), b = await reprendre(), maj = majPrete();
  ajouter(zone, el("h1", { texte: "Procédia" }),
    maj ? el("div", { classe: "info" }, [el("p", { texte: "Une nouvelle version de l'application est prête." }), bouton("maj", "Mettre à jour", maj, "sec")]) : null,
    el("div", { classe: "tuiles" }, [
      tuile("attestation", "Attestation de mission", b ? "Reprendre la saisie en cours" : "Remplir, signer, envoyer", () => aller("attestation")),
      tuile("dossiers", "Dossiers à envoyer", n ? `${n} à envoyer` : "Rien en attente", () => aller("dossiers")),
      tuile("fiches", "Actes réflexes", `${p.fiches.length} fiche${p.fiches.length > 1 ? "s" : ""}, trames et mémos compris`, () => aller("fiches")),
      tuile("sites", "Sites", "Accès rapides", () => aller("sites")),
      tuile("frais", "Frais d'interprète", "Calcul rapide", () => aller("frais")),
    ]),
    el("p", { classe: "aide", texte: `Pack du ${dateFr(p.creeLe, true)} · version ${VERSION}` }),
    bouton("reglages", "Réglages du téléphone", () => aller("reglages"), "lien"));
}

const NOMS = { resana: "Résana", cyberaide: "CyberAIDE" };
export async function ecranSites(zone, { aller }) {
  const liens = Object.entries((await pack()).liens || {}).filter(([, u]) => /^https?:\/\/[^\s/]+/i.test(u));
  zone.append(el("h1", { texte: "Sites" }), liens.length
    ? el("div", { classe: "tuiles" }, liens.map(([k, u]) => el("a", { classe: "tuile", href: u, target: "_blank", rel: "noopener noreferrer" }, [el("b", { texte: NOMS[k] || k }), el("small", { texte: new URL(u).hostname })])))
    : el("p", { texte: "Le pack ne contient aucun site." }), bouton("retour", "Retour", () => aller("accueil"), "sec"));
}

export async function ecranReglages(zone, { aller, recommencer }) {
  const e = etat();
  zone.append(el("h1", { texte: "Réglages du téléphone" }), el("div", { classe: "actions" }, [
    bouton("pack", "Importer un nouveau pack", () => aller("pack"), "sec"), bouton("liaison", "Relier à un autre poste", () => aller("liaison"), "sec"),
    bouton("effacer", "Tout effacer sur ce téléphone", async () => {
      const n = await aEnvoyer();
      if (!(await demander(zone, n ? `${n} dossier(s) pas encore envoyé(s) seront perdus. Tout effacer ?` : "Réglages, fiches et dossiers seront effacés. Continuer ?", "Tout effacer", { danger: true }))) return;
      await toutEffacer(); await recommencer();
    }, "danger"), bouton("retour", "Retour", () => aller("accueil"), "sec")]), e, el("p", { classe: "aide", texte: `Version ${VERSION}` }));
}
