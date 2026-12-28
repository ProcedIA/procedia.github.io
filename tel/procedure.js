// Bloc « Procédure » et « Enquêteur », communs à toutes les réquisitions du téléphone, et outils de leurs formulaires.
import { el, bouton, champ, aujourdhui } from "./ui.js";
import { garder } from "./brouillon.js";
import { proposer } from "./carnet-ui.js";
import { CADRES, MAGISTRATS_SANS_NOM, RAPPEL_MAGISTRAT, avecLigneMagistrat, ligneMagistrat } from "/js/requisitions/cadres.js";
import { splitMails } from "/js/requisitions/odt.js";
import { destinataireAutorise } from "/js/terrain/dossier.js";

export const MAIN_PROPRE = "Remise en main propre";
const QUALITES = ["Officier de Police Judiciaire", "Agent de Police Judiciaire"];
export const heure = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const codesPropres = p => String(p.requisitions.codesPropres || "").split(/[,;\s]+/).filter(Boolean);

// Les réquisitions portent le nom seul, la qualité à côté.
export function enqueteurs(p) {
  const o = p.profil || {}, moi = [o.grade, o.prenom, o.nom].filter(Boolean).join(" "), l = [];
  if (o.nom) l.push({ nom: moi, mail: o.courriel || "", qualite: QUALITES[String(o.qualite).startsWith("Agent") ? 1 : 0] });
  for (const e of p.enqueteurs || []) {
    const nom = String(e.nom || "").replace(/\s*,\s*(OPJ|APJA?)\s*$/i, "");
    if (nom && nom !== moi) l.push({ nom, mail: e.mail || "", qualite: QUALITES[/,\s*APJA?\s*$/i.test(e.nom) ? 1 : 0] });
  }
  return l;
}
// En-tête et pied de page : toujours ceux du pack en place.
export const entete = p => ({ ...Object.fromEntries(["compagnie", "redacteur", "lieu", "residence", "coordAdresse", "coordTel", "coordMail"].map(k => [k, p.requisitions[k] || ""])), chorus: p.requisitions.chorus === true });
export function procedureNeuve(p) {
  const e = (p.profil?.nom && enqueteurs(p)[0]) || {}, jour = aujourdhui();
  return { cadre: "P", pv: "", annee: jour.slice(0, 4), date: jour, heure: heure(), dossier: "", unite: "", code: p.unite?.codes?.[0] || "", crRef: "", crDate: "", crContre: "X", crPour: "",
    enq: e.nom || "", qualite: e.qualite || QUALITES[0], mail: e.mail || "", mag: MAGISTRATS_SANS_NOM[0], magOn: true, ...entete(p), nom: "", prenom: "", naissance: "", adresse: "", periode: "", naissInc: false, adrInc: false };
}
// Case « Magistrat » et nom d'office pour le cadre choisi. Une saisie d'avant la case garde le magistrat qu'elle avait.
function reglerMagistrat(pre) {
  const k = CADRES[pre.cadre];
  if (!avecLigneMagistrat(k)) { delete pre.magOn; if (k.noMag) pre.mag = ""; return; }
  if (typeof pre.magOn === "boolean") return;
  pre.magOn = !!pre.mag || !!k.magDOffice; pre.mag ||= MAGISTRATS_SANS_NOM[0];
}
function changerCadre(pre, cadre) {
  const avant = CADRES[pre.cadre], k = CADRES[cadre]; pre.cadre = cadre;
  if (!!avant.cr !== !!k.cr || k.noMag) pre.mag = "";
  if (avecLigneMagistrat(k) && (!avecLigneMagistrat(avant) || !!avant.magDOffice !== !!k.magDOffice)) { pre.magOn = !!k.magDOffice; pre.mag ||= MAGISTRATS_SANS_NOM[0]; }
  reglerMagistrat(pre);
}
// Une ou plusieurs adresses, ou une mention sans adresse (« Remise en main propre »).
// Sans « @ », une adresse mal tapée (« caf.exemple.fr ») ne doit pas passer pour une mention.
export const envoiValable = t => !!t && (!t.includes("@") ? /\s/.test(t) : splitMails(t).every(a => destinataireAutorise(a, "requisition").ok));

// Ce qui manque à la procédure, devant et derrière ce que la famille a déjà relevé.
export function completerManques(pre, m) {
  if (pre.pv.trim() && !/^\d{1,5}$/.test(pre.pv.trim())) m.unshift("n° de PV (en chiffres)");
  if (!/^\d{4}$/.test(pre.annee.trim())) m.unshift("année");
  if (!/^\d{1,5}$/.test(pre.code.trim())) m.unshift("code unité (en chiffres)");
  if (!pre.compagnie || !pre.redacteur || !pre.lieu || !pre.residence) m.push("en-tête de l'unité (à régler sur le poste, puis renvoyer le pack)");
  if (!pre.date || !pre.heure) m.push("date et heure");
  if (!pre.enq.trim()) m.push("enquêteur");
  if (!destinataireAutorise(pre.mail, "requisition").ok) m.push("votre courriel, pour le retour");
  return m;
}

// Outils d'un formulaire de réquisition : champs de s.pre, saisie gardée à mesure, blocs communs.
// gardes : propositions d'enregistrement à rafraîchir. demarrer() se lance une fois l'écran posé.
export function atelier(zone, p, s) {
  reglerMagistrat(s.pre);
  const pre = s.pre, R = p.requisitions, enq = enqueteurs(p), codes = [...new Set([...(p.unite?.codes || []), pre.code].filter(Boolean))], unites = [...new Set([...(p.unite?.unites || []), pre.unite].filter(Boolean))];
  const gardeMag = proposer("magistrat", p, () => { const cr = CADRES[pre.cadre].cr; return pre.mag.trim() && (cr || (ligneMagistrat({ ...pre, cadre: CADRES[pre.cadre] }) && !MAGISTRATS_SANS_NOM.includes(pre.mag))) ? { liste: cr ? "juges" : "magistrats", valeur: pre.mag } : null; });
  const gardeEnq = proposer("enqueteur", p, () => (!pre.enq.trim() || enq.some(x => x.nom === pre.enq.trim()) ? null : { liste: "enqueteurs", valeur: { nom: `${pre.enq.trim()}, ${pre.qualite === QUALITES[1] ? "APJ" : "OPJ"}`, mail: pre.mail } }));
  const a = { gardes: [gardeMag, gardeEnq], fixes: [gardeMag, gardeEnq] };
  const sauver = a.sauver = () => { garder(structuredClone(s), "requisition"); a.gardes.forEach(g => g.rafraichir()); };
  const c = a.c = (k, titre, props = {}) => champ("r-" + k, titre, { value: pre[k], maxLength: props.lignes ? 2000 : 300, oninput: x => { pre[k] = x.target.value; sauver(); }, ...props });
  // Une liste se règle une fois remplie : sa valeur ne prend qu'à ce moment.
  const liste = a.liste = (k, titre, options, surChoix) => { const l = champ("r-" + k, titre, { options, onchange: x => { pre[k] = x.target.value; surChoix?.(); sauver(); } }); l[1].value = pre[k]; return l; };
  const deux = a.deux = (x, y) => el("div", { classe: "deux" }, [el("div", {}, x), el("div", {}, y)]);
  const poser = a.poser = o => { for (const [k, v] of Object.entries(o)) { pre[k] = v; const i = zone.querySelector("#r-" + k); if (i) i.value = v; } };

  const autreJour = el("div", { classe: "alerte", hidden: pre.date === aujourdhui() }, [el("p", { texte: "La date de cette saisie n'est pas celle d'aujourd'hui." }), bouton("maintenant", "Mettre la date et l'heure actuelles", () => { poser({ date: aujourdhui(), heure: heure() }); autreJour.hidden = true; sauver(); }, "sec")]);
  const justice = el("div");
  function selonCadre() {
    const k = CADRES[pre.cadre], aCase = avecLigneMagistrat(k), noms = [...new Set([...((k.cr ? R.juges : R.magistrats) || []), ...(aCase ? MAGISTRATS_SANS_NOM : [])])].filter(Boolean);
    const connu = noms.includes(pre.mag), libre = el("div", {}, c("mag", "Nom et qualité", { id: "r-magLibre", placeholder: k.cr ? "Madame Prénom NOM, juge d'instruction…" : "Madame Prénom NOM, substitut…" }));
    libre.firstChild.htmlFor = "r-magLibre";
    const choix = champ("r-mag", k.cr ? "Juge d'instruction mandant" : k.mag, { options: [...(aCase ? [] : [["", "Choisir"]]), ...noms.map(n => [n, n]), ["autre", "Autre, à saisir"]], onchange: x => { const v = x.target.value; libre.hidden = v !== "autre"; pre.mag = v === "autre" ? "" : v; libre.querySelector("input").value = ""; sauver(); } });
    choix[1].value = connu ? pre.mag : pre.mag || aCase ? "autre" : ""; libre.hidden = choix[1].value !== "autre";
    const suite = el("div", {}, [...(aCase ? choix.slice(1) : choix), libre, gardeMag]), rappel = el("p", { classe: "aide", id: "r-magRappel", texte: RAPPEL_MAGISTRAT });
    if (aCase) choix[1].setAttribute("aria-label", k.mag);
    const voir = () => { suite.hidden = aCase && !pre.magOn; rappel.hidden = !k.magDOffice || pre.magOn; };
    const magOn = aCase ? el("label", { classe: "case" }, [el("input", { type: "checkbox", id: "r-magOn", checked: pre.magOn, onchange: x => { pre.magOn = x.target.checked; voir(); sauver(); } }), el("span", { texte: k.mag })]) : null;
    if (aCase) voir();
    justice.replaceChildren(...(k.noMag ? [] : aCase ? [magOn, rappel, suite] : [suite]), ...(k.cr ? [...c("crRef", "N° de commission rogatoire"), ...c("crDate", "Date de la commission rogatoire", { type: "date" }), ...c("crContre", "Information ouverte contre"), ...c("crPour", "Pour (infractions visées)", { lignes: true })] : []));
  }
  const groupes = [...new Set(Object.values(CADRES).map(k => k.grp))], cadre = el("select", { id: "r-cadre", onchange: x => { changerCadre(pre, x.target.value); selonCadre(); sauver(); } },
    groupes.map(g => el("optgroup", { label: g }, Object.entries(CADRES).filter(([, k]) => k.grp === g).map(([value, k]) => el("option", { value, texte: k.label })))));
  cadre.value = pre.cadre;
  const notreCode = () => { if (codesPropres(p).includes(pre.code)) poser({ unite: "" }); };
  a.procedure = [pre.date === aujourdhui() ? null : autreJour,
    el("h2", { texte: "Procédure" }), el("label", { htmlFor: "r-cadre", texte: "Cadre d'enquête" }), cadre,
    ...(codes.length ? liste("code", "Code unité", codes.map(k => [k, k]), notreCode) : c("code", "Code unité", { inputMode: "numeric" })), deux(c("pv", "N° de PV", { inputMode: "numeric", maxLength: 5 }), c("annee", "Année", { inputMode: "numeric", maxLength: 4 })),
    ...c("dossier", "N° de dossier justice (facultatif)"), ...liste("unite", "Au profit de", [["", "Notre unité (rien n'est écrit)"], ...unites.map(u => [u, u])]), deux(c("date", "Date", { type: "date" }), c("heure", "Heure", { type: "time" })), justice];
  a.enqueteur = [el("h2", { texte: "Enquêteur" }), ...(enq.length > 1 || (enq.length && !p.profil?.nom) ? champ("r-enqueteur", "Choisir dans la liste", { options: [["", "Choisir"], ...enq.map((x, n) => [String(n), x.nom])], onchange: x => { const q = enq[+x.target.value]; if (x.target.value) poser({ enq: q.nom, mail: q.mail, qualite: q.qualite }); sauver(); } }) : []),
    ...c("enq", "Grade, prénom, nom"), ...liste("qualite", "Qualité", QUALITES.map(q => [q, q])), ...c("mail", "Courriel, pour le retour des réponses", { type: "email", autocapitalize: "off" }), gardeEnq];
  a.demarrer = () => {
    const l = zone.querySelector("#r-enqueteur"), moi = enq.findIndex(x => x.nom === pre.enq);
    if (l) l.value = moi < 0 ? "" : String(moi);
    selonCadre(); a.gardes.forEach(g => g.rafraichir());
  };
  return a;
}
// Adresse d'envoi à saisir pour un destinataire qui n'en a pas de valable. envois : adresses saisies ici, par clé.
export function adresseEnvoi(envois, cle, nom, connue, sauver, garde) {
  const champs = champ("e-" + cle, `Adresse d'envoi – ${nom}`, { value: envois[cle] ?? connue ?? "", maxLength: 300, autocapitalize: "off", placeholder: "adresse électronique", oninput: x => { envois[cle] = x.target.value; sauver(); } });
  return [...champs, garde, bouton("main-propre-" + cle, MAIN_PROPRE, () => { envois[cle] = champs[1].value = MAIN_PROPRE; sauver(); }, "lien")].filter(Boolean);
}
