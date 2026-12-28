// Personne ou organisme requis, au téléphone : le même choix dans toutes les réquisitions (générique, nom de la liste, « Autre »).
// Les règles sont dans app/js/requisitions/destinataire.js. Le choix est rangé dans les cases s.c ; l'adresse d'envoi se saisit
// plus bas, dans s.envois, sous une clé propre à chaque choix : celle d'un destinataire ne passe jamais à un autre.
import { el, champ } from "./ui.js";
import { proposer } from "./carnet-ui.js";
import { AUTRE, GENERIQUE, ajoutRequis, destinataireChoisi, groupesRequis, reglerChoix } from "/js/requisitions/destinataire.js";

const net = v => String(v ?? "").trim();
// Réglages utiles au choix : les prestataires et leurs métiers voyagent à la racine du pack.
export const reglagesRequis = p => ({ ...p.requisitions, prestataires: p.prestataires || [], metiers: p.metiers || [] });
export const cleRequis = (s, k) => `${k}-${s.c[k]}`;
// Cases de la saisie, avec l'adresse d'envoi de chaque « Autre ».
export const casesRequises = s => ({ ...s.c, ...Object.fromEntries(Object.keys(s.c).filter(k => s.c[k] === AUTRE).map(k => [k + "_mail", net(s.envois[cleRequis(s, k)])])) });
export const choisi = (s, p, r) => destinataireChoisi(reglagesRequis(p), r.metiers, casesRequises(s), r.k);
// Où garder l'adresse saisie : clé, nom affiché, et la fiche à compléter. null : le générique, réglé sur le poste.
export function adresseRequise(s, p, r) {
  const f = choisi(s, p, r);
  return f === undefined ? null : { cle: cleRequis(s, r.k), nom: f?.nom || "", liste: f?.liste || "", avant: f?.avant || "" };
}
export const aideRequis = p => ((p.prestataires || []).length ? "" : "Ce téléphone n'a reçu aucun prestataire. Sur le poste, enregistrez-les, cochez « Prestataires » dans Réglages › Téléphone, puis renvoyez un pack. En attendant, choisissez « Autre ».");

// r : { k, titre, metiers, generique (texte, ou fonction qui le rend), exemple? }. Rend l'élément ; .maj() le remet d'accord avec la saisie, .garde est la proposition d'ajout.
export function choixRequis(p, s, r, change) {
  const { k } = r, R = reglagesRequis(p), l = champ(k, r.titre, { options: [], onchange: e => { s.c[k] = e.target.value; noeud.maj(); change(); } }), liste = l[1]; let vu = "";
  const texte = (x, titre, plus) => champ(`${k}_${x}`, titre, { maxLength: 300, oninput: e => { s.c[`${k}_${x}`] = e.target.value; change(); }, ...plus });
  const cases = [["txt", texte("txt", "Nom ou structure, et qualité", { placeholder: r.exemple || "" })], ["adr", texte("adr", "Adresse postale (facultatif)")], ["tel", texte("tel", "Téléphone (facultatif)", { type: "tel" })]];
  const garde = proposer(k, p, () => ajoutRequis(r.metiers, casesRequises(s), k)), libre = el("div", {}, [...cases.flatMap(x => x[1]), garde]), noeud = el("div", { "data-requis": k }, [...l, libre]);
  noeud.garde = garde;
  noeud.maj = () => {
    reglerChoix(R, r.metiers, s.c, k);
    const groupes = groupesRequis(R, r.metiers, typeof r.generique === "function" ? r.generique() : r.generique, s.c[k]), cle = JSON.stringify(groupes);
    if (cle !== vu) { vu = cle; liste.replaceChildren(...groupes.flatMap(g => { const o = g.options.map(([value, t]) => el("option", { value, texte: t })); return g.titre ? [el("optgroup", { label: g.titre }, o)] : o; })); }
    if (liste.value !== s.c[k]) liste.value = s.c[k];
    libre.hidden = s.c[k] !== AUTRE;
    for (const [x, [, i]] of cases) if (i.value !== (s.c[`${k}_${x}`] ?? "")) i.value = s.c[`${k}_${x}`] ?? "";
    garde.rafraichir();
  };
  return noeud;
}
export const generique = (s, k) => (s.c[k] ?? GENERIQUE) === GENERIQUE;
