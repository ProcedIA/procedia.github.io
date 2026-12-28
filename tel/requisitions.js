// Réquisitions : tuiles par famille, une saisie, une relecture, une signature de l'enquêteur, un document par destinataire.
// Ici, les écrans communs et la famille « Environnement » ; les autres sont décrites dans requisitions-familles.js.
import { el, ajouter, bouton, champ, etat, demander, aujourdhui } from "./ui.js";
import { pack } from "./liaison.js";
import { garder, reprendre, oublier } from "./brouillon.js";
import { proposer } from "./carnet-ui.js";
import { ranger } from "./dossiers.js";
import { signerPleinEcran, tournerSignature, enImage } from "./signature-ui.js";
import { afficherPdf } from "./pdf-vue.js";
import { atelier, adresseEnvoi, completerManques, envoiValable, entete, heure, procedureNeuve } from "./procedure.js";
import { saisieFamille, documentsFamille, manquesFamille, formulaireFamille, gardeeAvecLeDossier } from "./requisitions-familles.js";
import { choixRequis, choisi, cleRequis, aideRequis, generique } from "./destinataire-ui.js";
import { pourDestinataire } from "/js/requisitions/destinataire.js";
import { versB64 } from "/js/coffre.js";
import { CADRES } from "/js/requisitions/cadres.js";
import { REPONSES_CODE } from "/js/requisitions/gav.js";
import { manquesEnvironnement } from "/js/requisitions/environnement.js";
import { FAMILLES, tuilesFamille } from "/js/requisitions/tuiles.js";
import { composerDocument, composerTout, nomsDocuments } from "/js/requisitions/depuis-dossier.js";
import { pdfDepuisOdt } from "/js/requisitions/odt-pdf.js";
import { marianneDe, cadrerMarianne } from "/js/requisitions/mariannes.js";
import { nouveauDossierRequisition, figerDossierRequisition, controlerDossier, FAMILLES_REQ, MAX_TOTAL } from "/js/terrain/dossier.js";

const REPONSES = [["", "Choisir"], ["sans", "Accepte, sans prêter serment"], ["avec", "Accepte et prête serment"], ["refus", "Refuse la mission"]];
const reponsesDe = d => (d.org.code ? [REPONSES[0], ...REPONSES_CODE] : REPONSES.filter(([k]) => k !== "refus" || d.org.refus));

// ---------- Tuiles ----------
// Un poste d'avant la 2.11 n'envoie que l'environnement, et ne saurait pas recevoir les autres familles ; la garde à vue est venue plus tard encore.
const familles = p => FAMILLES.filter(f => Object.hasOwn(FAMILLES_REQ, f.id) && (f.id === "environnement" || (p.accepte || []).includes(f.id === "gav" ? "requisitions-gav" : "familles")));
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
  return famille === "environnement" ? { ...commun, sel: t.tout ? p.requisitions.orgs.map(o => o.id) : [...(t.ids || [])], autres: [], c: {} } : saisieFamille(commun, p, t);
}
export function saisieDepuisRequisition(d, p) {
  if (d.famille !== "environnement") return { ...structuredClone(d.saisie), famille: d.famille, pre: { ...d.pre } };
  const connus = new Map((p.requisitions?.orgs || []).map(o => [o.id, o])), orgs = d.documents.map(x => x.org);
  const s = { famille: d.famille, sel: orgs.map(o => o.id), pre: { ...d.pre }, c: { ...d.saisie?.c }, autres: orgs.filter(o => !connus.has(o.id)) };
  s.envois = Object.fromEntries(orgs.filter(o => !generique(s, requisPar(o).k) || (connus.has(o.id) && connus.get(o.id).envoi !== o.envoi)).map(o => [cleEnvoi(s, o), o.envoi]));
  return s;
}
const organismes = (s, p) => [...p.requisitions.orgs, ...s.autres.filter(a => !p.requisitions.orgs.some(o => o.id === a.id))];
// Personne requise de chaque organisme : la sienne, sauf choix contraire. Son adresse d'envoi suit ce choix.
const requisPar = o => ({ k: "rq_env_" + o.id, titre: o.court || o.titre, metiers: [], generique: o.requerons });
const cleEnvoi = (s, o) => (generique(s, requisPar(o).k) ? o.id : cleRequis(s, requisPar(o).k));
const adresse = (s, p, o) => pourDestinataire(o, choisi(s, p, requisPar(o)));
const envoiDe = (s, p, o) => s.envois[cleEnvoi(s, o)] ?? adresse(s, p, o).envoi ?? "";
const retenus = (s, p) => organismes(s, p).filter(o => s.sel.includes(o.id)).map(o => ({ ...adresse(s, p, o), envoi: envoiDe(s, p, o).trim() }));
// Documents à produire : [{ org, reception, att?, nom? }], et ce qui manque pour les signer.
const documents = (s, p) => (s.famille === "environnement" ? retenus(s, p).map(org => ({ org, reception: null })) : documentsFamille(s, p));
function manques(s, p, docs) {
  if (s.famille !== "environnement") return manquesFamille(s, p, docs);
  const orgs = docs.map(d => d.org), m = completerManques(s.pre, manquesEnvironnement({ ...s.pre, cadre: CADRES[s.pre.cadre] }, orgs));
  if (!orgs.length) m.push("au moins un organisme");
  for (const o of orgs) if (!String(o.requerons || "").trim()) m.push(`destinataire (${o.court})`); else if (!envoiValable(o.envoi)) m.push(`adresse d'envoi (${o.court})`);
  return m;
}

// ---------- Documents ----------
// « avancement » est appelé avant chaque document. Les signatures, et le code d'un téléphone (d.secret), entrent dans les PDF et ne sont gardés nulle part ailleurs.
export async function produireRequisitions(s, docs, p, sigOpj, sigsRequises = [], avancement = () => {}) {
  const noms = nomsDocuments(s.pre, docs, "pdf"), finis = [];
  let total = 0;
  for (const [i, d] of docs.entries()) {
    await avancement(i + 1, docs.length);
    const marianne = await cadrerMarianne(marianneDe(p.mariannes, s.pre.code));   // calculée une seule fois
    const octets = await pdfDepuisOdt(composerDocument(s.pre, d.secret ? { ...d, reception: { ...d.reception, ...d.secret } } : d, { marianne, sigOpj, sigReq: sigsRequises[i] || null }, s.famille), { titre: `Réquisition – ${d.org.titre}` });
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
  if (s.famille === "environnement") s.c ??= {};   // saisie commencée avant que la personne requise se choisisse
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
        const contenu = composerTout(s.pre, docs, { marianne: await cadrerMarianne(marianneDe(p.mariannes, s.pre.code)) }, s.famille);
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
  // Une ligne par organisme coché, gardée d'une fois sur l'autre pour ne pas gêner la frappe.
  const requis = el("details", { "data-requis-env": "", open: Object.keys(s.c).some(k => /^rq_env_/.test(k) && !/_(txt|adr|tel)$/.test(k) && !generique(s, k)) }), lignes = new Map(), aide = aideRequis(p);
  const ligneRequise = o => { if (!lignes.has(o.id)) lignes.set(o.id, choixRequis(p, s, requisPar(o), () => { selonOrganismes(); sauver(); })); return lignes.get(o.id); };
  requis.append(el("summary", { texte: "Choisir une autre personne requise" }), ...(aide ? [el("p", { classe: "aide", texte: aide })] : []), el("div"));
  let montres = "";
  function selonOrganismes() {
    const l = organismes(s, p).filter(o => s.sel.includes(o.id)), ids = l.map(o => o.id).join();
    if (ids !== montres) { montres = ids; requis.lastChild.replaceChildren(...l.map(ligneRequise)); }
    requis.hidden = !l.length; l.forEach(o => ligneRequise(o).maj());
    cases.querySelector("[data-compte]").textContent = `${l.length} réquisition${l.length > 1 ? "s" : ""}`;
    periode.hidden = !l.some(o => String(o.mission).includes("{PERIODE}"));
    a.gardes = [...a.fixes, ...l.map(o => ligneRequise(o).garde)];
    adresses.replaceChildren(...l.flatMap(o => {
      const cle = cleEnvoi(s, o), autre = cle !== o.id, qui = adresse(s, p, o);
      if (!String(qui.requerons || "").trim() || (envoiValable(String(qui.envoi || "").trim()) && !(cle in s.envois))) return [];
      if (autre) return adresseEnvoi(s.envois, cle, choisi(s, p, requisPar(o)).nom, qui.envoi, sauver, null);

      // Adresse saisie ici : elle peut rejoindre la fiche de l'organisme, dans les listes.
      const g = proposer("envoi-" + o.id, p, () => { const v = envoiDe(s, p, o).trim(); return R.orgs.some(x => x.id === o.id) && v !== String(o.envoi || "").trim() && envoiValable(v) ? { liste: "orgs", avant: o.id, valeur: { id: o.id, envoi: v } } : null; });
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
      el("h2", { texte: "Organismes à requérir" }), cases, requis, periode, adresses],
    demarrer() { zone.querySelector("#r-naissance").disabled = pre.naissInc; zone.querySelector("#r-adresse").disabled = pre.adrInc; selonOrganismes(); },
  };
}

// ---------- Relecture et signatures ----------
// s.presente : « oui » quand la personne requise est là pour répondre et signer. Sans réponse, ses lignes restent à remplir à la main.
async function relecture(zone, ctx, p, s, docs, pdf) {
  ctx.surRetour(() => ctx.aller("req-saisie"));
  const vue = el("div"), e = etat(), requis = docs.map(d => ({ nom: d.nom || "", reponse: "", ...s.requis?.[d.org.id], quand: "", signature: null, code: "", pin: "" }));
  let signature = null, enCours = false;
  const sansReponse = d => d.org.genre === "serment", seulSerment = docs.every(sansReponse);   // un serment ne porte que la signature de l'interprète
  const la = () => s.presente === "oui", retenir = () => garder(structuredClone(s), "requisition");
  const occuper = oui => { enCours = oui; relu.inert = oui; montrer(); };
  const cadre = bouton("zone-signature", "", async () => { const n = await signerPleinEcran(zone, s.pre.enq); if (n) { signature = n; montrer(); } }, "cadre-signature");
  const signer = bouton("signer", docs.length > 1 ? `Signer les ${docs.length} ${docs.every(d => !d.org.genre || d.org.genre === "requisition") ? "réquisitions" : "documents"}` : docs[0].org.genre === "saisie" ? "Signer le procès-verbal" : docs[0].org.genre === "serment" ? "Terminer" : "Signer la réquisition", async () => {
    if (!signature && !seulSerment) return;
    // Demande de code : la personne qui refuse peut aussi refuser de signer.
    const complet = r => !!(r.nom.trim() && r.reponse && (r.signature || r.reponse === "refuse") && (r.reponse !== "communique" || r.code.trim()));
    const commences = !la() ? [] : docs.map((d, i) => [requis[i], d]).filter(([r, d]) => !sansReponse(d) && (r.nom.trim() !== (d.nom || "") || r.reponse || r.signature) && !complet(r)).map(([, d]) => d.org.court);
    if (la() && (commences.length || !docs.some((d, i) => !sansReponse(d) && complet(requis[i])))) return e.dire(`À compléter pour la personne requise${commences.length ? ` (${commences.join(", ")})` : ""} : nom, réponse${docs.some(d => d.org.code) ? ", code communiqué" : ""} et signature. Si elle n'est pas là, répondez « Non ».`, true);
    const serment = docs.findIndex(d => d.org.genre === "serment");
    if (serment >= 0 && !requis[serment].signature && !(await demander(zone, "L'interprète n'a pas signé sa prestation de serment. Continuer sans sa signature ?", "Continuer"))) return;
    occuper(true);
    // Écran quitté pendant la production : rien n'est rangé, la saisie reste. La pause laisse passer l'appui sur Retour,
    // qui compte tout de suite : l'écran suivant ne s'affiche qu'après lecture du stockage, parfois lente.
    const demeure = ctx.temoin(), ici = () => zone.isConnected && demeure();
    const suivre = async (n, t) => { e.dire(`Signature : document ${n} sur ${t}…`); await new Promise(r => setTimeout(r, 20)); if (!ici()) throw new Error("ecran-quitte"); };
    try {
      const finis = docs.map((d, i) => ({ org: d.org, ...(d.att ? { att: d.att } : {}), reception: la() && !sansReponse(d) && complet(requis[i]) ? { nom: requis[i].nom.trim(), reponse: requis[i].reponse, quand: requis[i].quand || `${aujourdhui()}T${heure()}` } : null,
        ...(la() && requis[i].reponse === "communique" ? { secret: { code: requis[i].code.trim(), pin: requis[i].pin.trim() } } : {}) }));
      const d = await produireRequisitions(s, finis, p, signature && enImage(signature), requis.map(r => r.signature && enImage(r.signature)), suivre);
      if (!ici()) return;
      await ranger({ ...d, saisie: s.famille === "environnement" ? { c: { ...s.c } } : gardeeAvecLeDossier(s) }); await oublier("requisition"); await ctx.aller("dossier", d.id);
    } catch (x) { if (x.message === "ecran-quitte") return; console.error(x); occuper(false); e.dire(x.message === "trop-lourd" ? "Ces réquisitions sont trop lourdes pour un seul dossier : faites-en deux. La saisie est gardée." : "Les réquisitions n'ont pas pu être signées. La saisie est gardée.", true); }
  });
  const effacer = bouton("effacer-signature", "Effacer", () => { signature = null; montrer(); }, "sec"), tourner = bouton("tourner-signature", "Tourner", () => { signature = tournerSignature(signature); montrer(); }, "sec"), retouches = el("div", { classe: "deux retouches" }, [tourner, effacer]);
  function montrer() {
    cadre.replaceChildren(signature ? el("img", { src: signature.url, alt: "Votre signature" }) : el("span", { texte: "Toucher ici pour signer en plein écran" }));
    cadre.disabled = effacer.disabled = tourner.disabled = enCours; signer.disabled = (!signature && !seulSerment) || enCours; retouches.hidden = !signature;
  }
  const relire = [];   // remet chaque bloc d'accord avec sa signature
  function personneRequise(d, i) {
    const r = requis[i], dit = el("p", { classe: "aide" }), apercu = el("div", { classe: "cadre-signature" });
    if (d.org.genre === "saisie") return null;   // procès-verbal : l'enquêteur seul
    const nom = champ("q-nom-" + i, "Nom, prénom et fonction", { maxLength: 200, oninput: x => { r.nom = x.target.value; change(); } });
    const reponse = champ("q-reponse-" + i, "Sa réponse", { options: reponsesDe(d), onchange: x => { r.reponse = x.target.value; change(); } });
    nom[1].value = r.nom; reponse[1].value = r.reponse;
    // Le code n'est jamais mis dans la saisie gardée : écran quitté, il est à redonner.
    const secret = d.org.code ? el("div", {}, [...[["code", "Code ou schéma de déverrouillage"], ["pin", "Code PIN"]].flatMap(([k, t]) => champ(`q-${k}-${i}`, t, { maxLength: 100, autocapitalize: "off", spellcheck: false, oninput: x => { r[k] = x.target.value; change(); } })), el("p", { classe: "aide", texte: "Écrit dans le document signé seulement : ce code n'est gardé nulle part ailleurs." })]) : null;
    // Sa signature vaut pour ce qu'elle a lu : un autre nom ou une autre réponse l'efface.
    const change = () => { const avait = r.signature; r.signature = null; r.quand = ""; signe(); if (avait) dit.textContent = "Nom ou réponse changé : sa signature est à refaire."; s.requis = { ...s.requis, [d.org.id]: { nom: r.nom, reponse: r.reponse } }; retenir(); };
    const signe = () => { if (secret) secret.hidden = r.reponse !== "communique"; dit.textContent = r.signature ? `Signée le ${r.quand.slice(0, 10).split("-").reverse().join("/")} à ${r.quand.slice(11)}.` : ""; retouches.hidden = apercu.hidden = !r.signature; apercu.replaceChildren(...(r.signature ? [el("img", { src: r.signature.url, alt: "Sa signature" })] : [])); };
    const retouches = el("div", { classe: "deux retouches" }, [bouton("tourner-" + i, "Tourner", () => { r.signature = tournerSignature(r.signature); signe(); }, "sec"), bouton("vider-" + i, "Effacer", () => { r.signature = null; r.quand = ""; signe(); }, "sec")]);
    const b = bouton("requise-" + i, sansReponse(d) ? `Faire signer ${r.nom}` : "Faire signer cette personne", async () => {
      if (!sansReponse(d) && (!r.nom.trim() || !r.reponse)) { dit.textContent = "Indiquez d'abord son nom et sa réponse."; return; }
      if (r.reponse === "communique" && !r.code.trim()) { dit.textContent = "Indiquez d'abord le code communiqué."; return; }
      const n = await signerPleinEcran(zone, sansReponse(d) ? `${r.nom} : prestation de serment` : `${r.nom.trim()} : « ${reponsesDe(d).find(x => x[0] === r.reponse)[1]} »`); if (n) { r.signature = n; r.quand = `${aujourdhui()}T${heure()}`; signe(); } }, "sec");
    signe(); relire.push(signe);
    return el("details", { "data-requise": String(i), open: sansReponse(d) || seule || !!(la() && (r.reponse || r.nom !== (d.nom || ""))) }, [el("summary", { texte: d.org.court || d.org.titre }), ...(sansReponse(d) ? [] : [...nom, ...reponse, secret].filter(Boolean)), b, dit, apercu, retouches]);
  }
  const requisitions = docs.filter(d => !["serment", "saisie"].includes(d.org.genre)), seule = requisitions.length === 1;
  const blocs = docs.map((d, i) => [d, personneRequise(d, i)]).filter(x => x[1]), siens = el("div", {}, blocs.filter(([d]) => !sansReponse(d)).map(x => x[1])), serments = blocs.filter(([d]) => sansReponse(d)).map(x => x[1]);
  const consigne = el("p", { classe: "aide" }), oui = bouton("requise-oui", "Oui", () => repondre("oui")), non = bouton("requise-non", "Non", async () => {
    if (docs.some((d, i) => !sansReponse(d) && requis[i].signature) && !(await demander(zone, "Sa signature sera retirée. Continuer ?", "Retirer"))) return;
    docs.forEach((d, i) => { if (!sansReponse(d)) requis[i].signature = null; }); relire.forEach(f => f()); repondre("non");
  });
  function repondre(r) { if (r) { s.presente = r; retenir(); }
    for (const [b, v] of [[oui, "oui"], [non, "non"]]) { b.className = s.presente === v ? "" : "sec"; b.setAttribute("aria-pressed", String(s.presente === v)); }
    siens.hidden = !la(); if (!la()) e.dire("");
    consigne.textContent = !la() ? "Si elle n'est pas là, sa réponse et sa signature restent à remplir à la main sur le document." : seule ? "Indiquez son nom et sa réponse, puis faites-la signer." : "Ouvrez la réquisition qui la concerne, indiquez son nom et sa réponse, puis faites-la signer.";
  }
  repondre();
  const relu = el("div", {}, [...(requisitions.length ? [el("h2", { texte: "La personne requise est-elle devant vous ?" }), el("div", { classe: "deux" }, [oui, non]), consigne, siens] : []), ...(serments.length ? [el("h2", { texte: "Signature de l'interprète" }), ...serments] : [])]);
  const opj = seulSerment ? [] : [el("h2", { texte: "Signature de l'enquêteur" }), el("p", { classe: "aide", texte: s.pre.enq }), cadre, retouches];
  ajouter(zone, el("h1", { texte: "Relire, puis signer" }), vue,
    marianneDe(p.mariannes, s.pre.code) ? null : el("p", { classe: "alerte", texte: `Aucune Marianne dans le pack pour l'unité ${s.pre.code} : les documents partiront sans cachet.` }),
    relu, ...opj, e, el("div", { classe: "actions" }, signer),
    el("p", { classe: "aide", texte: seulSerment ? "Une fois terminé, le document ne se modifie plus." : "Votre signature est posée sur chaque document, sauf la prestation de serment. Une fois signés, ils ne se modifient plus : une correction demande une nouvelle signature." }));
  montrer();
  await afficherPdf(vue, pdf).catch(x => { console.error(x); vue.replaceChildren(el("p", { classe: "erreur", texte: "L'aperçu n'a pas pu être affiché : ne signez pas sans avoir relu." })); relu.hidden = cadre.hidden = signer.hidden = retouches.hidden = true; });
}
