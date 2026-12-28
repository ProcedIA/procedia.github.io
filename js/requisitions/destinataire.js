// Personne ou organisme requis : le même choix partout, sur le poste et sur le téléphone.
//   1) le générique (ce que la réquisition écrit d'elle-même) ; 2) un nom de la liste ; 3) « Autre », saisi à la main.
// Module pur. Un choix tient dans les cases d'un formulaire, sous un nom k : c[k] vaut GENERIQUE (ou rien : saisie d'avant),
// AUTRE (alors k_txt, k_adr, k_mail, k_tel), le nom d'une fiche, ou "" quand ce nom a quitté la liste et qu'il faut rechoisir.
// R : { prestataires, metiers, dcMedecins, dcPF }. metiers : ids de categories-att.js, le premier servant à l'ajout ; aucun = tous.
import { metierPrestataire, tousMetiers } from "./categories-att.js";
import { net, lignes } from "./textes.js";
import { splitMails } from "./odt.js";

export const GENERIQUE = "G", AUTRE = "L";
// Listes propres aux réquisitions, d'avant celle des prestataires : elles restent lues, réunies avec elle.
const HABITUELS = { medecin: "dcMedecins", pf: "dcPF" };
const MAIN = "Remise en main propre";
// Générique des réquisitions qui n'en avaient pas dans les réglages. presta vide : l'attestation demandera le nom.
export const GENERIQUES = {
  medecin: { court: "Médecin", requerons: "Le médecin de permanence, ou toute personne qualifiée désignée par lui", envoi: MAIN, presta: "" },
  pf: { court: "Pompes funèbres", requerons: "Le responsable des pompes funèbres de permanence, ou toute personne désignée par lui", envoi: MAIN, presta: "" },
};

export const uneLigne = t => net(t).replace(/\s+/g, " ");
const minuscules = t => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const CIVILITES = new Set(["docteur", "dr", "monsieur", "m", "mr", "madame", "mme", "mlle", "le", "la"]);
// « Dr Jeanne NOM », « Docteur NOM Jeanne » et « NOM Jeanne » : la même personne.
const memeNom = t => { const mots = minuscules(t).split(/[^a-z0-9]+/).filter(Boolean), l = mots.filter(m => !CIVILITES.has(m)); return (l.length ? l : mots).sort().join(" "); };
const avantVirgule = t => String(t ?? "").split(",")[0];
const avecAdresse = (nom, adresse) => (adresse && !minuscules(nom).includes(minuscules(adresse)) ? `${nom}, ${adresse}` : nom);

const fichePrestataire = p => {
  const nom = uneLigne(p.lib), adresse = lignes(p.adresse).join(", "), mail = net(p.mail);
  return { nom, court: nom, requerons: avecAdresse(nom, adresse), envoi: mail, presta: nom, adresse, mail, tel: net(p.tel), statut: p.statut || "", liste: "prestataires", avant: p.lib };
};
// Fiche d'une liste habituelle, complétée par le prestataire du même nom quand il n'y en a qu'un.
function ficheHabituelle(d, liste, p) {
  const nom = uneLigne(d.court) || uneLigne(d.requerons), q = p && fichePrestataire(p);
  return { nom, court: nom, requerons: net(d.requerons) || nom, envoi: net(d.envoi) || q?.envoi || "", ...(q ? { presta: q.presta, adresse: q.adresse, mail: q.mail, tel: q.tel, statut: q.statut } : {}), liste, avant: d.court };
}
// { siens, autres } : les fiches des métiers demandés, puis le reste des prestataires (un métier mal rangé ne cache personne).
export function fichesRequises(R = {}, metiers = []) {
  const tous = tousMetiers(R.metiers), vus = new Set(), libres = [];
  for (const p of R.prestataires || []) { const k = uneLigne(p?.lib).toLowerCase(); if (k && !vus.has(k)) { vus.add(k); libres.push(p); } }
  const siens = [], noms = new Set();
  const garder = (l, f) => { if (!noms.has(f.nom)) { noms.add(f.nom); l.push(f); } };
  for (const m of metiers) for (const d of (HABITUELS[m] && R[HABITUELS[m]]) || []) {
    const cles = [d.court, avantVirgule(d.court), avantVirgule(d.requerons)].map(memeNom).filter(Boolean); if (!cles.length) continue;
    const exacts = libres.filter(p => cles.includes(memeNom(p.lib))), proches = exacts.length ? exacts : libres.filter(p => cles.includes(memeNom(avantVirgule(p.lib))));
    const p = proches.length === 1 ? proches[0] : null;   // deux praticiens d'une même structure : rien n'est réuni d'office
    if (p) libres.splice(libres.indexOf(p), 1);
    garder(siens, ficheHabituelle(d, HABITUELS[m], p));
  }
  const autres = [];
  for (const p of libres) garder(!metiers.length || metiers.includes(metierPrestataire(p, tous)) ? siens : autres, fichePrestataire(p));
  const trier = l => l.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return { siens: trier(siens), autres: trier(autres) };
}
const trouver = (R, metiers, nom) => { const { siens, autres } = fichesRequises(R, metiers); return [...siens, ...autres].find(f => f.nom === nom) || null; };

// Choix de départ : la seule fiche de la liste habituelle, comme avant ; sinon le générique.
export function choixDepart(R, metiers) {
  const l = metiers.flatMap(m => (HABITUELS[m] && R?.[HABITUELS[m]]) || []).filter(d => uneLigne(d.court || d.requerons));
  return l.length === 1 ? uneLigne(l[0].court || l[0].requerons) : GENERIQUE;
}
// Un nom qui a quitté la liste est à choisir de nouveau : il n'est jamais remplacé en silence. Rend la valeur retenue.
export function reglerChoix(R, metiers, c, k) {
  if (c[k] === undefined) c[k] = GENERIQUE;
  if (c[k] && c[k] !== GENERIQUE && c[k] !== AUTRE && !trouver(R, metiers, c[k])) c[k] = "";
  return c[k];
}
// Ce que montre la liste : [{ titre, options: [[valeur, texte]] }] ; titre vide = hors groupe.
export function groupesRequis(R, metiers, generique, choix) {
  const { siens, autres } = fichesRequises(R, metiers), tous = tousMetiers(R?.metiers), noms = l => l.map(f => [f.nom, f.nom]);
  const g = uneLigne(generique), titre = metiers.map(id => tous.find(m => m.id === id)?.titre).filter(Boolean).join(", ");
  return [{ titre: "", options: [...(choix === "" ? [["", "À choisir de nouveau"]] : []), [GENERIQUE, g ? `Générique : ${g.length > 90 ? g.slice(0, 89).trimEnd() + "…" : g}` : "Générique"]] },
    { titre: titre || "Prestataires", options: noms(siens) }, { titre: "Autres prestataires", options: noms(autres) }, { titre: "", options: [[AUTRE, "Autre, à saisir"]] }].filter(x => x.options.length);
}
// Fiche saisie à la main, ou null tant que rien n'est écrit.
export function ficheAutre(c, k) {
  const nom = uneLigne(c[k + "_txt"]), adresse = uneLigne(c[k + "_adr"]), mail = net(c[k + "_mail"]);
  return nom ? { nom, court: nom, requerons: avecAdresse(nom, adresse), envoi: mail, presta: nom, adresse, mail: mail.includes("@") ? mail : "", tel: net(c[k + "_tel"]), statut: "", libre: true } : null;
}
// Destinataire choisi : undefined = le générique ; null = à compléter ou à choisir de nouveau ; sinon sa fiche.
export const destinataireChoisi = (R, metiers, c, k) => (c[k] === undefined || c[k] === GENERIQUE ? undefined : c[k] === AUTRE ? ficheAutre(c, k) : c[k] ? trouver(R, metiers, c[k]) : null);
// Réquisition ou organisme (requerons, envoi) écrit pour ce destinataire. Un choix incomplet laisse le destinataire vide.
export const pourDestinataire = (piece, f) => (f === undefined ? piece : { ...piece, requerons: f?.requerons || "", envoi: f?.envoi || "" });

// « Autre » → ajout à la liste des prestataires, au format de terrain/ajouts.js ; null s'il n'y a rien à garder.
export function ajoutRequis(metiers, c, k) {
  const f = c[k] === AUTRE ? ficheAutre(c, k) : null;
  return f && { liste: "prestataires", valeur: { lib: f.nom, adresse: f.adresse, mail: f.mail, tel: f.tel, statut: "", type: "autre", metier: metiers[0] || "autre" } };
}
// Attestation de mission : coordonnées de la personne choisie.
export function coordonnees(f) {
  const l = [f.mail, f.envoi].find(x => /@/.test(x || ""));
  return { adresse: f.adresse || "", mail: l ? splitMails(l)[0] : "", tel: f.tel || "", ...(f.statut ? { statut: f.statut } : {}) };
}
// Prestataire désigné par le « REQUÉRONS » d'une réquisition déjà faite, avec son métier ; null s'il n'est pas dans la liste.
export function prestataireRequis(R, requerons) {
  const r = net(requerons), p = r && (R?.prestataires || []).find(x => uneLigne(x?.lib) && fichePrestataire(x).requerons === r);
  return p ? { ...fichePrestataire(p), metier: metierPrestataire(p, tousMetiers(R.metiers)) } : null;
}

// Opérateur de téléphonie saisi à la main (cases tOp_txt, tOp_adr, tOp_mail) : les opérateurs se cochent, « Autre » s'y ajoute.
export function operateurAutre(c) { const f = ficheAutre(c, "tOp"); return f && { id: "autre", court: f.nom, requerons: f.requerons, envoi: f.envoi }; }
export function ajoutOperateur(c) {
  const o = operateurAutre(c), id = o && minuscules(o.court).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
  return id ? { liste: "ops", valeur: { ...o, id: "op-" + id } } : null;
}
