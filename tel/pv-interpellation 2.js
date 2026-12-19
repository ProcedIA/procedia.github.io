// PV d'interpellation : le questionnaire du poste, puis un dossier à envoyer. Rien n'est signé sur le téléphone.
import { el, ajouter, bouton, etat, demander, aujourdhui } from "./ui.js";
import { pack } from "./liaison.js";
import { garder, reprendre, oublier } from "./brouillon.js";
import { ranger } from "./dossiers.js";
import { nouvelleSaisie } from "/js/pv-interpellation/regles.js";
import { monterFormulaire } from "/js/pv-interpellation/formulaire.js";
import { nouveauDossierPv, controlerDossier } from "/js/terrain/dossier.js";

export const saisiePv = p => {
  const o = p.profil || {}, r = p.pvEntete || {};
  return nouvelleSaisie({ compagnie: r.compagnie, unite: r.redacteur, commune: r.faitA, code: (r.codes || [])[0] || String(r.codesPropres || "").split(/[,;\s]+/)[0],
    redacteur: [o.grade, o.prenom, o.nom].filter(Boolean).join(" "), qualite: /^officier/i.test(o.qualite || "") ? "OPJ" : "APJ" }, aujourdhui());
};

export async function ecranPv(zone, ctx) {
  const p = await pack();
  if (!p.pvInterpellation) {
    ajouter(zone, el("h1", { texte: "PV d'interpellation" }), el("p", { texte: "Le pack de ce téléphone ne contient pas le modèle du PV. Sur le poste : Réglages › Téléphone, cochez « PV d'interpellation », puis renvoyez le pack." }),
      el("div", { classe: "actions" }, bouton("importer-pack", "Importer un nouveau pack", () => ctx.aller("pack"))));
    return;
  }
  const b = (await reprendre("pv")) || { etape: 0, saisie: saisiePv(p) }, corps = el("div"), e = etat();
  ajouter(zone, el("h1", { texte: "PV d'interpellation" }), corps, el("div", { classe: "actions" }, bouton("abandonner", "Abandonner cette saisie", async () => {
    if (await demander(zone, "Effacer cette saisie ?", "Effacer", { danger: true })) { await oublier("pv"); await ctx.aller("accueil"); }
  }, "danger")));
  monterFormulaire(corps, { saisie: b.saisie, etape: b.etape, change: (saisie, etape) => garder(structuredClone({ etape, saisie }), "pv"), actions: () => [el("div", { classe: "actions" }, bouton("terminer", "Terminer et préparer l'envoi", async () => {
    try { const d = controlerDossier(nouveauDossierPv(b.saisie)); await ranger(d); await oublier("pv"); await ctx.aller("dossier", d.id); }
    catch (x) { console.error(x); e.dire("Le PV n'a pas pu être préparé. La saisie est gardée.", true); }
  })), e] });
}
