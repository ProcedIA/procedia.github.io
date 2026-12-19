// Couleur de l'application. Gardée en clair, hors du coffre : l'écran du code la porte aussi, et elle ne dit rien de personnel.
const CLE = "procedia-terrain-couleur";
export const COULEURS = { bleu: "Bleu", turquoise: "Turquoise", vert: "Vert", violet: "Violet", bordeaux: "Bordeaux", ardoise: "Ardoise" };

export function couleur() {
  let c = null;
  try { c = localStorage.getItem(CLE); } catch { /* stockage indisponible */ }
  return Object.hasOwn(COULEURS, c || "") ? c : "bleu";
}
export const appliquerCouleur = (c = couleur(), racine = document.documentElement) => { racine.dataset.couleur = c; };
export function choisirCouleur(c) {
  if (!Object.hasOwn(COULEURS, c)) return;
  try { localStorage.setItem(CLE, c); } catch { /* appliquée quand même */ }
  appliquerCouleur(c);
}
