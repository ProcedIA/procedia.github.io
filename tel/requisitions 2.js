// Réquisitions : tuiles par famille, une saisie, une relecture, une signature de l'enquêteur, un document par destinataire.
// Ici, les écrans communs et la famille « Environnement » ; les autres sont décrites dans requisitions-familles.js.
import { el, ajouter, bouton, champ, etat, demander, aujourdhui } from "./ui.js";
import { pack } from "./liaison.js";
import { garder, reprendre, oublier } from "./brouillon.js";
import { proposer } from "./carnet-ui.js";
import { ranger } from "./dossiers.js";
import { signerPleinEcran } from "./signature-ui.js";
import { afficherPdf } from "./pdf-vue.js";
import { atelier, adresseEnvoi, completerManques, envoiValable, entete, heure, procedureNeuve } from "./procedure.js";
import { saisieFamille, documentsFamille, manquesFamille, formulaireFamille, gardeeAvecLeDossier } from "./requisitions-familles.js";
import { versB64 } from "/js/coffre.js";
import { CADRES } from "/js/requisitions/cadres.js";
import { manquesEnvironnement } from "/js/requisitions/environnement.js";
import { FAMILLES, tuilesFamille } from "/js/requisitions/tuiles.js";
import { composerDocument, composerTout, nomsDocuments } from "/js/requisitions/depuis-dossier.js";
import { pdfDepuisOdt } from "/js/requisitions/odt-pdf.js";
import { imageDeSignature } from "/js/requisitions/signature.js";
import { marianneDe } from "/js/requisitions/mariannes.js";
import { nouveauDossierRequisition, figerDossierRequisition, controlerDossier, FAMILLES_REQ, MAX_TOTAL } from "/js/terrain/dossier.js";

const REPONSES = [["", "Choisir"], ["sans", "Accepte, sans prêter serment"], ["avec", "Accepte et prête serment"], ["refus", "Refuse la mission"]];

// ---------- Tuiles ----------
// Un poste d'avant la 2.11 n'envoie que l'environnement, et ne saurait pas recevoir les autres familles.
const familles = p => FAMILLES.filter(f => Object.hasOwn(FAMILLES_REQ, f.id) && (f.id === "environnement" || (p.accepte || []).includes("familles")));
const tuile = (nom, titre, texte, fn) => { const b = el("button", { type: "button", classe: "tuile", "data-b": nom }, [el("b", { texte: titre }), texte ? el("small", { texte }) : null]); b.addEventListener("click", fn); return b; };
const sansReglages = (zone, ctx) => ajouter(zone, el("h1", { texte: "Réquisitions" }), el("p", { texte: "Le pack de ce téléphone ne contient pas les réquisitions. Sur le poste : Réglages › Téléphone, cochez « Réquisitions », puis renvoyez le pack." }),
  el("div", { classe: "actions" }, bouton("importer-pack", "Importer un nouveau pack", () => ctx.aller("pack"))));

export async function ecranRequisitions(zone, ctx) {
  const p = await pack(), s = await reprendre("requisition");
  if (!p.requisitions?.orgs) return sansReglages(zone, ctx);
  const l = familles(p);
  ajouter(zone, el("h1", { texte: "Réquisitions" }),
    s ? el("div", { classe: "info" }, [el("p", { texte: `Une saisie est en cours : ${s.titre || FAMILLES_REQ[s.famille]}.` }), bouton("reprendre", "La reprendre", () => ctx.aller("req-saisie"))]) : null,
    el("div", { classe: "tuiles carres" }, l.map(f => tuile("famille-" + f.id, f.titre, f.id === "environnement" ? "Banques, mairie, fournisseurs, organismes…" : f.texte, () => ctx.aller("req-famille", f.id)))),
    l.length > 1 ? null : el("p", { classe: "aide", texte: "Pour avoir ici la téléphonie, le CHU, les scellés et l'interprétariat : mettez Procédia à jour sur le poste, puis renvoyez un pack." }));
}
export async function ecranFamille(zone, ctx, id) {
  ctx.surRetour(() => ctx.aller("requisitions"));
  const p = await pack(), f = p.requisitions?.orgs && familles(p).find(x => x.id === id);
  if (!f) return ctx.aller("requisitions");
  const ouvrir = async t => {
    if (await reprendre("requisition")) {
      const r = await demander(zone, "Une autre saisie est en cours. La remplacer ?", "Remplacer", { non: "Reprendre la saisie en cours" });
      if (r === null) return;
      if (r) await oublier("requisition");
    }
    await ctx.aller("req-saisie", { ...t, famille: id });
  };
  // Le PV d'environnement et les relevés de frais se font sur le poste.
  const groupes = tuilesFamille(id, p.requisitions).map(g => ({ ...g, tuiles: g.tuiles.filter(t => t.vue === id) })).filter(g => g.tuiles.length);
  ajouter(zone, el("h1", { texte: f.titre }), ...groupes.flatMap((g, i) => [groupes.length > 1 ? el("h2", { texte: g.titre }) : null,
    el("div", { classe: "tuiles carres" }, g.tuiles.map((t, n) => tuile(`tuile-${i}-${n}`, t.titre, t.texte === t.titre ? "" : t.texte, () => ouvrir(t))))]));
}

// ---------- Saisie ----------
// t : tuile choisie. sel : organismes cochés ; envois : adresses saisies ici ; autres : organismes d'un dossier repris, absents du pack.
export function saisieRequisition(p, t = {}) {
  const famille = t.famille || "environnement", commun = { famille, titre: t.titre || "", envois: {}, pre: procedureNeuve(p) };
  return famille === "environnement" ? { ...commun, sel: t.tout ? p.requisitions.orgs.map(o => o.id) : [...(t.ids || [])], autres: [] } : saisieFamille(commun, p, t);
}
export function saisieDepuisRequisition(d, p) {
  if (d.famille !== "environnement") return { ...structuredClone(d.saisie), famille: d.famille, pre: { ...d.pre } };
  const connus = new Map((p.requisitions?.orgs || []).map(o => [o.id, o])), orgs = d.documents.map(x => x.org);
  return { famille: d.famille, sel: orgs.map(o => o.id), pre: { ...d.pre }, autres: orgs.filter(o => !connus.has(o.id)), envois: Object.fromEntries(orgs.filter(o => connus.has(o.id) && connus.get(o.id).envoi !== o.envoi).map(o => [o.id, o.envoi])) };
}
const organismes = (s, p) => [...p.requisitions.orgs, ...s.autres.filter(a => !p.requisitions.orgs.some(o => o.id === a.id))];
const envoiDe = (s, o) => s.envois[o.id] ?? o.envoi ?? "";
const retenus = (s, p) => organismes(s, p).filter(o => s.sel.includes(o.id)).map(o => ({ ...o, envoi: envoiDe(s, o).trim() }));
// Documents à produire : [{ org, reception, att?, nom? }], et ce qui manque pour les signer.
const documents = (s, p) => (s.famille === "environnement" ? retenus(s, p).map(org => ({ org, reception: null })) : documentsFamille(s, p));
function manques(s, p, docs) {
  if (s.famille !== "environnement") return manquesFamille(s, p, docs);
  const orgs = docs.map(d => d.org), m = completerManques(s.pre, manquesEnvironnement({ ...s.pre, cadre: CADRES[s.pre.cadre] }, orgs));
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
    finis.push({ org: d.org, reception: d.reception || null, pdf: { nom: noms[i], base64: versB64(octets) }, ...(d.att ? { att: d.att } : {}) });
  }
  const dossier = figerDossierRequisition(nouveauDossierRequisition(s.famille, s.pre), finis);
  return controlerDossier(dossier);   // ce que le poste refuserait ne doit pas être signé
}

export async function ecranSaisie(zone, ctx, t) {
  const p = await pack();
  if (!p.requisitions?.orgs) return sansReglages(zone, ctx);
  const enCours = await reprendre("requisition");
  if (!enCours && !t) return ctx.aller("requisitions");
  const s = enCours || saisieRequisition(p, t);
  ctx.surRetour(() => (s.famille === "video" ? ctx.aller("cameras") : ctx.aller("req-famille", s.famille)));
  // L'en-tête vient toujours du pack en place : corrigé sur le poste, il l'est aussi dans la saisie en cours.
  Object.assign(s.pre, entete(p));
  if (enCours) garder(structuredClone(s), "requisition");
  const a = atelier(zone, p, s), e = etat(), corps = s.famille === "environnement" ? formulaireEnvironnement(zone, p, s, a) : formulaireFamille(zone, p, s, a);
  ajouter(zone, el("h1", { texte: `Réquisitions – ${FAMILLES_REQ[s.famille]}` }), s.titre && s.famille !== "environnement" ? el("p", { classe: "aide", texte: s.titre }) : null, ...corps.avant, ...a.procedure, ...corps.noeuds, ...a.enqueteur, e,
    el("div", { classe: "actions" }, [bouton("relire", "Relire et signer", async () => {
      a.sauver();
      const docs = documents(s, p), m = manques(s, p, docs);
      if (m.length) return e.dire("À compléter : " + m.join(", ") + ".", true);
      e.dire("Préparation des documents…");
      let pdf;
      try {
        const contenu = composerTout(s.pre, docs, { marianne: marianneDe(p.mariannes, s.pre.code) }, s.famille);
        if (contenu.contenu.includes('text:style-name="Thl"')) return e.dire("Il reste une mention à compléter.", true);
        pdf = await pdfDepuisOdt(contenu);
      } catch (x) { console.error(x); return e.dire("Les documents n'ont pas pu être préparés. La saisie est gardée.", true); }
      zone.replaceChildren(); window.scrollTo(0, 0); await relecture(zone, ctx, p, s, docs, pdf);
    }), bouton("abandonner", "Abandonner cette saisie", async () => {
      if (await demander(zone, "Effacer cette saisie ?", "Effacer", { danger: true })) { await oublier("requisition"); await ctx.aller("accueil"); }
    }, "danger")]));
  a.demarrer(); corps.demarrer();
}

function formulaireEnvironnement(zone, p, s, a) {
  const { pre } = s, { c, sauver } = a, R = p.requisitions, cases = el("div"), adresses = el("div"), periode = el("div");
  const inconnu = (k, texte, cible) => { const i = el("input", { type: "checkbox", id: "r-" + k, checked: pre[k], onchange: x => { pre[k] = x.target.checked; zone.querySelector("#r-" + cible).disabled = pre[k]; sauver(); } }); return el("label", { classe: "case" }, [i, el("span", { texte })]); };
  const ici = new Set(organismes(s, p).map(o => o.id)), perdus = s.sel.filter(id => !ici.has(id)).length;
  s.sel = s.sel.filter(id => ici.has(id));
  function selonOrganismes() {
    const l = organismes(s, p).filter(o => s.sel.includes(o.id));
    cases.querySelector("[data-compte]").textContent = `${l.length} réquisition${l.length > 1 ? "s" : ""}`;
    periode.hidden = !l.some(o => String(o.mission).includes("{PERIODE}"));
    a.gardes = [...a.fixes];
    adresses.replaceChildren(...l.filter(o => !envoiValable(String(o.envoi || "").trim()) || o.id in s.envois).flatMap(o => {
      // Adresse saisie ici : elle peut rejoindre la fiche de l'organisme, dans les listes.
      const g = proposer("envoi-" + o.id, p, () => { const v = envoiDe(s, o).trim(); return R.orgs.some(x => x.id === o.id) && v !== String(o.envoi || "").trim() && envoiValable(v) ? { liste: "orgs", avant: o.id, valeur: { id: o.id, envoi: v } } : null; });
      a.gardes.push(g); g.rafraichir();
      return adresseEnvoi(s.envois, o.id, o.court, o.envoi, sauver, g);
    }));
  }
  const tout = vrai => { s.sel = vrai ? organismes(s, p).map(o => o.id) : []; for (const i of cases.querySelectorAll("input")) i.checked = vrai; selonOrganismes(); sauver(); };
  cases.append(el("div", { classe: "deux" }, [bouton("tout", "Tout cocher", () => tout(true), "sec"), bouton("rien", "Tout décocher", () => tout(false), "sec")]),
    ...organismes(s, p).map(o => el("label", { classe: "case" }, [el("input", { type: "checkbox", id: "o-" + o.id, checked: s.sel.includes(o.id), onchange: x => { s.sel = x.target.checked ? [...new Set([...s.sel, o.id])] : s.sel.filter(i => i !== o.id); selonOrganismes(); sauver(); } }), el("span", { texte: o.court || o.titre })])),
    el("p", { classe: "aide", "data-compte": "" }));
  periode.append(...c("periode", "Traçabilité des fichiers : à partir du", { placeholder: "ex. : 01/01/2024" }));
  return {
    avant: perdus ? [el("p", { classe: "alerte", texte: `${perdus > 1 ? `${perdus} organismes cochés ne sont` : "Un organisme coché n'est"} plus dans le pack : vérifiez la liste.` })] : [],
    noeuds: [el("h2", { texte: "Personne recherchée" }), ...c("nom", "Nom"), ...c("prenom", "Prénom"), ...c("naissance", "Date et lieu de naissance", { placeholder: "01/02/1990 à VILLE" }), inconnu("naissInc", "Naissance inconnue", "naissance"), ...c("adresse", "Adresse"), inconnu("adrInc", "Adresse inconnue", "adresse"),
      el("h2", { texte: "Organismes à requérir" }), cases, periode, adresses],
    demarrer() { zone.querySelector("#r-naissance").disabled = pre.naissInc; zone.querySelector("#r-adresse").disabled = pre.adrInc; selonOrganismes(); },
  };
}

// ---------- Relecture et signatures ----------
const enImage = sig => ({ w: sig.w, h: sig.h, url: imageDeSignature(sig, 3) });

async function relecture(zone, ctx, p, s, docs, pdf) {
  ctx.surRetour(() => ctx.aller("req-saisie"));
  const vue = el("div"), e = etat(), requis = docs.map(d => ({ nom: d.nom || "", reponse: "", ...s.requis?.[d.org.id], quand: "", signature: null }));
  let signature = null, enCours = false;
  const sansReponse = d => d.org.genre === "serment", seulSerment = docs.every(sansReponse);   // un serment ne porte que la signature de l'interprète
  const occuper = oui => { enCours = oui; relu.inert = oui; montrer(); };
  const cadre = bouton("zone-signature", "", async () => { const n = await signerPleinEcran(zone, s.pre.enq); if (n) { signature = n; montrer(); } }, "cadre-signature");
  const signer = bouton("signer", docs.length > 1 ? `Signer les ${docs.length} ${docs.every(d => !d.org.genre || d.org.genre === "requisition") ? "réquisitions" : "documents"}` : docs[0].org.genre === "saisie" ? "Signer le procès-verbal" : docs[0].org.genre === "serment" ? "Terminer" : "Signer la réquisition", async () => {
    if (!signature && !seulSerment) return;
    const commences = docs.map((d, i) => [requis[i], d]).filter(([r, d]) => !sansReponse(d) && (r.nom.trim() !== (d.nom || "") || r.reponse || r.signature) && !(r.nom.trim() && r.reponse && r.signature)).map(([, d]) => d.org.court);
    if (commences.length) return e.dire(`À compléter pour la personne requise (${commences.join(", ")}) : nom, réponse et signature. Sinon, videz ces cases.`, true);
    const serment = docs.findIndex(d => d.org.genre === "serment");
    if (serment >= 0 && !requis[serment].signature && !(await demander(zone, "L'interprète n'a pas signé sa prestation de serment. Continuer sans sa signature ?", "Continuer"))) return;
    occuper(true);
    // Écran quitté pendant la production : rien n'est rangé, la saisie reste. La pause laisse passer l'appui sur Retour.
    const suivre = async (n, t) => { e.dire(`Signature : document ${n} sur ${t}…`); await new Promise(r => setTimeout(r, 20)); if (!zone.isConnected) throw new Error("ecran-quitte"); };
    try {
      const finis = docs.map((d, i) => ({ org: d.org, ...(d.att ? { att: d.att } : {}), reception: requis[i].signature && !sansReponse(d) ? { nom: requis[i].nom.trim(), reponse: requis[i].reponse, quand: requis[i].quand } : null }));
      const d = await produireRequisitions(s, finis, p, signature && enImage(signature), requis.map(r => r.signature && enImage(r.signature)), suivre);
      if (!zone.isConnected) return;
      await ranger(s.famille === "environnement" ? d : { ...d, saisie: gardeeAvecLeDossier(s) }); await oublier("requisition"); await ctx.aller("dossier", d.id);
    } catch (x) { if (x.message === "ecran-quitte") return; console.error(x); occuper(false); e.dire(x.message === "trop-lourd" ? "Ces réquisitions sont trop lourdes pour un seul dossier : faites-en deux. La saisie est gardée." : "Les réquisitions n'ont pas pu être signées. La saisie est gardée.", true); }
  });
  const effacer = bouton("effacer-signature", "Effacer la signature", () => { signature = null; montrer(); }, "sec");
  function montrer() {
    cadre.replaceChildren(signature ? el("img", { src: signature.url, alt: "Votre signature" }) : el("span", { texte: "Toucher ici pour signer en plein écran" }));
    cadre.disabled = effacer.disabled = enCours; signer.disabled = (!signature && !seulSerment) || enCours; effacer.hidden = !signature;
  }
  function personneRequise(d, i) {
    const r = requis[i], dit = el("p", { classe: "aide" });
    if (d.org.genre === "saisie") return null;   // procès-verbal : l'enquêteur seul
    const nom = champ("q-nom-" + i, "Nom, prénom et fonction", { maxLength: 200, oninput: x => { r.nom = x.target.value; change(); } });
    const reponse = champ("q-reponse-" + i, "Sa réponse", { options: REPONSES.filter(([k]) => k !== "refus" || d.org.refus), onchange: x => { r.reponse = x.target.value; change(); } });
    nom[1].value = r.nom; reponse[1].value = r.reponse;
    // Sa signature vaut pour ce qu'elle a lu : un autre nom ou une autre réponse l'efface.
    const change = () => { const avait = r.signature; r.signature = null; r.quand = ""; signe(); if (avait) dit.textContent = "Nom ou réponse changé : sa signature est à refaire."; s.requis = { ...s.requis, [d.org.id]: { nom: r.nom, reponse: r.reponse } }; garder(structuredClone(s), "requisition"); };
    const signe = () => { dit.textContent = r.signature ? `Signée le ${r.quand.slice(0, 10).split("-").reverse().join("/")} à ${r.quand.slice(11)}.` : ""; vider.hidden = !r.signature; };
    const vider = bouton("vider-" + i, "Effacer sa signature", () => { r.signature = null; r.quand = ""; signe(); }, "lien");
    const b = bouton("requise-" + i, sansReponse(d) ? `Faire signer ${r.nom}` : "Faire signer cette personne", async () => {
      if (!sansReponse(d) && (!r.nom.trim() || !r.reponse)) { dit.textContent = "Indiquez d'abord son nom et sa réponse."; return; }
      const n = await signerPleinEcran(zone, sansReponse(d) ? `${r.nom} : prestation de serment` : `${r.nom.trim()} : « ${REPONSES.find(x => x[0] === r.reponse)[1]} »`); if (n) { r.signature = n; r.quand = `${aujourdhui()}T${heure()}`; signe(); } }, "sec");
    signe();
    return el("details", { "data-requise": String(i), open: sansReponse(d) }, [el("summary", { texte: d.org.court || d.org.titre }), ...(sansReponse(d) ? [] : [...nom, ...reponse]), b, dit, vider]);
  }
  const blocs = docs.map(personneRequise).filter(Boolean);
  const relu = el("div", {}, blocs.length ? [el("h2", { texte: seulSerment ? "Signature de l'interprète" : "Personne requise (facultatif)" }), seulSerment ? null : el("p", { classe: "aide", texte: "Si elle est devant vous, elle peut signer sa réquisition. Sinon, ces lignes restent vides." }), ...blocs] : []);
  const opj = seulSerment ? [] : [el("h2", { texte: "Signature de l'enquêteur" }), el("p", { classe: "aide", texte: s.pre.enq }), cadre];
  ajouter(zone, el("h1", { texte: "Relire, puis signer" }), vue,
    marianneDe(p.mariannes, s.pre.code) ? null : el("p", { classe: "alerte", texte: `Aucune Marianne dans le pack pour l'unité ${s.pre.code} : les documents partiront sans cachet.` }),
    relu, ...opj, e, el("div", { classe: "actions" }, [signer, effacer]),
    el("p", { classe: "aide", texte: seulSerment ? "Une fois terminé, le document ne se modifie plus." : "Votre signature est posée sur chaque document, sauf la prestation de serment. Une fois signés, ils ne se modifient plus : une correction demande une nouvelle signature." }));
  montrer();
  await afficherPdf(vue, pdf).catch(x => { console.error(x); vue.replaceChildren(el("p", { classe: "erreur", texte: "L'aperçu n'a pas pu être affiché : ne signez pas sans avoir relu." })); relu.hidden = cadre.hidden = signer.hidden = effacer.hidden = true; });
}
