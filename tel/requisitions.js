// Réquisitions d'environnement : une saisie, une relecture, une signature de l'enquêteur, un document par organisme.
import { el, ajouter, bouton, champ, etat, demander, aujourdhui } from "./ui.js";
import { pack } from "./liaison.js";
import { garder, reprendre, oublier } from "./brouillon.js";
import { ranger } from "./dossiers.js";
import { signerPleinEcran } from "./signature-ui.js";
import { afficherPdf } from "./pdf-vue.js";
import { versB64 } from "/js/coffre.js";
import { CADRES } from "/js/requisitions/cadres.js";
import { splitMails } from "/js/requisitions/odt.js";
import { manquesEnvironnement } from "/js/requisitions/environnement.js";
import { composerDocument, composerTout, nomsDocuments } from "/js/requisitions/depuis-dossier.js";
import { pdfDepuisOdt } from "/js/requisitions/odt-pdf.js";
import { imageDeSignature } from "/js/requisitions/signature.js";
import { marianneDe } from "/js/requisitions/mariannes.js";
import { nouveauDossierRequisition, figerDossierRequisition, controlerDossier, destinataireAutorise, MAX_TOTAL } from "/js/terrain/dossier.js";

export const MAIN_PROPRE = "Remise en main propre";
const QUALITES = ["Officier de Police Judiciaire", "Agent de Police Judiciaire"];
const REPONSES = [["", "Choisir"], ["sans", "Accepte, sans prêter serment"], ["avec", "Accepte et prête serment"], ["refus", "Refuse la mission"]];
const heure = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const codesPropres = p => String(p.requisitions.codesPropres || "").split(/[,;\s]+/).filter(Boolean);

// ---------- Saisie ----------
// Les réquisitions portent le nom seul, la qualité à côté.
function enqueteurs(p) {
  const o = p.profil || {}, moi = [o.grade, o.prenom, o.nom].filter(Boolean).join(" "), l = [];
  if (o.nom) l.push({ nom: moi, mail: o.courriel || "", qualite: QUALITES[String(o.qualite).startsWith("Agent") ? 1 : 0] });
  for (const e of p.enqueteurs || []) {
    const nom = String(e.nom || "").replace(/\s*,\s*(OPJ|APJA?)\s*$/i, "");
    if (nom && nom !== moi) l.push({ nom, mail: e.mail || "", qualite: QUALITES[/,\s*APJA?\s*$/i.test(e.nom) ? 1 : 0] });
  }
  return l;
}
const entete = p => Object.fromEntries(["compagnie", "redacteur", "lieu", "residence"].map(k => [k, p.requisitions[k] || ""]));

// sel : organismes cochés ; envois : adresses saisies ici ; autres : organismes d'un dossier repris, absents du pack.
export function saisieRequisition(p) {
  const e = (p.profil?.nom && enqueteurs(p)[0]) || {}, jour = aujourdhui();
  return { famille: "environnement", sel: [], envois: {}, autres: [], pre: { cadre: "P", pv: "", annee: jour.slice(0, 4), date: jour, heure: heure(), dossier: "", unite: "", code: p.unite?.codes?.[0] || "", crRef: "", crDate: "", crContre: "X", crPour: "",
    enq: e.nom || "", qualite: e.qualite || QUALITES[0], mail: e.mail || "", mag: "", ...entete(p), nom: "", prenom: "", naissance: "", adresse: "", periode: "", naissInc: false, adrInc: false } };
}
export function saisieDepuisRequisition(d, p) {
  const connus = new Map((p.requisitions?.orgs || []).map(o => [o.id, o])), orgs = d.documents.map(x => x.org);
  return { famille: d.famille, sel: orgs.map(o => o.id), pre: { ...d.pre }, autres: orgs.filter(o => !connus.has(o.id)), envois: Object.fromEntries(orgs.filter(o => connus.has(o.id) && connus.get(o.id).envoi !== o.envoi).map(o => [o.id, o.envoi])) };
}
const organismes = (s, p) => [...p.requisitions.orgs, ...s.autres.filter(a => !p.requisitions.orgs.some(o => o.id === a.id))];
const envoiDe = (s, o) => s.envois[o.id] ?? o.envoi ?? "";
const retenus = (s, p) => organismes(s, p).filter(o => s.sel.includes(o.id)).map(o => ({ ...o, envoi: envoiDe(s, o).trim() }));
// Une ou plusieurs adresses, ou une mention sans adresse (« Remise en main propre »).
// Sans « @ », une adresse mal tapée (« caf.exemple.fr ») ne doit pas passer pour une mention.
const envoiValable = t => !!t && (!t.includes("@") ? /\s/.test(t) : splitMails(t).every(a => destinataireAutorise(a, "requisition").ok));

function manques(s, orgs) {
  const pre = s.pre, m = manquesEnvironnement({ ...pre, cadre: CADRES[pre.cadre] }, orgs);
  if (pre.pv.trim() && !/^\d{1,5}$/.test(pre.pv.trim())) m.unshift("n° de PV (en chiffres)");
  if (!/^\d{4}$/.test(pre.annee.trim())) m.unshift("année");
  if (!/^\d{1,5}$/.test(pre.code.trim())) m.unshift("code unité (en chiffres)");
  if (!pre.compagnie || !pre.redacteur || !pre.lieu || !pre.residence) m.push("en-tête de l'unité (à régler sur le poste, puis renvoyer le pack)");
  if (!pre.date || !pre.heure) m.push("date et heure");
  if (!pre.enq.trim()) m.push("enquêteur");
  if (!destinataireAutorise(pre.mail, "requisition").ok) m.push("votre courriel, pour le retour");
  if (!orgs.length) m.push("au moins un organisme");
  for (const o of orgs) if (!envoiValable(o.envoi)) m.push(`adresse d'envoi (${o.court})`);
  return m;
}

// ---------- Documents ----------
// « avancement » est appelé avant chaque document. Les signatures entrent dans les PDF et ne sont gardées nulle part ailleurs.
export async function produireRequisitions(s, docs, p, sigOpj, sigsRequises = [], avancement = () => {}) {
  const marianne = marianneDe(p.mariannes, s.pre.code), noms = nomsDocuments(s.pre, docs, "pdf"), finis = [];
  let total = 0;
  for (const [i, d] of docs.entries()) {
    await avancement(i + 1, docs.length);
    const octets = await pdfDepuisOdt(composerDocument(s.pre, d, { marianne, sigOpj, sigReq: sigsRequises[i] || null }, s.famille), { titre: `Réquisition – ${d.org.titre}` });
    if ((total += octets.length) > MAX_TOTAL) throw new Error("trop-lourd");
    finis.push({ org: d.org, reception: d.reception || null, pdf: { nom: noms[i], base64: versB64(octets) } });
  }
  const dossier = figerDossierRequisition(nouveauDossierRequisition(s.famille, s.pre), finis);
  return controlerDossier(dossier);   // ce que le poste refuserait ne doit pas être signé
}

export async function ecranRequisitions(zone, ctx) {
  const p = await pack();
  if (!p.requisitions?.orgs) {
    ajouter(zone, el("h1", { texte: "Réquisitions" }), el("p", { texte: "Le pack de ce téléphone ne contient pas les réquisitions. Sur le poste : Réglages › Téléphone, cochez « Réquisitions », puis renvoyez le pack." }),
      el("div", { classe: "actions" }, bouton("importer-pack", "Importer un nouveau pack", () => ctx.aller("pack"))));
    return;
  }
  const enCours = await reprendre("requisition"), s = enCours || saisieRequisition(p);
  // L'en-tête vient toujours du pack en place : corrigé sur le poste, il l'est aussi dans la saisie en cours.
  Object.assign(s.pre, entete(p));
  if (enCours) garder(structuredClone(s), "requisition");
  formulaire(zone, ctx, p, s);
}

function formulaire(zone, ctx, p, s) {
  const pre = s.pre, R = p.requisitions, e = etat(), enq = enqueteurs(p), codes = [...new Set([...(p.unite?.codes || []), pre.code].filter(Boolean))], unites = [...new Set([...(p.unite?.unites || []), pre.unite].filter(Boolean))];
  const sauver = () => garder(structuredClone(s), "requisition");
  const c = (k, titre, props = {}) => champ("r-" + k, titre, { value: pre[k], maxLength: props.lignes ? 2000 : 300, oninput: x => { pre[k] = x.target.value; sauver(); }, ...props });
  // Une liste se règle une fois remplie : sa valeur ne prend qu'à ce moment.
  const liste = (k, titre, options, surChoix) => { const l = champ("r-" + k, titre, { options, onchange: x => { pre[k] = x.target.value; surChoix?.(); sauver(); } }); l[1].value = pre[k]; return l; };
  const inconnu = (k, texte, cible) => { const i = el("input", { type: "checkbox", id: "r-" + k, checked: pre[k], onchange: x => { pre[k] = x.target.checked; zone.querySelector("#r-" + cible).disabled = pre[k]; sauver(); } }); return el("label", { classe: "etape" }, [i, el("span", { texte })]); };
  const deux = (a, b) => el("div", { classe: "deux" }, [el("div", {}, a), el("div", {}, b)]);
  const poser = o => { for (const [k, v] of Object.entries(o)) { pre[k] = v; const i = zone.querySelector("#r-" + k); if (i) i.value = v; } };

  const ici = new Set(organismes(s, p).map(o => o.id)), perdus = s.sel.filter(id => !ici.has(id)).length;
  s.sel = s.sel.filter(id => ici.has(id));
  const autreJour = el("div", { classe: "alerte", hidden: pre.date === aujourdhui() }, [el("p", { texte: "La date de cette saisie n'est pas celle d'aujourd'hui." }), bouton("maintenant", "Mettre la date et l'heure actuelles", () => { poser({ date: aujourdhui(), heure: heure() }); autreJour.hidden = true; sauver(); }, "sec")]);
  const justice = el("div"), cases = el("div"), adresses = el("div"), periode = el("div");
  function selonCadre() {
    const k = CADRES[pre.cadre], noms = [...new Set((k.cr ? R.juges : R.magistrats) || [])].filter(Boolean);
    const connu = noms.includes(pre.mag), libre = el("div", {}, c("mag", "Nom et qualité", { id: "r-magLibre", placeholder: k.cr ? "Madame Prénom NOM, juge d'instruction…" : "Madame Prénom NOM, substitut…" }));
    libre.firstChild.htmlFor = "r-magLibre";
    const choix = champ("r-mag", k.cr ? "Juge d'instruction mandant" : k.mag, { options: [["", "Choisir"], ...noms.map(n => [n, n]), ["autre", "Autre, à saisir"]], onchange: x => { const v = x.target.value; libre.hidden = v !== "autre"; pre.mag = v === "autre" ? "" : v; libre.querySelector("input").value = ""; sauver(); } });
    choix[1].value = connu ? pre.mag : pre.mag ? "autre" : ""; libre.hidden = choix[1].value !== "autre";
    justice.replaceChildren(...(k.noMag ? [] : [...choix, libre]), ...(k.cr ? [...c("crRef", "N° de commission rogatoire"), ...c("crDate", "Date de la commission rogatoire", { type: "date" }), ...c("crContre", "Information ouverte contre"), ...c("crPour", "Pour (infractions visées)", { lignes: true })] : []));
  }
  function selonOrganismes() {
    const l = organismes(s, p).filter(o => s.sel.includes(o.id));
    cases.querySelector("[data-compte]").textContent = `${l.length} réquisition${l.length > 1 ? "s" : ""}`;
    periode.hidden = !l.some(o => String(o.mission).includes("{PERIODE}"));
    adresses.replaceChildren(...l.filter(o => !envoiValable(String(o.envoi || "").trim()) || o.id in s.envois).flatMap(o => {
      const champs = champ("e-" + o.id, `Adresse d'envoi – ${o.court}`, { value: envoiDe(s, o), maxLength: 300, autocapitalize: "off", placeholder: "adresse électronique", oninput: x => { s.envois[o.id] = x.target.value; sauver(); } });
      return [...champs, bouton("main-propre-" + o.id, MAIN_PROPRE, () => { s.envois[o.id] = champs[1].value = MAIN_PROPRE; sauver(); }, "lien")];
    }));
  }
  const tout = vrai => { s.sel = vrai ? organismes(s, p).map(o => o.id) : []; for (const i of cases.querySelectorAll("input")) i.checked = vrai; selonOrganismes(); sauver(); };
  cases.append(el("div", { classe: "deux" }, [bouton("tout", "Tout cocher", () => tout(true), "sec"), bouton("rien", "Tout décocher", () => tout(false), "sec")]),
    ...organismes(s, p).map(o => el("label", { classe: "etape" }, [el("input", { type: "checkbox", id: "o-" + o.id, checked: s.sel.includes(o.id), onchange: x => { s.sel = x.target.checked ? [...new Set([...s.sel, o.id])] : s.sel.filter(i => i !== o.id); selonOrganismes(); sauver(); } }), el("span", { texte: o.court || o.titre })])),
    el("p", { classe: "aide", "data-compte": "" }));
  periode.append(...c("periode", "Traçabilité des fichiers : à partir du", { placeholder: "ex. : 01/01/2024" }));

  const groupes = [...new Set(Object.values(CADRES).map(k => k.grp))], cadre = el("select", { id: "r-cadre", onchange: x => { const avant = CADRES[pre.cadre].cr; pre.cadre = x.target.value; if (!!avant !== !!CADRES[pre.cadre].cr || CADRES[pre.cadre].noMag) pre.mag = ""; selonCadre(); sauver(); } },
    groupes.map(g => el("optgroup", { label: g }, Object.entries(CADRES).filter(([, k]) => k.grp === g).map(([value, k]) => el("option", { value, texte: k.label })))));
  cadre.value = pre.cadre;
  const notreCode = () => { if (codesPropres(p).includes(pre.code)) poser({ unite: "" }); };
  ajouter(zone, el("h1", { texte: "Réquisitions – Environnement" }),
    perdus ? el("p", { classe: "alerte", texte: `${perdus > 1 ? `${perdus} organismes cochés ne sont` : "Un organisme coché n'est"} plus dans le pack : vérifiez la liste.` }) : null, pre.date === aujourdhui() ? null : autreJour,
    el("h2", { texte: "Procédure" }), el("label", { htmlFor: "r-cadre", texte: "Cadre d'enquête" }), cadre,
    ...(codes.length ? liste("code", "Code unité", codes.map(k => [k, k]), notreCode) : c("code", "Code unité", { inputMode: "numeric" })), deux(c("pv", "N° de PV", { inputMode: "numeric", maxLength: 5 }), c("annee", "Année", { inputMode: "numeric", maxLength: 4 })),
    ...c("dossier", "N° de dossier justice (facultatif)"), ...liste("unite", "Au profit de", [["", "Notre unité (rien n'est écrit)"], ...unites.map(u => [u, u])]), deux(c("date", "Date", { type: "date" }), c("heure", "Heure", { type: "time" })), justice,
    el("h2", { texte: "Personne recherchée" }), ...c("nom", "Nom"), ...c("prenom", "Prénom"), ...c("naissance", "Date et lieu de naissance", { placeholder: "01/02/1990 à VILLE" }), inconnu("naissInc", "Naissance inconnue", "naissance"), ...c("adresse", "Adresse"), inconnu("adrInc", "Adresse inconnue", "adresse"),
    el("h2", { texte: "Organismes à requérir" }), cases, periode, adresses,
    el("h2", { texte: "Enquêteur" }), ...(enq.length > 1 || (enq.length && !p.profil?.nom) ? champ("r-enqueteur", "Choisir dans la liste", { options: [["", "Choisir"], ...enq.map((x, n) => [String(n), x.nom])], onchange: x => { const q = enq[+x.target.value]; if (x.target.value) poser({ enq: q.nom, mail: q.mail, qualite: q.qualite }); sauver(); } }) : []),
    ...c("enq", "Grade, prénom, nom"), ...liste("qualite", "Qualité", QUALITES.map(q => [q, q])), ...c("mail", "Courriel, pour le retour des réponses", { type: "email", autocapitalize: "off" }), e,
    el("div", { classe: "actions" }, [bouton("relire", "Relire et signer", async () => {
      sauver();
      const orgs = retenus(s, p), m = manques(s, orgs);
      if (m.length) return e.dire("À compléter : " + m.join(", ") + ".", true);
      e.dire("Préparation des documents…");
      const docs = orgs.map(org => ({ org, reception: null }));
      let pdf;
      try {
        const contenu = composerTout(pre, docs, { marianne: marianneDe(p.mariannes, pre.code) }, s.famille);
        if (contenu.contenu.includes('text:style-name="Thl"')) return e.dire("Il reste une mention à compléter.", true);
        pdf = await pdfDepuisOdt(contenu);
      } catch (x) { console.error(x); return e.dire("Les documents n'ont pas pu être préparés. La saisie est gardée.", true); }
      zone.replaceChildren(); window.scrollTo(0, 0); await relecture(zone, ctx, p, s, docs, pdf);
    }), bouton("abandonner", "Abandonner cette saisie", async () => {
      if (await demander(zone, "Effacer cette saisie ?", "Effacer", { danger: true })) { await oublier("requisition"); await ctx.aller("accueil"); }
    }, "danger")]));
  zone.querySelector("#r-naissance").disabled = pre.naissInc; zone.querySelector("#r-adresse").disabled = pre.adrInc;
  const listeEnq = zone.querySelector("#r-enqueteur"), moi = enq.findIndex(x => x.nom === pre.enq);
  if (listeEnq) listeEnq.value = moi < 0 ? "" : String(moi);
  selonCadre(); selonOrganismes();
}

// ---------- Relecture et signatures ----------
const enImage = sig => ({ w: sig.w, h: sig.h, url: imageDeSignature(sig, 3) });

async function relecture(zone, ctx, p, s, docs, pdf) {
  ctx.surRetour(() => ctx.aller("requisitions"));
  const vue = el("div"), e = etat(), requis = docs.map(d => ({ nom: "", reponse: "", ...s.requis?.[d.org.id], quand: "", signature: null }));
  let signature = null, enCours = false;
  const occuper = oui => { enCours = oui; relu.inert = oui; montrer(); };
  const cadre = bouton("zone-signature", "", async () => { const n = await signerPleinEcran(zone, s.pre.enq); if (n) { signature = n; montrer(); } }, "cadre-signature");
  const signer = bouton("signer", docs.length > 1 ? `Signer les ${docs.length} réquisitions` : "Signer la réquisition", async () => {
    if (!signature) return;
    const commences = requis.map((r, i) => [r, docs[i].org.court]).filter(([r]) => (r.nom.trim() || r.reponse || r.signature) && !(r.nom.trim() && r.reponse && r.signature));
    if (commences.length) return e.dire(`À compléter pour la personne requise (${commences.map(x => x[1]).join(", ")}) : nom, réponse et signature. Sinon, videz ces cases.`, true);
    occuper(true);
    // Écran quitté pendant la production : rien n'est rangé, la saisie reste. La pause laisse passer l'appui sur Retour.
    const suivre = async (n, t) => { e.dire(`Signature : document ${n} sur ${t}…`); await new Promise(r => setTimeout(r, 20)); if (!zone.isConnected) throw new Error("ecran-quitte"); };
    try {
      const finis = docs.map((d, i) => ({ org: d.org, reception: requis[i].signature ? { nom: requis[i].nom.trim(), reponse: requis[i].reponse, quand: requis[i].quand } : null }));
      const d = await produireRequisitions(s, finis, p, enImage(signature), requis.map(r => r.signature && enImage(r.signature)), suivre);
      if (!zone.isConnected) return;
      await ranger(d); await oublier("requisition"); await ctx.aller("dossier", d.id);
    } catch (x) { if (x.message === "ecran-quitte") return; console.error(x); occuper(false); e.dire(x.message === "trop-lourd" ? "Ces réquisitions sont trop lourdes pour un seul dossier : faites-en deux. La saisie est gardée." : "Les réquisitions n'ont pas pu être signées. La saisie est gardée.", true); }
  });
  const effacer = bouton("effacer-signature", "Effacer la signature", () => { signature = null; montrer(); }, "sec");
  function montrer() {
    cadre.replaceChildren(signature ? el("img", { src: signature.url, alt: "Votre signature" }) : el("span", { texte: "Toucher ici pour signer en plein écran" }));
    cadre.disabled = effacer.disabled = enCours; signer.disabled = !signature || enCours; effacer.hidden = !signature;
  }
  function personneRequise(d, i) {
    const r = requis[i], dit = el("p", { classe: "aide" });
    const nom = champ("q-nom-" + i, "Nom, prénom et fonction", { maxLength: 200, oninput: x => { r.nom = x.target.value; change(); } });
    const reponse = champ("q-reponse-" + i, "Sa réponse", { options: REPONSES.filter(([k]) => k !== "refus" || d.org.refus), onchange: x => { r.reponse = x.target.value; change(); } });
    nom[1].value = r.nom; reponse[1].value = r.reponse;
    // Sa signature vaut pour ce qu'elle a lu : un autre nom ou une autre réponse l'efface.
    const change = () => { const avait = r.signature; r.signature = null; r.quand = ""; signe(); if (avait) dit.textContent = "Nom ou réponse changé : sa signature est à refaire."; s.requis = { ...s.requis, [d.org.id]: { nom: r.nom, reponse: r.reponse } }; garder(structuredClone(s), "requisition"); };
    const signe = () => { dit.textContent = r.signature ? `Signée le ${r.quand.slice(0, 10).split("-").reverse().join("/")} à ${r.quand.slice(11)}.` : ""; vider.hidden = !r.signature; };
    const vider = bouton("vider-" + i, "Effacer sa signature", () => { r.signature = null; r.quand = ""; signe(); }, "lien");
    const b = bouton("requise-" + i, "Faire signer cette personne", async () => {
      if (!r.nom.trim() || !r.reponse) { dit.textContent = "Indiquez d'abord son nom et sa réponse."; return; }
      const n = await signerPleinEcran(zone, `${r.nom.trim()} : « ${REPONSES.find(x => x[0] === r.reponse)[1]} »`); if (n) { r.signature = n; r.quand = `${aujourdhui()}T${heure()}`; signe(); } }, "sec");
    signe();
    return el("details", { "data-requise": String(i) }, [el("summary", { texte: d.org.court || d.org.titre }), ...nom, ...reponse, b, dit, vider]);
  }
  const relu = el("div", {}, [el("h2", { texte: "Personne requise (facultatif)" }), el("p", { classe: "aide", texte: "Si elle est devant vous, elle peut signer sa réquisition. Sinon, ces lignes restent vides." }), ...docs.map(personneRequise)]);
  ajouter(zone, el("h1", { texte: "Relire, puis signer" }), vue,
    marianneDe(p.mariannes, s.pre.code) ? null : el("p", { classe: "alerte", texte: `Aucune Marianne dans le pack pour l'unité ${s.pre.code} : les documents partiront sans cachet.` }),
    relu, el("h2", { texte: "Signature de l'enquêteur" }), el("p", { classe: "aide", texte: s.pre.enq }), cadre, e, el("div", { classe: "actions" }, [signer, effacer]),
    el("p", { classe: "aide", texte: "Votre signature est posée sur chaque réquisition. Une fois signées, elles ne se modifient plus : une correction demande une nouvelle signature." }));
  montrer();
  await afficherPdf(vue, pdf).catch(x => { console.error(x); vue.replaceChildren(el("p", { classe: "erreur", texte: "L'aperçu n'a pas pu être affiché : ne signez pas sans avoir relu." })); relu.hidden = cadre.hidden = signer.hidden = effacer.hidden = true; });
}
