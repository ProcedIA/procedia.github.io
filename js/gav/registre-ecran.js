// Onglet « Registre » : les champs à gauche, la feuille à droite, remplie à chaque frappe.
import { TYPES, MOTIFS, FOUILLES, BANDEAUX, deroulement, texteLigne, blocsRegistre, manquesRegistre, ajouterPeriode } from "./registre.js";
import { boutonChoix } from "../infractions/choisir.js";

export const el = (tag, props = {}, enfants = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null) continue; if (k === "texte") e.textContent = v; else if (k === "classe") e.className = v; else if (/^(data|aria)-/.test(k) || k === "for" || k === "list") e.setAttribute(k, v); else e[k] = v; }
  for (const c of [].concat(enfants)) if (c != null && c !== false) e.append(c);
  return e;
};
let n = 0;

// Champs liés à la fiche : chaque saisie y est écrite, puis note() met l'écran à jour.
export function champs(f, note) {
  function champ(k, titre, props = {}) {
    const ident = `gav-r${++n}-${k}`, x = el(props.rows ? "textarea" : props.choix ? "select" : "input", { classe: "input", id: ident, autocomplete: "off", "data-champ": k, ...props, choix: undefined, large: undefined });
    if (props.choix) x.append(...props.choix.map(([v, t]) => el("option", { value: v, texte: t })));
    x.value = f[k]; for (const ev of ["input", "change"]) x.addEventListener(ev, () => { if (f[k] !== x.value) { f[k] = x.value; note(); } });
    return el("div", { classe: props.large ? "large" : "" }, [el("label", { classe: "champ", for: ident, texte: titre }), x]);
  }
  return { champ, groupe: (titre, enfants) => el("fieldset", { classe: "gav-groupe" }, [el("legend", { texte: titre }), el("div", { classe: "gav-champs" }, enfants)]) };
}

// La fiche est modifiée sur place ; change() la fait garder. enregistrer() produit le document.
export function monterRegistre(zone, { fiche: f, change = () => {}, enregistrer = async () => {} }) {
  const feuille = el("div", { classe: "gav-page", "data-gav": "feuille", "aria-label": "Aperçu du registre" }), manque = el("p", { classe: "aide", "data-gav": "manque-registre" }), alertes = el("ul", { classe: "gav-alertes", "data-gav": "alertes" });
  const lignes = el("ol", { classe: "gav-lignes", "data-gav": "lignes" }), etat = el("p", { classe: "duree", role: "status", "data-gav": "etat-registre" });
  function suivre() {
    const b = blocsRegistre(f), d = deroulement(f), p = (st, t) => el("p", { classe: "gav-" + st, texte: t || "\u00a0" });
    feuille.replaceChildren(p("P2", b.NUMERO), p("P2", b.UNA), ...BANDEAUX.flatMap(([k, titre]) => [titre ? el("div", { classe: "gav-bande" + (["FIN", "DUREE"].includes(k) ? " claire" : ""), texte: titre }) : el("div", { classe: "gav-signature" }, [el("b", { texte: "Nom et signature de l'OPJ qui décide de la mesure de garde à vue" }), el("span", { texte: b.OPJ })]), ...b[k].map(([st, t]) => p(st, t))]));
    lignes.replaceChildren(...d.lignes.map(l => el("li", { classe: l.repos ? "repos" : "", "data-ligne": l.id || "repos" }, [el("span", { texte: texteLigne(l) }), l.repos ? null : el("span", { classe: "gav-boutons" }, [
      el("button", { type: "button", classe: "btn sec petit", texte: "Modifier", "data-gav": "modifier", onclick: () => editer(f.periodes.find(x => x.id === l.id)) }),
      el("button", { type: "button", classe: "btn sec petit", texte: "Supprimer", "data-gav": "supprimer", onclick: () => { f.periodes = f.periodes.filter(x => x.id !== l.id); if (enCours === l.id) annuler(); note(); } })])])));
    if (!d.lignes.length) lignes.append(el("li", { classe: "repos", texte: "Aucune ligne. Les temps de repos s'ajoutent seuls entre les lignes, depuis le début et jusqu'à la fin." }));
    alertes.replaceChildren(...d.alertes.map(a => el("li", { texte: a.texte })));
    const m = manquesRegistre(f); manque.textContent = m.length ? "Pas encore renseigné : " + m.join(", ") + "." : "Tout est renseigné.";
  }
  const note = () => { etat.textContent = ""; suivre(); change(f); };
  const { champ, groupe } = champs(f, note);
  // Sous le champ, le bouton qui ajoute une qualification choisie dans la liste NATINF (une ligne de plus).
  const avecChoix = bloc => { const x = bloc.querySelector("textarea, input"); bloc.append(el("div", { classe: "actions" }, boutonChoix(x, { titre: "Qualification des faits" }))); return bloc; };
  // Saisie d'une ligne du déroulement : type, du, au. « Ajouter » ou, en modification, « Enregistrer la ligne ».
  let enCours = "";
  const s = { type: el("select", { classe: "input", id: `gav-r${++n}-type`, "data-gav": "type" }, TYPES.map(([v, t]) => el("option", { value: v, texte: t }))), texte: el("input", { classe: "input", id: `gav-r${n}-texte`, maxLength: 300, "data-gav": "texte", placeholder: "ex. Confrontation" }),
    duJ: el("input", { classe: "input", type: "date", id: `gav-r${n}-duj`, "data-gav": "du-jour" }), duH: el("input", { classe: "input", type: "time", id: `gav-r${n}-duh`, "data-gav": "du-heure" }),
    auJ: el("input", { classe: "input", type: "date", id: `gav-r${n}-auj`, "data-gav": "au-jour" }), auH: el("input", { classe: "input", type: "time", id: `gav-r${n}-auh`, "data-gav": "au-heure" }) };
  const libre = el("div", { classe: "large", hidden: true }, [el("label", { classe: "champ", for: s.texte.id, texte: "Texte de la ligne" }), s.texte]);
  s.type.addEventListener("change", () => { libre.hidden = s.type.value !== "libre"; });
  s.duJ.addEventListener("change", () => { if (!s.auJ.value || s.auJ.value < s.duJ.value) s.auJ.value = s.duJ.value; });
  const ajouter = el("button", { type: "button", classe: "btn", texte: "Ajouter la ligne", "data-gav": "ajouter" }), abandon = el("button", { type: "button", classe: "btn sec", texte: "Annuler", "data-gav": "annuler", hidden: true });
  const dit = el("p", { classe: "aide", role: "status", "data-gav": "dit-ligne" });
  function preparer() {
    const fin = [...f.periodes].sort((a, b) => b.au.localeCompare(a.au))[0]?.au || (f.debutJour && f.debutHeure ? `${f.debutJour}T${f.debutHeure}` : "");
    s.duJ.value = s.auJ.value = fin.slice(0, 10); s.duH.value = fin.slice(11); s.auH.value = ""; s.texte.value = "";
  }
  function editer(p) { if (!p) return; enCours = p.id; s.type.value = p.type; s.texte.value = p.texte; libre.hidden = p.type !== "libre"; [s.duJ.value, s.duH.value, s.auJ.value, s.auH.value] = [p.du.slice(0, 10), p.du.slice(11), p.au.slice(0, 10), p.au.slice(11)]; ajouter.textContent = "Enregistrer la ligne"; abandon.hidden = false; dit.textContent = ""; s.type.focus(); }
  function annuler() { enCours = ""; ajouter.textContent = "Ajouter la ligne"; abandon.hidden = true; preparer(); }
  abandon.onclick = annuler;
  ajouter.onclick = () => {
    const p = { type: s.type.value, texte: s.texte.value, du: `${s.duJ.value}T${s.duH.value}`, au: `${s.auJ.value}T${s.auH.value}` };
    if (![s.duJ, s.duH, s.auJ, s.auH].every(x => x.value)) { dit.textContent = "Indiquez la date et l'heure de début, puis de fin."; return; }
    if (p.au <= p.du) { dit.textContent = "La fin doit être après le début."; return; }
    if (enCours) { const i = f.periodes.findIndex(x => x.id === enCours); if (i >= 0) f.periodes[i] = { ...f.periodes[i], ...p, texte: p.type === "libre" ? p.texte.slice(0, 300) : "" }; } else ajouterPeriode(f, p);
    dit.textContent = enCours ? "Ligne modifiée." : "Ligne ajoutée."; enCours = ""; ajouter.textContent = "Ajouter la ligne"; abandon.hidden = true; note(); preparer(); s.type.focus();
  };
  const motifs = el("div", { classe: "large gav-motifs" }, [el("span", { classe: "champ", texte: "Motifs de la garde à vue" }), ...MOTIFS.map((t, i) => el("label", { classe: "gav-coche" }, [el("input", { type: "checkbox", checked: f.motifs.includes(i), "data-motif": String(i), onchange: e => { f.motifs = e.target.checked ? [...f.motifs, i].sort() : f.motifs.filter(x => x !== i); note(); } }), el("span", { texte: t })]))]);
  const fouilles = el("datalist", { id: `gav-r${++n}-fouilles` }, FOUILLES.map(v => el("option", { value: v })));
  const lab = (x, t) => el("div", {}, [el("label", { classe: "champ", for: x.id, texte: t }), x]);
  zone.classList.add("gav");
  zone.replaceChildren(el("div", { classe: "gav-registre" }, [
    el("div", { classe: "gav-cote" }, [
      groupe("Références", [champ("numero", "Numéro annuel de garde", { maxLength: 100, placeholder: "ex. 12/2026 - BR" }), champ("una", "UNA", { maxLength: 60, placeholder: "ex. 06832 / 00010 / 2026" })]),
      groupe("Personne gardée à vue", [champ("nom", "Nom", { maxLength: 100 }), champ("prenom", "Prénom", { maxLength: 100 }), champ("neLe", "Date de naissance", { maxLength: 20, placeholder: "JJ/MM/AAAA" }), champ("neA", "Lieu de naissance", { maxLength: 200, placeholder: "ville, code postal (pays)" }), champ("profession", "Profession", { maxLength: 200 }), champ("domicile", "Domicile", { maxLength: 400, large: true })]),
      groupe("Faits et motifs", [champ("cpp", "Articles du CPP", { maxLength: 300, placeholder: "ex. 62-2 à 64-1 du code de procédure pénale", large: true }), avecChoix(champ("qualification", "Qualification des faits (une par ligne)", { rows: 4, maxLength: 6000, large: true })), motifs, champ("lieu", "Lieu de la garde à vue", { maxLength: 200, large: true })]),
      groupe("Début et fin", [champ("debutJour", "Date de début", { type: "date" }), champ("debutHeure", "Heure de début", { type: "time" }), champ("finJour", "Date de fin", { type: "date" }), champ("finHeure", "Heure de fin", { type: "time" })]),
      el("fieldset", { classe: "gav-groupe" }, [el("legend", { texte: "Déroulement" }), el("div", { classe: "gav-champs" }, [lab(s.type, "Ce qui est fait"), libre, lab(s.duJ, "Début : date"), lab(s.duH, "Début : heure"), lab(s.auJ, "Fin : date"), lab(s.auH, "Fin : heure")]),
        el("div", { classe: "actions" }, [ajouter, abandon]), dit, lignes, alertes]),
      groupe("Mesures et signature", [champ("fouille", "Fouille", { maxLength: 200, list: fouilles.id }), fouilles, champ("ici", "Investigation corporelle interne", { choix: [["", "—"], ["Non", "Non"], ["Oui", "Oui"]] }), champ("opj", "OPJ qui décide de la mesure", { maxLength: 200, large: true }), champ("observations", "Observations et mentions diverses", { rows: 3, maxLength: 4000, large: true })]),
      manque, el("div", { classe: "actions" }, el("button", { type: "button", classe: "btn", texte: "Enregistrer le registre (.odt)", "data-gav": "registre-odt", onclick: async e => { e.target.disabled = true; etat.textContent = "Préparation…"; try { etat.textContent = await enregistrer(f); } catch (x) { console.error(x); etat.textContent = x?.message === "gabarit" ? "Le modèle du document est introuvable : le document n'a pas pu être fabriqué." : "Le document n'a pas pu être fabriqué."; } finally { e.target.disabled = false; } } })), etat]),
    el("div", { classe: "gav-apercu-registre" }, feuille)]));
  preparer(); suivre();
}
