// Dossiers signés et leurs envois : au poste, à un collègue, à la personne concernée.
import { el, bouton, champ, etat, demander, dateFr } from "./ui.js";
import { lien } from "./liaison.js";
import { partager } from "./fichiers.js";
import * as dossiers from "./dossiers.js";
import { garder, reprendre } from "./brouillon.js";
import { afficherPdf } from "./pdf-vue.js";
import { saisieDepuis } from "./attestation.js";
import { depuisB64 } from "/js/coffre.js";
import { chiffrerPourPoste, chiffrerPourCollegue, genererCodeCollegue } from "/js/terrain/liaison.js";
import { controlerDossier, corrigerDossier, destinataireAutorise } from "/js/terrain/dossier.js";
import { CATEGORIES_ATT } from "/js/requisitions/categories-att.js";

// Nom neutre : ni la personne ni la procédure ne se lisent dans la boîte aux lettres.
const nomJson = d => `Procedia_${d.signe.slice(0, 10)}_${d.id.slice(0, 8)}.json`;
const json = (d, texte) => new File([texte], nomJson(d), { type: "application/json" });
// controlerDossier : même contrôle que le poste, et rien d'autre que le dossier ne part.
export const fichierPoste = async d => json(d, await chiffrerPourPoste(await lien(), controlerDossier(d)));
export async function fichierCollegue(d) { const code = genererCodeCollegue(); return { code, fichier: json(d, await chiffrerPourCollegue(controlerDossier(d), code)) }; }
export const fichierPdf = d => new File([depuisB64(d.pdf.base64)], d.pdf.nom, { type: "application/pdf" });
export async function envoyerALaPersonne(d, saisie, envoyer = partager) {
  const r = destinataireAutorise(saisie, d.nature);
  if (!r.ok) throw new Error("adresse");
  return envoyer(fichierPdf(d));
}

const titre = d => d.pre.presta.split(",")[0] || "(sans nom)";
export async function ecranDossiers(zone, { aller }) {
  const l = (await dossiers.lister()).sort((a, b) => !!a.envoye - !!b.envoye || b.signe.localeCompare(a.signe));
  zone.append(el("h1", { texte: "Dossiers signés" }), l.length ? el("div", { classe: "tuiles" }, l.map(d => {
    const b = el("button", { type: "button", classe: "tuile", "data-dossier": d.id }, [el("b", { texte: titre(d) }), el("small", { texte: `${d.pre.ref} · signé le ${dateFr(d.signe)}` }), el("small", { texte: d.envoye ? `Envoyé au poste le ${dateFr(d.envoye)}` : "À envoyer au poste" })]);
    b.addEventListener("click", () => aller("dossier", d.id)); return b;
  })) : el("p", { texte: "Aucun dossier sur ce téléphone." }), bouton("retour", "Retour", () => aller("accueil"), "sec"));
}

export async function ecranDossier(zone, { aller }, id) {
  const d = await dossiers.trouver(id);
  if (!d) return aller("dossiers");
  const e = etat(), vue = el("div"), zCollegue = el("div"), consigne = "Choisissez votre messagerie, puis envoyez.";
  const dit = r => e.dire({ partage: "", annule: "Envoi annulé. Le dossier reste à envoyer.", enregistre: "Ce téléphone ne partage pas ce fichier directement : il est enregistré dans les téléchargements. Joignez-le à un message." }[r]);
  // Prêt d'avance : un téléphone refuse un partage lancé trop longtemps après l'appui.
  const prete = fichierPoste(d); prete.catch(() => {});
  const noter = o => { Object.assign(d, o); return dossiers.ranger(d); };
  const parti = async () => {
    await noter({ envoye: new Date().toISOString(), partage: null });
    if (await demander(zone, "Effacer ce dossier du téléphone ? Faites-le plutôt une fois l'import vérifié sur le poste.", "Effacer", { danger: true })) { await dossiers.retirer(d.id); return aller("dossiers"); }
    await aller("dossier", d.id);
  };
  const supprimer = async question => { if (await demander(zone, question, "Effacer", { danger: true })) { await dossiers.retirer(d.id); await aller("dossiers"); } };
  zone.append(bouton("liste", "← Les dossiers", () => aller("dossiers"), "lien"), el("h1", { texte: titre(d) }),
    el("dl", {}, [["Document", "Attestation – " + (CATEGORIES_ATT.find(c => c.id === d.categorie)?.titre || "")], ["Procédure", d.pre.ref], ["Signé le", dateFr(d.signe, true)], ["État", d.envoye ? `Envoyé au poste le ${dateFr(d.envoye)}` : "À envoyer au poste"]].flatMap(([t, v]) => [el("dt", { texte: t }), el("dd", { texte: v })])),
    bouton("relire", "Voir le document", async () => { if (vue.childElementCount) vue.replaceChildren(); else await afficherPdf(vue, depuisB64(d.pdf.base64)).catch(() => e.dire("Le document n'a pas pu être affiché.", true)); }, "sec"), vue, e,
    ...(d.partage && !d.envoye ? [el("div", { classe: "alerte" }, [el("p", { texte: `Partage lancé le ${dateFr(d.partage, true)}. Le fichier est-il bien parti vers votre poste ?` }), bouton("deja-parti", "Oui, il est parti", parti), bouton("pas-parti", "Non", async () => { await noter({ partage: null }); await aller("dossier", d.id); }, "sec")])] : []),
    el("h2", { texte: "À mon poste" }), el("p", { classe: "aide", texte: "Fichier chiffré que seul votre poste ouvre. " + consigne }), el("div", { classe: "actions" }, [bouton("poste", "Envoyer à mon poste", async () => {
      let f; try { f = await prete; } catch (x) { console.error(x); return e.dire("Le fichier n'a pas pu être préparé.", true); }
      // Noté sans attendre (le partage doit suivre l'appui) : si l'application se verrouille, la question revient.
      const note = noter({ partage: new Date().toISOString() }).catch(x => console.error(x));
      const r = await partager(f); dit(r); await note;
      if (r !== "annule" && (await demander(zone, "Le fichier est-il bien parti ?", "Oui, il est parti"))) return parti();
      await noter({ partage: null });
    }), d.envoye ? null : bouton("marquer", "Marquer comme envoyé", parti, "sec")].filter(Boolean)),
    el("h2", { texte: "À la personne concernée" }), el("p", { classe: "aide", texte: "Le PDF signé, en clair. Vérifiez bien l'adresse." }), ...champ("d-adresse", "Son adresse", { type: "email", autocapitalize: "off", value: d.pre.mail || "" }),
    el("div", { classe: "actions" }, bouton("personne", "Envoyer le PDF", async () => {
      const a = zone.querySelector("#d-adresse").value.trim();
      const dest = destinataireAutorise(a, d.nature);
      if (!dest.ok) return e.dire("Cette adresse n'est pas valable : une seule adresse, sans espace.", true);
      if (!dest.interne && !(await demander(zone, `${dest.adresse} est une adresse extérieure au service. Envoyer le PDF en clair ?`, "Envoyer"))) return;
      // L'adresse est copiée : la feuille de partage ne permet pas de la remplir.
      navigator.clipboard?.writeText(dest.adresse).catch(() => {});
      try { const r = await envoyerALaPersonne(d, a); if (r === "partage") e.dire("Adresse copiée : collez-la dans le message."); else dit(r); } catch (x) { console.error(x); e.dire("Le document n'a pas pu être partagé.", true); }
    }, "sec")),
    el("h2", { texte: "À un collègue" }), el("p", { classe: "aide", texte: "Fichier chiffré à importer sur son poste, avec un code propre à ce fichier." }), zCollegue, el("div", { classe: "actions" }, bouton("collegue", "Préparer pour un collègue", async () => {
      zCollegue.replaceChildren(el("p", { texte: "Chiffrement…" }));
      const { code, fichier } = await fichierCollegue(d);
      zCollegue.replaceChildren(el("p", { classe: "code-affiche", "data-code-collegue": "", texte: code }), el("p", { classe: "alerte", texte: "Notez ce code et donnez-le autrement que par ce courriel. Il n'est pas gardé." }), bouton("partager-collegue", "Partager le fichier", async () => dit(await partager(fichier))));
    }, "sec")),
    el("h2", { texte: "Autres actions" }), el("div", { classe: "actions" }, [bouton("corriger", "Corriger sur une copie", async () => {
      if ((await reprendre()) && !(await demander(zone, "Une autre saisie est en cours. La remplacer par cette copie ?", "Remplacer"))) return;
      garder(saisieDepuis({ ...corrigerDossier(d) })); await aller("attestation");
    }, "sec"), bouton("retirer", "Effacer du téléphone", () => supprimer(d.envoye ? "Effacer ce dossier du téléphone ?" : "Ce dossier n'a pas été envoyé au poste. L'effacer quand même ?"), "danger")]));
}
