// PV d'interpellation : questions, règles automatiques et phrases, d'après le modèle à macro du service et sa notice.
// Aucun lien avec Procédia (ni coffre, ni réglages, ni écran) : une page HTML autonome peut reprendre ce fichier tel quel.

export const MOTIFS = [["flagrance", "Infraction flagrante (art. 73 CPP)"], ["requisitions", "Réquisitions du Procureur"], ["identite", "Contrôle d'identité (art. 78-2 CPP)"]];
export const MISSIONS = [["proximite", "Prévention de proximité"], ["autre", "Autre (à préciser)"]];
const CIVILITES = [["M", "Monsieur"], ["Mme", "Madame"]], QUALITES = [["APJ", "Agent de Police Judiciaire"], ["OPJ", "Officier de Police Judiciaire"]], REGIMES = [["flagrance", "Flagrance"], ["preliminaire", "Préliminaire"]];

// type : texte, long, date, heure, case, liste. si : question posée seulement dans ce cas.
export const ETAPES = [
  { id: "unite", titre: "Unité et rédacteur", champs: [
    { k: "code", titre: "Code unité" }, { k: "pv", titre: "N° de PV" }, { k: "annee", titre: "Année" }, { k: "dateRedaction", titre: "Date de rédaction du PV", type: "date" },
    { k: "redacteur", titre: "Rédacteur (grade et nom)" }, { k: "qualite", titre: "Qualité du rédacteur", type: "liste", options: QUALITES }, { k: "regime", titre: "Cadre d'enquête", type: "liste", options: REGIMES },
    { k: "opjControle", titre: "OPJ sous le contrôle duquel vous agissez (grade et nom)", si: s => s.qualite === "APJ" && s.regime === "preliminaire" },
    { k: "compagnie", titre: "En-tête : compagnie" }, { k: "unite", titre: "En-tête : unité" }, { k: "residence", titre: "Commune d'emploi du rédacteur" }, { k: "lieuRedaction", titre: "Commune où le PV est rédigé et clos" }] },
  { id: "controle", titre: "Motif et circonstances du contrôle", champs: [
    { k: "motif", titre: "Motif du contrôle", type: "liste", options: MOTIFS }, { k: "mission", titre: "Type de mission", type: "liste", options: MISSIONS }, { k: "missionAutre", titre: "Préciser la mission", si: s => s.mission === "autre" },
    { k: "dateMission", titre: "Date de la mission", type: "date" }, { k: "debutMission", titre: "Début de la mission", type: "heure" }, { k: "finMission", titre: "Fin de la mission", type: "heure" },
    { k: "heureControle", titre: "Heure du contrôle", type: "heure", aide: "Seulement si elle diffère de l'heure d'interpellation." },
    { k: "lieuControle", titre: "Lieu précis du contrôle", aide: "La phrase commence par « nous trouvant… ». Exemple : au 12 rue des Essais à VILLE." },
    { k: "identiteVerifiee", titre: "Identité vérifiée au vu d'une pièce présentée (sinon : déclarée)", type: "case" }, { k: "fichiers", titre: "Fichiers consultés", type: "case" },
    { k: "fichiersPositifs", titre: "Consultation positive", type: "case", si: s => s.fichiers }, { k: "fichiersDetail", titre: "Résultat de la consultation", aide: "Exemple : connue au TAJ.", si: s => s.fichiers && s.fichiersPositifs }] },
  { id: "recit", titre: "Récit et infraction", champs: [
    { k: "recit", titre: "Récit libre des circonstances", type: "long" }, { k: "dateInterpellation", titre: "Date de l'interpellation", type: "date" }, { k: "heureInterpellation", titre: "Heure de l'interpellation", type: "heure" },
    { k: "infraction", titre: "Infraction constatée", type: "case" }, { k: "qualification", titre: "Qualification de l'infraction", si: s => s.infraction },
    { k: "fpr", titre: "Fiche de personnes recherchées (FPR)", type: "case" }, { k: "fprDetail", titre: "Détails de la fiche", si: s => s.fpr },
    { k: "fouille", titre: "Une fouille a été effectuée sur la personne", type: "case" }, { k: "decouverte", titre: "Objets dangereux ou en lien avec les faits découverts", type: "case", si: s => s.fouille },
    { k: "decouverteDetail", titre: "Détail des objets", si: s => s.fouille && s.decouverte }] },
  { id: "etat-civil", titre: "Identité : état civil", champs: [
    { k: "civilite", titre: "Civilité", type: "liste", options: CIVILITES }, { k: "nom", titre: "Nom" }, { k: "prenom", titre: "Prénom" }, { k: "naissance", titre: "Date de naissance", type: "date" },
    { k: "communeNaissance", titre: "Commune de naissance et code postal" }, { k: "paysNaissance", titre: "Pays de naissance" }, { k: "pere", titre: "Nom et prénom du père" }, { k: "mere", titre: "Nom et prénom de la mère" },
    { k: "portalis", titre: "Consentement Portalis obtenu", type: "case" }] },
  { id: "coordonnees", titre: "Identité : coordonnées", champs: [
    { k: "adresse", titre: "Adresse" }, { k: "communeResidence", titre: "Commune de résidence et code postal" }, { k: "paysResidence", titre: "Pays de résidence" }, { k: "insee", titre: "Code INSEE de la commune (facultatif)" },
    { k: "telephone", titre: "Téléphone" }, { k: "portable", titre: "Téléphone portable" }, { k: "profession", titre: "Profession" }, { k: "nationalite", titre: "Nationalité" }, { k: "courriel", titre: "Courriel" },
    { k: "voieElectronique", titre: "Accepte la communication par voie électronique", type: "case" }] },
  { id: "opj", titre: "Remise à l'OPJ", champs: [
    { k: "datePresentation", titre: "Date de présentation à l'OPJ", type: "date" }, { k: "heurePresentation", titre: "Heure de présentation à l'OPJ", type: "heure" }, { k: "opj", titre: "OPJ destinataire (grade et nom)" },
    { k: "opjAdresse", titre: "Unité et adresse de l'OPJ destinataire" }, { k: "opjCommune", titre: "Commune de compétence territoriale" }, { k: "dateCloture", titre: "Date de clôture du PV", type: "date" }] },
];
export const CHAMPS = ETAPES.flatMap(e => e.champs);
export const visible = (c, s) => !c.si || !!c.si(s);

// Les dates des faits (mission, interpellation, présentation) ne sont jamais devinées : elles restent à saisir.
// pre : { compagnie, unite, code, redacteur, qualite, commune }, tous facultatifs. jour : AAAA-MM-JJ.
export function nouvelleSaisie(pre = {}, jour = "") {
  const s = Object.fromEntries(CHAMPS.map(c => [c.k, c.type === "case" ? false : c.type === "liste" ? c.options[0][0] : ""]));
  return { ...s, compagnie: pre.compagnie || "", unite: pre.unite || "", code: pre.code || "", redacteur: pre.redacteur || "", qualite: pre.qualite === "OPJ" ? "OPJ" : "APJ",
    residence: pre.commune || "", lieuRedaction: pre.commune || "", communeResidence: pre.commune || "", paysNaissance: "France", paysResidence: "France", nationalite: "Française",
    annee: jour.slice(0, 4), dateRedaction: jour, dateCloture: jour };
}

export const MAX = { texte: 500, long: 20000 };
const RE = { date: /^(\d{4}-\d{2}-\d{2})?$/, heure: /^(\d{2}:\d{2})?$/ };
// Saisie venue d'un fichier : seules les questions connues passent, chacune dans sa forme.
export const controlerSaisie = o => controlerChamps(CHAMPS, o);
export function controlerChamps(champs, o) {
  if (!o || typeof o !== "object") throw new Error("saisie-invalide");
  return Object.fromEntries(champs.map(({ k, type = "texte", options }) => {
    const v = o[k] ?? (type === "case" ? false : type === "liste" ? options[0][0] : "");
    const bon = type === "case" ? typeof v === "boolean" : typeof v === "string" && (type === "liste" ? options.some(x => x[0] === v) : RE[type] ? RE[type].test(v) : v.length <= MAX[type]);
    if (!bon) throw new Error("saisie-invalide");
    return [k, v];
  }));
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"], VIDE = "…";
const ou = v => String(v || "").trim() || VIDE;
export const dateLongue = v => { const [a, m, j] = String(v || "").split("-"); return j ? `${j} ${MOIS[m - 1]} ${a}` : VIDE; };
export const heureLongue = v => { const [h, m] = String(v || "").split(":"); return m ? `${h} heures ${m} minutes` : VIDE; };
const dateCourte = v => String(v || "").split("-").reverse().join("/");

// Questions utiles restées sans réponse, dans l'ordre des étapes : [{ etape, k, titre }]. Le PV peut être fait quand même.
const FACULTATIFS = ["opjControle", "heureControle", "insee", "telephone", "portable", "profession", "courriel", "pere", "mere", "adresse", "lieuControle"];
export function manques(s) {
  return ETAPES.flatMap((e, etape) => e.champs.filter(c => c.type !== "case" && visible(c, s) && !String(s[c.k] || "").trim()
    && (!FACULTATIFS.includes(c.k) || (c.k === "opjControle") || (c.k === "lieuControle" && s.infraction))).map(c => ({ etape, k: c.k, titre: c.titre })));
}

// Repères du gabarit et leur texte. recit : liste de paragraphes.
export function valeurs(s) {
  const opj = s.qualite === "OPJ", preliminaire = s.regime === "preliminaire", femme = s.civilite === "Mme", qualite = opj ? "Officier de Police Judiciaire" : "Agent de Police Judiciaire";
  const quand = `Le ${dateLongue(s.dateInterpellation)} à ${heureLongue(s.heureInterpellation)}`, t = v => String(v || "").trim();
  const mission = s.mission === "autre" ? ou(s.missionAutre) : "Prévention de proximité";
  const recit = [`Dans le cadre d'une mission de ${mission}, le ${dateLongue(s.dateMission)} de ${heureLongue(s.debutMission)} à ${heureLongue(s.finMission)}.`];
  if (t(s.recit)) recit.push(...t(s.recit).split(/\r?\n/).map(x => x.trim()).filter(Boolean));
  if (s.heureControle && s.heureControle !== s.heureInterpellation) recit.push(`La personne a été contrôlée à ${heureLongue(s.heureControle)} et interpellée à ${heureLongue(s.heureInterpellation)}.`);
  recit.push(`${quand}, au vu des éléments en notre possession, nous procédons à l'interpellation de la personne sus-mentionnée.`);
  if (s.fichiers) recit.push(`Nous agent expressément habilité à la consultation des fichiers, procédons à la consultation des bases de données mises à notre disposition. Cette consultation s'avère ${s.fichiersPositifs ? `positive : ${ou(s.fichiersDetail)}` : "négative."}`);
  if (s.fouille) recit.push(s.decouverte ? `Une fouille a été effectuée sur la personne et a permis la découverte d'objets dangereux ou en lien avec les faits : ${ou(s.decouverteDetail)}`
    : "Une fouille a été effectuée sur la personne et n'a pas permis la découverte d'objets dangereux ou en lien avec les faits.");
  if (s.fpr) recit.push(`Fiche de personnes recherchées : ${ou(s.fprDetail)}`);
  const soupcon = "En effet, une ou plusieurs raisons plausibles de soupçonner que cette personne a ";
  return {
    COMPAGNIE: t(s.compagnie), UNITE: t(s.unite), CODE_UNITE: t(s.code), NUM_PV: t(s.pv), ANNEE: t(s.annee), DATE_REDACTION: dateLongue(s.dateRedaction),
    REDACTEUR: ou(s.redacteur), QUALITE_REDACTEUR: qualite, RESIDENCE: ou(s.residence), SIGNATURE: `L'${qualite}`, UNITE_LIEU_REDACTION: ou(s.lieuRedaction), LIEU_CLOTURE: ou(s.lieuRedaction),
    PHRASE_CONTROLE_OPJ: !opj && preliminaire ? `Sous le contrôle de ${ou(s.opjControle)}, Officier de Police Judiciaire en résidence à ${ou(s.residence)}` : "",
    PHRASE_AUTORITE: `${opj ? `16 à 19 et ${preliminaire ? "75 à 78" : "53 à 67"}` : `20, 21-1${preliminaire ? " et 75 à 78" : ""}`} du Code de Procédure Pénale.`,
    PHRASE_SAISINE: { requisitions: "Vu les réquisitions de Monsieur le Procureur de la République, annexées à la présente procédure, nous procédons au contrôle de :",
      identite: "Nous procédons, dans le cadre de l'article 78-2 et suivant du Code de Procédure Pénale, au contrôle d'identité de :" }[s.motif] || "Nous procédons à l'interpellation de :",
    PHRASE_CONDUITE: `${s.motif === "flagrance" ? "En vertu de l'article 73 du Code de Procédure Pénale, nous" : "Nous"} conduisons immédiatement la personne interpellée devant l'officier de police judiciaire le plus proche.`,
    // L'infraction l'emporte sur la fiche de recherches quand les deux sont cochées.
    PHRASE_CONSTAT: s.infraction ? `${quand}, nous trouvant ${ou(s.lieuControle)}, constatons l'infraction flagrante suivante : ${ou(s.qualification)}` : "",
    PHRASE_RAISONS: s.infraction ? soupcon + "commis ou tenté de commettre l'infraction ci-avant existent à son encontre." : s.fpr ? soupcon + "une fiche de recherches éditée à son encontre." : "",
    VALIDITE_IDENTITE: s.identiteVerifiee ? "Identité vérifiée au vu d'un document officiel d'identité" : "Identité déclarée",
    SEXE: femme ? "Mme" : "M", NOM: t(s.nom).toLocaleUpperCase("fr"), PRENOM: t(s.prenom), DATE_NAISSANCE: dateCourte(s.naissance), COMMUNE_NAISSANCE: t(s.communeNaissance), PAYS_NAISSANCE: t(s.paysNaissance),
    FILIATION: femme ? "Fille de" : "Fils de", PERE: t(s.pere), MERE: t(s.mere), CONSENTEMENT_PORTALIS: s.portalis ? "oui" : "non",
    ADRESSE: t(s.adresse), COMMUNE_RESIDENCE: t(s.communeResidence), PAYS_RESIDENCE: t(s.paysResidence), INSEE_RESIDENCE: t(s.insee), TELEPHONE: t(s.telephone), TELEPHONE_PORTABLE: t(s.portable),
    PROFESSION: t(s.profession), NATIONALITE: t(s.nationalite), EMAIL: t(s.courriel),
    COMM_ELECTRONIQUE: `La personne entendue ${s.voieElectronique ? "accepte" : "n'accepte pas"} de recevoir communication des avis, convocations et documents intéressant la procédure par voie électronique.`,
    RECIT_LIBRE: recit, DATE_PRESENTATION: dateLongue(s.datePresentation), HEURE_PRESENTATION: heureLongue(s.heurePresentation), INTERESSE: femme ? "l'intéressée est présentée" : "l'intéressé est présenté",
    OPJ_DESTINATAIRE: ou(s.opj), OPJ_DESTINATAIRE_ADRESSE: ou(s.opjAdresse), OPJ_COMMUNE_COMPETENCE: ou(s.opjCommune), DATE_CLOTURE: dateLongue(s.dateCloture),
  };
}

// Texte à relire avant de fabriquer le document : [{ titre, lignes }].
export function apercu(s) {
  const v = valeurs(s), pleins = l => l.filter(Boolean);
  return [
    { titre: "En-tête", lignes: pleins([v.COMPAGNIE, v.UNITE, `PV n° ${[v.CODE_UNITE, v.NUM_PV, v.ANNEE].map(ou).join("/")}`, `Le ${v.DATE_REDACTION}.`, `Nous soussigné ${v.REDACTEUR}, ${v.QUALITE_REDACTEUR} détaché pour emploi à ${v.RESIDENCE}`, v.PHRASE_CONTROLE_OPJ,
      `Vu les articles ${v.PHRASE_AUTORITE}`, `Nous trouvant dans les locaux de la Gendarmerie à ${v.UNITE_LIEU_REDACTION}, rapportons les opérations suivantes :`, v.PHRASE_CONSTAT]) },
    { titre: "Saisine", lignes: [v.PHRASE_SAISINE] },
    { titre: "Identité", lignes: pleins([[v.SEXE, v.NOM, v.PRENOM].filter(Boolean).join(" "), v.VALIDITE_IDENTITE, `Naissance : ${ou([v.DATE_NAISSANCE, v.COMMUNE_NAISSANCE, v.PAYS_NAISSANCE].filter(Boolean).join(", "))}`, v.PERE || v.MERE ? `${v.FILIATION} ${ou(v.PERE)} et de ${ou(v.MERE)}` : "",
      `Adresse : ${ou([v.ADRESSE, v.COMMUNE_RESIDENCE, v.PAYS_RESIDENCE].filter(Boolean).join(", "))}`, [v.TELEPHONE, v.TELEPHONE_PORTABLE, v.EMAIL].filter(Boolean).join(" · "), [v.PROFESSION, v.NATIONALITE].filter(Boolean).join(" · "), `Consentement Portalis : ${v.CONSENTEMENT_PORTALIS}`, v.COMM_ELECTRONIQUE]) },
    { titre: "Récit", lignes: pleins([v.PHRASE_RAISONS, ...v.RECIT_LIBRE]) },
    { titre: "Conduite devant l'OPJ", lignes: [v.PHRASE_CONDUITE, `Le ${v.DATE_PRESENTATION} à ${v.HEURE_PRESENTATION}, ${v.INTERESSE} devant : ${v.OPJ_DESTINATAIRE}, Officier de Police Judiciaire, ${v.OPJ_DESTINATAIRE_ADRESSE}, territorialement compétent sur la commune de ${v.OPJ_COMMUNE_COMPETENCE} pour poursuite de l'enquête.`,
      `Dont procès verbal fait et clos à ${v.LIEU_CLOTURE}, le ${v.DATE_CLOTURE}.`, v.SIGNATURE] },
  ];
}
export const titrePv = s => [s.nom.trim().toLocaleUpperCase("fr"), s.prenom.trim()].filter(Boolean).join(" ") || "(sans nom)";
