// Écran « Relier à mon poste » : le premier ordinateur, ou un de plus.
import { el, bouton, etat, demander } from "./ui.js";
import { examinerLiaison, relier, relierEnPlus, lien, nomDe, MESSAGES } from "./liaison.js";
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
    if (x.deja) return choisirPlace(x);
    const principal = await lien();
    if (principal && principal.id !== x.lien.id) await relierEnPlus(x.lien); else await relier(x.lien);
    montrerCode(x, !principal || principal.id === x.lien.id);
  }
  // Un ordinateur est déjà relié : celui-ci s'ajoute, ou prend la place d'un autre.
  function choisirPlace(x) {
    const nom = x.lien.nom ? `« ${x.lien.nom} »` : "cet ordinateur", [principal, ...autres] = x.ordinateurs;
    zone.replaceChildren(el("h1", { texte: `Relier ${nom}` }),
      el("p", { texte: `Ce téléphone est déjà relié à ${x.ordinateurs.map(l => `« ${nomDe(l)} »`).join(" et ")}. Vous pouvez garder les deux : vous choisirez à chaque envoi.` }),
      el("div", { classe: "actions" }, [bouton("ajouter", "Ajouter cet ordinateur", async () => { await relierEnPlus(x.lien); montrerCode(x, false); }),
        ...autres.map((l, i) => bouton("remplacer-" + (i + 1), `Remplacer « ${nomDe(l)} »`, async () => { await relierEnPlus(x.lien, { remplace: l.id }); montrerCode(x, false); }, "sec")),
        bouton("remplacer-0", `Remplacer « ${nomDe(principal)} »`, async () => {
          if (!(await demander(zone, `Les réglages reçus de « ${nomDe(principal)} » seront effacés. Vos dossiers restent, mais ne pourront plus partir vers lui. Le remplacer ?`, "Remplacer", { danger: true }))) return;
          await relier(x.lien); montrerCode(x, true);
        }, "sec"), bouton("annuler", "Annuler", () => aller("ordinateurs"), "lien")]));
  }
  function montrerCode(x, principal) {
    zone.replaceChildren(el("h1", { texte: "Téléphone relié" }), el("p", { texte: "Recopiez ces six chiffres sur l'ordinateur, puis cliquez sur Confirmer :" }),
      el("p", { classe: "code-affiche", texte: x.code.slice(0, 3) + " " + x.code.slice(3), "data-code": x.code }),
      el("p", { classe: "aide", texte: principal ? "Ensuite, sur le poste, envoyez le pack à ce téléphone." : "Cet ordinateur peut aussi vous envoyer son pack : il remplacera les réglages en place. Ce n'est pas obligatoire." }),
      el("div", { classe: "actions" }, bouton("suite", "C'est fait", () => aller(principal ? "pack" : "ordinateurs"))));
  }
  zone.append(el("h1", { texte: "Relier à mon poste" }),
    el("p", { texte: "Sur l'ordinateur : Réglages › Téléphone › Afficher le QR code. Puis visez-le avec ce téléphone, depuis cette application." }), video, e, actions);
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
  zone.recevoirQr = recevoir;
  return eteindre;
}
