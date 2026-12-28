// Enchaînement des écrans. Un seul écran à la fois ; au verrouillage, tout est retiré de la page.
import { el, bouton, cadenas, roue } from "./ui.js";
import { VERSION } from "./version.js";
import { existe, surVerrou, verrouiller } from "./verrou.js";
import { estOuvert } from "/js/stockage.js";
import { lien, pack } from "./liaison.js";
import { aPartager } from "./dossiers.js";
import { brancherBrouillon, oublier, derniereSaisie } from "./brouillon.js";
import { ecranCreation, ecranCode } from "./code-ui.js";
import { ecranLiaison } from "./liaison-ui.js";
import { ecranOrdinateurs } from "./ordinateurs.js";
import { ecranPack } from "./pack-ui.js";
import { ecranAccueil, ecranSites, ecranReglages, ecranOutils } from "./accueil.js";
import { ecranFiches, ecranFiche } from "./fiches.js";
import { ecranGav } from "./gav.js";
import { ecranInfractions } from "./infractions.js";
import { ecranCameras, ecranCamera, ecranCameraSaisie } from "./cameras.js";
import { ecranGardeAVue } from "./garde-a-vue.js";
import { ecranFrais } from "./frais.js";
import { ecranAttestation } from "./attestation.js";
import { ecranRequisitions, ecranFamille, ecranSaisie } from "./requisitions.js";
import { ecranPv } from "./pv-interpellation.js";
import { ecranNotes, ecranNote } from "./notes.js";
import { ecranPhotos, ecranSerie, reprendreEnAttente } from "./photos.js";
import * as scelles from "./scelles.js";
import { ecranListes, ecranListe, ecranEntree } from "./carnet-ui.js";
import { ecranDossiers, ecranArchives, ecranDossier } from "./envois.js";
import { ecranInternet } from "./internet.js";
import { cloche, verifierPack, demarrerCloche, oublierCloche } from "./cloche.js";

const ECRANS = { liaison: ecranLiaison, ordinateurs: ecranOrdinateurs, pack: ecranPack, accueil: ecranAccueil, sites: ecranSites, reglages: ecranReglages, listes: ecranListes, liste: ecranListe, entree: ecranEntree, fiches: ecranFiches, fiche: ecranFiche, outils: ecranOutils, gav: ecranGav, infractions: ecranInfractions, cameras: ecranCameras, "garde-a-vue": ecranGardeAVue, camera: ecranCamera, "camera-saisie": ecranCameraSaisie, frais: ecranFrais, attestation: ecranAttestation, requisitions: ecranRequisitions, "req-famille": ecranFamille, "req-saisie": ecranSaisie, pv: ecranPv, notes: ecranNotes, note: ecranNote, photos: ecranPhotos, "photos-serie": ecranSerie, scelles: scelles.ecranListesScelles, "scelles-liste": scelles.ecranListeScelles, scelle: scelles.ecranScelle, dossiers: ecranDossiers, archives: ecranArchives, dossier: ecranDossier, internet: ecranInternet };

// Écrans de saisie, et la case où chacun garde la sienne.
const SAISIES = { attestation: "attestation", "req-saisie": "requisition", pv: "pv", note: "note", gav: "gav" };
// Écran du dessus, pour le bouton Retour. Sans mention : l'accueil.
const PARENTS = { camera: "cameras", "camera-saisie": "cameras", gav: "garde-a-vue", frais: "outils", note: "notes", "photos-serie": "photos", "scelles-liste": "scelles", scelle: "scelles", "req-famille": "requisitions", "req-saisie": "requisitions", fiche: "fiches", dossier: "dossiers", archives: "dossiers", listes: "reglages", liste: "listes", entree: "listes", pack: "reglages", ordinateurs: "reglages", internet: "reglages", liaison: "ordinateurs" };
const logo = () => el("picture", { classe: "marque" }, ["symbole", "mot"].map(n => [el("img", { classe: n + " clair", src: `/img/${n}-noir.png`, alt: n === "mot" ? "Procédia" : "" }), el("img", { classe: n + " sombre", src: `/img/${n}-blanc.png`, alt: "" })]).flat());

export function monter(racine) {
  let quitter = null, passage = 0, demande = 0, nomCourant = "", retour = null, retirerCloche = null;
  const ctx = { aller, recommencer: ecranVerrou, nom: () => nomCourant, surRetour: fn => { retour = fn; },
    // Témoin d'un travail long : faux dès qu'un autre écran est demandé, sans attendre qu'il s'affiche.
    temoin: () => { const d = demande; return () => d === demande; } };

  // En haut de chaque écran : Retour, Accueil, Verrouiller. Tant que le téléphone n'est pas prêt, il n'y a nulle part où revenir.
  function tete(nom, pret) {
    if (!estOuvert()) return [];
    const gauche = nom === "accueil" ? el("div", { classe: "marque" }, [logo(), el("small", { classe: "version", texte: "v" + VERSION.split("-")[0] })]) : el("div", { classe: "retours" }, pret ? [bouton("retour", "‹ Retour", () => retour(), "sec"), bouton("accueil", "Accueil", () => aller("accueil"), "sec")] : []);
    const c = pret ? cloche(() => aller("pack")) : null;
    if (c) { retirerCloche = c.retirer; verifierPack().catch(() => {}); }
    return [el("div", { classe: "tete" }, [gauche, el("div", { classe: "tete-droite" }, [c, nom === "reglages" ? null : roue(() => aller("reglages")), cadenas(verrouiller)])])];
  }
  async function poser(nom, fn, arg, pret = false) {
    const n = ++passage;
    try { quitter?.(); } catch (e) { console.error(e); }
    quitter = null; nomCourant = nom; retour = () => aller(PARENTS[nom] || "accueil");
    retirerCloche?.(); retirerCloche = null;
    const zone = el("main", { "data-ecran": nom });
    racine.replaceChildren(...tete(nom, pret), zone);
    window.scrollTo(0, 0);
    let q;
    try { q = await fn(zone, ctx, arg); } catch (e) { console.error(e); if (n === passage) issue(zone, nom); }
    // Écran quitté pendant qu'il se préparait : sa caméra ou ses adresses temporaires sont rendues aussitôt.
    if (typeof q === "function") { if (n === passage) quitter = q; else q(); }
  }
  // Un écran qui échoue laisse toujours une sortie : les dossiers signés doivent rester accessibles.
  function issue(zone, nom) {
    zone.replaceChildren(el("h1", { texte: "Cet écran n'a pas pu s'ouvrir" }), el("p", { classe: "erreur", texte: "Vos dossiers signés sont toujours là." }), el("div", { classe: "actions" }, estOuvert() ? [
      bouton("issue-accueil", "Accueil", () => aller("accueil")), bouton("issue-dossiers", "Dossiers signés", () => aller("dossiers"), "sec"), bouton("issue-pack", "Importer un nouveau pack", () => aller("pack"), "sec"),
      SAISIES[nom] ? bouton("issue-effacer", "Effacer la saisie en cours", async () => { await oublier(SAISIES[nom]); await aller(nom === "req-saisie" ? "requisitions" : nom); }, "danger") : null] : bouton("issue-code", "Réessayer", ecranVerrou)));
  }
  async function aller(nom, arg) {
    if (!estOuvert()) return ecranVerrou();
    const d = ++demande;
    const relie = !!(await lien()), pret = relie && !!(await pack());
    if (nom !== "liaison" && !relie) nom = "liaison";
    else if (!["liaison", "ordinateurs", "pack"].includes(nom) && !pret) nom = "pack";
    if (!estOuvert()) return;   // verrouillé entre-temps : la page du code est déjà là
    if (d !== demande) return;   // autre écran demandé pendant la lecture du stockage : le dernier appui l'emporte
    return poser(nom, ECRANS[nom], arg, pret);
  }
  // Après l'ouverture : la saisie en cours, sinon l'envoi dont on n'a pas dit s'il était parti, sinon l'accueil.
  // Photos prises alors que l'application s'était refermée : rangées avant tout. Puis le scellé resté à l'écran.
  const suite = async () => { const ph = await reprendreEnAttente().catch(e => { console.error(e); return null; }); if (ph) return aller("photos-serie", ph); const sc = await scelles.aReprendre().catch(e => { console.error(e); return null; }); if (sc) return aller("scelle", sc); const n = await derniereSaisie(); if (n) return aller(Object.keys(SAISIES).find(k => SAISIES[k] === n)); const d = await aPartager(); return d ? aller("dossier", d.id) : aller("accueil"); };
  async function ecranVerrou() { return (await existe()) ? poser("code", ecranCode, null) : poser("creation", ecranCreation, null); }
  ctx.suite = suite;
  demarrerCloche();
  const retirer = [brancherBrouillon(), surVerrou(() => { retirerCloche?.(); retirerCloche = null; oublierCloche(); racine.replaceChildren(); ecranVerrou().catch(e => console.error(e)); })];
  return { aller, demarrer: ecranVerrou, nom: () => nomCourant, demonter: () => { try { quitter?.(); } catch { /* déjà quitté */ } retirerCloche?.(); oublierCloche(); retirer.forEach(f => f()); racine.replaceChildren(); } };
}
