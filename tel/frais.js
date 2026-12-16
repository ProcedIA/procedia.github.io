// Frais d'interprète : calcul rapide avec le barème du poste. Rien n'est enregistré.
import { el, bouton, champ, aujourdhui } from "./ui.js";
import { pack } from "./liaison.js";
import { fraisMission, controlerLigne, BAREME_DEFAUT } from "/js/interpretariat/calcul.js";

const euros = x => x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

export async function ecranFrais(zone, { aller }) {
  const b = (await pack()).bareme, bareme = b && b.tarifs ? { ...BAREME_DEFAUT, ...b } : BAREME_DEFAUT, sortie = el("div", { role: "status" });
  const v = id => zone.querySelector("#" + id).value;
  const calculer = () => {
    const l = { date: v("f-date"), debut: v("f-debut"), fin: v("f-fin"), procedure: "-", type: "Interprétariat" };
    if (!l.date || !l.debut || !l.fin) return sortie.replaceChildren(el("p", { classe: "aide", texte: "Indiquez la date, l'heure de début et l'heure de fin." }));
    const r = fraisMission(l, bareme);
    if (!r) return sortie.replaceChildren(el("p", { classe: "erreur", texte: /fin ≤ début/.test(controlerLigne(l).texte) ? "L'heure de fin doit être après l'heure de début. Une mission qui passe minuit se calcule en deux fois." : "Date ou heure non valable." }));
    sortie.replaceChildren(el("p", { classe: "total", texte: euros(r.total), "data-total": r.total }), el("dl", {}, [["Jour", r.typeJour], ["Heures dues", r.heures.toLocaleString("fr-FR", { maximumFractionDigits: 2 })], ["1re heure", euros(r.premiere)], ["Suivantes", euros(r.suivantes)]].flatMap(([t, x]) => [el("dt", { texte: t }), el("dd", { texte: x })])));
  };
  zone.append(el("h1", { texte: "Frais d'interprète" }), ...champ("f-date", "Date", { type: "date", value: aujourdhui() }),
    el("div", { classe: "deux" }, [el("div", {}, champ("f-debut", "Début", { type: "time" })), el("div", {}, champ("f-fin", "Fin", { type: "time" }))]), sortie,
    el("p", { classe: "aide", texte: "Interprétariat seul, hors repas, nuitées et déplacements." + (b ? "" : " Barème d'origine : le pack n'en contient pas.") }), bouton("retour", "Retour", () => aller("accueil"), "sec"));
  zone.addEventListener("input", calculer); calculer();
}
