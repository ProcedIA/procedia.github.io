// Dossiers signés et leurs envois : au poste, à un collègue, à la personne concernée.
import { el, ajouter, bouton, champ, etat, demander, dateFr } from "./ui.js";
import { lien, pack, accepte, destination } from "./liaison.js";
import { choixDestination } from "./ordinateurs.js";
import * as carnet from "./carnet.js";
import { partager } from "./fichiers.js";
import * as dossiers from "./dossiers.js";
import { garder, reprendre } from "./brouillon.js";
import { afficherPdf } from "./pdf-vue.js";
import { glissable } from "./glisser.js";
import { saisieDepuis, saisieDeMission } from "./attestation.js";
import { depuisB64 } from "/js/coffre.js";
import { chiffrerPourPoste, chiffrerPourCollegue, genererCodeCollegue } from "/js/terrain/liaison.js";
import { saisieDepuisRequisition } from "./requisitions.js";
import { parInternet } from "./internet.js";
import { MAIN_PROPRE } from "./procedure.js";
import { splitMails } from "/js/requisitions/odt.js";
import { nomsDocuments, odtDuDocument } from "/js/requisitions/depuis-dossier.js";
import { controlerDossier, corrigerDossier, destinataireAutorise, documentsDe, titreDossier, procedureDe, compteDe, FAMILLES_REQ } from "/js/terrain/dossier.js";
import { envoiNotes } from "/js/terrain/notes.js";
import { pvOdt, nomPv } from "/js/pv-interpellation/odt.js";
import { titreMetierDossier } from "/js/requisitions/categories-att.js";

// Nom neutre : ni la personne ni la procédure ne se lisent dans la boîte aux lettres.
const nomJson = d => `Procedia_${d.signe.slice(0, 10)}_${d.id.slice(0, 8)}.json`;
const json = (d, texte) => new File([texte], nomJson(d), { type: "application/json" });
// controlerDossier : même contrôle que le poste, et rien d'autre que le dossier ne part.
// ajouts : changements faits dans les listes du téléphone ; le poste seul les reçoit, jamais un collègue.
// vers : ordinateur relié qui l'ouvrira ; sans précision, le principal.
export const fichierPoste = async (d, ajouts = [], vers = null) => json(d, await chiffrerPourPoste(vers || (await lien()), { ...controlerDossier(d), ...(ajouts.length ? { ajouts: carnet.pourEnvoi(ajouts) } : {}) }));
const ajoutsEnAttente = async () => ((await accepte("ajouts")) ? carnet.aEnvoyer() : []);
// Les deux versions sont prêtes d'avance : un téléphone refuse un partage lancé trop longtemps après l'appui.
// Les changements de listes ne vont qu'à l'ordinateur qui fournit les réglages : ailleurs, ils se perdraient.
export async function preparerPoste(d, vers = null) {
  const l = vers || (await destination()), ajouts = l.id === (await lien()).id ? await ajoutsEnAttente() : [];
  return { vers: l, ajouts, seul: await fichierPoste(d, [], l), avec: ajouts.length ? await fichierPoste(d, ajouts, l) : null };
}
export async function fichierAjouts(ajouts) {
  const d = { id: crypto.randomUUID(), signe: new Date().toISOString() };
  return json(d, await chiffrerPourPoste(await lien(), { v: 1, id: d.id, nature: "ajouts", cree: d.signe, ajouts: carnet.pourEnvoi(ajouts) }));
}
export async function fichierNotes(notes, vers = null) {
  const o = envoiNotes(notes);
  return json({ id: o.id, signe: o.cree }, await chiffrerPourPoste(vers || (await lien()), o));
}
// Depuis l'écran des listes : les ajouts seuls. Rend vrai si l'utilisateur confirme leur départ.
export async function partagerAjouts(zone, dire) {
  const ajouts = await ajoutsEnAttente(); if (!ajouts.length) return false;
  let f; try { f = await fichierAjouts(ajouts); } catch (x) { console.error(x); dire("Le fichier n'a pas pu être préparé.", true); return false; }
  const net = await parInternet(zone, f, null, dire);
  if (net === "annule") return false;
  if (net === "envoye") { await carnet.noterEnvoi(ajouts.map(a => a.id)); return true; }
  const r = await partager(f); dire(RETOURS[r]);
  if (r === "annule" || !(await demander(zone, "Le fichier est-il bien parti ?", "Oui, il est parti"))) return false;
  await carnet.noterEnvoi(ajouts.map(a => a.id)); return true;
}
export async function fichierCollegue(d) { const code = genererCodeCollegue(); return { code, fichier: json(d, await chiffrerPourCollegue(controlerDossier(d), code)) }; }
export const fichierPdf = (d, n = 0) => { const p = documentsDe(d)[n]; return new File([depuisB64(p.base64)], p.nom, { type: "application/pdf" }); };
// Version modifiable d'une réquisition : recomposée sans signature ni Marianne.
export const fichierOdt = async (d, n) => d.nature === "interpellation" ? new File([pvOdt((await pack()).pvInterpellation, d.pre)], nomPv(d.pre), { type: "application/vnd.oasis.opendocument.text" }) : new File([await odtDuDocument(d.pre, d.documents[n], d.famille)], nomsDocuments(d.pre, d.documents, "odt")[n], { type: "application/vnd.oasis.opendocument.text" });
// Un procès-verbal de saisie, ou la demande du code d'un téléphone (il peut y être écrit), n'est destiné à personne d'autre que le service.
const interne = (d, n) => d.documents?.[n]?.org.genre === "saisie" || !!d.documents?.[n]?.org.code;
// Un organisme peut avoir plusieurs adresses ; une personne n'en a qu'une.
function destinataires(d, saisie, n) {
  const l = (d.nature === "requisition" ? splitMails(saisie) : [saisie]).map(a => destinataireAutorise(a, interne(d, n) ? "proces-verbal" : d.nature));
  return { ok: l.length > 0 && l.every(x => x.ok), interne: l.every(x => x.interne), texte: l.map(x => x.adresse).join(", "), n: l.length };
}
export async function envoyerALaPersonne(d, saisie, envoyer = partager, n = 0) {
  if (!destinataires(d, saisie, n).ok) throw new Error("adresse");
  return envoyer(fichierPdf(d, n));
}

const titre = titreDossier;
const sorte = d => (d.nature === "interpellation" ? "PV d'interpellation" : d.nature === "requisition" ? `${compteDe(d)} – ${FAMILLES_REQ[d.famille]}` : "Attestation – " + titreMetierDossier(d));
const fini = d => (d.nature === "interpellation" ? "terminé" : "signé");
export const RETOURS = { partage: "", annule: "Envoi annulé. Le dossier reste à envoyer.", enregistre: "Ce téléphone ne partage pas ce fichier directement : il est enregistré dans les téléchargements. Joignez-le à un message.", refuse: "Ce téléphone ne partage pas les .odt. Importez le dossier sur votre poste : il refait la version modifiable." };
const POIDS_COURRIEL = 5 * 1048576;

const envoyeA = (d, nom) => ({ envoye: new Date().toISOString(), partage: null, partageVers: null, vers: [...new Set([...(d.vers || []), ...(nom ? [nom] : [])])] });
// Envoi au poste, depuis la page du dossier ou la liste. prete : fichier déjà en préparation, car un téléphone
// refuse un partage lancé trop longtemps après l'appui. Rend vrai si l'utilisateur confirme que le fichier est parti.
async function envoyerAuPoste(zone, d, prete, dire) {
  const noter = o => { Object.assign(d, o); return dossiers.ranger(d); };
  let p; try { p = await prete; } catch (x) { console.error(x); dire("Le fichier n'a pas pu être préparé.", true); return false; }
  const n = p.ajouts.length, joindre = p.avec && (await demander(zone, `${n} changement${n > 1 ? "s" : ""} dans vos listes. ${n > 1 ? "Les" : "Le"} joindre à cet envoi ? Vous choisirez sur le poste ce qu'il garde.`, "Envoyer avec", { non: "Envoyer sans" }));
  if (joindre === null && p.avec) return false;
  const f = joindre ? p.avec : p.seul;
  const net = await parInternet(zone, f, p.vers, dire);
  if (net === "annule") return false;
  if (net === "envoye") { await noter(envoyeA(d, p.vers.nom || null)); if (joindre) await carnet.noterEnvoi(p.ajouts.map(a => a.id)); return true; }
  // Noté sans attendre (le partage doit suivre l'appui) : si l'application se verrouille, la question revient.
  const note = noter({ partage: new Date().toISOString(), partageVers: p.vers.nom || null }).catch(x => console.error(x));
  const r = await partager(f); dire(RETOURS[r]); await note;
  const oui = r !== "annule" && (await demander(zone, "Le fichier est-il bien parti ?", "Oui, il est parti"));
  await noter(oui ? envoyeA(d, p.vers.nom || null) : { partage: null, partageVers: null });
  if (oui && joindre) await carnet.noterEnvoi(p.ajouts.map(a => a.id));
  return !!oui;
}
// « au poste », ou le nom des ordinateurs quand le dossier a pu partir vers plusieurs.
const ditEnvoye = d => (d.vers?.length ? `Envoyé à ${d.vers.map(n => `« ${n} »`).join(" et ")} le ${dateFr(d.envoye)}` : `Envoyé au poste le ${dateFr(d.envoye)}`);
const questionArchive = async (zone, d) => !!d.envoye || demander(zone, "Ce dossier n'a pas été envoyé au poste. L'archiver quand même ?", "Archiver");
const questionEffacer = (zone, d) => demander(zone, d.envoye ? "Effacer ce dossier du téléphone ?" : "Ce dossier n'a pas été envoyé au poste. L'effacer quand même ?", "Effacer", { danger: true });

const tuileDossier = (d, aller) => {
  const b = el("button", { type: "button", classe: "tuile", "data-dossier": d.id }, [el("b", { texte: titre(d) }), el("small", { texte: `${sorte(d)} · ${procedureDe(d)} · ${fini(d)} le ${dateFr(d.signe)}` }), el("small", { texte: d.envoye ? ditEnvoye(d) : "À envoyer au poste" })]);
  b.addEventListener("click", () => aller("dossier", d.id)); return b;
};
const parDate = (a, b) => !!a.envoye - !!b.envoye || b.signe.localeCompare(a.signe);

export async function ecranDossiers(zone, { aller }) {
  const tous = await dossiers.lister(), l = tous.filter(d => !d.archive).sort(parDate), archives = tous.length - l.length, e = etat(), choix = await choixDestination(() => aller("dossiers"));
  const ligne = d => {
    let prete = null;
    const preparer = () => { if (!prete) { prete = preparerPoste(d, choix.vers); prete.catch(() => {}); } return prete; };
    return glissable(tuileDossier(d, aller), {
      surOuverture: c => { if (c > 0) preparer(); },
      droite: [{ nom: "envoyer-" + d.id, texte: "Envoyer", fn: async () => { if (await envoyerAuPoste(zone, d, preparer(), (t, rouge) => e.dire(t, rouge))) await aller("dossiers"); } }],
      gauche: [{ nom: "archiver-" + d.id, texte: "Archiver", classe: "sec", fn: async () => { if (await questionArchive(zone, d)) { await dossiers.archiver(d.id); await aller("dossiers"); } } },
        { nom: "supprimer-" + d.id, texte: "Supprimer", classe: "danger", fn: async () => { if (await questionEffacer(zone, d)) { await dossiers.retirer(d.id); await aller("dossiers"); } } }],
    });
  };
  ajouter(zone, el("h1", { texte: "Dossiers à envoyer" }), ...(l.length ? choix.vue : []), e,
    l.length ? el("p", { classe: "aide", texte: "Glissez un dossier vers la droite pour l'envoyer, vers la gauche pour l'archiver ou le supprimer." }) : null,
    l.length ? el("div", { classe: "tuiles" }, l.map(ligne)) : el("p", { texte: archives ? "Aucun dossier en attente." : "Aucun dossier sur ce téléphone." }),
    archives ? bouton("archives", `Archives (${archives})`, () => aller("archives"), "sec") : null);
}

export async function ecranArchives(zone, { aller }) {
  const l = (await dossiers.lister()).filter(d => d.archive).sort(parDate);
  const ligne = d => glissable(tuileDossier(d, aller), {
    droite: [{ nom: "reprendre-" + d.id, texte: "Remettre en attente", fn: async () => { await dossiers.archiver(d.id, false); await aller("archives"); } }],
    gauche: [{ nom: "supprimer-" + d.id, texte: "Supprimer", classe: "danger", fn: async () => { if (await questionEffacer(zone, d)) { await dossiers.retirer(d.id); await aller("archives"); } } }],
  });
  zone.append(el("h1", { texte: "Archives" }), l.length ? el("div", { classe: "tuiles" }, l.map(ligne)) : el("p", { texte: "Aucun dossier archivé." }));
}

export async function ecranDossier(zone, { aller }, id) {
  const d = await dossiers.trouver(id);
  if (!d) return aller("dossiers");
  const e = etat(), requisition = d.nature === "requisition", pv = d.nature === "interpellation", zCollegue = el("div"), consigne = "Choisissez votre messagerie, puis envoyez.";
  const dit = r => e.dire(RETOURS[r]);
  // Prêt d'avance : un téléphone refuse un partage lancé trop longtemps après l'appui.
  let prete, choix;
  const poids = el("p", { classe: "aide", "data-poids": "" }), zVers = el("div"), versPoste = bouton("poste", "", async () => { if (await envoyerAuPoste(zone, d, prete, (t, rouge) => e.dire(t, rouge))) await parti(); });
  async function viser() {
    choix = await choixDestination(viser); zVers.replaceChildren(...choix.vue);
    versPoste.textContent = `Envoyer à ${choix.nom}`;
    const p = preparerPoste(d, choix.vers); prete = p;
    p.then(r => { if (p === prete) peser(r); }, () => {});
  }
  function peser({ seul: f }) {
    const trop = f.size > POIDS_COURRIEL;
    poids.className = trop ? "alerte" : "aide";
    poids.textContent = `Poids : ${(f.size / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} Mo.` + (trop ? ` Une messagerie peut le refuser. ${requisition && d.documents.length > 1 ? "Faites plutôt deux dossiers (« Corriger sur une copie »), ou vérifiez" : "Vérifiez"} l'arrivée sur le poste avant d'effacer.` : "");
  }
  await viser();
  const noter = o => { Object.assign(d, o); return dossiers.ranger(d); };
  const parti = async () => {
    if (!d.envoye) await noter(envoyeA(d, d.partageVers));
    if (await demander(zone, `Effacer ce dossier du téléphone ? Faites-le plutôt une fois l'import vérifié sur le poste.${choix.plusieurs ? " Tant qu'il est ici, il peut encore partir vers un autre ordinateur." : ""}`, "Effacer", { danger: true })) { await dossiers.retirer(d.id); return aller("dossiers"); }
    await aller("dossier", d.id);
  };
  const voir = (nom, n) => { const vue = el("div"); return [bouton(nom, "Voir le document", async () => { if (vue.childElementCount) vue.replaceChildren(); else await afficherPdf(vue, depuisB64(documentsDe(d)[n].base64)).catch(() => e.dire("Le document n'a pas pu être affiché.", true)); }, "sec"), vue]; };
  // Un document en clair à celui qui a le droit de le recevoir. suffixe : « -2 » pour la troisième réquisition du dossier.
  const envoi = (n, suffixe, titreChamp, adresse, dire, marquer) => [...champ("d-adresse" + suffixe, titreChamp, { type: requisition ? "text" : "email", inputMode: "email", autocapitalize: "off", value: adresse }),
    el("div", { classe: "actions" }, bouton("personne" + suffixe, "Envoyer le PDF", async () => {
      const a = zone.querySelector("#d-adresse" + suffixe).value.trim(), dest = destinataires(d, a, n);
      if (!dest.ok) return dire(interne(d, n) ? "Seule une adresse @gendarmerie.interieur.gouv.fr est admise." : requisition ? "Indiquez une adresse valable (plusieurs : séparées par une virgule)." : "Cette adresse n'est pas valable : une seule adresse, sans espace.", true);
      if (!dest.interne && !(await demander(zone, dest.n > 1 ? `${dest.texte} : au moins une adresse est extérieure au service. Envoyer le PDF en clair ?` : `${dest.texte} est une adresse extérieure au service. Envoyer le PDF en clair ?`, "Envoyer"))) return;
      // L'adresse est copiée : la feuille de partage ne permet pas de la remplir.
      navigator.clipboard?.writeText(dest.texte).catch(() => {});
      // Noté sans attendre : la messagerie peut garder la main assez longtemps pour que l'application se verrouille.
      const note = Promise.resolve(marquer?.(true)).catch(x => console.error(x));
      try { const r = await envoyerALaPersonne(d, a, partager, n); await note; if (r === "partage") dire("Adresse copiée : collez-la dans le message."); else dire(RETOURS[r]); if (r === "annule") await marquer?.(false); } catch (x) { console.error(x); dire("Le document n'a pas pu être partagé.", true); }
    }, "sec"))];
  function parOrganisme(x, n) {
    let precedent = null;
    const dit = etat(), note = el("small", { texte: x.partage ? `Partage ouvert le ${dateFr(x.partage, true)}` : "" }), pvSaisie = interne(d, n), envoye = x.org.envoi || "", mails = pvSaisie ? d.pre.mail : /@/.test(envoye) ? splitMails(envoye).join(", ") : "";
    return el("details", { open: d.documents.length === 1 }, [el("summary", {}, [el("b", { texte: x.org.court || x.org.titre }), note]), ...voir("voir-" + n, n), pvSaisie ? el("p", { classe: "aide", texte: "Pièce de procédure : vers une adresse du service seulement." }) : mails ? null : el("p", { classe: "aide", texte: envoye || MAIN_PROPRE }),
      ...envoi(n, "-" + n, pvSaisie ? "Adresse du service" : d.famille === "environnement" ? "Adresse de l'organisme" : "Adresse du destinataire", mails, (t, rouge) => dit.dire(t, rouge), oui => { const avant = precedent; if (oui) precedent = x.partage || null; x.partage = oui ? new Date().toISOString() : avant; note.textContent = x.partage ? `Partage ouvert le ${dateFr(x.partage, true)}` : ""; return dossiers.ranger(d); }), dit]);
  }
  function versionModifiable() {
    const dit = etat();
    return [el("h2", { texte: "Version modifiable (.odt)" }), el("p", { classe: "aide", texte: pv ? "Le PV en clair, vers une adresse du service seulement. Non signé." : "Sans signature ni Marianne, vers une adresse du service seulement. Votre poste la refait aussi à l'import." }), ...(pv ? [] : champ("d-odt", "Document", { options: d.documents.map((x, n) => [String(n), x.org.court || x.org.titre]) })), ...champ("d-odt-adresse", "Adresse du service", { type: "email", autocapitalize: "off", value: pv ? "" : d.pre.mail }),
      el("div", { classe: "actions" }, bouton("odt", "Envoyer le .odt", async () => {
        const dest = destinataireAutorise(zone.querySelector("#d-odt-adresse").value, "odt");
        if (!dest.ok) return dit.dire("Seule une adresse @gendarmerie.interieur.gouv.fr est admise.", true);
        let f; try { f = await fichierOdt(d, pv ? 0 : +zone.querySelector("#d-odt").value); } catch (x) { console.error(x); return dit.dire("Le document n'a pas pu être fabriqué.", true); }
        navigator.clipboard?.writeText(dest.adresse).catch(() => {});
        const r = await partager(f, { telecharger: null }); dit.dire(r === "partage" ? "Adresse copiée : collez-la dans le message." : RETOURS[r]);
      }, "sec")), dit];
  }
  // Attestation de la mission demandée : reprise de la réquisition, tant que le dossier est sur ce téléphone.
  function attestation() {
    const l = d.documents.map((x, n) => [x, n]).filter(([x]) => (!x.org.genre || x.org.genre === "requisition") && !x.org.code && x.reception?.reponse !== "refus").sort(([a], [b]) => !!b.att - !!a.att);
    if (!l.length) return [];
    return [el("h2", { texte: "Attestation de mission" }), el("p", { classe: "aide", texte: "Une fois la mission faite : la personne requise, la procédure et l'enquêteur sont repris de la réquisition." }),
      ...(l.length > 1 ? champ("d-mission", "Pour quelle réquisition ?", { options: l.map(([x, n]) => [String(n), x.org.court || x.org.titre]) }) : []),
      el("div", { classe: "actions" }, bouton("attestation", "Établir l'attestation de mission", async () => {
        if ((await reprendre()) && !(await demander(zone, "Une autre attestation est en cours de saisie. La remplacer ?", "Remplacer"))) return;
        garder(saisieDeMission(await pack(), d, d.documents[+(zone.querySelector("#d-mission")?.value ?? l[0][1])]));
        await aller("attestation");
      }, "sec"))];
  }
  zone.append(el("h1", { texte: titre(d) }),
    el("dl", {}, [["Document", sorte(d)], ["Procédure", procedureDe(d)], [pv ? "Terminé le" : "Signé le", dateFr(d.signe, true)], ["État", d.envoye ? ditEnvoye(d) : "À envoyer au poste"]].flatMap(([t, v]) => [el("dt", { texte: t }), el("dd", { texte: v })])),
    ...(requisition || pv ? [] : voir("relire", 0)), e,
    ...(d.partage && !d.envoye ? [el("div", { classe: "alerte" }, [el("p", { texte: `Partage lancé le ${dateFr(d.partage, true)}. Le fichier est-il bien parti vers ${choix.plusieurs && d.partageVers ? `« ${d.partageVers} »` : "votre poste"} ?` }), bouton("deja-parti", "Oui, il est parti", parti), bouton("pas-parti", "Non", async () => { await noter({ partage: null }); await aller("dossier", d.id); }, "sec")])] : []),
    ...(requisition ? attestation() : []),
    el("h2", { texte: choix.plusieurs ? "À l'un de mes ordinateurs" : "À mon poste" }), el("p", { classe: "aide", texte: (choix.plusieurs ? "Fichier chiffré que seul l'ordinateur choisi ouvre. " : "Fichier chiffré que seul votre poste ouvre. ") + consigne }), zVers, poids, el("div", { classe: "actions" }, [versPoste, d.envoye ? null : bouton("marquer", "Marquer comme envoyé", parti, "sec")].filter(Boolean)),
    ...(pv ? [] : requisition ? [el("h2", { texte: d.famille !== "environnement" ? (d.documents.length > 1 ? "Aux destinataires" : "Au destinataire") : d.documents.length > 1 ? "Aux organismes requis" : "À l'organisme requis" }), el("p", { classe: "aide", texte: "Un envoi par document : le PDF signé, en clair. Vérifiez bien l'adresse." }), ...d.documents.map(parOrganisme)]
      : [el("h2", { texte: "À la personne concernée" }), el("p", { classe: "aide", texte: "Le PDF signé, en clair. Vérifiez bien l'adresse." }), ...envoi(0, "", "Son adresse", d.pre.mail || "", (t, rouge) => e.dire(t, rouge))]),
    el("h2", { texte: "À un collègue" }), el("p", { classe: "aide", texte: "Fichier chiffré à importer sur son poste, avec un code propre à ce fichier." }), zCollegue, el("div", { classe: "actions" }, bouton("collegue", "Préparer pour un collègue", async () => {
      zCollegue.replaceChildren(el("p", { texte: "Chiffrement…" }));
      const { code, fichier } = await fichierCollegue(d);
      zCollegue.replaceChildren(el("p", { classe: "code-affiche", "data-code-collegue": "", texte: code }), el("p", { classe: "alerte", texte: "Notez ce code et donnez-le autrement que par ce courriel. Il n'est pas gardé." }), bouton("partager-collegue", "Partager le fichier", async () => dit(await partager(fichier))));
    }, "sec")),
    ...(requisition || pv ? versionModifiable() : []),
    el("h2", { texte: "Autres actions" }), el("div", { classe: "actions" }, [bouton("archiver", d.archive ? "Remettre en attente" : "Archiver", async () => {
      if (d.archive || (await questionArchive(zone, d))) { await dossiers.archiver(d.id, !d.archive); await aller("dossiers"); }
    }, "sec"), bouton("corriger", "Corriger sur une copie", async () => {
      if ((await reprendre(pv ? "pv" : d.nature)) && !(await demander(zone, "Une autre saisie est en cours. La remplacer par cette copie ?", "Remplacer"))) return;
      if (pv) garder({ etape: 6, saisie: { ...d.pre } }, "pv"); else if (requisition) garder(saisieDepuisRequisition(d, await pack()), "requisition"); else garder(saisieDepuis({ ...corrigerDossier(d) }));
      await aller(pv ? "pv" : requisition ? "req-saisie" : "attestation");
    }, "sec"), bouton("retirer", "Effacer du téléphone", async () => { if (await questionEffacer(zone, d)) { await dossiers.retirer(d.id); await aller(d.archive ? "archives" : "dossiers"); } }, "danger")]));
}
