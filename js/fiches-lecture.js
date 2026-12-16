// Recherche et étapes des fiches. Partagé par le poste et le téléphone.
const plier = t => (t == null ? "" : String(t)).trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function rechercherFiches(liste, type, q) {
  const m = plier(q);
  return liste
    .filter(f => f.type === type && (!m || plier([f.titre, f.theme, f.description, f.contenu, f.resume, f.texte].join(" ")).includes(m)))
    .sort((a, b) => a.theme.localeCompare(b.theme, "fr") || a.titre.localeCompare(b.titre, "fr"));
}

export const etapes = contenu => String(contenu || "").split(/\r?\n/)
  .map(l => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim()).filter(Boolean);
