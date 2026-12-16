// Réquisition de clôture d'une interception (MI20) : lignes de la mission, communes à l'aperçu et au fichier .odt.
// Module pur : aucune dépendance au DOM.
const net = v => String(v == null ? "" : v).trim();

// Références saisies → { ref, liid, prolongations: [{ ref, liid }] }, sans les prolongations laissées vides.
export function normaliserCloture(c) {
  c = c || {};
  return {
    ref: net(c.ref), liid: net(c.liid),
    prolongations: (c.prolongations || []).map(p => ({ ref: net(p && p.ref), liid: net(p && p.liid) })).filter(p => p.ref || p.liid),
  };
}

// Blocs de la mission : l'ouverture, puis un bloc par prolongation. Chaque ligne : { libelle, valeur, attendu, virgule }.
// « attendu » est le texte affiché en jaune tant que la valeur manque.
export function blocsCloture(cloture, ligne) {
  const c = normaliserCloture(cloture);
  const bloc = (quoi, r) => [
    { libelle: `Référence ${quoi}`, valeur: r.ref, attendu: "référence PNIJ", virgule: true },
    { libelle: `LIID ${quoi}`, valeur: r.liid, attendu: "n° LIID" },
    { libelle: "Ligne", valeur: net(ligne), attendu: "numéro de la ligne" },
  ];
  return [bloc("d'ouverture", c), ...c.prolongations.map(p => bloc("de prolongation", p))];
}

// Ce qui manque encore pour que la réquisition soit complète.
export function manquesCloture(cloture) {
  const c = normaliserCloture(cloture), m = [];
  if (!c.ref) m.push("référence PNIJ d'ouverture");
  if (!c.liid) m.push("LIID d'ouverture");
  c.prolongations.forEach((p, i) => { if (!p.ref || !p.liid) m.push(`référence et LIID de la prolongation ${i + 1}`); });
  return m;
}
