// Scellés, laboratoires et IRCGN : réquisition, mise à disposition, envoi Chronopost, demande de devis. Commun au poste et au téléphone.
// Module pur. Laboratoires, adresses et lieux viennent des réglages (s.R, s.lab, s.L).
import { manquesCommuns } from "./environnement.js";
import { avecLigneMagistrat, ligneMagistrat } from "./cadres.js";
import { zip } from "../zip.js";
import { xe, dateCourte, fileName, splitMails } from "./odt.js";
import { lignes, net, enListe, artExamen, article, refProcedure } from "./textes.js";
import { enCorps } from "./pieces.js";
import { destinataireChoisi, fichesRequises, pourDestinataire } from "./destinataire.js";

// Analyses proposées. spe : case du laboratoire qui la réalise (bio, tox, ana, ircgn) ; att : type de l'attestation de mission ;
// bris, cons : cases cochées d'office ; devis, ach, chrono : faux pour l'IRCGN (pas de devis, envoi par Chronopost) ;
// noLab, noSc : réquisition sans laboratoire ni scellé (constructeur du véhicule).
export const LA_TYPES = {
  bio:    {lib: 'Analyse génétique (traces biologiques, profils ADN)', court: 'analyse génétique', spe: 'bio', band: 'Analyses BIOLOGIQUES', att: 'gen', bris: true, cons: false},
  discri: {lib: 'Exploitation FNAEG avec discrimination', court: 'analyse génétique (FNAEG, discrimination)', spe: 'bio', band: 'Analyses BIOLOGIQUES – FNAEG et discrimination', att: 'gen', bris: true, cons: false},
  toxdc:  {lib: "Toxicologie – décès (expertise de référence, 4° de l'annexe)", court: 'expertise toxicologique', spe: 'tox', band: 'Analyses TOXICOLOGIQUES', att: 'tox', bris: false, cons: true},
  toxsc:  {lib: "Toxicologie – soumission chimique (6° de l'annexe)", court: 'recherche de soumission chimique', spe: 'tox', band: 'Analyses TOXICOLOGIQUES – soumission chimique', att: 'tox', bris: false, cons: true},
  toxgen: {lib: 'Toxicologie – recherche de substances toxiques', court: 'analyse toxicologique', spe: 'tox', band: 'Analyses TOXICOLOGIQUES', att: 'tox', bris: false, cons: true},
  ana:    {lib: "Anatomopathologie (prélèvements d'autopsie)", court: 'examen anatomopathologique', spe: 'ana', band: 'Examen ANATOMOPATHOLOGIQUE', att: 'autre', bris: false, cons: false},
  bal:    {grp: 'IRCGN', lib: 'IRCGN – Balistique (armes, munitions, étuis, douilles, ogives)', court: 'examen balistique', spe: 'ircgn', pref: 'Balistique', band: 'Examen BALISTIQUE – IRCGN', att: null, bris: true, cons: false, devis: false, ach: false, chrono: true},
  gsr:    {grp: 'IRCGN', lib: 'IRCGN – Résidus de tir (tamponnoirs)', court: 'recherche de résidus de tir', spe: 'ircgn', pref: 'Microanalyse', band: 'Recherche de RÉSIDUS DE TIR – IRCGN', att: null, bris: true, cons: false, devis: false, ach: false, chrono: true},
  stup:   {grp: 'IRCGN', lib: 'IRCGN – Stupéfiants (nature, composition, signature chimique)', court: 'analyse de stupéfiants', spe: 'ircgn', pref: 'Stupéfiants', band: 'Analyse de STUPÉFIANTS – IRCGN', att: null, bris: true, cons: false, devis: false, ach: false, chrono: true},
  destr:  {grp: 'IRCGN', lib: 'IRCGN – Destruction de scellés', court: 'destruction de scellés', spe: 'ircgn', pref: 'Direction', band: 'DESTRUCTION DE SCELLÉS – IRCGN', att: null, bris: false, cons: false, devis: false, ach: false, chrono: false},
  piv:    {grp: 'Autres', lib: 'Véhicule – capacité de géolocalisation (constructeur)', court: 'géolocalisation du véhicule', spe: null, band: 'Géolocalisation VÉHICULE', att: null, bris: false, cons: false, devis: false, ach: false, chrono: false, noLab: true, noSc: true},
};
export const LA_GROUPES = ['Laboratoires', 'IRCGN', 'Autres'];

export const estIrcgn = s => s.T.grp === 'IRCGN';
export const uneLigne = t => lignes(t).join(', ');
export const labosPour = (type, labos) => { const t = LA_TYPES[type]; return (labos || []).filter(l => t.spe && l[t.spe]); };
// Les mêmes, puis les laboratoires enregistrés comme prestataires. L'IRCGN n'en est pas un.
export function labosRequis(type, R) {
  const t = LA_TYPES[type], cle = n => String(n).toLowerCase().replace(/^(le )?laboratoire /, '').trim(), connus = new Set((R.labos || []).map(l => cle(l.nom)));
  const autres = t.spe && t.grp !== 'IRCGN' ? fichesRequises(R, ['laboratoire']).siens.filter(f => !connus.has(cle(f.nom)) && !connus.has(cle(f.nom.split(',')[0]))) : [];
  return [...labosPour(type, R.labos), ...autres.map(f => ({ nom: f.nom, requerons: f.requerons, adresse: f.adresse, tel: f.tel, mail: f.mail, devis: f.mail, statut: f.statut, prestataire: f.avant }))];
}
// Autres personnes requises d'un envoi (destinataire.js). quand : dans quels cas la réquisition existe.
export const ROLES_LABO = [
  { k: 'rq_mad', piece: 'mad', titre: 'Mise à disposition des scellés', metiers: ['medecin', 'laboratoire'], quand: s => s.wMad, generique: s => (s.ou === 'umj' ? s.R.scUmj || {} : { requerons: s.detReq }).requerons || '' },
  { k: 'rq_chrono', piece: 'chrono', titre: 'Envoi Chronopost', metiers: ['autre'], quand: s => s.envois.some(e => e.on), generique: s => (s.R.chrono || {}).requerons || '' },
  { k: 'rq_constr', piece: 'constr', titre: 'Constructeur ou garage', metiers: ['garagiste'], quand: s => !!s.T.noLab && s.wReq, generique: s => s.constr },
];
// Laboratoire habituel de cette analyse, quand elle en a un.
export const laboPrefere = (type, liste) => { const p = LA_TYPES[type].pref; return (p && liste.find(l => l.nom.toLowerCase().includes(p.toLowerCase()))) || null; };
export const lireScelles = t => lignes(t).map(l => { const [n, ...c] = l.split(/\s*[;|\t]\s*/); return { n: n.replace(/^(scell[ée]\s*)?(n°|no)?\s*/i, '').trim(), c: c.join(' ; ').trim() }; }).filter(x => x.n);

// Cases habituelles d'une analyse.
export const casesDuType = type => { const T = LA_TYPES[type]; return { la_bris: !!T.bris, la_cons: !!T.cons, la_wDevis: T.devis !== false, la_ach: T.ach !== false, la_wChrono: !!T.chrono, la_wChrono2: false }; };

// lab : fiche du laboratoire ou null. choix : pour chaque envoi Chronopost, { n° de scellé: coché } ; sans choix, tout part dans le premier.
export const dansEnvoi = (choix, i, n) => choix[i][n] ?? i === 0;
export function etatLabo(commun, c, lab, choix, R, L) {
  const T = LA_TYPES[c.la_type], sc = lireScelles(c.la_scelles), lieu = c.la_lieu, fem = c.la_sexe === 'F', nom = net(c.la_nom).toUpperCase(), prenom = net(c.la_prenom);
  const lieuTxt = lieu === 'br' ? `les locaux de la ${R.redacteur} (${R.coordAdresse}, tél. ${R.coordTel})` : lieu === 'umj' ? L.umjScelles : net(c.la_lieuTxt);
  return { ...commun, R, L, T, type: c.la_type, lab: lab || null, sc, pl: sc.length > 1, ou: lieu, lieuTxt, detReq: net(c.la_detReq), nom, prenom, ident: [nom, prenom].filter(Boolean).join(' '), neLe: c.la_neLe || '', neA: net(c.la_neA), fem, g: (m, f) => fem ? f : m, qual: c.la_qual,
    faits: net(c.la_faits), acte: net(c.la_acte), acteDate: c.la_acteDate || '', acteMed: net(c.la_acteMed), una: net(c.la_una), fta: net(c.la_fta), ftaDe: net(c.la_ftaDe), ach: !!c.la_ach && !T.noLab, bris: !!c.la_bris, cons: !!c.la_cons,
    liens: lignes(c.la_liens), fiches: !!c.la_fiches, sig: !!c.la_sig, reliquat: !!c.la_reliquat, desc: net(c.la_desc), procOrig: net(c.la_procOrig), saisine: net(c.la_saisine), dossierIr: net(c.la_dossierIr),
    constr: net(c.la_constr), veh: net(c.la_veh), immat: net(c.la_immat).toUpperCase(), vin: net(c.la_vin).toUpperCase(), presDate: c.la_presDate || commun.date,
    envois: [['la_wChrono', 'la_chronoNo'], ['la_wChrono2', 'la_chronoNo2']].map(([w, no], i) => ({ i, on: !!c[w] && !T.noLab, no: net(c[no]), sc: sc.filter(x => dansEnvoi(choix, i, x.n)) })),
    wDevis: !!c.la_wDevis && !T.noLab, wMad: !!c.la_wMad && lieu !== 'br' && !T.noSc, wReq: !!c.la_wReq,
    dest: Object.fromEntries(ROLES_LABO.map(r => [r.piece, destinataireChoisi(R, r.metiers, c, r.k)])) };
}
export const listeScelles = s => enListe(s.sc.map(x => x.n)) || '…';
const selon = (s, un, plusieurs) => s.pl ? plusieurs : un;
function personne(s){
  if (!s.ident) return '…';
  const ne = s.neLe ? `, ${s.g('né', 'née')} le ${dateCourte(s.neLe)}${s.neA ? ' à ' + s.neA : ''}` : '';
  const de = s.faits ? (/^(de |d'|d’|du |des )/i.test(s.faits) ? s.faits : 'de ' + s.faits) : '';
  const q = s.qual === 'victime' ? (s.faits ? `, victime ${de}` : ', victime')
    : s.qual === 'defunt' ? `, ${s.g('décédé', 'décédée')}${s.faits ? ' (' + s.faits + ')' : ''}`
    : s.qual === 'mec' ? `, ${s.g('mis', 'mise')} en cause${s.faits ? ' pour ' + s.faits : ''}` : (s.faits ? ', ' + s.faits : '');
  return s.ident + ne + q;
}
function acte(s){
  if (!s.acte) return '';
  return ` lors de ${s.acte}${s.acteDate ? ' du ' + dateCourte(s.acteDate) : ''}${s.acteMed ? ' par ' + s.acteMed : ''}`;
}
const prelevements = s => `Prélèvements effectués sur la personne de ${personne(s)}${acte(s) ? ',' + acte(s) : ''}.`;
const detail = s => s.sc.map(x => `- Scellé n° ${x.n}${x.c ? ' : ' + x.c : ''}`);
function missionLabo(s){
  const L = listeScelles(s), P = (a, b) => selon(s, a, b), lieu = s.lieuTxt || '…';
  const achBio = `- Organiser et prendre en charge l'acheminement ${P("de l'objet placé sous scellé", 'des objets placés sous scellés')} n° ${L}, depuis ${lieu} jusqu'à votre laboratoire, dans le respect des conditions de transport, de conservation et de traçabilité applicables aux pièces à conviction ;`;
  const achTox = `Procéder à l'acheminement ${P('du scellé', 'des scellés')} n° ${L} depuis ${lieu} jusqu'à votre laboratoire.`;
  let out;
  if (s.type === 'bio') out = [
    ...(s.ach ? [achBio] : [`- Réceptionner ${P("l'objet placé sous scellé", 'les objets placés sous scellés')} n° ${L} ;`]),
    `- Prendre en charge ${P('le scellé', 'les scellés')} à réception, vérifier ${P('son', 'leur')} intégrité et signaler toute anomalie constatée ;`,
    `- Procéder à l'examen ${P("de l'objet", 'des objets')} afin de rechercher toute trace biologique susceptible de présenter un intérêt pour l'enquête ;`,
    `- Réaliser, sur les zones présentant un intérêt biologique, les prélèvements nécessaires en vue de leur analyse génétique ;`,
    `- Tenter d'établir un ou plusieurs profils génétiques exploitables à partir des prélèvements réalisés ;`,
    `- Procéder, si les conditions légales et techniques le permettent, à la comparaison des profils génétiques obtenus avec ceux issus d'autres traces biologiques régulièrement désignées par le service requérant ;`,
    `- Rédiger un rapport circonstancié précisant les opérations effectuées, les méthodes employées, les résultats obtenus et leurs limites d'interprétation ;`,
    `- À l'issue des opérations, assurer la traçabilité des prélèvements et préciser les modalités de restitution ${P("de l'objet et du scellé", 'des objets et des scellés')}, ainsi que les conditions de leur acheminement retour, le cas échéant.`];
  else if (s.type === 'discri') out = [
    ...(s.ach ? [achBio] : []),
    `MISSION N° 1 : Conformément à la réquisition FNAEG jointe, vous voudrez bien procéder à l'exploitation ${P('du scellé suivant', 'des scellés suivants')}${s.una ? `, ${P('issu', 'issus')} de ${s.una}` : ''} :`,
    ...detail(s),
    `MISSION N° 2 : Dans le cas de la mise en évidence de profil(s) génétique(s), vous voudrez bien procéder à des opérations de discrimination au moyen du prélèvement suivant :`,
    `- FTA n° ${s.fta || '…'} correspondant à ${s.ftaDe || '…'}.`,
    `MISSION N° 3 :`,
    `- En cas de discrimination(s) négative(s), le ou les profils génétiques issus de ${P('ce scellé', 'ces scellés')} seront transmis au Fichier National Automatisé des Empreintes Génétiques, pour interrogation, conformément à la réquisition jointe.`,
    `- En cas de discrimination positive, les profils génétiques identifiés comme provenant des écouvillons de discrimination référencés ci-dessus ne sauraient être transmis au FNAEG.`,
    `MISSION N° 4 : Établir un rapport détaillé des examens réalisés, des constatations effectuées et des conclusions qui en découlent, puis le transmettre à l'autorité requérante.`];
  else if (s.type === 'toxdc') out = [
    s.ach ? achTox : `Bien vouloir réceptionner ${P('le scellé', 'les scellés')} n° ${L}.`,
    `« Expertise toxicologique de référence selon le 4° de l'annexe de l'arrêté du 29 septembre 2017 »`,
    prelevements(s)];
  else if (s.type === 'toxsc') out = [
    s.ach ? achTox : `Bien vouloir réceptionner ${P('le scellé', 'les scellés')} n° ${L}.`,
    `« Effectuer une recherche et dosage de substances pouvant être utilisées dans les cas de soumission chimique (éthanol, stupéfiants, médicaments psychoactifs et sédatifs dont GHB) dans le sang et les urines, selon le 6° de l'annexe de l'arrêté du 29 septembre 2017. »`,
    prelevements(s)];
  else if (s.type === 'toxgen') out = [
    ...(s.ach ? [achTox] : []),
    `Bien vouloir réceptionner ${P('le scellé suivant', 'les scellés suivants')} :`,
    ...detail(s),
    ...(s.ident ? [prelevements(s)] : []),
    `Procéder à une recherche de substances toxiques contenues dans le produit des scellés et les prélèvements biologiques et en indiquer les propriétés, les effets pharmacologiques et toxiques des produits analysés.`];
  else if (s.type === 'bal') out = [
    `Bien vouloir :`,
    `- Réceptionner ${P('le scellé', 'les scellés')} ${s.sc.map(x => x.n + (x.c ? ' (' + x.c + ')' : '')).join(', ') || '…'}, vérifier ${P('son', 'leur')} intégrité et faire toute remarque utile ;`,
    `- Donner les caractéristiques techniques ${P('de cet élément', 'de ces éléments')} ;`,
    ...(s.pl ? [`- Effectuer tous rapprochements entre les scellés étudiés ;`] : []),
    `- D'une manière générale, effectuer toute remarque d'ordre balistique que vous jugerez nécessaire à la manifestation de la vérité ;`,
    `- Procéder à tous enregistrements et recherches au moyen des bases existantes (F.N.I.B) pour effectuer des rapprochements avec des affaires antérieures ou à venir.`,
    `En l'absence de rapprochement avec une arme, bien vouloir ${s.cons ? 'conserver les éléments étudiés' : 'procéder à la destruction des éléments étudiés'}.`,
    ...s.liens.map(l => '- ' + l)];
  else if (s.type === 'gsr') out = [
    `Bien vouloir :`,
    `- Réceptionner ${P('le scellé suivant', 'les scellés suivants')} :`,
    ...s.sc.map(x => `* ${x.n}${x.c ? ' : ' + x.c : ''}`),
    ...(s.fiches ? [`- Recevoir les fiches de renseignements fournies.`] : []),
    `Bien vouloir rechercher la présence de particules de résidus de tir d'arme à feu sur les tamponnoirs qui vous sembleront pertinents.`,
    `D'une manière générale, effectuer toute remarque que vous jugerez nécessaire à la manifestation de la vérité.`];
  else if (s.type === 'stup') out = [
    `Bien vouloir faire procéder aux actes ci-après :`,
    `1/ Nous indiquer, dans la mesure du possible, la nature du produit contenu dans ${P('le scellé', 'les scellés')} n° ${L}. Dire s'${P('il renferme', 'ils renferment')} des substances classées sur la liste des stupéfiants. Dans l'affirmative, nous en donner la composition en principes actifs.`,
    ...(s.sig ? [`2/ Révéler la (les) signature(s) chimique(s) de l'échantillon objet ${P('du scellé', 'des scellés')} n° ${L}. Nous dire si cette (ces) signature(s) chimique(s) a (ont) déjà été identifiée(s) dans d'autres prélèvements analysés par vos services. Dans l'affirmative, nous fournir les références des procédures concernées par ce(s) rapprochement(s).`] : []),
    `${s.sig ? '3' : '2'}/ Faire toutes observations utiles à l'enquête en cours.`,
    ...(s.reliquat ? [`${s.sig ? '4' : '3'}/ À l'issue, bien vouloir procéder à la destruction du produit restant.`] : [])];
  else if (s.type === 'destr') out = [
    `Bien vouloir procéder à la destruction ${P('du scellé', 'des scellés')} ${L}${s.desc ? ' représentant ' + s.desc : ''}${s.procOrig ? ', ' + P('issu', 'issus') + ' de la procédure ' + s.procOrig : ''}.`,
    ...(s.saisine ? [`Saisine : ${s.saisine}`] : []),
    ...(s.dossierIr ? [`N° de dossier : ${s.dossierIr}`] : [])];
  else if (s.type === 'piv') out = [
    `Bien vouloir nous indiquer si le véhicule suivant est géolocalisable et, dans l'affirmative, nous fournir les éléments le permettant :`,
    `${s.veh || '…'}, immatriculé ${s.immat || '…'}, n° d'identification : ${s.vin || '…'}`];
  else out = [
    `- Bien vouloir procéder à l'examen anatomopathologique du ou des prélèvements tissulaires et/ou organiques effectués sur la personne de ${personne(s)},${acte(s) || " lors de l'autopsie médico-légale"}, placés sous ${P('le scellé', 'les scellés')} n° ${L}, dans le cadre de la procédure référencée sous le numéro ${s.code}/${s.pv || '…'}/${s.annee}.`,
    ...(s.ach ? [`- Bien vouloir procéder à l'acheminement ${P('du scellé', 'des scellés')} depuis ${lieu} jusqu'à votre laboratoire.`] : []),
    `- Procéder à tout examen macroscopique et microscopique utile des prélèvements transmis, afin de rechercher et de caractériser toute anomalie lésionnelle ou pathologique susceptible de contribuer à la détermination des causes et des circonstances du décès.`,
    `- Préciser la nature des lésions éventuellement observées, leur ancienneté lorsqu'elle peut être appréciée, ainsi que leur éventuelle compatibilité avec les constatations effectuées lors de l'autopsie médico-légale.`,
    `- Rechercher tout élément anatomopathologique susceptible d'orienter vers une cause naturelle, traumatique, toxique ou autre du décès et préciser, dans la mesure du possible, la contribution des constatations réalisées à la détermination de la cause de la mort.`,
    `- Le cas échéant, indiquer si des examens complémentaires apparaissent nécessaires à l'interprétation des résultats.`,
    `- Établir un rapport détaillé des examens réalisés, des constatations effectuées et des conclusions qui en découlent, puis le transmettre à l'autorité requérante.`];
  const sansLigne = avecLigneMagistrat(s.cadre) && !ligneMagistrat(s);   // case « Magistrat » décochée : personne n'est nommé plus haut
  if (s.bris && estIrcgn(s)) out.push(`Mentionnons que le ${dateCourte(s.presDate) || '…'}, ${sansLigne ? 'le procureur de la République' : s.mag || '…'}, prescrit qu'au cas où les examens seraient de nature à faire obstacle à une expertise ultérieure en raison de l'altération des objets ou substances à traiter, la personne qualifiée est dès maintenant autorisée à procéder auxdits travaux.`);
  else if (s.bris) out.push(`« Le magistrat${sansLigne ? '' : ' susvisé'} autorise la personne qualifiée à briser ${P('le scellé désigné', 'les scellés désignés')} ci-dessus, à charge pour elle de ${P('le', 'les')} reconstituer à l'issue de ses opérations. Au cas où les opérations techniques seraient de nature à faire obstacle à une expertise ultérieure en raison de l'altération ou de la destruction des objets ou substances à traiter, le magistrat autorise la personne requise à procéder dès maintenant auxdits travaux. »`);
  if (s.cons) out.push(`« Conservation du ou des scellé(s) pendant un an selon les articles R. 92 et R. 147 du Code de procédure pénale, décret du 18 mars 1999 »`);
  return out;
}
function missionMad(s){
  const L = listeScelles(s), P = (a, b) => selon(s, a, b), lab = s.lab ? s.lab.nom : '…';
  const origine = s.acte ? `, ${P('constitué', 'constitués')} à l'issue de ${s.acte}${s.acteDate ? ' du ' + dateCourte(s.acteDate) : ''}${s.ident ? ' de ' + s.ident : ''},` : '';
  return [
    `Bien vouloir mettre à notre disposition ${P('le scellé', 'les scellés')} n° ${L}${origine} actuellement ${P('conservé', 'conservés')} dans vos locaux, afin ${P("qu'il soit remis", "qu'ils soient remis")} ${s.ach ? `au transporteur mandaté par le laboratoire ${lab} ou ` : ''}à un militaire de la gendarmerie dûment habilité, aux fins de récupération et d'acheminement auprès du laboratoire ${lab} pour ${s.T.court}.`,
    `La remise ${P('du scellé', 'des scellés')} devra être effectuée contre émargement, permettant d'assurer la traçabilité de ${P('son', 'leur')} transfert jusqu'à ${P('sa', 'leur')} prise en charge par le laboratoire destinataire.`];
}
function requeronsLabo(lab){
  const r = (lab.requerons || ('Le laboratoire ' + lab.nom + (lab.adresse ? ', ' + uneLigne(lab.adresse) : ''))).trim();
  return /ci-après|ci-dessous|:$/.test(r) ? r : r.replace(/[.,;]+$/, '') + ', pour remplir la mission ci-dessous indiquée.';
}

const FICHIERS = { mad: 'Requisition_mise_a_disposition_scelles', chrono1: 'Requisition_Chronopost', chrono2: 'Requisition_Chronopost_2' };
export const fichierLabo = (s, quoi) => fileName([quoi, s.lab && !s.T.noLab ? s.lab.nom : '', s.pv && 'PV' + s.pv]);
export function piecesLabo(s) {
  const l = [], lab = s.lab || {}, examen = article(artExamen(s.cadre));
  const piece = (id, court, band, dest, textes, plus = {}) => l.push({ id, genre: 'requisition', court, titre: band, band, requerons: dest.requerons || '', envoi: dest.envoi || '', refus: true, telco: true, art: examen, corps: enCorps(textes),
    fichier: fichierLabo(s, FICHIERS[id] || (s.T.noLab ? 'Requisition_constructeur_' + s.immat : estIrcgn(s) ? 'Requisition_IRCGN' : 'Requisition_laboratoire')), ...plus });
  const main = 'Remise en main propre';
  if (s.wMad) piece('mad', 'Mise à disposition des scellés', 'Mise à disposition de scellés', pourDestinataire(s.ou === 'umj' ? s.R.scUmj || {} : { requerons: s.detReq, envoi: main }, s.dest.mad), missionMad(s), { retour: main });
  if (s.wReq && s.T.noLab) piece('req', 'Réquisition au constructeur', s.T.band, pourDestinataire({ requerons: s.constr }, s.dest.constr), missionLabo(s));
  else if (s.wReq) piece('req', estIrcgn(s) ? `Réquisition ${lab.nom || "à l'IRCGN"}` : `Réquisition au laboratoire${lab.nom ? ' ' + lab.nom : ''}`, s.T.band, { requerons: lab.nom ? requeronsLabo(lab) : '', envoi: lab.mail }, missionLabo(s));
  const envois = s.envois.filter(e => e.on);
  for (const e of envois) {
    const n = e.sc.map(x => x.n);
    piece('chrono' + (e.i + 1), `Réquisition Chronopost${envois.length > 1 ? ' n° ' + (e.i + 1) : ''} – envoi des scellés`, 'Envoi de scellés par CHRONOPOST', pourDestinataire(s.R.chrono || {}, s.dest.chrono),
      [`- Recevoir l'envoi n° ${e.no || '…'}${n.length ? ` contenant ${n.length > 1 ? 'les scellés' : 'le scellé'} n° ${enListe(n)}` : ''} ;`, `- Procéder à son acheminement à destination de : ${lab.nom ? uneLigne(lab.adresse) || lab.nom : '…'}.`], { art: '' });
  }
  return l;
}
export function manquesLabo(s) {
  const m = manquesCommuns(s), envois = s.envois.filter(e => e.on);
  if (!s.sc.length && !s.T.noSc) m.push('scellés');
  if (!s.lab && !s.T.noLab) m.push('laboratoire');
  if (s.type === 'piv') { if (!s.immat && !s.vin) m.push('immatriculation ou VIN du véhicule'); if (!s.constr && s.dest.constr === undefined) m.push('constructeur requis'); }
  if (s.type === 'destr' && !s.desc) m.push('description des scellés à détruire');
  for (const e of envois) {
    if (!e.no) m.push(`n° de l'envoi Chronopost${envois.length > 1 ? ' n° ' + (e.i + 1) : ''}`);
    if (s.sc.length && !e.sc.length) m.push(`scellés de l'envoi Chronopost n° ${e.i + 1}`);
  }
  const oublies = envois.length ? s.sc.filter(x => !envois.some(e => e.sc.includes(x))).map(x => x.n) : [];
  if (oublies.length) m.push(`scellé${oublies.length > 1 ? 's' : ''} ${oublies.join(', ')} dans aucun envoi Chronopost`);
  if (s.ou === 'autre' && !s.lieuTxt) m.push("lieu d'enlèvement des scellés");
  if (s.wMad && s.ou === 'autre' && !s.detReq && s.dest.mad === undefined) m.push('détenteur requis (mise à disposition)');
  if (s.wReq && ['toxdc', 'toxsc', 'ana'].includes(s.type) && !s.ident) m.push('personne concernée');
  if (s.wReq && s.type === 'discri' && !s.fta) m.push('n° de FTA de discrimination');
  return m;
}
export const textesCases = s => ({
  bris: estIrcgn(s) ? 'Mention de la prescription du magistrat (examens destructifs autorisés)' : 'Autorisation de briser et reconstituer le scellé',
  cons: s.type === 'bal' ? "Conservation de l'arme et des éléments étudiés pendant un an (R. 92 et R. 147 CPP) — décochée : leur destruction est demandée" : 'Conservation du ou des scellés pendant un an (R. 92 et R. 147 CPP)',
  req: s.T.noLab ? 'Réquisition au constructeur' : estIrcgn(s) ? "Réquisition à l'IRCGN" : 'Réquisition au laboratoire',
});

// ---------- Demande de devis ----------
const reference = s => `${s.code}/${s.pv || '…'}/${s.annee}`;
export function devisLabo(s) {
  const lab = s.lab || {}, ref = reference(s), R = s.R;
  return {
    to: lab.devis || lab.mail || '',
    sujet: `Demande de devis – ${s.T.court} – ${s.sc.length} scellé${s.pl ? 's' : ''} – ${R.serviceCourt} – procédure ${ref}`,
    corps: ['Madame, Monsieur,', '',
      `Dans le cadre d'une procédure judiciaire (${s.cadre.entete.toLowerCase()}, procédure n° ${ref}), nous envisageons de confier à votre laboratoire ${/^[aeéiou]/i.test(s.T.court) ? "l'" : 'la '}${s.T.court} ${s.pl ? `des ${s.sc.length} scellés suivants` : 'du scellé suivant'} :`,
      ...s.sc.map(x => `- scellé n° ${x.n}${x.c ? ' : ' + x.c : ''}`), '',
      `${s.pl ? 'Les scellés se trouvent' : 'Le scellé se trouve'} actuellement dans ${s.lieuTxt || '…'}${s.ach ? `, ${s.pl ? 'ils seraient à acheminer' : 'il serait à acheminer'} jusqu'à votre laboratoire par vos soins` : ''}.`, '',
      `Nous vous remercions de bien vouloir nous adresser un devis détaillé${s.ach ? ' (analyses et acheminement)' : ''}, en précisant le délai prévisible de rendu des résultats.`,
      'Vous trouverez ci-joint la liste des scellés.', '', 'Cordialement,', '', s.enq, s.qualite, R.redacteur, `Tél : ${R.coordTel}`, s.mail].join('\n'),
  };
}
export function odsScelles(s){
  const R = s.R, X = xe, ref = `${s.code}/${s.pv || '…'}/${s.annee}`;
  const c = (t, st) => `<table:table-cell office:value-type="string"${st ? ` table:style-name="${st}"` : ''}><text:p>${X(t)}</text:p></table:table-cell>`;
  const n = (v, st) => `<table:table-cell office:value-type="float" office:value="${v}" table:style-name="${st}"><text:p>${v}</text:p></table:table-cell>`;
  const row = cells => `<table:table-row>${cells.join('')}</table:table-row>`;
  const info = [['Procédure', ref + ' – ' + s.cadre.entete], ['Service', R.redacteur], ['Contact', `${s.enq} – ${s.mail} – ${R.coordTel}`], ['Analyse demandée', s.T.lib], ['Laboratoire', s.lab ? s.lab.nom : ''], ['Lieu des scellés', s.lieuTxt], ['Date', dateCourte(s.date)]];
  const rows = [row([c('Liste des scellés – demande de devis', 'T')]), row([c('')]),
    ...info.map(([k, v]) => row([c(k, 'K'), `<table:table-cell office:value-type="string" table:number-columns-spanned="3"><text:p>${X(v)}</text:p></table:table-cell><table:covered-table-cell/><table:covered-table-cell/>`])),
    row([c('')]), row(['N°', 'Numéro du scellé', 'Contenu / nature', 'Analyse demandée'].map(h => c(h, 'H'))),
    ...s.sc.map((x, i) => row([n(i + 1, 'B'), c(x.n, 'B'), c(x.c, 'B'), c(s.T.court, 'B')]))];
  const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.3">
<office:automatic-styles>
<style:style style:name="co1" style:family="table-column"><style:table-column-properties style:column-width="3.2cm"/></style:style>
<style:style style:name="co2" style:family="table-column"><style:table-column-properties style:column-width="4.5cm"/></style:style>
<style:style style:name="co3" style:family="table-column"><style:table-column-properties style:column-width="8.5cm"/></style:style>
<style:style style:name="co4" style:family="table-column"><style:table-column-properties style:column-width="6cm"/></style:style>
<style:style style:name="T" style:family="table-cell"><style:text-properties fo:font-size="13pt" fo:font-weight="bold" fo:color="#1e3a6e"/></style:style>
<style:style style:name="K" style:family="table-cell"><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="H" style:family="table-cell"><style:table-cell-properties fo:background-color="#dde6f3" fo:border="0.5pt solid #000000"/><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="B" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid #000000" fo:wrap-option="wrap" style:vertical-align="top"/></style:style>
</office:automatic-styles>
<office:body><office:spreadsheet><table:table table:name="Scelles"><table:table-column table:style-name="co1"/><table:table-column table:style-name="co2"/><table:table-column table:style-name="co3"/><table:table-column table:style-name="co4"/>
${rows.join('\n')}
</table:table></office:spreadsheet></office:body></office:document-content>`;
  const man = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
 <manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;
  return zip([['mimetype', 'application/vnd.oasis.opendocument.spreadsheet'], ['META-INF/manifest.xml', man], ['content.xml', content]], 'application/vnd.oasis.opendocument.spreadsheet');
}

// ---------- Attestation de mission du laboratoire ----------
export function attestationLabo(s) {
  if (!s.T.att) return null;
  const lab = s.lab || {}, ref = refProcedure(s);
  return { categorie: 'laboratoire', cle: [ref, 'labo', s.type, lab.nom || '', s.date].join('|'), ref, pre: { presta: lab.nom || '', adresse: uneLigne(lab.adresse), mail: /@/.test(lab.mail || '') ? splitMails(lab.mail)[0] : '', tel: (lab.tel || '').split(/\n/)[0], ...(lab.statut ? { statut: lab.statut } : {}),
    type: s.T.att, txt: `${s.T.court[0].toUpperCase() + s.T.court.slice(1)} – ${s.pl ? 'scellés' : 'scellé'} n° ${listeScelles(s)}`, date: s.date, from: 'Scellés & laboratoires', ref } };
}
