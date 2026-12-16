// Écran « Relier à mon poste ».
import { el, bouton, etat, demander } from "./ui.js";
import { examinerLiaison, relier, lien, MESSAGES } from "./liaison.js";
import { filmer, lirePhoto, qrPossible } from "./lecture-qr.js";
import { choisirFichier } from "./fichiers.js";

export async function ecranLiaison(zone, { aller }) {
  const e = etat(), video = el("video", { classe: "camera", hidden: true }), actions = el("div", { classe: "actions" });
  let arreter = null, traite = false;
  const eteindre = () => { arreter?.(); arreter = null; video.hidden = true; };
  async function recevoir(texte) {
    if (traite) return; traite = true;
    let x;
    try { x = await examinerLiaison(texte); } catch (err) { e.dire(MESSAGES[err.message] || "QR code illisible.", true); traite = false; return; }
    eteindre();
    if (x.deja && !(await demander(zone, "Ce téléphone est déjà relié à un autre poste. Le relier à celui-ci efface les réglages reçus. Vos dossiers restent, mais ne pourront plus partir vers l'ancien poste.", "Relier à ce poste"))) { traite = false; return; }
    await relier(x.lien);
    zone.replaceChildren(el("h1", { texte: "Téléphone relié" }), el("p", { texte: "Recopiez ces six chiffres sur le poste, puis cliquez sur Confirmer :" }),
      el("p", { classe: "code-affiche", texte: x.code.slice(0, 3) + " " + x.code.slice(3), "data-code": x.code }),
      el("p", { classe: "aide", texte: "Ensuite, sur le poste, envoyez le pack à ce téléphone." }), el("div", { classe: "actions" }, bouton("suite", "C'est fait", () => aller("pack"))));
  }
  zone.append(el("h1", { texte: "Relier à mon poste" }),
    el("p", { texte: "Sur le poste : Réglages › Téléphone › Afficher le QR code. Puis visez-le avec ce téléphone, depuis cette application." }), video, e, actions);
  if (!(await qrPossible())) { e.dire("Ce téléphone ne sait pas lire les QR codes avec cette version de l'application.", true); }
  else actions.append(
    bouton("camera", "Scanner le QR code", async () => {
      traite = false; eteindre();
      try { video.hidden = false; arreter = await filmer(video, recevoir); e.dire("Visez le QR code affiché sur le poste."); }
      catch { video.hidden = true; e.dire("La caméra n'est pas autorisée ou pas disponible. Prenez plutôt le QR code en photo.", true); }
    }),
    bouton("photo", "Prendre le QR code en photo", async () => {
      const f = await choisirFichier("image/*", { capture: "environment" }); if (!f) return;
      traite = false;
      try { await recevoir(await lirePhoto(f)); } catch { e.dire("Aucun QR code lisible sur cette photo. Approchez-vous et évitez les reflets.", true); }
    }, "sec"));
  if (await lien()) actions.append(bouton("retour", "Retour", () => aller("accueil"), "sec"));
  zone.recevoirQr = recevoir;
  return eteindre;
}
