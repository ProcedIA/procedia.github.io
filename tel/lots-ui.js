// Zone « Envoyer au poste » d'une série de photos ou d'une liste de scellés : par internet, ou lot par lot en fichier.
import { el, bouton, etat, demander, dateFr } from "./ui.js";
import { accepte, pourquoiPas } from "./liaison.js";
import { choixDestination } from "./ordinateurs.js";
import { partager } from "./fichiers.js";
import { RETOURS } from "./envois.js";
import { reglage } from "./internet.js";
import { restants, estPartie } from "./lots.js";
import { message } from "/js/terrain/internet.js";
import { pluriel } from "/js/terrain/photos.js";

const ENSEMBLE = 40 * 1048576;

// nom : début des noms de boutons. envoi : creerEnvoi(). mots : { capacite, quoi, gardees, fiche, partie, renvoyer, annule, effacer(fiche) }.
// actif() : l'écran est toujours affiché. supprimee() : où aller une fois la fiche effacée.
// Rend { zone, dessiner, bientot, arreter } ; dessiner relit la fiche, bientot attend la fin de la frappe.
export function zoneEnvoi({ zone, id, nom, rangement, envoi, mots, actif, supprimee }) {
  const eEnvoi = etat(), zEnvoi = el("section", { "data-ph": "envoi" });
  let s = null, occupe = false, tour = 0;
  let minuteur = null;
  const bientot = () => { clearTimeout(minuteur); minuteur = setTimeout(() => { if (actif() && !occupe) dessiner().catch(x => console.error(x)); }, 500); };
  async function apresEnvoi() {
    s = (await rangement.trouver(id)) || s; if (!actif()) return;
    if (!estPartie(s, choix.vers.id)) return dessiner();
    await dessiner();
    eEnvoi.dire(mots.partie);
    if (await demander(zone, mots.effacer(s), "Effacer", { danger: true, non: "Garder" })) { await rangement.supprimerSerie(id); await supprimee(); }
  }
  let choix = null;
  async function dessiner() {
    if (occupe) return;
    const moi = ++tour; s = (await rangement.trouver(id)) || s;
    const c = await choixDestination(dessiner), recoit = await accepte(mots.capacite, c.vers), net = await reglage(), z = [];
    if (moi !== tour || !actif()) return;
    choix = c;
    if (!envoi.remplie(s)) return zEnvoi.replaceChildren();
    z.push(el("h2", { texte: c.plusieurs ? "Envoyer à un ordinateur" : "Envoyer au poste" }), ...c.vue);
    if (!recoit) {
      z.push(el("p", { classe: "alerte", "data-ph": "ancien", texte: (await pourquoiPas(mots.quoi, c.vers)) + " " + mots.gardees }));
      return zEnvoi.replaceChildren(...z);
    }
    if (estPartie(s, c.vers.id)) {
      z.push(el("p", { classe: "info", texte: `Envoyée le ${dateFr(s.envois[c.vers.id].quand, true)}. ${mots.renvoyer}` }), eEnvoi,
        el("div", { classe: "actions" }, bouton("renvoyer", "Tout renvoyer", async () => { await rangement.noterEnvoi(id, c.vers.id, () => undefined); await dessiner(); }, "sec")));
      return zEnvoi.replaceChildren(...z);
    }
    const plan = envoi.planifier(s, c.vers.id), reste = restants(plan), total = plan.lots.length, entame = plan.faits.length > 0;
    z.push(el("p", { classe: "aide", "data-ph": "lots", texte: `${entame ? `Envoi commencé : ${plan.faits.length} sur ${total}. Il reste ${pluriel(reste.length, "lot")}` : `${mots.fiche} part en ${pluriel(total, "lot")}`}, chiffré${reste.length > 1 ? "s" : ""} pour ${c.plusieurs ? "l'ordinateur choisi" : "votre poste"}. Une coupure ne fait refaire que le lot en cours.` }), eEnvoi);
    if (net) z.push(el("div", { classe: "actions" }, bouton(nom + "-internet", entame ? "Reprendre l'envoi par internet" : "Envoyer par internet", async () => {
      occupe = true; let erreur = null;
      try { await envoi.envoyerParInternet(id, c.vers, (n, t) => { if (actif()) eEnvoi.dire(`Envoi du lot ${n} sur ${t}… Gardez l'application ouverte.`); }); } catch (x) { console.error(x); erreur = x; }
      occupe = false; if (!actif()) return;
      if (!erreur) return apresEnvoi();
      await dessiner(); eEnvoi.dire(`${message(erreur)} Ce qui est déjà parti est noté : appuyez sur « Reprendre » pour la suite.`, true);
    })));
    // Par fichier : préparé d'avance, un téléphone refuse un partage lancé trop longtemps après l'appui.
    const n = reste[0]; let pret = null;
    const zFichier = el("div"), b = bouton(nom + "-fichier", total > 1 ? `Partager le lot ${n} sur ${total}` : "Partager le fichier", async () => {
      let f; try { f = await (pret ||= envoi.fichierLot(s, plan, n, c.vers)); } catch (x) { console.error(x); return eEnvoi.dire("Le fichier n'a pas pu être préparé.", true); }
      await partagerLots([f], [n]);
    }, net ? "sec" : "");
    async function partagerLots(fichiers, numeros) {
      const note = envoi.commencer(s, c.vers.id, plan); note.catch(x => console.error(x));   // sans attendre : le partage suit l'appui
      const res = await partager(fichiers.length > 1 ? fichiers : fichiers[0]); await note;
      if (res === "annule") return eEnvoi.dire(mots.annule);
      eEnvoi.dire(RETOURS[res]);
      if (await demander(zone, fichiers.length > 1 ? "Les fichiers sont-ils bien partis ?" : "Le fichier est-il bien parti ?", "Oui")) { await envoi.noterLots(id, c.vers.id, plan, numeros); eEnvoi.dire(""); await apresEnvoi(); }
    }
    zFichier.append(el("p", { classe: "aide", texte: net ? "Ou par fichier (courriel, AirDrop, partage à proximité) :" : "Par courriel, AirDrop ou partage à proximité. Chaque lot tient dans un courriel." }), el("div", { classe: "actions" }, b));
    // Tous ensemble : pour AirDrop ou le partage à proximité, trop lourd pour un courriel. À préparer d'abord, puis à partager.
    const lourd = reste.reduce((t, k) => t + plan.lots[k - 1].reduce((m, x) => m + x.fin - x.debut, 0), 0);
    if (reste.length > 1 && lourd <= ENSEMBLE) zFichier.append(bouton(nom + "-ensemble", `Partager les ${reste.length} lots ensemble (sans courriel)`, async x => {
      if (!x.prets) { eEnvoi.dire("Préparation…"); const cache = {}, l = []; for (const k of reste) l.push(await envoi.fichierLot(s, plan, k, c.vers, cache)); if (!actif()) return; x.prets = l; x.textContent = `Les ${reste.length} lots sont prêts : les partager`; return eEnvoi.dire(""); }
      await partagerLots(x.prets, reste);
    }, "sec"));
    z.push(zFichier); zEnvoi.replaceChildren(...z);
    if (!net) { pret = envoi.fichierLot(s, plan, n, c.vers); pret.catch(() => { pret = null; }); }
  }
  return { zone: zEnvoi, dessiner, bientot, arreter: () => clearTimeout(minuteur) };
}
