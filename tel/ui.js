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
// Dessins des tuiles, dans le même trait que ceux du poste. Textes fixes, jamais une donnée.
const DESSINS = {
  attestation: '<g stroke="var(--accent)"><path d="M10 4h26l8 8v34H10z"/><path d="M16 16h18M16 22h20M16 28h20M16 34h12"/></g><g stroke="var(--rouge)"><circle cx="42" cy="44" r="7"/><circle cx="42" cy="44" r="2.5"/><path d="M38 50l-3 5M46 50l3 5"/></g>',
  requisitions: '<g stroke="var(--accent)"><path d="M11 5h34v46H11z"/><path d="M11 15h34M17 24h22M17 31h16M17 38h9"/></g><g stroke="var(--rouge)"><circle cx="38" cy="42" r="6"/><path d="M35 42h6"/></g>',
  pv: '<g stroke="var(--accent)"><path d="M10 5h26l8 8v38H10z"/><path d="M17 14h14M17 21h20M17 28h20"/></g><path d="M18 42l6-6 12-2-8 8-10 4z" stroke="var(--rouge)"/>',
  notes: '<g stroke="var(--accent)"><path d="M8 6h34v26L30 46H8z"/><path d="M42 32H30v14"/><path d="M15 15h20M15 23h20M15 31h8"/></g><path d="M50 12v12M50 30v2" stroke="var(--rouge)"/>',
  photos: '<g stroke="var(--accent)"><path d="M5 16h11l4-7h16l4 7h11v31H5z"/><circle cx="28" cy="31" r="10"/></g><g stroke="var(--rouge)"><circle cx="28" cy="31" r="4"/><path d="M43 23h3"/></g>',
  scelles: '<g stroke="var(--accent)"><path d="M8 22l14-14h26v26L34 48z"/><circle cx="40" cy="16" r="3"/><path d="M20 28l12 12M26 22l12 12"/></g><path d="M43 13l7-7" stroke="var(--rouge)"/>',
  dossiers: '<g stroke="var(--accent)"><path d="M6 14h16l5 6h23v28H6z"/></g><path d="M28 42V28M22 33l6-6 6 6" stroke="var(--rouge)"/>',
  fiches: '<g stroke="var(--accent)"><path d="M10 8h26v40H10z"/><path d="M16 18l3 3 5-6M16 30l3 3 5-6M28 19h4M28 31h4"/></g><path d="M44 22l-6 12h7l-5 12" stroke="var(--rouge)"/>',
  sites: '<g stroke="var(--accent)"><circle cx="28" cy="28" r="21"/><path d="M7 28h42M28 7c-14 13-14 29 0 42"/></g><path d="M28 7c14 13 14 29 0 42" stroke="var(--rouge)"/>',
  outils: '<g stroke="var(--accent)"><path d="M6 20h44v28H6z"/><path d="M20 20v-8h16v8M6 32h16M34 32h16"/></g><path d="M22 28h12v9H22z" stroke="var(--rouge)"/>',
  infractions: '<g stroke="var(--accent)"><path d="M28 8v38M16 46h24M12 14h32"/><path d="M12 14l-6 14h12zM44 14l-6 14h12z"/></g><g stroke="var(--rouge)"><path d="M6 28a6 4 0 0 0 12 0M38 28a6 4 0 0 0 12 0"/></g>',
  cameras: '<g stroke="var(--accent)"><path d="M8 18l26-8 4 12-26 8z"/><path d="M38 16l10-4v12l-10-2"/><path d="M18 28l2 8M14 44h14M20 36v8"/></g><g stroke="var(--rouge)"><circle cx="16" cy="20" r="2"/></g>',
  "garde-a-vue": '<g stroke="var(--accent)"><rect x="10" y="8" width="36" height="40" rx="2"/><path d="M19 8v40M28 8v40M37 8v40"/></g><g stroke="var(--rouge)"><circle cx="28" cy="28" r="4"/></g>',
  gav: '<g stroke="var(--accent)"><path d="M6 10h44v28H26L16 48V38H6z"/><path d="M15 19h26"/></g><path d="M15 28h16" stroke="var(--rouge)"/>',
  frais: '<g stroke="var(--accent)"><path d="M12 5h32v46H12z"/><path d="M18 12h20v8H18z"/><path d="M19 28h2M27 28h2M19 35h2M27 35h2M19 42h2M27 42h2"/></g><path d="M36 28v14" stroke="var(--rouge)"/>',
};
export function dessin(nom) {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 56 56" fill="none" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${DESSINS[nom]}</svg>`;
  return t.content.firstChild;
}
// Cadenas de l'en-tête, seul dans son bouton : son nom est dit aux lecteurs d'écran.
export function cadenas(fn) {
  const b = bouton("verrouiller", "", fn, "lien icone");
  b.setAttribute("aria-label", "Verrouiller"); b.title = "Verrouiller";
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  return b;
}
// Roue des réglages, à côté du cadenas.
export function roue(fn) {
  const b = bouton("reglages", "", fn, "lien icone");
  b.setAttribute("aria-label", "Réglages du téléphone"); b.title = "Réglages du téléphone";
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  return b;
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
// Rend vrai, faux, ou null si la question est fermée sans réponse (geste ou touche Retour du téléphone).
export function demander(zone, question, oui = "Continuer", { danger = false, non = "Annuler" } = {}) {
  return new Promise(resoudre => {
    const d = el("dialog", {}, [el("p", { texte: question })]);
    const fin = v => { d.close(); d.remove(); resoudre(v); };
    d.append(el("div", { classe: "actions" }, [bouton("oui", oui, () => fin(true), danger ? "danger" : ""), bouton("non", non, () => fin(false), "sec")]));
    d.addEventListener("cancel", e => { e.preventDefault(); fin(null); });
    zone.append(d); d.showModal();
  });
}
export const dateFr = (iso, heure = false) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleString("fr-FR", heure ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" }) : "");
export const aujourdhui = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
