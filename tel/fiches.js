// Actes réflexes, trames et mémos reçus dans le pack. Les coches ne sont pas gardées.
import { el, ajouter, bouton, champ } from "./ui.js";
import { pack } from "./liaison.js";
import { afficherPdf } from "./pdf-vue.js";
import { rechercherFiches, etapes } from "/js/fiches-lecture.js";
import { nettoyerHtml } from "/js/html-sur.js";
import { depuisB64 } from "/js/coffre.js";

const completer = f => ({ ...f, titre: f.titre || "(sans titre)", theme: f.theme || "", description: f.description || "" });
let recherche = "";

export async function ecranFiches(zone, { aller }) {
  const toutes = (await pack()).fiches.map(completer), liste = el("div");
  const afficher = () => liste.replaceChildren(...[["acte", "Actes réflexes"], ["outil", "Trames et mémos"]].flatMap(([type, titre]) => {
    const l = rechercherFiches(toutes, type, recherche);
    return l.length ? [el("h2", { texte: titre }), el("div", { classe: "tuiles" }, l.map(f => {
      const b = el("button", { type: "button", classe: "tuile", "data-fiche": f.id }, [el("b", { texte: f.titre }), el("small", { texte: [f.theme, f.description].filter(Boolean).join(" · ") })]);
      b.addEventListener("click", () => aller("fiche", f.id)); return b;
    }))] : [];
  }), ...(toutes.length ? [] : [el("p", { texte: "Le pack ne contient aucune fiche. Choisissez-les sur le poste, puis renvoyez le pack." })]));
  zone.append(el("h1", { texte: "Actes réflexes" }), ...champ("recherche", "Rechercher", { type: "search", value: recherche, oninput: e => { recherche = e.target.value; afficher(); } }), liste, bouton("retour", "Retour", () => { recherche = ""; return aller("accueil"); }, "sec"));
  afficher();
}

export async function ecranFiche(zone, { aller }, id) {
  const f = (await pack()).fiches.map(completer).find(x => x.id === id);
  if (!f) return aller("fiches");
  const corps = el("div", { classe: "fiche" });
  ajouter(zone, bouton("retour", "← Les fiches", () => aller("fiches"), "lien"), el("h1", { texte: f.titre }), f.description ? el("p", { classe: "aide", texte: f.description }) : null, corps);
  if (f.resume) corps.append(el("div", { classe: "info", style: "white-space:pre-line", texte: f.resume }));
  if (f.html) {
    const d = el("div", { classe: "defile" }); d.innerHTML = nettoyerHtml(f.html); corps.append(d);
  } else if (f.original && f.original.mime === "application/pdf") {
    const d = el("div", {}, el("p", { classe: "aide", texte: "Ouverture du document…" })); corps.append(d);
    await afficherPdf(d, depuisB64(f.original.base64)).catch(e => { console.error(e); d.replaceChildren(el("p", { classe: "erreur", texte: "Ce document n'a pas pu être affiché." })); });
  } else if (f.type === "acte" && f.contenu && !f.texte) {
    corps.append(...etapes(f.contenu).map(t => el("label", { classe: "etape" }, [el("input", { type: "checkbox" }), el("span", { texte: t })])));
  } else corps.append(el("p", { style: "white-space:pre-wrap", texte: f.texte || f.contenu || "Cette fiche est vide." }));
}
