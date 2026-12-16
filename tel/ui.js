// Petits outils d'écran communs. Le texte passe toujours par textContent.
export function el(tag, props = {}, enfants = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === "texte") e.textContent = v; else if (k === "classe") e.className = v;
    else if (/^(data|aria)-/.test(k)) e.setAttribute(k, v); else e[k] = v;
  }
  for (const c of [].concat(enfants)) if (c != null) e.append(c);
  return e;
}
// Comme append, sans écrire « null » pour ce qui n'a pas lieu d'être.
export const ajouter = (zone, ...enfants) => zone.append(...enfants.filter(x => x != null));
// Un appui à la fois : le bouton reste inactif tant que son action n'est pas finie.
export function bouton(nom, texte, fn, classe = "") {
  const b = el("button", { type: "button", classe, texte, "data-b": nom });
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { await fn(b); } catch (e) { console.error(e); } finally { b.disabled = false; }
  });
  return b;
}
export const champ = (id, titre, props = {}) => [el("label", { htmlFor: id, texte: titre }), el(props.options ? "select" : props.lignes ? "textarea" : "input", { id, autocomplete: "off", ...props, options: undefined, lignes: undefined },
  (props.options || []).map(([value, texte]) => el("option", { value, texte })))];
export function etat() {
  const p = el("p", { classe: "etat", role: "status" });
  p.dire = (t, erreur = false) => { p.textContent = t || ""; p.className = "etat" + (erreur ? " erreur" : ""); };
  return p;
}
export function demander(zone, question, oui = "Continuer", { danger = false } = {}) {
  return new Promise(resoudre => {
    const d = el("dialog", {}, [el("p", { texte: question })]);
    const fin = v => { d.close(); d.remove(); resoudre(v); };
    d.append(el("div", { classe: "actions" }, [bouton("oui", oui, () => fin(true), danger ? "danger" : ""), bouton("non", "Annuler", () => fin(false), "sec")]));
    d.addEventListener("cancel", e => { e.preventDefault(); fin(false); });
    zone.append(d); d.showModal();
  });
}
export const dateFr = (iso, heure = false) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleString("fr-FR", heure ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" }) : "");
export const aujourdhui = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
