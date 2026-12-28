// Attestation de mission : saisie, relecture du document entier, signature de l'enquêteur, document figé.
import { el, ajouter, bouton, champ, etat, demander, aujourdhui } from "./ui.js";
import { pack } from "./liaison.js";
import { garder, reprendre, oublier } from "./brouillon.js";
import { proposer } from "./carnet-ui.js";
import { ranger } from "./dossiers.js";
import { signerPleinEcran, tournerSignature } from "./signature-ui.js";
import { afficherPdf } from "./pdf-vue.js";
import { depuisB64, versB64 } from "/js/coffre.js";
import { ATT_TYPES, valeursAttestation, manquesAttestation, remplirAttestation, lireReference, figerPdf } from "/js/attestation-officielle.js";
import { CATEGORIE_PAR_TYPE, TYPE_PAR_CATEGORIE, STATUTS, tousMetiers, rangementDe, metierPourTitre, titreMetierDossier } from "/js/requisitions/categories-att.js";
import { splitMails } from "/js/requisitions/odt.js";
import { prestataireRequis } from "/js/requisitions/destinataire.js";
import { marianneDe, cadrerMarianne } from "/js/requisitions/mariannes.js";
import { nouveauDossier, figerDossier } from "/js/terrain/dossier.js";

const HORAIRE = ["interp", "retr", "sang", "prel"], FIN = ["interp", "retr"], LIEU = ["interp", "trad", "retr"];
const TITRE_DATE = { interp: "Date de la prestation", retr: "Date de la prestation", trad: "Date de réception de la traduction", sang: "Date de la prise de sang", prel: "Date du prélèvement", gav: "Date" };
const CHAMPS_PDF = { Texte7: "référence", Texte8: "juridiction", Texte1: "prestataire", Texte2: "adresse", "Adresse e-mail48_es_:signer:email": "courriel", Texte4: "téléphone", Texte5: "autorité requérante", Texte6: "service", Texte38: "prestation réalisée", Texte41: "signataire", Texte44: "« Fait à »" };
const typesDe = categorie => { const l = Object.keys(CATEGORIE_PAR_TYPE).filter(t => CATEGORIE_PAR_TYPE[t] === categorie); return l.length ? l : [TYPE_PAR_CATEGORIE[categorie] || "autre"]; };
const marianne = (p, ref) => marianneDe(p.mariannes, lireReference(ref)?.code);

// ---------- Document ----------
async function remplir(pre, p, ajouts) {
  const pdf = remplirAttestation(depuisB64(p.modele.pdf), p.modele.meta, valeursAttestation(pre), { marianne: await cadrerMarianne(marianne(p, pre.ref)), ...ajouts });
  if (pdf.coupes.length) throw Object.assign(new Error("texte-coupe"), { champs: pdf.coupes.map(c => CHAMPS_PDF[c] || c) });
  return figerPdf(pdf);
}
const nomPdf = pre => ["Attestation_fin_de_mission", pre.presta.split(",")[0].slice(0, 40), pre.ref.replace(/\//g, "-")].filter(Boolean).join("_").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9_-]+/g, "_") + ".pdf";
// La signature entre dans le PDF et n'est gardée nulle part ailleurs.
export async function produireAttestation(dossier, p, signature) {
  return figerDossier(dossier, { nom: nomPdf(dossier.pre), base64: versB64(await remplir(dossier.pre, p, { signature })) });
}

// ---------- Saisie ----------
function enqueteurs(p) {
  const o = p.profil || {}, moi = [o.grade, o.prenom, o.nom].filter(Boolean).join(" "), l = [];
  if (o.nom) l.push({ nom: `${moi}, ${String(o.qualite).startsWith("Agent") ? "APJ" : "OPJ"}`, mail: o.courriel });
  for (const e of p.enqueteurs || []) if (e.nom && e.nom !== moi) l.push({ nom: e.nom, mail: e.mail });
  return l;
}
const service = (p, mail) => [p.unite?.serviceCourt, mail].filter(Boolean).join(" - ");

// La saisie en cours garde la référence en trois cases ; « ref » n'est composée qu'une fois le n° de PV connu.
// metier : une des entrées de « Pour qui ? ». Hors des catégories du formulaire, son titre accompagne la catégorie « autre ».
export function saisieNeuve(p, metier) {
  const { categorie, metier: hors } = rangementDe(metier), titre = hors && tousMetiers(p.metiers).find(m => m.id === hors)?.titre;
  const u = p.unite || {}, e = enqueteurs(p)[0] || {}, jour = aujourdhui();
  return { categorie, ...(titre ? { metier: titre } : {}), code: u.codes?.[0] || "", pv: "", annee: jour.slice(0, 4), pre: { type: typesDe(categorie)[0], presta: "", adresse: "", mail: "", tel: "", statut: "", txt: "", date: jour, heure: "", fin: "", pages: "", lieu: "site",
    gavType: "init", expType: "expMed", jur: u.juridiction || "", autorite: e.nom || "", service: service(p, e.mail), sign: e.nom || "", faitA: u.faitA || "", dateDoc: jour, ref: "" } };
}
export function saisieDepuis(d) {
  const r = lireReference(d.pre.ref) || {};
  return { categorie: d.categorie, ...(d.metier ? { metier: d.metier } : {}), code: r.code || "", pv: r.pv || "", annee: r.annee || "", pre: { ...d.pre } };
}
// Attestation d'une mission demandée par réquisition. d : dossier de réquisition ; x : l'un de ses documents, avec l'attestation
// qu'il appelle (att) quand il y en a une, et la personne requise qui l'a signé (reception).
const sansAccents = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Un organisme de la liste est nommé par son titre ; une autre personne choisie à sa place, par son nom.
const remplace = (p, x) => { const o = (p.requisitions?.orgs || []).find(y => y.id === x.org.id); return !!o && !!x.org.requerons && o.requerons !== x.org.requerons; };
function prestataire(p, d, x, q) {
  const connu = q ? q.presta : x.att ? x.att.pre.presta || "" : d.famille === "video" ? d.pre.nom : (d.famille === "environnement" && !remplace(p, x) ? x.org.titre : x.org.requerons) || x.org.court, nom = (x.reception?.nom || "").trim();
  if (!nom || sansAccents(connu).includes(sansAccents(nom))) return connu.trim() || nom;
  if (!connu.trim()) return nom;
  if (/(docteur|psychologue)\s*$/i.test(connu)) return `${connu.trim()} ${nom.replace(/^(le\s+)?(docteur|dr\.?)\s+/i, "")}`;   // « CHU - Docteur … », à compléter
  return /\b(docteur|dr)\b|interprète/i.test(connu) ? connu.trim() : `${connu.trim()} - ${nom}`;   // le formulaire veut la structure, puis la personne
}
export function saisieDeMission(p, d, x) {
  const q = x.att ? null : prestataireRequis(p, x.org.requerons);   // choisi dans la liste : ses coordonnées et son métier suivent
  const s = saisieNeuve(p, x.att?.categorie || q?.metier || "autre"), { enq = "", qualite = "", mail = "" } = d.pre, { from, ref, ...att } = x.att?.pre || {};
  const signataire = enq ? `${enq}, ${qualite.startsWith("Agent") ? "APJ" : "OPJ"}` : "", courriel = /@/.test(x.org.envoi || "") ? splitMails(x.org.envoi)[0] : "";
  Object.assign(s, { code: d.pre.code, pv: d.pre.pv, annee: d.pre.annee });
  Object.assign(s.pre, Object.fromEntries(Object.entries(att).filter(([, v]) => v)), { presta: prestataire(p, d, x, q), ...(x.att ? {} : { mail: courriel || q?.mail || "" }), ...(q ? { adresse: q.adresse, tel: q.tel, statut: q.statut } : {}), ref: [s.code, s.pv, s.annee].join("/") });
  if (signataire) Object.assign(s.pre, { autorite: signataire, sign: signataire, service: service(p, mail) });
  return s;
}

// choix : revenir aux catégories sans perdre la saisie en cours.
export async function ecranAttestation(zone, ctx, choix) {
  const p = await pack(), b = await reprendre(), enCours = b && b.pre && b.categorie;
  if (enCours && !choix) return formulaire(zone, ctx, p, b);
  ajouter(zone, el("h1", { texte: "Attestation de mission" }), enCours ? bouton("reprendre", "Reprendre la saisie en cours", () => ctx.aller("attestation")) : null, el("p", { texte: "Pour qui ?" }), el("div", { classe: "tuiles carres" }, tousMetiers(p.metiers).map(c => {
    const t = el("button", { type: "button", classe: "tuile", "data-categorie": c.id }, el("b", { texte: c.titre }));
    t.addEventListener("click", async () => {
      if (enCours && !(await demander(zone, "Une saisie est en cours. La remplacer par une nouvelle ?", "Remplacer", { danger: true }))) return;
      if (enCours) await oublier();
      zone.replaceChildren(); formulaire(zone, ctx, p, saisieNeuve(p, c.id));
    }); return t;
  })));
}

function formulaire(zone, ctx, p, s) {
  ctx.surRetour(() => ctx.aller("attestation", true));
  const titreMetier = titreMetierDossier(s);
  if (!titreMetier) throw new Error("metier-inconnu");   // saisie abîmée : l'écran d'erreur propose une sortie
  const codesPack = p.unite?.codes || [];
  const e = etat(), types = typesDe(s.categorie), variables = el("div"), interpretes = p.interpretes || [], prestataires = p.prestataires || [], enq = enqueteurs(p);
  const gardes = [
    proposer("personne", p, () => {
      const { presta = "", adresse = "", mail = "", tel = "", statut = "", type } = s.pre; if (!presta.trim()) return null;
      if (s.categorie !== "interprete") return { liste: "prestataires", valeur: { lib: presta, adresse, mail, tel, statut, type, metier: (s.metier && metierPourTitre(s.metier, p.metiers)?.id) || s.categorie } };
      const [, nom, langues = ""] = presta.trim().match(/^(.*?)(?:,\s*interprète(?:\s+en\s+langues?)?\s*(.*))?$/is);
      return { liste: "interpretes", valeur: { nom, langues: langues.replace("…", ""), adresse1: adresse, courriel: mail, telephone: tel } };
    }),
    proposer("enqueteur", p, () => (!s.pre.autorite?.trim() || enq.some(x => x.nom === s.pre.autorite.trim()) ? null : { liste: "enqueteurs", valeur: { nom: s.pre.autorite, mail: ((s.pre.service || "").match(/[^\s@]+@[^\s@]+$/) || [""])[0] } })),
  ];
  const garderSaisie = () => { s.pre.ref = s.pv.trim() ? `${s.code.trim()}/${s.pv.trim()}/${s.annee.trim()}` : ""; garder({ ...s, pre: { ...s.pre } }); gardes.forEach(g => g.rafraichir()); };
  const c = (k, titre, props = {}) => champ("a-" + k, titre, { value: s.pre[k], oninput: x => { s.pre[k] = x.target.value; garderSaisie(); }, ...props });
  const r = (k, titre, props = {}) => el("div", {}, champ("a-" + k, titre, { value: s[k], oninput: x => { s[k] = x.target.value; garderSaisie(); }, ...props }));
  const poser = o => { for (const [k, v] of Object.entries(o)) { s.pre[k] = v || ""; const i = zone.querySelector("#a-" + k); if (i) i.value = s.pre[k]; } };
  const personne = v => {
    if (!v) return;
    if (v[0] === "i") { const i = interpretes[+v.slice(1)]; poser({ presta: `${i.nom}, interprète en langue ${i.langues || "…"}`, adresse: [i.adresse1, i.adresse2].filter(Boolean).join(", "), mail: i.courriel, tel: i.telephone, statut: STATUTS[i.statut] }); }
    else { const x = prestataires[+v.slice(1)]; poser({ presta: x.lib, adresse: x.adresse, mail: x.mail, tel: x.tel, statut: x.statut }); if (types.includes(x.type)) { poser({ type: x.type }); selonType(); } }
    garderSaisie();
  };
  function selonType() {
    const t = s.pre.type, deux = (a, b) => el("div", { classe: "deux" }, [el("div", {}, a), b ? el("div", {}, b) : null]);
    variables.replaceChildren(
      ...(t === "autre" ? c("txt", "Prestation réalisée", { lignes: true }) : []),
      ...(t === "gav" ? c("gavType", "Examen", { options: [["init", "Initial"], ["prol", "Prolongation"]] }) : []),
      ...(t === "exp" ? c("expType", "Type d'expertise", { options: [["expMed", "Médicale"], ["expPsychiatre", "Psychiatrique"], ["expPsycho", "Psychologique"], ["expMedPsy", "Médico-psychologique"], ["expHors", "Hors normes"]] }) : []),
      ...c("date", TITRE_DATE[t] || "Date de réception du rapport (ou de réalisation)", { type: "date" }),
      ...(t === "trad" ? c("pages", "Nombre de pages", { inputMode: "numeric" }) : []),
      ...(HORAIRE.includes(t) ? [deux(c("heure", FIN.includes(t) ? "Début" : "Heure", { type: "time" }), FIN.includes(t) ? c("fin", "Fin", { type: "time" }) : null)] : []),
      ...(LIEU.includes(t) ? c("lieu", "Lieu de réalisation", { options: [["site", "Sur site"], ["dom", "Au domicile du prestataire"]] }) : []));
    for (const x of variables.querySelectorAll("select")) x.value = s.pre[x.id.slice(2)];
  }
  const codes = [...new Set([...codesPack, s.code].filter(Boolean))];
  const groupe = (titre, l) => (l.length ? el("optgroup", { label: titre }, l.map(([value, texte]) => el("option", { value, texte }))) : null);
  const liste = el("select", { id: "a-personne", onchange: x => personne(x.target.value) }, [el("option", { value: "", texte: "Saisie libre" }),
    groupe("Interprètes", interpretes.map((i, n) => ["i" + n, [i.nom, i.langues].filter(Boolean).join(" – ")])), groupe("Prestataires", prestataires.map((x, n) => ["p" + n, x.lib]))]);
  zone.append(el("h1", { texte: titreMetier }),
    el("h2", { texte: "Procédure" }), ...(codes.length ? champ("a-code", "Code unité", { options: codes.map(k => [k, k]), onchange: x => { s.code = x.target.value; garderSaisie(); } }) : [r("code", "Code unité", { inputMode: "numeric" })]),
    el("div", { classe: "deux" }, [r("pv", "N° de PV", { inputMode: "numeric", maxLength: 5 }), r("annee", "Année", { inputMode: "numeric", maxLength: 4 })]), ...c("jur", "Juridiction"),
    el("h2", { texte: "Personne requise" }), el("label", { htmlFor: "a-personne", texte: "Choisir dans la liste" }), liste,
    ...c("presta", "Nom, prénom ou structure", { lignes: true }), ...c("statut", "Statut", { options: [["", "Non renseigné"], ["cosp", "COSP"], ["noncosp", "non COSP"], ["nonconc", "non concerné"]] }),
    ...c("adresse", "Adresse"), ...c("mail", "Courriel", { type: "email", autocapitalize: "off" }), ...c("tel", "Téléphone", { type: "tel" }), gardes[0],
    el("h2", { texte: "Mission réalisée" }), ...(types.length > 1 ? c("type", "Nature de la mission", { options: types.map(t => [t, ATT_TYPES[t]]), oninput: null, onchange: x => { s.pre.type = x.target.value; selonType(); garderSaisie(); } }) : []), variables,
    el("h2", { texte: "Enquêteur" }), ...(enq.length > 1 ? champ("a-enqueteur", "Choisir dans la liste", { options: enq.map((x, n) => [String(n), x.nom]), onchange: x => { const q = enq[+x.target.value]; poser({ autorite: q.nom, sign: q.nom, service: service(p, q.mail) }); garderSaisie(); } }) : []),
    ...c("autorite", "Nom, prénom, qualité", { oninput: x => { s.pre.autorite = s.pre.sign = x.target.value; garderSaisie(); } }), ...c("service", "Service et courriel"), gardes[1],
    el("div", { classe: "deux" }, [el("div", {}, c("faitA", "Fait à")), el("div", {}, c("dateDoc", "Le", { type: "date" }))]), e,
    el("div", { classe: "actions" }, [bouton("relire", "Relire et signer", async () => {
      garderSaisie();
      const m = manquesAttestation(s.pre).filter(x => !/référence/.test(x));
      if (!lireReference(s.pre.ref)) m.unshift("n° de PV et année (en chiffres)");
      if (m.length) return e.dire("À compléter : " + m.join(", ") + ".", true);
      if (FIN.includes(s.pre.type) && s.pre.fin <= s.pre.heure) {
        if (s.pre.fin === s.pre.heure) return e.dire("L'heure de fin est la même que l'heure de début.", true);
        if (!(await demander(zone, `De ${s.pre.heure} à ${s.pre.fin} : la mission s'est terminée le lendemain ?`, "Oui, le lendemain"))) return;
      }
      e.dire("Préparation du document…");
      let pdf; try { pdf = await remplir(s.pre, p, {}); } catch (x) { return e.dire(x.champs ? `Texte trop long pour le formulaire : ${x.champs.join(", ")}. Raccourcissez-le.` : "Le document n'a pas pu être préparé.", true); }
      zone.replaceChildren(); await relecture(zone, ctx, p, s, pdf);
    }), bouton("abandonner", "Abandonner cette saisie", async () => {
      if (await demander(zone, "Effacer cette saisie ?", "Effacer", { danger: true })) { await oublier(); await ctx.aller("accueil"); }
    }, "danger")]));
  for (const k of ["statut", "type"]) { const x = zone.querySelector("#a-" + k); if (x) x.value = s.pre[k]; }
  if (codes.length) zone.querySelector("#a-code").value = s.code;
  selonType(); gardes.forEach(g => g.rafraichir());
}

// ---------- Relecture et signature ----------
async function relecture(zone, ctx, p, s, pdf) {
  ctx.surRetour(() => ctx.aller("attestation"));
  const vue = el("div"), e = etat();
  let signature = null;
  const cadre = bouton("zone-signature", "", async () => { const n = await signerPleinEcran(zone, s.pre.sign); if (n) { signature = n; montrer(); } }, "cadre-signature");
  const signer = bouton("signer", "Signer le document", async () => {
    if (!signature) return;
    e.dire("Signature du document…");
    try {
      const d = await produireAttestation({ ...nouveauDossier(s.pre), categorie: s.categorie, ...(s.metier ? { metier: s.metier } : {}) }, p, signature);
      await ranger(d); await oublier(); await ctx.aller("dossier", d.id);
    } catch (x) { console.error(x); e.dire("Le document n'a pas pu être signé. La saisie est gardée.", true); }
  });
  const effacer = bouton("effacer-signature", "Effacer", () => { signature = null; montrer(); }, "sec"), retouches = el("div", { classe: "deux retouches" }, [bouton("tourner-signature", "Tourner", () => { signature = tournerSignature(signature); montrer(); }, "sec"), effacer]);
  function montrer() {
    cadre.replaceChildren(signature ? el("img", { src: signature.url, alt: "Votre signature" }) : el("span", { texte: "Toucher ici pour signer en plein écran" }));
    signer.disabled = !signature; retouches.hidden = !signature;
  }
  ajouter(zone, el("h1", { texte: "Relire, puis signer" }), vue,
    marianne(p, s.pre.ref) ? null : el("p", { classe: "alerte", texte: `Aucune Marianne dans le pack pour l'unité ${s.code} : le document partira sans cachet.` }),
    el("h2", { texte: "Signature de l'enquêteur" }), el("p", { classe: "aide", texte: s.pre.sign || "" }), cadre, retouches, e,
    el("div", { classe: "actions" }, signer),
    el("p", { classe: "aide", texte: "Une fois signé, le document ne se modifie plus. Une correction demande une nouvelle signature." }));
  montrer();
  await afficherPdf(vue, pdf).catch(x => { console.error(x); vue.replaceChildren(el("p", { classe: "erreur", texte: "L'aperçu n'a pas pu être affiché : ne signez pas sans avoir relu." })); cadre.hidden = signer.hidden = retouches.hidden = true; });
}
