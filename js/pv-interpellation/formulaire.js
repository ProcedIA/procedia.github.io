// Questionnaire du PV d'interpellation : six étapes, puis la relecture. Commun au poste et au téléphone, sans lien avec Procédia.
// La saisie reçue est modifiée sur place ; change() est appelé à chaque réponse et à chaque changement d'étape.
// Le PV de transport s'en sert aussi, avec ses propres règles et ses questions composées (listes, images).
import * as REGLES from "./regles.js";

export const el = (tag, props = {}, enfants = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === "texte") e.textContent = v; else if (k === "classe") e.className = v; else if (/^(data|aria)-/.test(k)) e.setAttribute(k, v); else e[k] = v; }
  for (const c of [].concat(enfants)) if (c != null) e.append(c);
  return e;
};
const bouton = (nom, texte, fn, classe = "btn") => el("button", { type: "button", classe, texte, "data-pvi": nom, onclick: fn });

// actions() : ce que l'écran propose une fois le PV relu (boutons, message), rendu sous l'aperçu.
// regles : { ETAPES, visible, manques, apercu }, et crochets(saisie) si le PV propose des phrases à compléter. completer(champ, élément) : ce qui s'ajoute sous une question, ou null. types : question composée → fonction (champ, saisie, outils) qui rend son élément.
export function monterFormulaire(zone, { saisie: s, etape = 0, change = () => {}, actions = () => [], regles = REGLES, prefixe = "pvi", types = {}, completer = () => null }) {
  const { ETAPES, visible, manques, apercu } = regles;
  let n = Math.min(Math.max(0, etape | 0), ETAPES.length), blocs = [];
  zone.classList.add("pvi");
  const aller = (i, cible) => { n = i; dessiner(); change(s, n); zone.scrollIntoView({ block: "start" }); (cible ? zone.querySelector(`#${prefixe}-${cible}`) : zone.querySelector("h2"))?.focus({ preventScroll: !cible }); };
  const montrer = () => { for (const [c, bloc] of blocs) bloc.hidden = !visible(c, s); };

  // o : l'objet qui reçoit la réponse (la saisie, ou un élément de liste) ; nom : ce qui distingue la question à l'écran.
  const poser = c => { const compose = types[c.outil || c.type]; return compose ? compose(c, s, { question, change: () => change(s, n), id: `${prefixe}-${c.k}` }) : question(c); };
  function question(c, o = s, nom = c.k) {
    const id = `${prefixe}-${nom}`, type = c.type || "texte", repondre = e => { o[c.k] = type === "case" ? e.target.checked : e.target.value; montrer(); change(s, n); };
    const commun = { id, oninput: repondre, onchange: repondre }, aide = c.aide ? el("small", { texte: c.aide }) : null;
    if (type === "case") return el("div", {}, el("label", { classe: "pvi-case" }, [el("input", { type: "checkbox", checked: o[c.k], ...commun }), el("span", {}, [c.titre, aide])]));
    const champ = type === "liste" ? el("select", { classe: "input", ...commun }, c.options.map(([value, texte]) => el("option", { value, texte })))
      : type === "long" ? el("textarea", { classe: "input", rows: c.rows || 8, maxLength: 20000, ...commun })
      : el("input", { classe: "input", type: { date: "date", heure: "time" }[type] || "text", autocomplete: "off", maxLength: 500, ...commun });
    champ.value = o[c.k];
    return el("div", { classe: type === "long" ? "pvi-large" : "" }, [el("label", { classe: "champ", htmlFor: id }, [c.titre, aide]), champ, completer(c, champ)]);
  }
  function relecture() {
    const m = manques(s), crochets = regles.crochets?.(s) || [], liens = (nom, l) => el("ul", {}, l.map(x => el("li", {}, bouton(nom + x.k, x.titre, () => aller(x.etape, x.k), "pvi-lien"))));
    return [el("h2", { texte: "Relecture", tabIndex: -1 }),
      m.length ? el("div", { classe: "pvi-manques" }, [el("p", { texte: "Questions sans réponse. Le PV peut être fait quand même : à leur place, il porte « … » ou une case vide." }), liens("manque-", m)]) : null,
      crochets.length ? el("div", { classe: "pvi-manques" }, [el("p", { texte: "Crochets à compléter. Le PV peut être fait quand même : ils y restent tels quels." }), liens("crochet-", crochets)]) : null,
      el("div", { classe: "pvi-apercu", "data-pvi": "apercu" }, apercu(s).flatMap(b => [el("h3", { texte: b.titre }), ...b.lignes.map(t => el("p", { texte: t }))])),
      ...[].concat(actions())];
  }
  function dessiner() {
    const fin = n === ETAPES.length, e = ETAPES[n];
    const pas = el("ol", { classe: "pvi-etapes" }, [...ETAPES.map(x => x.titre), "Relecture"].map((t, i) => el("li", {}, el("button", { type: "button", "data-pvi": "etape-" + i, texte: String(i + 1), title: t, "aria-label": `Étape ${i + 1} : ${t}`, ...(i === n ? { "aria-current": "step" } : {}), onclick: () => aller(i) }))));
    blocs = fin ? [] : e.champs.map(c => [c, poser(c)]);
    const corps = fin ? relecture() : [el("h2", { texte: e.titre, tabIndex: -1 }), el("div", { classe: "pvi-champs" }, blocs.map(b => b[1]))];
    zone.replaceChildren(pas, el("p", { classe: "aide", texte: `Étape ${n + 1} sur ${ETAPES.length + 1}` }), ...corps.filter(Boolean), el("div", { classe: "actions" }, [
      n ? bouton("precedent", "‹ Précédent", () => aller(n - 1), "btn sec") : null, fin ? null : bouton("suivant", n === ETAPES.length - 1 ? "Relire le PV" : "Suivant ›", () => aller(n + 1))]));
    montrer();
  }
  dessiner();
  return { aller, etape: () => n };
}
