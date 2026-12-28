// Accueil, sites et réglages du téléphone.
import { el, ajouter, dessin, bouton, etat, demander, dateFr } from "./ui.js";
import { pack } from "./liaison.js";
import { aEnvoyer, nonEnvoyes } from "./dossiers.js";
import * as notes from "./notes.js";
import * as photos from "./photos.js";
import * as scelles from "./scelles.js";
import { reprendre } from "./brouillon.js";
import { toutEffacer } from "./verrou.js";
import { majPrete } from "./maj.js";
import * as visage from "./visage.js";
import { COULEURS, couleur, choisirCouleur } from "./couleur.js";
import { VERSION } from "./version.js";
import { reglerVideoAccueil } from "/js/ouverture.js";
import { decorAccueil } from "./fetes.js";
import { surCloche, verifierPack } from "./cloche.js";

const tuile = (nom, titre, texte, fn) => { const b = el("button", { type: "button", classe: "tuile dessinee", "data-b": nom }, [dessin(nom), el("span", {}, [el("b", { texte: titre }), el("small", { texte })])]); b.addEventListener("click", fn); return b; };

// Lue d'un bloc : un iPhone demande une vidéo par morceaux, ce que la copie hors ligne ne sait pas servir.
let video = null;
const adresseVideo = () => (video ||= fetch("/img/accueil.mp4").then(r => { if (!r.ok) throw new Error("video"); return r.blob(); }).then(b => URL.createObjectURL(b)).catch(e => { video = null; throw e; }));

export async function ecranAccueil(zone, { aller }) {
  await notes.poserEnCours().catch(x => console.error(x));
  const p = await pack(), n = await aEnvoyer(), nn = (await notes.aEnvoyer()).length, np = (await photos.aEnvoyer()).length, ns = (await scelles.aEnvoyer()).length, b = await reprendre(), r = await reprendre("requisition"), pv = await reprendre("pv"), maj = majPrete();
  const film = el("video", { muted: true, loop: true, playsInline: true, poster: "/img/oeil.jpg", tabIndex: -1, "aria-hidden": "true" });
  let quitte = false;
  adresseVideo().then(u => { if (quitte) return; film.src = u; return reglerVideoAccueil(film, true); }).catch(e => console.error(e));   // sans vidéo, l'image reste
  const fete = decorAccueil();
  // Pack déposé sur internet par un ordinateur relié : signalé ici, récupéré dans l'écran du pack.
  const zPack = el("div", { "data-b": "zone-pack-attente" });
  const retirerPack = surCloche(s => {
    if (quitte) return;
    zPack.replaceChildren(...(s.pack ? [el("div", { classe: "info" }, [el("p", { texte: "Un nouveau pack de votre ordinateur vous attend sur internet." }), bouton("pack-attente", "Le récupérer", () => aller("pack"), "sec")])] : []));
  });
  verifierPack({ force: true }).catch(e => console.error(e));
  ajouter(zone, el("div", { classe: "cadre-video" }, [film, fete.sur, el("div", { classe: "legende" }, [el("h1", { texte: "Que souhaitez-vous faire ?" }), el("span", { texte: "Vos données restent chiffrées sur ce téléphone" })])]), fete.voeux,
    maj ? el("div", { classe: "info" }, [el("p", { texte: "Une nouvelle version de l'application est prête." }), bouton("maj", "Mettre à jour", maj, "sec")]) : null,
    zPack,
    el("div", { classe: "tuiles carres" }, [
      tuile("attestation", "Attestation de mission", b ? "Reprendre la saisie en cours" : "Remplir, signer, envoyer", () => aller("attestation")),
      tuile("requisitions", "Réquisitions", r ? "Reprendre la saisie en cours" : "Environnement, téléphonie, CHU, scellés, interprète", () => aller(r ? "req-saisie" : "requisitions")),
      tuile("pv", "PV d'interpellation", pv ? "Reprendre la saisie en cours" : "Interpellation et mise à disposition", () => aller("pv")),
      tuile("notes", "Notes", nn ? `${nn} à envoyer` : "Personne, véhicule, lieu, constatation", () => aller("notes")),
      tuile("photos", "Photos de terrain", np ? `${np} série${np > 1 ? "s" : ""} à envoyer` : "Prises ici, envoyées au poste", () => aller("photos")),
      tuile("scelles", "Scellés", ns ? `${ns} liste${ns > 1 ? "s" : ""} à envoyer` : "Relevés sur les lieux, avec photos", () => aller("scelles")),
      tuile("dossiers", "Dossiers à envoyer", n ? `${n} à envoyer` : "Rien en attente", () => aller("dossiers")),
      tuile("fiches", "Fichiers PJ", `${p.fiches.length} fiche${p.fiches.length > 1 ? "s" : ""}, trames et mémos compris`, () => aller("fiches", true)),
      tuile("garde-a-vue", "Garde à vue", "Registre, fiche de surveillance, message", () => aller("garde-a-vue")),
      tuile("cameras", "Caméras", "Autour de moi, responsables, réquisition des images", () => aller("cameras")),
      tuile("infractions", "Infractions", "Liste NATINF, textes, éléments constitutifs", () => aller("infractions")),
      tuile("sites", "Sites", "Accès rapides", () => aller("sites")),
      tuile("outils", "Outils", "Frais d'interprète", () => aller("outils")),
    ]),
    el("p", { classe: "aide", texte: `Pack du ${dateFr(p.creeLe, true)} · version ${VERSION}` }));
  return () => { quitte = true; retirerPack(); reglerVideoAccueil(film, false); };
}

export async function ecranOutils(zone, { aller }) {
  // Le message de garde à vue est dans la tuile Garde à vue.
  zone.append(el("h1", { texte: "Outils" }), el("div", { classe: "tuiles carres" }, [
    tuile("frais", "Frais d'interprète", "Calcul rapide", () => aller("frais")),
  ]));
}

const NOMS = { resana: "Résana", cyberaide: "CyberAIDE" };
export async function ecranSites(zone) {
  const liens = Object.entries((await pack()).liens || {}).filter(([, u]) => /^https?:\/\/[^\s/]+/i.test(u));
  zone.append(el("h1", { texte: "Sites" }), liens.length
    ? el("div", { classe: "tuiles carres" }, liens.map(([k, u]) => el("a", { classe: "tuile", href: u, target: "_blank", rel: "noopener noreferrer" }, [el("b", { texte: NOMS[k] || k }), el("small", { texte: new URL(u).hostname })])))
    : el("p", { texte: "Le pack ne contient aucun site." }));
}

async function reglageVisage(zone, e, rafraichir) {
  const titre = el("h2", { texte: "Ouverture par le visage ou l'empreinte" });
  if (await visage.active()) return [titre, el("p", { classe: "aide", texte: "Activée. Votre code ouvre toujours l'application." }), el("div", { classe: "actions" }, bouton("visage-non", "Désactiver", async () => { await visage.desactiver(); await rafraichir(); }, "sec"))];
  if (!(await visage.possible())) return [titre, el("p", { classe: "aide", texte: "Ce téléphone ou ce navigateur ne la propose pas." })];
  return [titre, el("p", { classe: "aide", texte: "Le téléphone crée une clé d'accès qui ouvre l'application. Votre code reste valable." }), el("div", { classe: "actions" }, bouton("visage-oui", "Activer", async () => {
    if (!(await demander(zone, "Deux points à savoir. Qui connaît le code de déverrouillage du téléphone pourra aussi ouvrir Procédia. Et Apple ou Google peut synchroniser cette clé entre vos appareils. Activer ?", "Activer"))) return;
    try { await visage.activer(); await rafraichir(); } catch (err) { console.error(err); e.dire(visage.MESSAGES[err.message] || visage.MESSAGES.echec, true); }
  }, "sec"))];
}

export async function ecranReglages(zone, { aller, recommencer }) {
  const e = etat();
  const pastilles = Object.entries(COULEURS).map(([c, nom]) => { const b = bouton("couleur-" + c, "", () => { choisirCouleur(c); pastilles.forEach(x => { x.ariaPressed = String(x === b); }); }); b.append(el("i"), nom); b.ariaPressed = String(c === couleur()); return b; });
  zone.append(el("h1", { texte: "Réglages du téléphone" }), el("h2", { texte: "Couleur" }), el("div", { classe: "couleurs" }, pastilles), el("h2", { texte: "Enquêteurs, unités, personnes requises" }), el("div", { classe: "actions" }, bouton("listes", "Voir et compléter les listes", () => aller("listes"), "sec")), ...(await reglageVisage(zone, e, () => aller("reglages"))), el("h2", { texte: "Ce téléphone" }), el("div", { classe: "actions" }, [
    bouton("pack", "Importer un nouveau pack", () => aller("pack"), "sec"), bouton("ordinateurs", "Mes ordinateurs", () => aller("ordinateurs"), "sec"), bouton("internet", "Envoi par internet", () => aller("internet"), "sec"),
    bouton("effacer", "Tout effacer sur ce téléphone", async () => {
      const n = (await nonEnvoyes()) + (await notes.aEnvoyer()).length;
      const np = (await photos.aEnvoyer()).length, ns = (await scelles.aEnvoyer()).length;
      const perdus = [n && `${n} dossier(s) ou note(s)`, np && `${np} série${np > 1 ? "s" : ""} de photos`, ns && `${ns} liste${ns > 1 ? "s" : ""} de scellés`].filter(Boolean);
      if (!(await demander(zone, perdus.length ? `${perdus.length > 1 ? perdus.slice(0, -1).join(", ") + " et " + perdus.at(-1) : perdus[0]} pas encore envoyé(s) seront perdus. Tout effacer ?` : "Réglages, fiches et dossiers seront effacés. Continuer ?", "Tout effacer", { danger: true }))) return;
      await toutEffacer(); await recommencer();
    }, "danger")]), e, el("p", { classe: "aide", texte: `Version ${VERSION}` }));
}
