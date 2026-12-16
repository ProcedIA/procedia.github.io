// Dossiers signés et leurs envois : au poste, à un collègue, à la personne concernée.
import { el, bouton, champ, etat, demander, dateFr } from "./ui.js";
import { lien, pack } from "./liaison.js";
import { partager } from "./fichiers.js";
import * as dossiers from "./dossiers.js";
import { garder, reprendre } from "./brouillon.js";
import { afficherPdf } from "./pdf-vue.js";
import { saisieDepuis } from "./attestation.js";
import { depuisB64 } from "/js/coffre.js";
import { chiffrerPourPoste, chiffrerPourCollegue, genererCodeCollegue } from "/js/terrain/liaison.js";
import { saisieDepuisRequisition, MAIN_PROPRE } from "./requisitions.js";
import { splitMails } from "/js/requisitions/odt.js";
import { nomsDocuments, odtDuDocument } from "/js/requisitions/depuis-dossier.js";
import { controlerDossier, corrigerDossier, destinataireAutorise, documentsDe, titreDossier, procedureDe, FAMILLES_REQ } from "/js/terrain/dossier.js";
import { pvOdt, nomPv } from "/js/pv-interpellation/odt.js";
import { CATEGORIES_ATT } from "/js/requisitions/categories-att.js";

// Nom neutre : ni la personne ni la procédure ne se lisent dans la boîte aux lettres.
const nomJson = d => `Procedia_${d.signe.slice(0, 10)}_${d.id.slice(0, 8)}.json`;
const json = (d, texte) => new File([texte], nomJson(d), { type: "application/json" });
// controlerDossier : même contrôle que le poste, et rien d'autre que le dossier ne part.
export const fichierPoste = async d => json(d, await chiffrerPourPoste(await lien(), controlerDossier(d)));
export async function fichierCollegue(d) { const code = genererCodeCollegue(); return { code, fichier: json(d, await chiffrerPourCollegue(controlerDossier(d), code)) }; }
export const fichierPdf = (d, n = 0) => { const p = documentsDe(d)[n]; return new File([depuisB64(p.base64)], p.nom, { type: "application/pdf" }); };
// Version modifiable d'une réquisition : recomposée sans signature ni Marianne.
export const fichierOdt = async (d, n) => d.nature === "interpellation" ? new File([pvOdt((await pack()).pvInterpellation, d.pre)], nomPv(d.pre), { type: "application/vnd.oasis.opendocument.text" }) : new File([await odtDuDocument(d.pre, d.documents[n], d.famille)], nomsDocuments(d.pre, d.documents, "odt")[n], { type: "application/vnd.oasis.opendocument.text" });
// Un organisme peut avoir plusieurs adresses ; une personne n'en a qu'une.
function destinataires(d, saisie) {
  const l = (d.nature === "requisition" ? splitMails(saisie) : [saisie]).map(a => destinataireAutorise(a, d.nature));
  return { ok: l.length > 0 && l.every(x => x.ok), interne: l.every(x => x.interne), texte: l.map(x => x.adresse).join(", "), n: l.length };
}
export async function envoyerALaPersonne(d, saisie, envoyer = partager, n = 0) {
  if (!destinataires(d, saisie).ok) throw new Error("adresse");
  return envoyer(fichierPdf(d, n));
}

const titre = titreDossier;
const sorte = d => (d.nature === "interpellation" ? "PV d'interpellation" : d.nature === "requisition" ? `${d.documents.length} réquisition${d.documents.length > 1 ? "s" : ""} – ${FAMILLES_REQ[d.famille]}` : "Attestation – " + (CATEGORIES_ATT.find(c => c.id === d.categorie)?.titre || ""));
const fini = d => (d.nature === "interpellation" ? "terminé" : "signé");
const RETOURS = { partage: "", annule: "Envoi annulé. Le dossier reste à envoyer.", enregistre: "Ce téléphone ne partage pas ce fichier directement : il est enregistré dans les téléchargements. Joignez-le à un message.", refuse: "Ce téléphone ne partage pas les .odt. Importez le dossier sur votre poste : il refait la version modifiable." };
const POIDS_COURRIEL = 5 * 1048576;

export async function ecranDossiers(zone, { aller }) {
  const l = (await dossiers.lister()).sort((a, b) => !!a.envoye - !!b.envoye || b.signe.localeCompare(a.signe));
  zone.append(el("h1", { texte: "Dossiers à envoyer" }), l.length ? el("div", { classe: "tuiles" }, l.map(d => {
    const b = el("button", { type: "button", classe: "tuile", "data-dossier": d.id }, [el("b", { texte: titre(d) }), el("small", { texte: `${sorte(d)} · ${procedureDe(d)} · ${fini(d)} le ${dateFr(d.signe)}` }), el("small", { texte: d.envoye ? `Envoyé au poste le ${dateFr(d.envoye)}` : "À envoyer au poste" })]);
    b.addEventListener("click", () => aller("dossier", d.id)); return b;
  })) : el("p", { texte: "Aucun dossier sur ce téléphone." }));
}

export async function ecranDossier(zone, { aller }, id) {
  const d = await dossiers.trouver(id);
  if (!d) return aller("dossiers");
  const e = etat(), requisition = d.nature === "requisition", pv = d.nature === "interpellation", zCollegue = el("div"), consigne = "Choisissez votre messagerie, puis envoyez.";
  const dit = r => e.dire(RETOURS[r]);
  // Prêt d'avance : un téléphone refuse un partage lancé trop longtemps après l'appui.
  const prete = fichierPoste(d); prete.catch(() => {});
  const poids = el("p", { classe: "aide", "data-poids": "" });
  prete.then(f => {
    const trop = f.size > POIDS_COURRIEL;
    poids.className = trop ? "alerte" : "aide";
    poids.textContent = `Poids : ${(f.size / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} Mo.` + (trop ? ` Une messagerie peut le refuser. ${requisition && d.documents.length > 1 ? "Faites plutôt deux dossiers (« Corriger sur une copie »), ou vérifiez" : "Vérifiez"} l'arrivée sur le poste avant d'effacer.` : "");
  }, () => {});
  const noter = o => { Object.assign(d, o); return dossiers.ranger(d); };
  const parti = async () => {
    await noter({ envoye: new Date().toISOString(), partage: null });
    if (await demander(zone, "Effacer ce dossier du téléphone ? Faites-le plutôt une fois l'import vérifié sur le poste.", "Effacer", { danger: true })) { await dossiers.retirer(d.id); return aller("dossiers"); }
    await aller("dossier", d.id);
  };
  const supprimer = async question => { if (await demander(zone, question, "Effacer", { danger: true })) { await dossiers.retirer(d.id); await aller("dossiers"); } };
  const voir = (nom, n) => { const vue = el("div"); return [bouton(nom, "Voir le document", async () => { if (vue.childElementCount) vue.replaceChildren(); else await afficherPdf(vue, depuisB64(documentsDe(d)[n].base64)).catch(() => e.dire("Le document n'a pas pu être affiché.", true)); }, "sec"), vue]; };
  // Un document en clair à celui qui a le droit de le recevoir. suffixe : « -2 » pour la troisième réquisition du dossier.
  const envoi = (n, suffixe, titreChamp, adresse, dire, marquer) => [...champ("d-adresse" + suffixe, titreChamp, { type: requisition ? "text" : "email", inputMode: "email", autocapitalize: "off", value: adresse }),
    el("div", { classe: "actions" }, bouton("personne" + suffixe, "Envoyer le PDF", async () => {
      const a = zone.querySelector("#d-adresse" + suffixe).value.trim(), dest = destinataires(d, a);
      if (!dest.ok) return dire(requisition ? "Indiquez une adresse valable (plusieurs : séparées par une virgule)." : "Cette adresse n'est pas valable : une seule adresse, sans espace.", true);
      if (!dest.interne && !(await demander(zone, dest.n > 1 ? `${dest.texte} : au moins une adresse est extérieure au service. Envoyer le PDF en clair ?` : `${dest.texte} est une adresse extérieure au service. Envoyer le PDF en clair ?`, "Envoyer"))) return;
      // L'adresse est copiée : la feuille de partage ne permet pas de la remplir.
      navigator.clipboard?.writeText(dest.texte).catch(() => {});
      // Noté sans attendre : la messagerie peut garder la main assez longtemps pour que l'application se verrouille.
      const note = Promise.resolve(marquer?.(true)).catch(x => console.error(x));
      try { const r = await envoyerALaPersonne(d, a, partager, n); await note; if (r === "partage") dire("Adresse copiée : collez-la dans le message."); else dire(RETOURS[r]); if (r === "annule") await marquer?.(false); } catch (x) { console.error(x); dire("Le document n'a pas pu être partagé.", true); }
    }, "sec"))];
  function parOrganisme(x, n) {
    let precedent = null;
    const dit = etat(), note = el("small", { texte: x.partage ? `Partage ouvert le ${dateFr(x.partage, true)}` : "" }), mails = /@/.test(x.org.envoi) ? splitMails(x.org.envoi).join(", ") : "";
    return el("details", { open: d.documents.length === 1 }, [el("summary", {}, [el("b", { texte: x.org.court || x.org.titre }), note]), ...voir("voir-" + n, n), mails ? null : el("p", { classe: "aide", texte: x.org.envoi || MAIN_PROPRE }),
      ...envoi(n, "-" + n, "Adresse de l'organisme", mails, (t, rouge) => dit.dire(t, rouge), oui => { const avant = precedent; if (oui) precedent = x.partage || null; x.partage = oui ? new Date().toISOString() : avant; note.textContent = x.partage ? `Partage ouvert le ${dateFr(x.partage, true)}` : ""; return dossiers.ranger(d); }), dit]);
  }
  function versionModifiable() {
    const dit = etat();
    return [el("h2", { texte: "Version modifiable (.odt)" }), el("p", { classe: "aide", texte: pv ? "Le PV en clair, vers une adresse du service seulement. Non signé." : "Sans signature ni Marianne, vers une adresse du service seulement. Votre poste la refait aussi à l'import." }), ...(pv ? [] : champ("d-odt", "Réquisition", { options: d.documents.map((x, n) => [String(n), x.org.court || x.org.titre]) })), ...champ("d-odt-adresse", "Adresse du service", { type: "email", autocapitalize: "off", value: pv ? "" : d.pre.mail }),
      el("div", { classe: "actions" }, bouton("odt", "Envoyer le .odt", async () => {
        const dest = destinataireAutorise(zone.querySelector("#d-odt-adresse").value, "odt");
        if (!dest.ok) return dit.dire("Seule une adresse @gendarmerie.interieur.gouv.fr est admise.", true);
        let f; try { f = await fichierOdt(d, pv ? 0 : +zone.querySelector("#d-odt").value); } catch (x) { console.error(x); return dit.dire("Le document n'a pas pu être fabriqué.", true); }
        navigator.clipboard?.writeText(dest.adresse).catch(() => {});
        const r = await partager(f, { telecharger: null }); dit.dire(r === "partage" ? "Adresse copiée : collez-la dans le message." : RETOURS[r]);
      }, "sec")), dit];
  }
  zone.append(el("h1", { texte: titre(d) }),
    el("dl", {}, [["Document", sorte(d)], ["Procédure", procedureDe(d)], [pv ? "Terminé le" : "Signé le", dateFr(d.signe, true)], ["État", d.envoye ? `Envoyé au poste le ${dateFr(d.envoye)}` : "À envoyer au poste"]].flatMap(([t, v]) => [el("dt", { texte: t }), el("dd", { texte: v })])),
    ...(requisition || pv ? [] : voir("relire", 0)), e,
    ...(d.partage && !d.envoye ? [el("div", { classe: "alerte" }, [el("p", { texte: `Partage lancé le ${dateFr(d.partage, true)}. Le fichier est-il bien parti vers votre poste ?` }), bouton("deja-parti", "Oui, il est parti", parti), bouton("pas-parti", "Non", async () => { await noter({ partage: null }); await aller("dossier", d.id); }, "sec")])] : []),
    el("h2", { texte: "À mon poste" }), el("p", { classe: "aide", texte: "Fichier chiffré que seul votre poste ouvre. " + consigne }), poids, el("div", { classe: "actions" }, [bouton("poste", "Envoyer à mon poste", async () => {
      let f; try { f = await prete; } catch (x) { console.error(x); return e.dire("Le fichier n'a pas pu être préparé.", true); }
      // Noté sans attendre (le partage doit suivre l'appui) : si l'application se verrouille, la question revient.
      const note = noter({ partage: new Date().toISOString() }).catch(x => console.error(x));
      const r = await partager(f); dit(r); await note;
      if (r !== "annule" && (await demander(zone, "Le fichier est-il bien parti ?", "Oui, il est parti"))) return parti();
      await noter({ partage: null });
    }), d.envoye ? null : bouton("marquer", "Marquer comme envoyé", parti, "sec")].filter(Boolean)),
    ...(pv ? [] : requisition ? [el("h2", { texte: d.documents.length > 1 ? "Aux organismes requis" : "À l'organisme requis" }), el("p", { classe: "aide", texte: "Un envoi par organisme : le PDF signé, en clair. Vérifiez bien l'adresse." }), ...d.documents.map(parOrganisme)]
      : [el("h2", { texte: "À la personne concernée" }), el("p", { classe: "aide", texte: "Le PDF signé, en clair. Vérifiez bien l'adresse." }), ...envoi(0, "", "Son adresse", d.pre.mail || "", (t, rouge) => e.dire(t, rouge))]),
    el("h2", { texte: "À un collègue" }), el("p", { classe: "aide", texte: "Fichier chiffré à importer sur son poste, avec un code propre à ce fichier." }), zCollegue, el("div", { classe: "actions" }, bouton("collegue", "Préparer pour un collègue", async () => {
      zCollegue.replaceChildren(el("p", { texte: "Chiffrement…" }));
      const { code, fichier } = await fichierCollegue(d);
      zCollegue.replaceChildren(el("p", { classe: "code-affiche", "data-code-collegue": "", texte: code }), el("p", { classe: "alerte", texte: "Notez ce code et donnez-le autrement que par ce courriel. Il n'est pas gardé." }), bouton("partager-collegue", "Partager le fichier", async () => dit(await partager(fichier))));
    }, "sec")),
    ...(requisition || pv ? versionModifiable() : []),
    el("h2", { texte: "Autres actions" }), el("div", { classe: "actions" }, [bouton("corriger", "Corriger sur une copie", async () => {
      if ((await reprendre(pv ? "pv" : d.nature)) && !(await demander(zone, "Une autre saisie est en cours. La remplacer par cette copie ?", "Remplacer"))) return;
      if (pv) garder({ etape: 6, saisie: { ...d.pre } }, "pv"); else if (requisition) garder(saisieDepuisRequisition(d, await pack()), "requisition"); else garder(saisieDepuis({ ...corrigerDossier(d) }));
      await aller(pv ? "pv" : requisition ? "requisitions" : "attestation");
    }, "sec"), bouton("retirer", "Effacer du téléphone", () => supprimer(d.envoye ? "Effacer ce dossier du téléphone ?" : "Ce dossier n'a pas été envoyé au poste. L'effacer quand même ?"), "danger")]));
}
