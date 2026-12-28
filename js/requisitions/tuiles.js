// Tuiles des réquisitions : niveau 1 (familles) et niveau 2 (une par réquisition, plus la tuile groupée).
// Commun au poste et au téléphone. Module pur : organismes et prestations viennent des réglages reçus.
import { CIBLES } from "./telephonie.js";
import { LA_TYPES, LA_GROUPES } from "./scelles.js";

export const FAMILLES = [
  { id: "environnement", titre: "Environnement", texte: "EDF, CAF, banques, mairie… et PV d'environnement" },
  { id: "telephonie", titre: "Téléphonie", texte: "Prestations opérateurs (MA02, MT20, interceptions…)" },
  { id: "chu", titre: "CHU, médecins et pompes funèbres", texte: "Décès, blessé, viol" },
  { id: "gav", titre: "Garde à vue", texte: "Examen médical, code de déverrouillage d'un téléphone" },
  { id: "scelles", titre: "Scellés, laboratoires et IRCGN", texte: "Devis, mise à disposition, génétique, toxicologie, balistique, Chronopost" },
  { id: "traduction", titre: "Interprétariat", texte: "Réquisition à interprète et prestation de serment" },
  { id: "parametrage", titre: "Paramétrage", texte: "Unité, organismes, opérateurs, personnes, textes" },
];

export const CHU = [
  { onglet: "deces", titre: "Décès", reqs: [
    ["med", "Médecin – examen du corps"], ["enl", "PF – Enlèvement du corps"], ["trbs", "PF – Transport pour body scan"],
    ["bs", "CHU – Examen body scan"], ["cons", "PF – Conservation du corps"], ["trumj", "PF – Transport à l'UMJ"],
    ["salle", "Mise à disposition de la salle UMJ"], ["aut", "Légistes – Autopsie"], ["acces", "CHU – Accès au service"],
    ["corg", "CORG – Bandes sonores"], ["sdis", "SDIS – Bandes sonores des appels"]] },
  { onglet: "blesse", titre: "Blessé", reqs: [
    ["exam", "CHU – Examen médical de la victime"], ["acces", "CHU – Accès au service"], ["contact", "CHU – Contact service Gendarmerie"],
    ["corg", "CORG – Bandes sonores"], ["sdis", "SDIS – Bandes sonores des appels"]] },
  { onglet: "viol", titre: "Viol", reqs: [
    ["gyn", "Gynécologie (examen et prélèvements)"], ["psy", "Psychologue"], ["sang", "Examen médical et prise de sang"],
    ["saisie", "PV de saisie des prélèvements"], ["acces", "CHU – Accès au service"], ["contact", "CHU – Contact service Gendarmerie"],
    ["corg", "CORG – Bandes sonores"], ["sdis", "SDIS – Bandes sonores des appels"]] },
];

// Une tuile : {titre, texte?, vue, ids?, tout?, onglet?, docs?, groupe?, app?}
export function tuilesFamille(famille, reglages = {}) {
  if (famille === "environnement") {
    const orgs = reglages.orgs || [];
    return [{ titre: "Organismes", tuiles: [
      { titre: "Toutes les réquisitions", texte: "Cocher plusieurs organismes sur la même cible", vue: "environnement", tout: true, groupe: true },
      ...orgs.map(o => ({ titre: o.court || o.titre, texte: o.titre, vue: "environnement", ids: [o.id] })),
      { titre: "PV d'environnement", texte: "Procès-verbal de recherches", vue: "pv" },
    ] }];
  }
  if (famille === "telephonie") {
    const prests = reglages.prests || [];
    const groupes = [{ titre: "Plusieurs prestations", tuiles: [
      { titre: "Réquisitions cochées", texte: "Cocher les cases pour une même cible ; l'opérateur se choisit en haut", vue: "telephonie", groupe: true },
    ] }];
    for (const [cible, def] of Object.entries(CIBLES)) {
      const t = prests.filter(p => p.cible === cible).map(p => ({
        titre: p.code ? `${p.code} – ${court(p.label)}` : court(p.label), texte: p.label, vue: "telephonie", ids: [p.id],
      }));
      if (t.length) groupes.push({ titre: def.label, tuiles: t });
    }
    return groupes;
  }
  if (famille === "chu") {
    return CHU.map(d => ({ titre: d.titre, onglet: d.onglet, tuiles: [
      { titre: `Dossier ${d.titre.toLowerCase()}`, texte: "Toutes les réquisitions du dossier", vue: "chu", onglet: d.onglet, tout: true, groupe: true },
      ...d.reqs.map(([id, titre]) => ({ titre, vue: "chu", onglet: d.onglet, ids: [id] })),
    ] }));
  }
  if (famille === "gav") {
    return [{ titre: "Garde à vue", tuiles: [
      { titre: "Les deux documents", texte: "Examen médical et code du téléphone, pour la même personne", vue: "gav", docs: ["examen", "code"], groupe: true },
      { titre: "Examen médical", texte: "Placement ou prolongation de la mesure", vue: "gav", docs: ["examen"] },
      { titre: "Code de déverrouillage d'un téléphone", texte: "Code ou schéma, et code PIN", vue: "gav", docs: ["code"] },
    ] }];
  }
  if (famille === "scelles") {
    return [{ titre: "Envoi de scellés", tuiles: [
      { titre: "Dossier d'envoi", texte: "Devis, mise à disposition, réquisition et Chronopost pour un même envoi", vue: "scelles", tout: true, groupe: true },
    ] }, ...LA_GROUPES.map(g => ({ titre: g, tuiles: Object.entries(LA_TYPES).filter(([, a]) => (a.grp || "Laboratoires") === g)
      .map(([id, a]) => ({ titre: a.lib.replace(/^IRCGN – /, ""), vue: "scelles", ids: [id] })) }))];
  }
  if (famille === "traduction") {
    return [{ titre: "Interprétariat", tuiles: [
      { titre: "Réquisition et serment", texte: "Les deux documents ensemble", vue: "traduction", docs: ["req", "ser"], groupe: true },
      { titre: "Réquisition à interprète", vue: "traduction", docs: ["req"] },
      { titre: "Prestation de serment", vue: "traduction", docs: ["ser"] },
      { titre: "Relevés et frais", texte: "Attestations de mission › Interprète", app: "interpretariat" },
    ] }];
  }
  if (famille === "parametrage") return [{ titre: "Paramétrage", tuiles: [{ titre: "Ouvrir le paramétrage", vue: "parametrage" }] }];
  return [];
}

function court(label) {
  const s = String(label || "").replace(/\.$/, "");
  return s.length > 60 ? s.slice(0, 57).trimEnd() + "…" : s;
}
