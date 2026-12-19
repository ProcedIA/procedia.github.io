// Écrans du code d'accès et consigne d'installation sur iPhone.
import { el, ajouter, bouton, etat, demander } from "./ui.js";
import * as visage from "./visage.js";
import { creer, ouvrir, attente, toutEffacer } from "./verrou.js";

const saisie = (id, titre, nouveau) => [el("label", { htmlFor: id, texte: titre }), el("input", { id, type: "password", autocomplete: nouveau ? "new-password" : "current-password", autocapitalize: "off", spellcheck: false })];
const marque = () => el("img", { classe: "logo-code", src: "/img/logo-blanc.png", alt: "Procédia" });
// Visage stylisé dans quatre coins de cadre, comme l'icône de reconnaissance faciale des téléphones.
const ICONE_VISAGE = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15V9a5 5 0 0 1 5-5h6M33 4h6a5 5 0 0 1 5 5v6M44 33v6a5 5 0 0 1-5 5h-6M15 44H9a5 5 0 0 1-5-5v-6"/><path d="M16 17v4M32 17v4M24 17v10h-2.5M17 32.5c4 3.5 10 3.5 14 0"/></svg>';
const surEntree = (c, b) => c.addEventListener("keydown", e => { if (e.key === "Enter") b.click(); });

export function ecranCreation(zone, { suite }) {
  const e = etat(), b = bouton("creer", "Choisir ce code", async () => {
    const [x, y] = zone.querySelectorAll("input");
    if ([...x.value].length < 6) return e.dire("Il faut au moins six caractères.", true);
    if (x.value !== y.value) return e.dire("Les deux codes sont différents.", true);
    e.dire("Création de l'espace chiffré…");
    try { await creer(x.value); } catch { return e.dire("L'espace chiffré n'a pas pu être créé. Vérifiez que le navigateur n'est pas en navigation privée.", true); }
    await suite();
  });
  zone.append(el("div", { classe: "bandeau-code" }, marque()), el("h1", { texte: "Bienvenue dans Procédia" }), el("p", { texte: "Choisissez un code d'accès pour ce téléphone. Il chiffre tout ce que l'application garde." }),
    el("p", { classe: "info", texte: "Ce code n'est enregistré nulle part. S'il est oublié, il faudra tout effacer sur ce téléphone et le relier de nouveau." }),
    ...saisie("code", "Code (six caractères au moins)", true), ...saisie("code2", "Le même code", true), e, el("div", { classe: "actions" }, b));
  surEntree(zone.querySelector("#code2"), b);
}

export async function ecranCode(zone, { suite, recommencer }) {
  const e = etat(), b = bouton("ouvrir", "Ouvrir", async () => {
    const c = zone.querySelector("#code");
    e.dire("Vérification…");
    try { await ouvrir(c.value); } catch (err) {
      c.value = ""; const s = Math.ceil(attente() / 1000);
      return e.dire(s > 0 ? `Trop d'essais. Attendez ${s > 90 ? Math.ceil(s / 60) + " minutes" : s + " secondes"}.` : err.message === "code-incorrect" ? "Code incorrect." : "L'espace chiffré n'a pas pu être ouvert.", true);
    }
    await suite();
  });
  const parVisage = (await visage.active()) ? bouton("visage", "", async () => {
    e.dire("");
    try { await visage.ouvrirParVisage(); } catch (err) { return e.dire(visage.MESSAGES[err.message] || visage.MESSAGES.echec, true); }
    await suite();
  }, "lien icone visage") : null;
  // Icône seule, sous le champ du code : son nom est dit aux lecteurs d'écran.
  if (parVisage) { parVisage.setAttribute("aria-label", "Ouvrir avec le visage ou l'empreinte"); parVisage.title = "Ouvrir avec le visage ou l'empreinte"; parVisage.innerHTML = ICONE_VISAGE; }
  ajouter(zone, el("div", { classe: "bandeau-code" }, marque()), ...saisie("code", "Code d'accès", false), parVisage && el("div", { classe: "par-visage" }, parVisage), e, el("div", { classe: "actions" }, [b,
    bouton("oubli", "Code oublié", async () => {
      if (!(await demander(zone, "Sans le code, rien ne peut être récupéré. Tout effacer sur ce téléphone, y compris les dossiers pas encore envoyés ?", "Tout effacer", { danger: true }))) return;
      if (!(await demander(zone, "Dernière confirmation : les dossiers non envoyés seront perdus.", "Oui, tout effacer", { danger: true }))) return;
      await toutEffacer(); await recommencer();
    }, "lien")]));
  surEntree(zone.querySelector("#code"), b);
  if (parVisage) b.className = "sec"; else zone.querySelector("#code").focus();
}

export function ecranInstallation(zone) {
  zone.append(el("div", { classe: "bandeau-code" }, marque()), el("h1", { texte: "Installer Procédia" }), el("p", { texte: "Sur iPhone et iPad, l'application s'ouvre depuis l'écran d'accueil. Dans Safari seul, le téléphone pourrait effacer vos dossiers." }),
    el("ol", {}, ["Touchez le bouton Partager de Safari.", "Choisissez « Sur l'écran d'accueil », puis Ajouter.", "Fermez Safari et ouvrez Procédia depuis l'écran d'accueil."].map(t => el("li", { texte: t }))));
}
