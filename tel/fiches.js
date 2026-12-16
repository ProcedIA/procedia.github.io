// Actes réflexes, trames et mémos reçus dans le pack. Les coches ne sont pas gardées.
import { el, ajouter, bouton, champ } from "./ui.js";
import { pack } from "./liaison.js";
import { afficherPdf } from "./pdf-vue.js";
import { lireTexte } from "./pdf-texte.js";
import { rendreLisible } from "./tableaux-lisibles.js";
import { rechercherFiches, etapes } from "/js/fiches-lecture.js";
import { nettoyerHtml } from "/js/html-sur.js";
import { depuisB64 } from "/js/coffre.js";

const completer = f => ({ ...f, titre: f.titre || "(sans titre)", theme: f.theme || "", description: f.description || "" });
let recherche = "";

// La recherche reste en place au retour d'une fiche, et repart de zéro depuis l'accueil.
export async function ecranFiches(zone, { aller }, neuve) {
  if (neuve) recherche = "";
  const toutes = (await pack()).fiches.map(completer), liste = el("div");
  const afficher = () => liste.replaceChildren(...[["acte", "Actes réflexes"], ["outil", "Trames et mémos"]].flatMap(([type, titre]) => {
    const l = rechercherFiches(toutes, type, recherche);
    return l.length ? [el("h2", { texte: titre }), el("div", { classe: "tuiles" }, l.map(f => {
      const b = el("button", { type: "button", classe: "tuile", "data-fiche": f.id }, [el("b", { texte: f.titre }), el("small", { texte: [f.theme, f.description].filter(Boolean).join(" · ") })]);
      b.addEventListener("click", () => aller("fiche", f.id)); return b;
    }))] : [];
  }), ...(toutes.length ? [] : [el("p", { texte: "Le pack ne contient aucune fiche. Choisissez-les sur le poste, puis renvoyez le pack." })]));
  zone.append(el("h1", { texte: "Actes réflexes" }), ...champ("recherche", "Rechercher", { type: "search", value: recherche, oninput: e => { recherche = e.target.value; afficher(); } }), liste);
  afficher();
}

// Passe du texte retranscrit au document d'origine, et retour. montrer(zone) dessine l'original à la première demande.
function original(texte, montrer) {
  const z = el("div", { hidden: true });
  return [bouton("original", "Voir l'original", async b => {
    const voir = z.hidden;
    z.hidden = !voir; texte.hidden = voir; b.textContent = voir ? "Revenir au texte" : "Voir l'original";
    if (voir && !z.childElementCount) await montrer(z);
  }, "sec"), z];
}

export async function ecranFiche(zone, { aller }, id) {
  const f = (await pack()).fiches.map(completer).find(x => x.id === id);
  if (!f) return aller("fiches");
  const corps = el("div", { classe: "fiche" });
  ajouter(zone, el("h1", { texte: f.titre }), f.description ? el("p", { classe: "aide", texte: f.description }) : null, corps);
  if (f.resume) corps.append(el("div", { classe: "info", style: "white-space:pre-line", texte: f.resume }));
  if (f.html) {
    const propre = () => { const d = el("div"); d.innerHTML = nettoyerHtml(f.html); return d; }, d = rendreLisible(propre());
    corps.append(d);
    if (propre().querySelector("table")) corps.append(...original(d, async z => { const o = propre(); o.className = "defile"; z.replaceChildren(o); }));
  } else if (f.original && f.original.mime === "application/pdf") {
    const d = el("div", {}, el("p", { classe: "aide", texte: "Ouverture du document…" })); corps.append(d);
    const octets = depuisB64(f.original.base64), pages = z => afficherPdf(z, octets).catch(e => { console.error(e); z.replaceChildren(el("p", { classe: "erreur", texte: "Ce document n'a pas pu être affiché." })); });
    const lu = await lireTexte(octets).catch(e => { console.error(e); return null; });
    // Document numérisé, sans texte : seules ses pages peuvent être montrées.
    if (!lu || lu.vides.length === lu.pages) { await pages(d); if (lu) d.before(el("p", { classe: "info", texte: "Ce document est une image : son texte ne peut pas être repris. Sur le poste, remplacez-le par sa version d'origine (.odt, Word ou PDF avec texte)." })); return; }
    d.replaceChildren(rendreLisible(lu.corps));
    const aVoir = [...lu.vides, ...lu.images].sort((a, b) => a - b);
    if (aVoir.length) d.before(el("p", { classe: "info", texte: `${aVoir.length > 1 ? "Les pages" : "La page"} ${aVoir.join(", ")} ${aVoir.length > 1 ? "contiennent" : "contient"} une image : elle se voit dans l'original.` }));
    corps.append(...original(d, pages));
  } else if (f.type === "acte" && f.contenu && !f.texte) {
    corps.append(...etapes(f.contenu).map(t => el("label", { classe: "etape" }, [el("input", { type: "checkbox" }), el("span", { texte: t })])));
  } else corps.append(el("p", { style: "white-space:pre-wrap", texte: f.texte || f.contenu || "Cette fiche est vide." }));
}
