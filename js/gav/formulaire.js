// Écran de saisie du message de garde à vue, avec l'aperçu du texte. Commun au poste et au téléphone, sans lien avec Procédia.
import { CADRES, DROITS, texteMessage, manquesMessage } from "./message.js";

const el = (tag, props = {}, enfants = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === "texte") e.textContent = v; else if (k === "classe") e.className = v; else if (/^(data|aria)-/.test(k)) e.setAttribute(k, v); else e[k] = v; }
  for (const c of [].concat(enfants)) if (c != null) e.append(c);
  return e;
};
const deux = n => String(n).padStart(2, "0");

// La saisie reçue est modifiée sur place. boutons : ce que l'écran propose sous l'aperçu.
export function monterMessage(zone, { saisie: s, change = () => {}, boutons = [], maintenant = () => new Date() }) {
  const apercu = el("div", { classe: "gav-apercu", "data-gav": "apercu" }), manque = el("p", { classe: "aide", "data-gav": "manque" });
  const suivre = () => { apercu.textContent = texteMessage(s); const m = manquesMessage(s); manque.textContent = m.length ? "Pas encore renseigné : " + m.join(", ") + "." : "Tout est renseigné."; };
  const note = () => { suivre(); change(s); };
  function champ(k, titre, props = {}, aide) {
    const id = "gav-" + k, x = el(props.rows ? "textarea" : "input", { classe: "input", id, autocomplete: "off", ...props });
    x.value = s[k]; for (const ev of ["input", "change"]) x.addEventListener(ev, () => { if (s[k] !== x.value) { s[k] = x.value; note(); } });
    return el("div", {}, [el("label", { classe: "champ", htmlFor: id }, [titre, aide ? el("small", { texte: aide }) : null]), x]);
  }
  // Un second appui sur la réponse choisie l'annule.
  function choix(k, titre, options) {
    const b = options.map(([v, t]) => el("button", { type: "button", texte: t, "data-gav": `${k}-${v}`, "aria-pressed": String(s[k] === v), onclick: () => { s[k] = s[k] === v ? "" : v; b.forEach((x, i) => x.setAttribute("aria-pressed", String(s[k] === options[i][0]))); note(); } }));
    return el("div", { classe: "gav-choix", role: "group", "aria-label": titre }, [el("span", { texte: titre }), el("div", {}, b)]);
  }
  const jour = champ("jour", "Date du placement", { type: "date" }), heure = champ("heure", "Heure du placement", { type: "time" });
  const poser = el("button", { type: "button", classe: "btn sec petit", texte: "Maintenant", "data-gav": "maintenant", onclick: () => {
    const d = maintenant(); s.jour = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`; s.heure = `${deux(d.getHours())}:${deux(d.getMinutes())}`;
    jour.querySelector("input").value = s.jour; heure.querySelector("input").value = s.heure; note();
  } });
  zone.classList.add("gav");
  zone.replaceChildren(
    el("div", { classe: "gav-champs" }, [champ("personne", "Personne placée en garde à vue", { maxLength: 200 }, "NOM Prénom"), champ("neLe", "Date de naissance", { maxLength: 100, placeholder: "JJ/MM/AAAA" }), jour, heure]),
    el("div", { classe: "actions" }, poser),
    champ("faits", "Faits", { rows: 3, maxLength: 2000 }),
    el("div", { classe: "gav-champs" }, [champ("dateFaits", "Date des faits", { maxLength: 200, placeholder: "JJ/MM/AAAA, ou une période" }), champ("reference", "Référence de procédure", { maxLength: 200 })]),
    choix("cadre", "Cadre d'enquête", CADRES), ...DROITS.map(([k, t]) => choix(k, t, [["oui", "Oui"], ["non", "Non"]])),
    el("h3", { texte: "Message" }), apercu, manque, el("div", { classe: "actions" }, boutons));
  suivre();
}
