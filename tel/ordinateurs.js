// Écran « Mes ordinateurs », et choix de l'ordinateur vers qui un envoi part.
import { el, ajouter, bouton, champ, etat, demander } from "./ui.js";
import { liens, nomDe, destination, choisirDestination, renommer, retirerLien } from "./liaison.js";

// Liste « Envoyer vers », et nom à mettre dans le bouton. Avec un seul ordinateur : pas de liste, « mon poste ».
export async function choixDestination(surChange) {
  const l = await liens(), vers = await destination();
  if (l.length < 2) return { vers, plusieurs: false, vue: [], nom: "mon poste" };
  const vue = champ("vers", "Envoyer vers", { options: l.map(x => [x.id, nomDe(x)]) });
  vue[1].value = vers.id;
  vue[1].addEventListener("change", async () => { try { await choisirDestination(vue[1].value); await surChange(); } catch (e) { console.error(e); } });
  return { vers, plusieurs: true, principal: l[0].id, vue, nom: `« ${nomDe(vers)} »` };
}

export async function ecranOrdinateurs(zone, { aller }) {
  const tous = await liens(), plusieurs = tous.length > 1;
  const carte = (l, i) => {
    const e = etat(), id = "nom-" + i, [titre, saisie] = champ(id, "Nom", { maxLength: 40, value: nomDe(l) });
    return el("section", { classe: "ordinateur", "data-ordinateur": String(i) }, [el("h2", { texte: nomDe(l) }),
      el("p", { classe: "aide", texte: i ? "Reçoit vos dossiers et vos notes, et peut vous envoyer son pack." : plusieurs ? "Vos réglages et vos fiches viennent de son dernier pack. Reçoit vos dossiers et vos notes." : "Fournit vos réglages et vos fiches, et reçoit vos dossiers et vos notes." }),
      titre, saisie, e, el("div", { classe: "actions" }, [
        bouton("renommer-" + i, "Enregistrer ce nom", async () => { if (!saisie.value.trim()) return e.dire("Indiquez un nom.", true); await renommer(l.id, saisie.value); await aller("ordinateurs"); }, "sec"),
        i ? bouton("retirer-" + i, "Retirer", async () => {
          if (!(await demander(zone, `Ne plus rien envoyer à « ${nomDe(l)} » ? Vos dossiers restent sur ce téléphone.`, "Retirer", { danger: true }))) return;
          await retirerLien(l.id); await aller("ordinateurs");
        }, "danger") : null].filter(Boolean))]);
  };
  ajouter(zone, el("h1", { texte: "Mes ordinateurs" }), el("p", { classe: "aide", texte: "Ce téléphone peut envoyer à plusieurs ordinateurs, par exemple celui du service et celui que vous emportez. Chacun peut vous envoyer son pack : le dernier reçu remplace le précédent." }),
    ...tous.map(carte), el("h2", { texte: "Un autre ordinateur" }), el("div", { classe: "actions" }, bouton("liaison", "Relier un ordinateur", () => aller("liaison"))));
}
