// Message de garde à vue sur le téléphone : même saisie que sur le poste, puis copie ou partage du texte.
import { el, ajouter, bouton, etat, demander } from "./ui.js";
import { garder, reprendre, oublier } from "./brouillon.js";
import { pendantAction } from "./verrou.js";
import { nouveauMessage, controlerMessage, texteMessage, estVide } from "/js/gav/message.js";
import { monterMessage } from "/js/gav/formulaire.js";

export async function ecranGav(zone, { aller }) {
  const saisie = controlerMessage((await reprendre("gav"))?.saisie || nouveauMessage()), corps = el("div"), e = etat();
  // fini : message déjà copié ou partagé. Il reste relisible, mais ne s'ouvre plus tout seul au déverrouillage.
  const note = fini => garder({ saisie: { ...saisie }, fini }, "gav");
  const partage = typeof navigator.share === "function";
  ajouter(zone, el("h1", { texte: "Message de garde à vue" }), corps, e);
  monterMessage(corps, { saisie, change: () => { e.dire(""); note(false); }, boutons: [
    partage ? bouton("partager-gav", "Partager le message", async () => {
      try { await pendantAction(() => navigator.share({ text: texteMessage(saisie) })); note(true); } catch (x) { if (x?.name !== "AbortError") e.dire("Le partage n'a pas abouti. Copiez le message.", true); }
    }) : null,
    bouton("copier-gav", "Copier le message", async () => { try { await navigator.clipboard.writeText(texteMessage(saisie)); note(true); e.dire("Message copié : collez-le dans votre messagerie."); } catch { e.dire("Copie impossible : sélectionnez le texte ci-dessus.", true); } }, partage ? "sec" : ""),
    bouton("nouveau-gav", "Nouveau message", async () => { if (!estVide(saisie) && !(await demander(zone, "Effacer ce message et en commencer un autre ?", "Effacer", { danger: true }))) return; await oublier("gav"); await aller("gav"); }, "sec"),
  ].filter(Boolean) });
}
