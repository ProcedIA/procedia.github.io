// Téléphonie, CHU, scellés et interprétariat : les cases de chaque famille. Les textes viennent des modules partagés avec le
// poste : ces cases portent donc les mêmes noms que les siennes (« dc_nom », « la_type »…), rangées dans s.c.
// Les noms de lieux et de services viennent du pack (p.requisitions.locaux), jamais de ce fichier, qui est public.
import { el, bouton, champ, etat } from "./ui.js";
import { proposer } from "./carnet-ui.js";
import { partager } from "./fichiers.js";
import { adresseEnvoi, completerManques, enqueteurs, envoiValable } from "./procedure.js";
import { CADRES } from "/js/requisitions/cadres.js";
import { choixRequis, choisi, casesRequises, adresseRequise, aideRequis, generique, reglagesRequis } from "./destinataire-ui.js";
import { ajoutOperateur, choixDepart, operateurAutre, pourDestinataire } from "/js/requisitions/destinataire.js";
import { REQS, ROLES_CHU, SCELLES_DEFAUT, cocheeDOffice, destinatairesChu, generiqueChu, etatChu, pieceChu, manquesChu, attestationChu } from "/js/requisitions/chu.js";
import { MISSIONS, nomInterprete, languesDe, interpretesPourRequisitions, interpretesPrestataires, interpreteLibre, genreInterprete, etatTr, piecesTr, manquesTr, attestationTr } from "/js/requisitions/traduction.js";
import { ciblesSaisies, travauxTel, pieceTel, cibleCourte, manquesTel, avisRegime, codeAffiche } from "/js/requisitions/telephonie.js";
import { LA_TYPES, LA_GROUPES, casesDuType, labosRequis, ROLES_LABO, laboPrefere, lireScelles, dansEnvoi, estIrcgn, etatLabo, piecesLabo, manquesLabo, textesCases, devisLabo, odsScelles, fichierLabo, attestationLabo, listeScelles } from "/js/requisitions/scelles.js";
import { DUREES, ROLE_MEDECIN, etatGav, piecesGav, manquesGav, attestationGav, depuisFiche, libelleFiche, memeCode, requisMedecin } from "/js/requisitions/gav.js";
import { chargerGav, fichesGav } from "/js/gav/poste.js";
import { cleDe } from "/js/terrain/ajouts.js";
import { MAX_DOCUMENTS } from "/js/terrain/dossier.js";
import { pieceVideo, creneauInvalide, titreCamera, camerasValables } from "/js/carte/cameras.js";

const net = v => String(v ?? "").trim();
const reglages = reglagesRequis, locaux = p => p.requisitions.locaux || {};
const commun = s => ({ ...s.pre, cadre: CADRES[s.pre.cadre] });
// Une case : k son nom ; si : quand la montrer. Une section : titre, aide, champs, noeud (bloc à part).
const f = (k, titre, plus = {}) => ({ k, titre, ...plus });
const LIBRE = ["L", "Autre, à saisir"], SEXES = [["M", "Homme"], ["F", "Femme"]];
const seul = l => (l.length === 1 ? l[0] : "");
// Choix dans une liste du pack, ou saisie à la main, que l'on peut garder pour la prochaine fois.
// Son adresse se saisit plus bas, sous une clé propre à chaque choix : celle d'un destinataire ne passe jamais à un autre.
const cleFiche = (s, k) => `${k}-${s.c[k]}`;
const choixDansListe = (k, titre, { options, si = () => true, exemple, garde, plus = [] }) => [
  f(k, titre, { options: (s, p) => [["", "Choisir"], ...options(s, p), LIBRE], si }), f(k + "_txt", "À saisir", { exemple, si: s => si(s) && s.c[k] === "L" }),
  ...plus.map(x => ({ ...x, si: s => si(s) && s.c[k] === "L" })), { garde: k, si: s => si(s) && s.c[k] === "L", lire: garde },
];
// Cases à cocher d'une liste. liste(s, p) : [[clé, texte]].
const coches = (nom, liste, quoi) => ({ noeud: (s, p, maj) => {
  const l = liste(s, p), boite = el("div"), compte = el("p", { classe: "aide" });
  const dire = () => { compte.textContent = quoi(s[nom].length); };
  const tout = oui => { s[nom] = oui ? l.map(x => x[0]) : []; for (const i of boite.querySelectorAll("input")) i.checked = oui; dire(); maj(); };
  boite.append(...(l.length > 2 ? [el("div", { classe: "deux" }, [bouton(nom + "-tout", "Tout cocher", () => tout(true), "sec"), bouton(nom + "-rien", "Tout décocher", () => tout(false), "sec")])] : []),
    ...l.map(([id, texte]) => el("label", { classe: "case" }, [el("input", { type: "checkbox", id: `${nom}-${id}`, checked: s[nom].includes(id), onchange: x => { s[nom] = l.map(y => y[0]).filter(i => (i === id ? x.target.checked : s[nom].includes(i))); dire(); maj(); } }), el("span", { texte })])), compte);
  dire(); return boite;
} });
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

// ---------- CHU, médecins et pompes funèbres ----------
const fait = (...ids) => s => ids.some(i => s.sel.includes(i));
const etatDuChu = (s, p) => etatChu(commun(s), s.c, s.onglet, destinatairesChu(casesRequises(s), reglages(p)), reglages(p), locaux(p));
const identite = p => [f(p + "_sexe", "Sexe", { options: SEXES }), f(p + "_nom", "Nom"), f(p + "_prenom", "Prénom(s)"), f(p + "_neLe", "Né(e) le", { exemple: "JJ/MM/AAAA" }), f(p + "_neA", "à", { exemple: "commune, ou « au » suivi du pays" })];
const CHU = {
  neuf(s, p, t) {
    const L = locaux(p), R = reglages(p), o = REQS[t.onglet] ? t.onglet : "deces", jour = s.pre.date;
    if (o === "deces") s.pre.cadre = "DC";
    return { onglet: o, sel: REQS[o].map(r => r.id).filter(id => (t.ids ? t.ids.includes(id) : cocheeDOffice(o, id))), c: {
      dc_sexe: "M", dc_decDate: jour, dc_commune: L.commune || "", dc_med: choixDepart(R, ["medecin"]), dc_pf: choixDepart(R, ["pf"]),
      vi_sexe: "F", vi_faits: "viol", vi_quand: "durant la nuit écoulée", vs_date: jour, vs_lieu: L.saisieLieu || "", vs_medq: L.saisieMedecin || "", vs_scelles: SCELLES_DEFAUT.join("\n"),
      bl_sexe: "M", bl_adm: jour, bl_bless: "blessures par arme à feu", bl_vest: true, ct_unite: R.redacteur || "" } };
  },
  sections: (s, p) => [
    { titre: "Réquisitions à produire", ...coches("sel", (s, p) => REQS[s.onglet].map(r => [r.id, r.court({ L: locaux(p) })]), n => pluriel(n, "document")) },
    ...(s.onglet === "deces" ? [
      { titre: "Défunt", aide: "Un décès se traite en principe en découverte de cadavre (article 74) : ce cadre est choisi d'office.", champs: [f("dc_inconnu", "Personne non identifiée", { case: true }), ...identite("dc").map(x => (x.k === "dc_sexe" ? x : { ...x, si: s => !s.c.dc_inconnu }))] },
      { titre: "Découverte et décès", champs: [f("dc_decDate", "Découvert(e) le", { type: "date" }), f("dc_decesDate", "Décès le (si différent)", { type: "date", si: fait("salle", "aut") }), f("dc_lieu", "Lieu de découverte (tel qu'il sera écrit)", { exemple: "à proximité du 1 rue de l'Exemple à VILLE", si: fait("med", "enl") }), f("dc_commune", "Commune du décès", { si: fait("salle", "aut") })] },
      { titre: "Rendez-vous", si: fait("trbs", "bs", "trumj", "salle", "aut"), champs: [
        f("dc_bs", "Body scan le", { type: "datetime-local", si: fait("trbs", "bs") }), f("dc_aut", "Autopsie le", { type: "datetime-local", si: fait("trumj", "salle", "aut") }), f("dc_telc", "Téléphone à contacter (body scan)", { type: "tel", si: fait("bs") })] },
    ] : s.onglet === "viol" ? [
      { titre: "Victime", champs: [...identite("vi"), f("vi_faits", "Nature des faits"), f("vi_quand", "Moment des faits (PV de saisie)", { si: fait("saisie") })] },
      { titre: "PV de saisie des prélèvements", si: fait("saisie"), champs: [f("vs_date", "Saisie le", { type: "date" }), f("vs_debut", "De", { type: "time" }), f("vs_fin", "à", { type: "time" }), f("vs_lieu", "Lieu de la saisie", { lignes: true }), f("vs_med", "Médecin (Docteur …)", { exemple: "NOM Prénom" }), f("vs_medq", "Qualité du médecin"),
        f("vs_assist", "Assisté(e) par (facultatif)", { options: (s, p) => [["", "Personne"], ...enqueteurs(p).map(e => [e.nom, e.nom])] }), f("vs_scelles", "Prélèvements et scellés, un par ligne", { lignes: 8 })] },
    ] : [{ titre: "Victime blessée", champs: [...identite("bl"), f("bl_adm", "Admis(e) le", { type: "date", si: fait("exam") }), f("bl_bless", "Blessures", { si: fait("exam", "acces") }), f("bl_vest", "Demander la remise du vestiaire de la victime", { case: true, si: fait("exam") })] }]),
    { titre: "Personnes requises", aide: aideRequis(p), si: s => ROLES_CHU.some(r => fait(...r.ids)(s)), champs: ROLES_CHU.filter(r => REQS[s.onglet].some(x => r.ids.includes(x.id))).map(r => ({ requis: { ...r, generique: generiqueChu(r, reglages(p)).requerons }, si: fait(...r.ids) })) },
    { titre: "Intervention des secours", si: fait("corg", "sdis"), champs: [f("it_dt", "Intervention le", { type: "datetime-local" }), f("it_lieu", "Lieu de l'intervention", { exemple: "rue de l'Exemple à VILLE" }), f("it_cat", "Catégorie de l'appel (facultatif)", { si: fait("corg") }), f("it_nat", "Nature des faits (facultatif)", { si: fait("sdis") })] },
    { titre: "Contact gendarmerie", si: fait("contact"), champs: [f("ct_unite", "Contact"), f("ct_tel", "Téléphone", { type: "tel" })] },
  ],
  documents(s, p) {
    const e = etatDuChu(s, p), ids = new Set(s.sel);
    const v = s.onglet === "deces" ? (e.inconnu ? { nom: "Personne non identifiée" } : e) : s.onglet === "viol" ? e.vi : e.bl;
    s.pre.nom = v.nom || ""; s.pre.prenom = v.prenom || "";
    return REQS[s.onglet].filter(r => ids.has(r.id)).map(r => {
      const att = attestationChu(r, e), role = ROLES_CHU.find(x => x.ids.includes(r.id));
      return { org: pieceChu(r, e, ids), att, adr: role ? adresseRequise(s, p, role) : null };
    });
  },
  manques: (s, p) => manquesChu(etatDuChu(s, p), new Set(s.sel)),
};

// ---------- Téléphonie ----------
const prestations = (s, p) => (reglages(p).prests || []).filter(x => s.sel.includes(x.id));
const vise = (...cibles) => (s, p) => prestations(s, p).some(x => cibles.includes(x.cible));
const avecDelai = d => (s, p) => prestations(s, p).some(x => x.delai === d), avecCloture = (s, p) => prestations(s, p).some(x => x.cloture);
const etatTel = s => ({ ...commun(s), du: s.c.tDu || "", au: s.c.tAu || "", duree: s.c.tDuree || "", obs: s.c.tObs || "", art: s.c.tArt || "", cloture: { ref: s.c.tcRef, liid: s.c.tcLiid, prolongations: s.prol } });
const casesOperateur = s => ({ ...s.c, tOp_mail: net(s.envois["op-autre"]) });
const operateurs = (s, p) => [...(reglages(p).ops || []).filter(o => s.ops.includes(o.id || o.court)), ...(s.c.tOpPlus ? [operateurAutre(casesOperateur(s))].filter(Boolean) : [])];
const TELEPHONIE = {
  neuf: (s, p, t) => ({ sel: [...(t.ids || [])], plusieurs: !t.ids, ops: (reglages(p).ops || []).length === 1 ? [reglages(p).ops[0].id || reglages(p).ops[0].court] : [], prol: [], c: { tDuree: "un mois" } }),
  sections: s => [
    ...(s.plusieurs ? [{ titre: "Prestations", ...coches("sel", (s, p) => (reglages(p).prests || []).map(x => [x.id, [codeAffiche(x), x.label].filter(Boolean).join(" – ")]), n => pluriel(n, "prestation")) }] : []),
    { noeud: (s, p) => { const n = el("p", { classe: "alerte" }); n.maj = () => { n.textContent = avisRegime(prestations(s, p)); n.hidden = !n.textContent; }; return n; } },
    { titre: "Opérateurs à requérir", ...coches("ops", (s, p) => (reglages(p).ops || []).map(o => [o.id || o.court, o.court]), n => pluriel(n, "opérateur")) },
    { champs: [f("tOpPlus", "Autre opérateur, à saisir", { case: true }), f("tOp_txt", "Nom de l'opérateur", { si: s => s.c.tOpPlus }), f("tOp_adr", "Adresse postale (facultatif)", { si: s => s.c.tOpPlus }), { garde: "operateur", si: s => s.c.tOpPlus, lire: s => ajoutOperateur(casesOperateur(s)) }] },
    { titre: "Cible", champs: [
      f("tTel", "Numéro(s) de téléphone, un par ligne", { lignes: 3, clavier: "tel", si: vise("tel") }), f("tNom", "Nom", { si: vise("identite") }), f("tPrenom", "Prénom", { si: vise("identite") }), f("tNeLe", "Né(e) le", { exemple: "JJ/MM/AAAA", si: vise("identite") }), f("tNeA", "à", { si: vise("identite") }),
      f("tImei", "IMEI, un par ligne", { lignes: 2, clavier: "numeric", si: vise("imei") }), f("tImsi", "IMSI, un par ligne", { lignes: 2, clavier: "numeric", si: vise("imsi") }), f("tIp", "Adresses IP, une par ligne : IP ; date et heure ; port", { lignes: 3, si: vise("ip") }), f("tMailC", "Adresse(s) e-mail, une par ligne", { lignes: 2, clavier: "email", si: vise("email") }),
      f("tLibre", "Texte de la mission", { lignes: 5, exemple: "Bien vouloir nous communiquer…", si: vise("libre") }), f("tObs", "Observation ajoutée à la mission (facultatif)")] },
    { titre: "Période", si: avecDelai("periode"), champs: [f("tDu", "Du", { type: "date" }), f("tAu", "au", { type: "date" })] },
    { titre: "Durée", si: avecDelai("duree"), champs: [f("tDuree", "Durée de la mesure")] },
    { titre: "Clôture : références PNIJ", si: avecCloture, champs: [f("tcRef", "Référence PNIJ d'ouverture"), f("tcLiid", "LIID d'ouverture", { clavier: "numeric" })], noeud: prolongations },
    { titre: "Article", champs: [f("tArt", "Article prévoyant la réquisition (facultatif, remplace celui du cadre)")] },
  ],
  documents(s, p) {
    const cibles = ciblesSaisies(s.c), e = etatTel(s), jobs = travauxTel(prestations(s, p), operateurs(s, p), cibles), vus = [...new Set(jobs.map(j => cibleCourte(j.p, j.targets)).filter(Boolean))];
    s.pre.nom = vus.length ? vus[0] + (vus.length > 1 ? ` et ${vus.length - 1} autre${vus.length > 2 ? "s" : ""}` : "") : "Téléphonie"; s.pre.prenom = "";
    return jobs.map(j => { const org = pieceTel(j, e), o = j.op; return { org: { ...org, id: org.id.slice(0, 400) }, adr: { cle: "op-" + (o.id || o.court), nom: o.court, liste: "ops", avant: o.id === "autre" ? "" : o.id } }; });
  },
  manques(s, p, docs) {
    const l = prestations(s, p), m = manquesTel(etatTel(s), l, ciblesSaisies(s.c));
    if (!l.length) m.push("au moins une prestation");
    if (s.c.tOpPlus && !net(s.c.tOp_txt)) m.push("nom de l'autre opérateur"); else if (!operateurs(s, p).length) m.push("au moins un opérateur");
    if (docs.length > MAX_DOCUMENTS) m.push(`moins de réquisitions à la fois (${docs.length}, pour ${MAX_DOCUMENTS} au plus)`);
    return m;
  },
};
function prolongations(s, p, maj) {
  const boite = el("div");
  const dessiner = () => {
    const c = (i, k, titre, plus) => champ(`tc-${k}-${i}`, `${titre} – prolongation ${i + 1}`, { value: s.prol[i][k], maxLength: 300, oninput: x => { s.prol[i][k] = x.target.value; maj(); }, ...plus });
    boite.replaceChildren(...s.prol.flatMap((_, i) => [...c(i, "ref", "Référence PNIJ"), ...c(i, "liid", "LIID", { inputMode: "numeric" }), bouton("retirer-prol-" + i, "Retirer cette prolongation", () => { s.prol.splice(i, 1); dessiner(); maj(); }, "lien")]),
      bouton("ajouter-prol", "Ajouter une prolongation", () => { s.prol.push({ ref: "", liid: "" }); dessiner(); maj(); }, "sec"));
  };
  dessiner(); return boite;
}

// ---------- Interprétariat ----------
const interpretes = p => { const l = interpretesPourRequisitions({ espaces: (p.interpretes || []).map(identite => ({ identite })) }); return [...l, ...interpretesPrestataires(reglages(p), l)]; };
function interprete(s, p) {
  const it = s.c.tr_int === "L" ? interpreteLibre(s.c.tr_int_txt, net(s.c.tr_int_adr), net(s.c.tr_int_mail), net(s.c.tr_int_tel)) : interpretes(p).find(x => x.nom === s.c.tr_int) || null;
  return it && !genreInterprete(it) && s.c.tr_int_genre ? { ...it, genre: s.c.tr_int_genre } : it;
}
const sansGenre = (s, p) => { const it = interprete({ c: { ...s.c, tr_int_genre: "" } }, p); return !!it && s.c.tr_wSer && !genreInterprete(it); };
const etatDeTr = (s, p) => etatTr(commun(s), s.c, interprete(s, p), reglages(p), locaux(p));
const mission = (...l) => s => l.includes(s.c.tr_mission);
const choisirLangue = (s, p) => { s.c.tr_int_genre = ""; s.c.tr_langue = languesDe(interprete(s, p))[0] || ""; };
const TRADUCTION = {
  neuf(s, p, t) {
    const c = { tr_int: seul(interpretes(p).map(x => x.nom)), tr_mission: "aud", tr_expert: true, tr_serDate: s.pre.date, tr_wReq: !t.docs || t.docs.includes("req"), tr_wSer: !t.docs || t.docs.includes("ser") };
    choisirLangue({ c }, p); return { c };
  },
  sections: () => [
    { titre: "Documents", champs: [f("tr_wReq", "Réquisition à interprète", { case: true }), f("tr_wSer", "Prestation de serment de personne qualifiée", { case: true })] },
    { titre: "Interprète", champs: [
      f("tr_int", "Interprète requis", { options: (s, p) => [["", "Choisir"], ...interpretes(p).map(x => [x.nom, [nomInterprete(x), x.langues].filter(Boolean).join(" — ")]), LIBRE], apres: choisirLangue }),
      f("tr_int_txt", "À saisir", { exemple: "Mme ou M. Prénom NOM", si: s => s.c.tr_int === "L" }), f("tr_int_adr", "Commune (facultatif)", { si: s => s.c.tr_int === "L" }), f("tr_int_mail", "Courriel (facultatif)", { type: "email", si: s => s.c.tr_int === "L" }), f("tr_int_tel", "Téléphone (facultatif)", { type: "tel", si: s => s.c.tr_int === "L" }),
      f("tr_int_genre", "Civilité, pour le serment", { options: [["", "Choisir"], ["F", "Madame"], ["M", "Monsieur"]], si: sansGenre }), f("tr_langue", "Langue"),
      { garde: "tr_int", si: s => s.c.tr_int === "L", lire: s => { const t = net(s.c.tr_int_txt); return t ? { liste: "interpretes", valeur: { nom: t, langues: net(s.c.tr_langue), adresse1: net(s.c.tr_int_adr), courriel: net(s.c.tr_int_mail), telephone: net(s.c.tr_int_tel) } } : null; } }] },
    { titre: "Mission", si: s => s.c.tr_wReq, champs: [
      f("tr_mission", "Nature de la mission", { options: Object.entries(MISSIONS) }), f("tr_expert", "Mentionner l'absence d'interprète expert inscrit près la cour d'appel", { case: true, si: s => s.c.tr_mission !== "libre" }),
      f("tr_pers", "Personne(s) entendue(s), une par ligne", { lignes: 2, exemple: "madame NOM Prénom", si: mission("aud", "audpp", "gav") }), f("tr_gavLieu", "Accompagnement (facultatif)", { exemple: "à VILLE", si: mission("gav") }), f("tr_doc", "Document à traduire", { exemple: "le texte fourni", si: mission("ecrit") }), f("tr_libre", "Texte de la mission", { lignes: 5, si: mission("libre") }),
      f("tr_du", "Mission prévue le, ou du (facultatif)", { type: "date" }), f("tr_au", "au (facultatif)", { type: "date" }), f("tr_lieuRedac", "« Nous trouvant… » (si ce n'est pas au bureau de l'unité)"),
      f("tr_h1", "Début de l'interprétariat (facultatif)", { type: "time" }), f("tr_h2", "Fin (facultatif)", { type: "time" })] },
    { titre: "Serment", si: s => s.c.tr_wSer, champs: [f("tr_serDate", "Serment prêté le", { type: "date" })] },
  ],
  documents(s, p) {
    const e = etatDeTr(s, p); s.pre.nom = e.it ? nomInterprete(e.it) : ""; s.pre.prenom = "";
    return piecesTr(e).map(org => ({ org, nom: e.it ? nomInterprete(e.it) : "", att: org.id === "req" ? attestationTr(e) : null }));
  },
  manques: (s, p) => manquesTr(s.c.tr_wReq ? etatDeTr(s, p) : { ...etatDeTr(s, p), mission: "proc", langue: "—" }).map(t => t.replace(/^(civilité de l'interprète).*/, "$1")),
};

// ---------- Scellés et laboratoires ----------
const type = s => LA_TYPES[s.c.la_type], estType = (...l) => s => l.includes(s.c.la_type), avecLabo = s => !type(s).noLab, avecScelles = s => !type(s).noSc;
const laboratoire = (s, p) => {
  if (s.c.la_lab !== "L") return labosRequis(s.c.la_type, reglages(p)).find(l => l.nom === s.c.la_lab) || null;
  const t = net(s.c.la_lab_txt), mail = net(s.envois["la_lab-L"]); return t ? { nom: t, requerons: t, adresse: net(s.c.la_lab_adr), tel: net(s.c.la_lab_tel), mail, devis: mail, libre: true } : null;
};
const roleLabo = id => ROLES_LABO.find(r => r.piece === (id === "req" ? "constr" : id.replace(/\d+$/, "")));
const etatDuLabo = (s, p) => etatLabo(commun(s), casesRequises(s), avecLabo(s) ? laboratoire(s, p) : null, s.partage, reglages(p), locaux(p));
function choisirType(s, p) {
  const l = labosRequis(s.c.la_type, reglages(p)), r = laboPrefere(s.c.la_type, l);
  Object.assign(s.c, casesDuType(s.c.la_type), { la_lab: r ? r.nom : seul(l.map(x => x.nom)) });
  if (type(s).grp === "IRCGN") s.c.la_lieu = "br";
  if (!s.envoi) Object.assign(s.c, { la_wDevis: false, la_wMad: false, la_wChrono: false, la_wChrono2: false });   // une tuile = une analyse, réquisition seule
}
const typesPar = LA_GROUPES.flatMap(g => Object.entries(LA_TYPES).filter(([, t]) => (t.grp || LA_GROUPES[0]) === g).map(([k, t]) => [k, t.lib]));
const SCELLES = {
  neuf(s, p, t) {
    const n = { envois: s.envois, envoi: !t.ids, partage: [{}, {}], c: { la_type: t.ids && LA_TYPES[t.ids[0]] ? t.ids[0] : "bio", la_lieu: "br", la_sexe: "M", la_qual: "victime", la_fiches: true, la_sig: true, la_constr: locaux(p).constructeur || "", la_wReq: true, la_wMad: true, la_presDate: "" } };
    choisirType(n, p); return n;
  },
  sections: (s, p) => [
    { titre: "Analyse et laboratoire", champs: [f("la_type", "Analyse demandée", { options: typesPar, apres: choisirType }),
      ...choixDansListe("la_lab", "Laboratoire ou service", { options: (s, p) => labosRequis(s.c.la_type, reglages(p)).map(l => [l.nom, l.nom]), si: avecLabo, exemple: "Le laboratoire X, entité expertale près la cour d'appel de …", plus: [f("la_lab_adr", "Adresse postale (facultatif)"), f("la_lab_tel", "Téléphone (facultatif)", { type: "tel" })],
        garde: s => { const t = net(s.c.la_lab_txt), m = net(s.envois["la_lab-L"]); return t && type(s).spe ? { liste: "labos", valeur: { nom: t, requerons: t, adresse: net(s.c.la_lab_adr), tel: net(s.c.la_lab_tel), mail: m, devis: m, [type(s).spe]: true } } : null; } }),
      f("la_una", "Scellés issus de (UNA, TIC…)", { si: estType("discri") }), f("la_fta", "FTA de discrimination n°", { si: estType("discri") }), f("la_ftaDe", "correspondant à", { exemple: "la victime", si: estType("discri") }),
      f("la_liens", "Comparaisons avec d'autres procédures (facultatif, une phrase par ligne)", { lignes: 3, si: estType("bal") }), f("la_fiches", "Fiches de renseignements jointes", { case: true, si: estType("gsr") }),
      f("la_sig", "Révéler la signature chimique et les rapprochements", { case: true, si: estType("stup") }), f("la_reliquat", "Détruire le produit restant à l'issue", { case: true, si: estType("stup") }),
      f("la_desc", "Les scellés représentent", { exemple: "un revolver", si: estType("destr") }), f("la_procOrig", "Issus de la procédure (facultatif)", { si: estType("destr") }), f("la_saisine", "Saisine IRCGN n° (facultatif)", { si: estType("destr") }), f("la_dossierIr", "Dossier IRCGN n° (facultatif)", { si: estType("destr") }),
      f("la_constr", "Constructeur requis", { si: s => estType("piv")(s) && generique(s, "rq_constr") }), f("la_veh", "Véhicule (marque, modèle)", { si: estType("piv") }), f("la_immat", "Immatriculation", { si: estType("piv") }), f("la_vin", "N° d'identification (VIN)", { si: estType("piv") }),
      f("la_ach", "Le laboratoire organise l'acheminement des scellés", { case: true, si: s => avecLabo(s) && !estIrcgn({ T: type(s) }) }),
      f("la_bris", (s, p) => textesCases(etatDuLabo(s, p)).bris, { case: true, si: avecScelles }), f("la_presDate", "Prescription du magistrat le (vide : date du PV)", { type: "date", si: s => s.c.la_bris && estIrcgn({ T: type(s) }) }), f("la_cons", (s, p) => textesCases(etatDuLabo(s, p)).cons, { case: true, si: avecScelles })] },
    { titre: "Scellés", si: avecScelles, champs: [f("la_scelles", "Un scellé par ligne : n° ; contenu", { lignes: 4, exemple: "1/TOX ; sang périphérique" }), f("la_lieu", "Les scellés se trouvent", { options: [["br", "dans nos locaux (unité)"], ["umj", "à l'UMJ"], ["autre", "ailleurs (à préciser)"]] }),
      f("la_lieuTxt", "Lieu d'enlèvement (adresse, téléphone)", { si: s => s.c.la_lieu === "autre" }), f("la_detReq", "Détenteur requis pour la mise à disposition", { si: s => s.c.la_lieu === "autre" && s.c.la_wMad && generique(s, "rq_mad") })] },
    { titre: "Personne et prélèvements", si: s => !estType("piv", "destr")(s), champs: [f("la_nom", "Nom"), f("la_prenom", "Prénom(s)"), f("la_neLe", "Né(e) le", { type: "date" }), f("la_neA", "à"), f("la_sexe", "Sexe", { options: SEXES }), f("la_qual", "Qualité", { options: [["victime", "victime"], ["defunt", "personne décédée"], ["mec", "mis en cause"], ["", "non précisée"]] }),
      f("la_faits", "Faits (complète « victime de … »)", { exemple: "viol le 12/11/2026" }), f("la_acte", "Prélèvements effectués lors de", { exemple: "l'autopsie" }), f("la_acteDate", "le", { type: "date" }), f("la_acteMed", "par", { exemple: "le docteur NOM Prénom, médecin légiste" })] },
    { titre: "Documents", champs: [f("la_wReq", (s, p) => textesCases(etatDuLabo(s, p)).req, { case: true }), f("la_wMad", "Mise à disposition des scellés", { case: true, si: s => avecScelles(s) && s.c.la_lieu !== "br" }),
      f("la_wChrono", "Envoi Chronopost n° 1", { case: true, si: avecLabo }), f("la_chronoNo", "N° de l'envoi Chronopost n° 1", { exemple: "XX 000 000 000 FR", si: s => avecLabo(s) && s.c.la_wChrono }),
      f("la_wChrono2", "Envoi Chronopost n° 2", { case: true, si: avecLabo }), f("la_chronoNo2", "N° de l'envoi Chronopost n° 2", { exemple: "XX 000 000 000 FR", si: s => avecLabo(s) && s.c.la_wChrono2 })], noeud: envoisChronopost },
    { titre: "Autres personnes requises", aide: aideRequis(p), si: (s, p) => ROLES_LABO.some(r => r.quand(etatDuLabo(s, p))), champs: ROLES_LABO.map(r => ({ requis: { ...r, generique: () => r.generique(etatDuLabo(s, p)) }, si: (s, p) => r.quand(etatDuLabo(s, p)) })) },
    { titre: "Demande de devis", si: avecLabo, champs: [f("la_wDevis", "Préparer une demande de devis", { case: true })], noeud: demandeDevis },
  ],
  documents(s, p) {
    const e = etatDuLabo(s, p); s.pre.nom = e.nom || (e.sc.length ? `Scellé${e.pl ? "s" : ""} ${listeScelles(e)}` : e.immat || e.T.court); s.pre.prenom = e.nom ? e.prenom : "";
    return piecesLabo(e).map(org => ({ org, att: org.id === "req" ? attestationLabo(e) : null, adr: org.id === "req" && e.lab && !e.T.noLab ? { cle: cleFiche(s, "la_lab"), nom: e.lab.nom, liste: e.lab.prestataire ? "prestataires" : "labos", avant: e.lab.libre ? "" : e.lab.prestataire || e.lab.nom } : roleLabo(org.id) ? adresseRequise(s, p, roleLabo(org.id)) : null }));
  },
  manques: (s, p) => manquesLabo(etatDuLabo(s, p)),
};
// Un scellé part dans un seul envoi : le cocher dans l'un le décoche dans l'autre.
function envoisChronopost(s, p, maj) {
  const boite = el("div"); let vu = "";
  boite.maj = () => {
    const sc = lireScelles(s.c.la_scelles), actifs = avecLabo(s) ? [0, 1].filter(i => s.c[i ? "la_wChrono2" : "la_wChrono"]) : [], cle = JSON.stringify([sc, actifs, s.partage]);
    if (cle === vu) return; vu = cle;
    boite.replaceChildren(...actifs.flatMap(i => [el("p", { classe: "aide", texte: sc.length ? `Scellés de l'envoi n° ${i + 1}` : "Saisissez d'abord les scellés." }),
      ...sc.map((x, n) => el("label", { classe: "case" }, [el("input", { type: "checkbox", id: `chrono-${i}-${n}`, checked: dansEnvoi(s.partage, i, x.n), onchange: e => { s.partage[i][x.n] = e.target.checked; if (e.target.checked) s.partage[1 - i][x.n] = false; maj(); } }), el("span", { texte: x.n + (x.c ? " — " + x.c : "") })]))]));
  };
  return boite;
}
// Le courriel part de la messagerie du téléphone ; la liste des scellés se joint à part. Ni l'identité ni les prélèvements n'y figurent.
function demandeDevis(s, p) {
  const boite = el("div"), dit = etat(), texte = el("pre", { classe: "texte-courriel" }), a = el("p", { classe: "aide" });
  const devis = () => devisLabo(etatDuLabo(s, p));
  boite.append(a, texte, el("div", { classe: "actions" }, [
    bouton("devis-copier", "Copier le texte", async () => { try { await navigator.clipboard.writeText(devis().corps); dit.dire("Texte copié : collez-le dans le message."); } catch { dit.dire("La copie n'a pas marché : sélectionnez le texte à la main.", true); } }, "sec"),
    bouton("devis-liste", "Partager la liste des scellés (.ods)", async () => { const e = etatDuLabo(s, p); if (!e.sc.length) return dit.dire("Saisissez d'abord les scellés.", true); const r = await partager(new File([odsScelles(e)], fichierLabo(e, "Liste_scelles") + ".ods", { type: "application/vnd.oasis.opendocument.spreadsheet" })); dit.dire({ annule: "Envoi annulé.", enregistre: "Liste enregistrée dans les téléchargements." }[r] || ""); }, "sec")]), dit);
  boite.maj = () => { boite.hidden = !s.c.la_wDevis || !avecLabo(s); if (boite.hidden) return; const d = devis(); a.textContent = `À : ${d.to || "adresse du laboratoire à compléter"} · Objet : ${d.sujet}`; texte.textContent = d.corps; };
  return boite;
}

// ---------- Vidéoprotection : les caméras choisies dans l'écran Caméras, d'un même responsable ----------
const cams = s => camerasValables(s.c.vd_cams), pieceDe = s => pieceVideo(cams(s), { du: s.c.vd_du, au: s.c.vd_au }, s.pre);
const RESPONSABLE = { k: "rq_video", titre: "Responsable requis", metiers: ["commercant"] };
const VIDEO = {
  neuf: (s, p, t) => ({ c: { vd_cams: camerasValables(t.cameras).slice(0, 20), vd_du: "", vd_au: "" } }),
  sections: (s, p) => [
    { titre: "Caméras", noeud: s => el("ul", { classe: "liste-cameras" }, cams(s).map(c => el("li", { texte: [titreCamera(c), c.emplacement, c.respNom].filter(Boolean).join(" – ") }))) },
    { titre: "Période des images", aide: "Laissée vide, elle reste à compléter à la main sur le document.", champs: [f("vd_du", "Du", { type: "datetime-local" }), f("vd_au", "Au", { type: "datetime-local" })] },
    { titre: "Personne requise", aide: aideRequis(p), si: s => cams(s).length, champs: [{ requis: { ...RESPONSABLE, generique: () => (cams(s).length ? pieceDe(s).requerons : "") } }] },
  ],
  documents(s, p) {
    const l = cams(s), autre = choisi(s, p, RESPONSABLE); if (!l.length) return [];
    s.pre.nom = autre?.nom || l[0].respNom || titreCamera(l[0]); s.pre.prenom = "";
    return [{ org: pourDestinataire(pieceDe(s), autre), nom: s.pre.nom, adr: adresseRequise(s, p, RESPONSABLE) }];
  },
  manques: s => [...(cams(s).length ? [] : ["au moins une caméra"]), ...(creneauInvalide({ du: s.c.vd_du, au: s.c.vd_au }) ? ["fin de la période après son début"] : [])],
};

// ---------- Garde à vue : examen médical, code d'un téléphone ----------
const etatDeGav = (s, p) => { const m = choisi(s, p, ROLE_MEDECIN); return etatGav(commun(s), { ...s.c, rg_wMed: s.sel.includes("examen"), rg_wCode: s.sel.includes("code") }, m || null, reglages(p), { medVide: m === null }); };
// Fiches de garde à vue de ce téléphone : identité, adresse et n° de procédure.
function reprendreFiche(s, p, maj, a) {
  const boite = el("div", { hidden: true });
  // Relues seulement si rien n'est chargé : une fiche en cours d'enregistrement ne doit pas être remplacée.
  (fichesGav().length ? Promise.resolve() : chargerGav()).then(() => {
    const l = fichesGav(); if (!l.length) return;
    boite.append(...champ("rg-fiche", "Reprendre une fiche de garde à vue", { options: [["", "Choisir une fiche"], ...l.map((x, i) => [String(i), libelleFiche(x)])], onchange: e => {
      const x = l[+e.target.value]; if (e.target.value === "" || !x) return;
      const { cases, procedure } = depuisFiche(x); Object.assign(s.c, cases);
      if (procedure) {
        const code = [...(boite.ownerDocument.querySelector("#r-code")?.options || [])].find(o => memeCode(o.value, procedure.code));
        a.poser({ pv: procedure.pv, annee: procedure.annee, ...(code ? { code: code.value } : {}) });
      }
      maj();
    } }));
    boite.hidden = false;
  }).catch(e => console.error(e));
  return boite;
}
const GAV = {
  neuf: (s, p, t) => ({ sel: [...(t.docs || ["examen"])], c: { rg_sexe: "M", rg_med: "G", rg_duree: "24" } }),
  sections: (s, p) => [
    { titre: "Documents", ...coches("sel", () => [["examen", "Examen médical"], ["code", "Code de déverrouillage d'un téléphone"]], n => pluriel(n, "document")) },
    { titre: "Personne gardée à vue", noeud: reprendreFiche, champs: [...identite("rg"), f("rg_adresse", "Adresse", { si: fait("code") })] },
    { titre: "Examen médical", aide: aideRequis(p), si: fait("examen"), champs: [f("rg_prol", "Prolongation de la mesure", { case: true }), f("rg_duree", "Durée", { options: DUREES, si: s => s.c.rg_prol }),
      { requis: { ...ROLE_MEDECIN, generique: requisMedecin(null, reglages(p)) }, si: fait("examen") }] },
    { titre: "Téléphone", si: fait("code"), aide: "Sur un iPhone, le paragraphe propre à iOS est ajouté. La réponse et le code se saisissent à la relecture.", champs: [f("rg_marque", "Marque"), f("rg_modele", "Modèle"), f("rg_serie", "N° de série (facultatif)"), f("rg_imei", "IMEI (facultatif)", { clavier: "numeric" }), f("rg_sim", "N° SIM (facultatif)"), f("rg_tel", "N° de téléphone (facultatif)", { type: "tel" })] },
  ],
  documents(s, p) {
    const e = etatDeGav(s, p); s.pre.nom = e.nom; s.pre.prenom = e.prenom;
    return piecesGav(e).map(org => ({ org, att: attestationGav(org, e), nom: org.code ? [e.nom, e.prenom].filter(Boolean).join(" ") : e.med ? e.requis.split(",")[0] : "" }));
  },
  manques: (s, p) => manquesGav(etatDeGav(s, p)),
};

// ---------- Commun ----------
const FORMES = { gav: GAV, chu: CHU, telephonie: TELEPHONIE, traduction: TRADUCTION, scelles: SCELLES, video: VIDEO };
export const saisieFamille = (base, p, t) => ({ ...base, ...FORMES[base.famille].neuf(base, p, t) });
// Ce qu'il faut pour reprendre la saisie sur une copie. Reste sur le téléphone : l'envoi ne prend que le dossier contrôlé.
export function gardeeAvecLeDossier(s) { const { pre, requis, presente, ...reste } = structuredClone(s); return reste; }
const cleAdresse = d => d.adr?.cle || d.org.id;
export function documentsFamille(s, p) {
  return FORMES[s.famille].documents(s, p).map(d => ({ ...d, connue: d.org.envoi, org: d.org.genre === "requisition" && s.envois[cleAdresse(d)] !== undefined ? { ...d.org, envoi: net(s.envois[cleAdresse(d)]) } : d.org, reception: null }));
}
export function manquesFamille(s, p, docs) {
  const m = completerManques(s.pre, FORMES[s.famille].manques(s, p, docs)), reqs = docs.filter(d => d.org.genre === "requisition");
  if (!docs.length && !m.length) m.push("au moins un document à produire");
  for (const d of reqs) if (!net(d.org.requerons)) m.push(`destinataire (${d.org.court})`);
  const sans = new Map(reqs.filter(d => net(d.org.requerons) && !envoiValable(net(d.org.envoi))).map(d => [cleAdresse(d), d.adr?.nom || d.org.court]));
  for (const nom of sans.values()) m.push(`adresse d'envoi (${nom})`);
  return m;
}

export function formulaireFamille(zone, p, s, a) {
  const rangs = [], adresses = el("div"); let vues = "";
  const titre = t => (typeof t === "function" ? t(s, p) : t);
  function actualiser() {
    for (const r of rangs) { r.noeud.hidden = !(r.si ? r.si(s, p) : true); if (!r.noeud.hidden) r.maj?.(); }
    // Destinataires sans adresse valable : elle se saisit ici, et peut rejoindre sa fiche.
    const docs = documentsFamille(s, p).filter(d => d.org.genre === "requisition" && net(d.org.requerons)), par = new Map();
    for (const d of docs) if (!envoiValable(net(d.connue)) || s.envois[cleAdresse(d)] !== undefined) par.set(cleAdresse(d), d);
    const cle = JSON.stringify([...par].map(([k, d]) => [k, d.adr?.nom || d.org.court]));
    if (cle === vues) return; vues = cle;
    a.gardes = [...a.fixes];
    adresses.replaceChildren(...(par.size ? [el("h2", { texte: "Adresses d'envoi" })] : []), ...[...par].flatMap(([k, d]) => {
      const r = d.adr, g = r?.avant ? proposer("envoi-" + k, p, () => { const v = net(s.envois[k]); return v && v !== net(d.connue) && envoiValable(v) && (r.liste !== "prestataires" || v.includes("@")) ? { liste: r.liste, avant: cleDe(r.liste, r.liste === "ops" ? { id: r.avant } : { court: r.avant, nom: r.avant, lib: r.avant }), valeur: r.liste === "ops" ? { id: r.avant, envoi: v } : r.liste === "labos" ? { nom: r.avant, mail: v } : r.liste === "prestataires" ? { lib: r.avant, mail: v } : { court: r.avant, envoi: v } } : null; }) : null;
      if (g) { a.gardes.push(g); g.rafraichir(); }
      return adresseEnvoi(s.envois, k, r?.nom || d.org.court, d.connue, maj, g);
    }));
  }
  const maj = () => { actualiser(); a.sauver(); };
  function ligne(x) {
    if (x.requis) { const n = choixRequis(p, s, x.requis, maj); a.fixes.push(n.garde); rangs.push({ noeud: n, si: x.si, maj: n.maj }); return n; }
    if (x.garde) { const g = proposer(x.garde, p, () => x.lire(s, p)); a.fixes.push(g); rangs.push({ noeud: el("div", {}, g), si: x.si }); return rangs.at(-1).noeud; }
    const changer = v => { s.c[x.k] = v; x.apres?.(s, p); maj(); };
    if (x.case) {
      const i = el("input", { type: "checkbox", id: x.k, onchange: e => changer(e.target.checked) }), t = el("span"), noeud = el("label", { classe: "case" }, [i, t]);
      rangs.push({ noeud, si: x.si, maj: () => { i.checked = !!s.c[x.k]; t.textContent = titre(x.titre); } }); return noeud;
    }
    const n = champ(x.k, titre(x.titre), { lignes: !!x.lignes, options: x.options && [], type: x.type, placeholder: x.exemple, inputMode: x.clavier, maxLength: x.options ? undefined : x.lignes ? 4000 : 300, ...(x.type === "email" || x.clavier === "email" ? { autocapitalize: "off" } : {}), ...(x.options ? { onchange: e => changer(e.target.value) } : { oninput: e => changer(e.target.value) }) });
    if (x.lignes > 1) n[1].rows = x.lignes;
    let vu = "";
    const noeud = el("div", {}, n);
    rangs.push({ noeud, si: x.si, maj() {
      if (x.options) {
        const l = typeof x.options === "function" ? x.options(s, p) : x.options, cle = JSON.stringify(l);
        if (cle !== vu) { vu = cle; n[1].replaceChildren(...l.map(([value, texte]) => el("option", { value, texte }))); }
        if (!l.some(([v]) => v === (s.c[x.k] ?? ""))) s.c[x.k] = l[0][0];   // plus dans le pack : à choisir de nouveau
      }
      if (n[1].value !== (s.c[x.k] ?? "")) n[1].value = s.c[x.k] ?? "";
    } });
    return noeud;
  }
  const bloc = sec => {
    const aPart = sec.noeud?.(s, p, maj, a), noeud = el("section", {}, [sec.titre ? el("h2", { texte: sec.titre }) : null, sec.aide ? el("p", { classe: "aide", texte: sec.aide }) : null]);
    rangs.push({ noeud, si: sec.si, maj: () => aPart?.maj?.() });
    noeud.append(...(sec.champs || []).map(ligne), ...(aPart ? [aPart] : []));
    return noeud;
  };
  return { avant: [], noeuds: [...FORMES[s.famille].sections(s, p).map(bloc), adresses], demarrer: actualiser };
}
