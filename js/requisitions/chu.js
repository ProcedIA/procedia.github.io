// Réquisitions du CHU, des médecins et des pompes funèbres (décès, blessé, viol), et PV de saisie des prélèvements.
// Textes communs au poste et au téléphone. Module pur : les cases du formulaire arrivent par leur nom (« dc_nom »…).
// Aucun nom de lieu ni de service ici : ils viennent des réglages (s.R) et de s.L, liste « LOCAUX » de defauts.js.
import { manquesCommuns } from "./environnement.js";
import { dateCourte, dateLongue, fileName, splitMails } from "./odt.js";
import { lignes, net, numeroter, dateClose, momentLong, heuresMinutes, jourCourt, artDeux, artExamen, article, personneDe, refProcedure } from "./textes.js";
import { enCorps } from "./pieces.js";
import { GENERIQUES, destinataireChoisi, coordonnees } from "./destinataire.js";

export const ONGLETS = { deces: "Décès", blesse: "Blessé", viol: "Viol" };
// Réquisitions communes : proposées partout, mais cochées d'office seulement pour un blessé.
export const COMMUNS = ["acces", "contact", "corg", "sdis"];
export const cocheeDOffice = (onglet, id) => onglet === "blesse" || !COMMUNS.includes(id);

// Personnes requises, choisies par le composant commun (destinataire.js). k : case du choix ; ids : réquisitions qu'il sert.
const role = (id, titre, metiers) => ({ k: "rq_" + id, titre, metiers, ids: [id] });
export const ROLES_CHU = [
  { k: "dc_med", titre: "Médecin requis", metiers: ["medecin"], ids: ["med"], exemple: "Docteur Prénom NOM, médecin à …" }, { k: "dc_pf", titre: "Pompes funèbres", metiers: ["pf"], ids: ["enl", "trbs", "cons", "trumj"], exemple: "Nom des pompes funèbres" },
  role("bs", "Examen body scan", ["medecin"]), role("salle", "Mise à disposition de la salle", ["medecin"]), role("aut", "Autopsie", ["medecin"]), role("exam", "Examen de la victime", ["medecin"]),
  role("gyn", "Gynécologie", ["medecin"]), role("psy", "Psychologue", ["expert", "medecin"]), role("sang", "Examen et prise de sang", ["medecin"]), role("acces", "Accès au service", ["medecin"]), role("contact", "Contact avec le service", ["medecin"]),
  role("corg", "Bandes sonores (CORG)", ["autre"]), role("sdis", "Bandes sonores (SDIS)", ["autre"]),
];
// Destinataire écrit quand rien d'autre n'est choisi.
export const generiqueChu = (r, R) => (r.k === "dc_med" ? GENERIQUES.medecin : r.k === "dc_pf" ? GENERIQUES.pf : Object.values(REQS).flat().find(x => x.id === r.ids[0]).dest({ R })) || {};
export function destinatairesChu(c, R) {
  const de = k => { const r = ROLES_CHU.find(x => x.k === k), f = destinataireChoisi(R, r.metiers, c, k); return f === undefined ? generiqueChu(r, R) : f; };
  return { med: de("dc_med"), pf: de("dc_pf"), dest: Object.fromEntries(ROLES_CHU.slice(2).map(r => [r.ids[0], destinataireChoisi(R, r.metiers, c, r.k)]).filter(([, f]) => f !== undefined)) };
}

// commun : procédure, enquêteur, cadre. choix : { med, pf, dest } de destinatairesChu ; dest : réquisition → fiche, ou null à compléter.
export function etatChu(commun, c, onglet, choix, R, L) {
  const d = personneDe(c, "dc"), inconnu = !!c.dc_inconnu, qui = d.ident + d.naiss, victime = personneDe(c, "vi"), bl = personneDe(c, "bl");
  return { ...commun, R, L, tab: onglet, ...d, inconnu,
    // « de GRIFFITH Vaughnly né le … » ou « d'un homme non identifié »
    deDefunt: inconnu ? d.g("d'un homme non identifié", "d'une femme non identifiée") : `de ${qui}`, defunt: inconnu ? d.g("un homme non identifié", "une femme non identifiée") : qui,
    decouverte: c.dc_decDate || "", lieuDec: net(c.dc_lieu), deces: c.dc_decesDate || c.dc_decDate || "", commune: net(c.dc_commune), med: choix.med || null, pf: choix.pf || null, dest: choix.dest || {},
    telContact: net(c.dc_telc), bs: c.dc_bs || "", aut: c.dc_aut || "",
    vi: { ...victime, victime: victime.ident + victime.naiss, faits: net(c.vi_faits) || "viol", quand: net(c.vi_quand), sDate: c.vs_date || "", debut: c.vs_debut || "", fin: c.vs_fin || "", lieu: net(c.vs_lieu), med: net(c.vs_med), medq: net(c.vs_medq), assist: c.vs_assist || "", scelles: lignes(c.vs_scelles) },
    bl: { ...bl, adm: c.bl_adm || "", bless: net(c.bl_bless) || "blessures", vest: !!c.bl_vest },
    it: { dt: c.it_dt || "", cat: net(c.it_cat), lieu: net(c.it_lieu), nat: net(c.it_nat) }, ct: { unite: net(c.ct_unite), tel: net(c.ct_tel) } };
}
// Personne concernée par les réquisitions communes, selon l'onglet.
function personne(s) {
  if (s.tab === "deces") return { fem: s.fem, txt: s.defunt, civ: s.inconnu ? "" : s.fem ? "Mme" : "M." };
  const v = s.tab === "viol" ? s.vi : s.bl;
  return { fem: v.fem, txt: v.ident + v.naiss, civ: v.fem ? "Mme" : "M." };
}

// Une réquisition : court (son nom dans les listes), titre (bandeau et nom du fichier), dest → { requerons, envoi }, mission → lignes.
// art : 2 (examens techniques) ou vrai (examens). kind « pv » : procès-verbal, sans destinataire.
const CORG = { id: "corg", court: s => `${s.L.corg} – Bandes sonores`, titre: () => "CORG – Bandes sonores", dest: s => s.R.corg,
  mission: s => [`Bien vouloir nous transmettre une copie des bandes sonores liées à l'intervention du ${jourCourt(s.it.dt) || "…"}, ${s.it.lieu || "…"}, à partir de ${heuresMinutes(s.it.dt)}${s.it.cat ? ` - catégorie « ${s.it.cat} »` : ""}.`] };
const SDIS = { id: "sdis", court: s => `${s.L.sdis} – Bandes sonores des appels`, titre: () => "SDIS – Bandes sonores des appels", dest: s => s.R.sdis, art: 2,
  mission: s => { const pe = personne(s); return [`Bien vouloir nous communiquer les bandes sonores des différents appels concernant l'intervention${s.it.nat ? " de " + s.it.nat : ""} commise le ${jourCourt(s.it.dt) || "…"} à ${heuresMinutes(s.it.dt)} minutes, ${s.it.lieu || "…"}, pour laquelle les secours ont pris en charge ${pe.fem ? "la dénommée" : "le dénommé"} ${pe.txt}.`]; } };
const ACCES = { id: "acces", court: s => `${s.L.chu} – Accès au service`, titre: s => `${s.L.chu} - Accès au service`, dest: s => s.R.blChu, art: true,
  mission: s => {
    const pe = personne(s), adm = pe.fem ? "admise" : "admis";
    if (s.tab === "deces") return [`Bien vouloir nous donner accès au service au sein duquel ${pe.txt} a été ${adm}, afin que nous puissions procéder aux constatations utiles et recueillir les déclarations du personnel soignant.`];
    const motif = s.tab === "blesse" ? `à la suite de ${s.bl.bless}` : `à la suite des faits de ${s.vi.faits} dont ${pe.fem ? "elle" : "il"} a été victime`;
    return [`Bien vouloir nous donner accès au service au sein duquel ${pe.civ} ${pe.txt} a été ${adm} pour y recevoir des soins ${motif}, afin que nous puissions recueillir ses déclarations.`];
  } };
const CONTACT = { id: "contact", court: s => `${s.L.chu} – Contact service Gendarmerie`, titre: s => `${s.L.chu} - Contact Gendarmerie`, dest: s => s.R.blChu, art: true,
  mission: s => ["Bien vouloir :",
    `- Nous aviser de toute aggravation de l'état de santé de ${personne(s).txt} ;`,
    "- Nous informer de l'estimation de son autorisation de sortie ;",
    "- Nous informer en cas de fuite de la personne ;",
    "- Nous informer de tout incident impliquant cette personne.",
    `Contact : ${s.ct.unite || "…"}`, `Enquêteur : ${s.enq}`, `Téléphone : ${s.ct.tel || "…"}`] };
const jourDecouverte = s => (s.decouverte && s.decouverte === s.date ? "ce jour" : `le ${dateCourte(s.decouverte) || "…"}`);

export const REQS = {
  deces: [
    { id: "med", court: () => "Médecin – examen du corps", titre: s => (s.med ? s.med.court : "Médecin"), dest: s => s.med,
      mission: s => [`Bien vouloir procéder à un examen sur le corps de la personne ${s.inconnu ? "non identifiée" : "identifiée comme étant " + s.defunt}, ${s.g("découvert", "découverte")} ${jourDecouverte(s)}, ${s.lieuDec || "…"}.`,
        "A l'issue nous remettre un certificat médical attestant vos constatations et un certificat de décès si tel est le cas."] },
    { id: "enl", court: () => "PF – Enlèvement du corps", titre: () => "Enlèvement du corps par les PF", dest: s => s.pf,
      mission: s => [`Bien vouloir procéder à l'enlèvement du corps ${s.inconnu ? s.deDefunt : (s.fem ? "de Mme " : "de M. ") + s.defunt}, ${s.g("situé", "située")} ${s.lieuDec || "…"}, et le déposer à la chambre funéraire de votre établissement.`] },
    { id: "trbs", court: () => "PF – Transport pour body scan", titre: () => "Transport du corps pour BODY SCAN", dest: s => s.pf,
      mission: s => ["Bien vouloir :",
        `- Assurer le transport du corps ${s.deDefunt}, vers le ${s.L.chuRadio}, afin de réaliser des radiographies du corps qui s'y dérouleront le ${momentLong(s.bs) || "…"}.`,
        "- À l'issue, récupérer le rapport et le support des clichés puis conduire la dépouille dans votre chambre mortuaire et la conserver.",
        "- Prendre toutes mesures utiles en vue de la préservation de l'intégrité du corps."] },
    { id: "bs", court: s => `${s.L.chu} – Examen body scan`, titre: () => "Examen BODY SCAN", dest: s => s.R.dcChu,
      mission: s => ["Bien vouloir :",
        `1) Procéder à une radiographie complète body scan du corps ${s.deDefunt} et ${s.g("découvert inanimé", "découverte inanimée")} le ${dateCourte(s.decouverte) || "…"} et rédiger un rapport complet.`,
        `Le corps (scellé) sera acheminé au ${s.L.chuSigle} par les pompes funèbres${s.bs ? " le " + momentLong(s.bs) : ""}.`,
        `2) Le rapport et le support des clichés devront être remis aux pompes funèbres lors de la prise en charge du corps pour le transport vers ${s.L.umjCourt} en vue de son autopsie.`,
        `- Nous contacter au ${s.telContact || "…"} dès que les opérations seront effectuées et/ou en cas de difficulté.`] },
    { id: "cons", court: () => "PF – Conservation du corps", titre: () => "Conservation du corps", dest: s => s.pf,
      mission: s => [`Bien vouloir procéder à la conservation, dans votre établissement, du corps ${s.deDefunt}.`] },
    { id: "trumj", court: s => `PF – Transport à ${s.L.umjNom}`, titre: () => "Transport du corps à l'UMJ par les PF", dest: s => s.pf,
      mission: (s, ids) => [`Bien vouloir procéder au transport du corps ${s.inconnu ? s.deDefunt : s.g("d'un homme identifié comme étant ", "d'une femme identifiée comme étant ") + s.defunt}${ids.has("bs") ? ", avec le rapport et le support des clichés de la radiographie complète de son corps (bodyscan)" : ""} jusqu'à ${s.L.umjLong} en vue de son autopsie prévue le ${momentLong(s.aut) || "…"}.`,
        "À l'issue de l'autopsie, procéder au transport du corps jusqu'à vos locaux et en assurer la conservation."] },
    { id: "salle", court: s => `${s.L.ch} – Mise à disposition de la salle UMJ`, titre: () => "Mise à disposition de la salle UMJ", dest: s => s.R.dcUmj,
      mission: s => [`En vue de son autopsie qui aura lieu le ${momentLong(s.aut) || "…"}, bien vouloir :`,
        `- Accueillir le corps ${s.inconnu ? s.deDefunt : s.g("identifié ", "identifiée ") + s.deDefunt}, ${s.g("décédé", "décédée")} le ${dateClose(s.deces) || "…"} à ${s.commune || "…"} ;`,
        "- Procéder à sa conservation dans l'attente de l'autopsie ;",
        "- Mettre à disposition la salle, le personnel et le matériel nécessaires aux opérations."] },
    { id: "aut", court: () => "Légistes – Autopsie", titre: s => "Autopsie " + (s.inconnu ? "" : s.nom), dest: s => s.R.dcLegistes,
      mission: s => ["Bien vouloir :",
        `- Procéder à l'autopsie complète ${s.deDefunt}, ${s.g("décédé", "décédée")} le ${dateCourte(s.deces) || "…"} à ${s.commune || "…"}, en vue de la recherche des causes de la mort ;`,
        "- Faire toutes constatations, observations et investigations médicales utiles à la manifestation de la vérité, le cas échéant procéder à des prélèvements en vue d'éventuelles analyses toxicologiques et/ou anatomopathologiques ;",
        "- Le cas échéant faire réaliser des clichés photographiques et effectuer le placement sous scellés des prélèvements réalisés puis les faire conserver ;",
        "- Dresser un rapport du tout, qui nous sera adressé dans les meilleurs délais."] },
    ACCES, CORG, SDIS],
  blesse: [
    { id: "exam", court: s => `${s.L.chu} – Examen médical de la victime`, titre: s => `${s.L.chu} - Examen médical victime`, dest: s => s.R.blChu, art: true,
      mission: s => {
        const b = s.bl, quand = b.adm && b.adm !== s.date ? `le ${dateCourte(b.adm)}` : "ce jour";
        return ["Bien vouloir :",
          `- Procéder à un examen médical sur la personne de ${b.identPN}${b.naiss}, ${b.fem ? "admise" : "admis"} au ${s.L.chuSigle} ${quand} et présentant des ${b.bless.replace(/^des\s+/i, "")}.`,
          "- Établir un certificat médical détaillé relatant vos constatations et prescrivant une ITT.", ...(b.vest ? ["- Nous remettre le vestiaire de la victime."] : [])];
      } },
    ACCES, CONTACT, CORG, SDIS],
  viol: [
    { id: "gyn", court: () => "CHU – Gynécologie (examen et prélèvements)", titre: () => "Gynécologie", dest: s => s.R.viGyn, art: true,
      mission: s => [...numeroter([
        `Procéder à l'examen de l'appareil génital et anal de ${s.vi.victime}.`,
        s.vi.fem ? "Rechercher si l'intéressée est déflorée au sens médical du terme et préciser si cette défloration est ancienne ou récente. En cas de défloration préciser dans la mesure du possible si l'intéressée a eu récemment un rapport sexuel et/ou la nature et l'origine des violences constatées."
          : "Préciser dans la mesure du possible si l'intéressé a eu récemment un rapport sexuel et/ou la nature et l'origine des violences constatées.",
        s.vi.fem ? "Procéder à un examen vaginal destiné à une analyse et contre-analyse. Renseigner les tubes de prélèvements (fournir les tubes)." : "",
        "Procéder à un examen anal destiné à une analyse et contre-analyse. Renseigner les tubes de prélèvements (fournir les tubes).",
        "Procéder à un examen buccal destiné à une analyse et contre-analyse. Renseigner les tubes de prélèvements (fournir les tubes).",
        "Procéder à un peignage pubien.", "Procéder à un prélèvement de phanères.", "Procéder à un examen corporel et déceler toutes traces de violences.",
        "Nous remettre par écrit le résultat de vos observations (certificat médical fourni).", "La victime présente-t-elle un traumatisme consécutif aux faits déclarés ?", "Quantifier au sens légal du terme une I.T.T."]),
      "Nous faire parvenir à l'issue un rapport exhaustif faisant état de l'ITT au sens pénal afférente aux faits dénoncés."] },
    { id: "psy", court: () => "CHU – Psychologue", titre: () => "Psychologue", dest: s => s.R.viPsy, art: true,
      mission: s => { const v = s.vi, pl = v.g("du plaignant", "de la plaignante"); return [
        `Bien vouloir dans l'intérêt de l'enquête en cours, examiner ${v.victime}. Il conviendra par la suite de nous remettre un rapport d'expertise sur les points suivants :`,
        `1/ Relever les aspects de la personnalité ${pl} ; dire s'${v.g("il", "elle")} présente des troubles ou anomalies susceptibles d'affecter son équilibre psychique. Indiquer son niveau d'intelligence.`,
        `2/ Analyser les circonstances et le contexte de la révélation ; rechercher les facteurs éventuels de nature à influencer les dires ${pl}.`,
        "3/ Décrire le retentissement éventuel et les modifications de la vie psychique depuis les faits en cause. Peuvent-ils être évocateurs d'abus sexuels ?",
        `4/ Faire toute remarque utile sur le récit ${pl} et sur son évolution depuis la révélation, sous l'angle psychologique et psychopathologique.`,
        `5/ Indiquer le degré de connaissance et de maturation ${pl} en matière sexuelle.`,
        "6/ Formuler, si c'est possible, un pronostic sur le retentissement observé. Est-il opportun de conseiller un suivi thérapeutique ?"]; } },
    { id: "sang", court: () => "CHU – Examen médical et prise de sang", titre: () => "Prise de sang", dest: s => s.R.viMed, art: true,
      mission: s => [`Bien vouloir procéder à l'examen médical de ${s.vi.victime}, victime de ${s.vi.faits}.`,
        "Bien vouloir procéder aux prélèvements de deux flacons de sang et d'urine en vue d'une analyse hors CHU. A cet effet fournir le matériel de prélèvement et nous les remettre.",
        "Nous remettre par écrit vos observations ainsi que tous renseignements utiles à l'enquête en cours et décrire toutes traces de violences constatées. Déterminer une ITT si le gynécologue ne le fait pas."] },
    { id: "saisie", kind: "pv", court: () => "PV de saisie des prélèvements", titre: () => "Saisie des prélèvements" },
    ACCES, CONTACT, CORG, SDIS],
};
export const destinataireChu = (r, s) => (Object.hasOwn(s.dest, r.id) ? s.dest[r.id] : r.dest && r.dest(s)) || {};

export const SCELLES_DEFAUT = ["1 peignage pubien réalisé sur la victime - scellé n°1/GYN-PEIG",
  ...[["pubis", "à l'écouvillon au niveau pubis", 2, "PUB"], ["anal", "au niveau anal", 3, "ANA"], ["vaginal", "au niveau vaginal", 4, "VAG"], ["buccal", "au niveau buccal", 5, "BUC"], ["phaneres", "au niveau des phanères", 6, "PHA"]].flatMap(([, ou, n, sigle]) => [1, 2].map(i => `1 prélèvement ${ou} - scellé n°${n}/GYN-${sigle}${i}`)),
  ...[1, 2, 3].map(i => `1 flacon de sang - scellé n°${i}/SANG/TS`), ...[1, 2].map(i => `1 flacon d'urine - scellé n°${i}/URINE/TS`)];

export function saisieTextes(s) {
  const v = s.vi, n = v.scelles.length, pl = n > 1 ? "s" : "", doc = `le Docteur ${v.med || "…"}`, jour = v.sDate || s.date, h = t => (t ? ` à ${t.slice(0, 2)} heures ${t.slice(3, 5)} minutes` : "");
  return {
    intro: [`Le ${dateLongue(jour)}${h(v.debut)}, nous trouvant ${v.lieu || "…"}, nous sommes amenés, pour les besoins de l'enquête en cours, à procéder à la saisie des prélèvements effectués, conformément aux doléances émises sur nos réquisitions du ${dateCourte(s.date)}, sur la personne de ${v.identPN}${v.naiss} et victime de ${v.faits}${v.quand ? " " + v.quand : ""} ;`,
      `Le Docteur ${v.med || "…"}${v.medq ? ", " + v.medq + "," : ""} exécute la mission et nous remet les ${n} prélèvement${pl} effectué${pl}.`,
      ...(v.assist ? [`Nous sommes assistés par ${v.assist}, de notre unité ;`] : []),
      `Nous informons ${doc} et ${v.identPN} de notre qualité et les avisons que nous allons procéder à la saisie des prélèvements qui nous sont remis.`,
      `En la présence constante du Docteur ${v.med || "…"} et de ${v.identPN}, nous procédons à la saisie des pièces à conviction suivantes que nous plaçons sous scellés comme indiqué ci-dessous :`],
    scelles: v.scelles.map(x => "- " + x),
    fin: ["Nous leur notifions la saisie de ces pièces à conviction et nous en portons mention sur l'inventaire des pièces à conviction. Les objets saisis seront mis à la disposition du magistrat compétent en même temps que les pièces de la procédure.",
      `La saisie se termine le ${dateClose(jour)}${h(v.fin)}.`, `Dont procès-verbal fait et clos à ${s.lieu}, le ${dateClose(s.date)}.`],
  };
}

// r : une entrée de REQS ; ids : réquisitions faites ensemble (le transport à l'UMJ cite le body scan s'il en fait partie).
export function pieceChu(r, s, ids) {
  const commun = { id: r.id, court: r.court(s), titre: r.titre(s), fichier: fileName([r.kind === "pv" ? "PV" : "Requisition", r.titre(s), s.pv && "PV" + s.pv]) };
  if (r.kind === "pv") return { ...commun, genre: "saisie", band: `Saisie des prélèvements – ${s.vi.ident}`, jour: s.vi.sDate || s.date, heure: s.vi.fin || s.heure, lieu: s.vi.lieu, ...saisieTextes(s) };
  const d = destinataireChu(r, s);
  return { ...commun, genre: "requisition", band: r.titre(s), requerons: d.requerons || "", envoi: d.envoi || "", refus: true, telco: true, art: r.art ? article((r.art === 2 ? artDeux : artExamen)(s.cadre)) : "", corps: enCorps(r.mission(s, ids)) };
}

export function manquesChu(s, ids) {
  const m = manquesCommuns(s), si = (manque, texte, ...pour) => { if (manque && (!pour.length || pour.some(i => ids.has(i)))) m.push(texte); };
  si(!s.it.dt, "date et heure de l'intervention", "corg", "sdis"); si(!s.it.lieu, "lieu de l'intervention", "corg", "sdis"); si(!s.ct.tel, "téléphone de contact", "contact");
  if (s.tab !== "deces") {
    const v = s.tab === "viol" ? s.vi : s.bl;
    si(!v.nom, "nom de la victime"); si(!v.prenom, "prénom de la victime");
    if (s.tab === "viol") { si(!v.med, "médecin (PV de saisie)", "saisie"); si(!v.scelles.length, "prélèvements et scellés", "saisie"); si(!v.debut || !v.fin, "heures de début et de fin de saisie", "saisie"); }
    return m;
  }
  si(!s.inconnu && !s.nom, "nom du défunt"); si(!s.lieuDec, "lieu de découverte", "med", "enl"); si(!s.decouverte, "date de découverte"); si(!s.bs, "date et heure du body scan", "trbs", "bs");
  si(!s.aut, "date et heure de l'autopsie", "trumj", "salle"); si(!s.telContact, "téléphone à contacter (body scan)", "bs"); si(!s.commune, "commune du décès", "salle", "aut");
  return m;
}

// ---------- Attestation de mission que chaque réquisition appelle ----------
const CATEGORIES = { med: "medecin", enl: "pf", trbs: "pf", bs: "medecin", cons: "pf", trumj: "pf", salle: "autre", aut: "medecin", gyn: "medecin", psy: "expert", sang: "medecin", exam: "medecin" };
const corpsDe = s => `du corps de ${s.inconnu ? "la personne non identifiée" : s.ident}`;
const ATTESTATIONS = {
  med: s => ({ txt: `Examen ${corpsDe(s)} et établissement du certificat de décès` }),
  enl: s => ({ txt: `Enlèvement ${corpsDe(s)} et dépôt en chambre funéraire` }),
  trbs: s => ({ txt: `Transport du scellé "corps" en vue d'un examen BODY SCAN au ${s.L.chuAttestation}` }),
  bs: s => ({ presta: `${s.L.chuPrestataire} - service de radiologie`, txt: `Radiographie complète (body scan) ${corpsDe(s)} + rapport`, date: s.bs.slice(0, 10) }),
  cons: s => ({ txt: `Conservation ${corpsDe(s)}` }),
  trumj: s => ({ txt: `Transport aller/retour du scellé "corps" en vue d'une autopsie au ${s.L.umjAttestation}`, date: "" }),
  salle: s => ({ presta: s.L.umjPrestataire, adresse: s.L.umjAdresse, txt: `Mise à disposition de la salle de l'UMJ, du personnel et du matériel – autopsie de ${s.inconnu ? "la personne non identifiée" : s.ident}`, date: s.aut.slice(0, 10) }),
  aut: s => ({ txt: `Autopsie de ${s.inconnu ? "la personne non identifiée" : s.ident} + rapport`, date: s.aut.slice(0, 10) }),
  gyn: s => ({ presta: `${s.L.chuPrestataire} - Docteur ${s.vi.med}${s.vi.med && s.vi.medq ? ", " + s.vi.medq : ""}`, txt: "Examen gynécologique avec prélèvements biologiques sur la victime + remise d'un rapport - cadre protocole viol" }),
  psy: s => ({ type: "exp", expType: "expPsycho", presta: `${s.L.chuPrestataire} - psychologue `, date: "" }),
  sang: s => ({ type: "sang", presta: `${s.L.chuPrestataire} - Docteur `, date: s.vi.sDate, heure: s.vi.debut }),
  exam: s => ({ type: "itt", presta: `${s.L.chuPrestataire} - Docteur `, date: s.bl.adm }),
};
// { categorie, cle, ref, pre } ou null si la réquisition n'en appelle pas.
export function attestationChu(r, s) {
  if (!ATTESTATIONS[r.id]) return null;
  const a = ATTESTATIONS[r.id](s), d = destinataireChu(r, s), ref = refProcedure(s);
  const nomme = !!s.dest[r.id], impose = nomme ? undefined : a.presta;   // une personne choisie remplace l'établissement d'office
  const presta = impose ?? d.presta ?? (r.id === "med" || r.id === "aut" ? d.requerons : d.court || d.requerons) ?? "";
  const chez = nomme || d.presta ? coordonnees(d) : { adresse: a.adresse ?? (a.presta ? s.L.chuAdresse : ""), mail: !a.presta && /@/.test(d.envoi || "") ? splitMails(d.envoi)[0] : "", tel: "" };
  return { categorie: CATEGORIES[r.id], cle: [ref, r.id, s.date].join("|"), ref, pre: { presta, ...chez,
    type: a.type || "autre", txt: a.txt, expType: a.expType, date: a.date ?? s.date, heure: a.heure, from: r.court(s), ref } };
}
