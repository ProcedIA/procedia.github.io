// Texte d'un champ de formulaire PDF : il doit tenir dans sa case, sans jamais en sortir, et rester lisible.
// Taille de 9 pt au plus (celle des libellés du formulaire officiel), jamais sous 6 pt. Si la case le permet, le texte
// passe sur plusieurs lignes ; s'il ne tient toujours pas, il est coupé proprement par « ... » et signalé.

export const TAILLE_MAX = 9, TAILLE_MIN = 6;
const INTERLIGNE = 1.15, MARGE = 2;

function couperEnLignes(texte, taille, largeur, mesure) {
  const lignes = []; let courante = "";
  for (const mot of texte.split(" ")) {
    const essai = courante ? courante + " " + mot : mot;
    if (mesure(essai, taille) <= largeur || !courante) courante = essai; else { lignes.push(courante); courante = mot; }
  }
  if (courante) lignes.push(courante);
  return lignes;
}

function raccourcir(ligne, taille, largeur, mesure) {
  let t = ligne;
  while (t && mesure(t + "...", taille) > largeur) t = t.slice(0, -1);
  return t.replace(/\s+$/, "") + "...";
}

// mesure(texte, taille) → largeur du texte dans la police du champ.
// Renvoie { taille, lignes, coupe } ; `coupe` est vrai quand une partie du texte n'a pas pu être écrite.
export function ajusterTexte(texte, largeur, hauteur, { multiligne = false, mesure, max = TAILLE_MAX, min = TAILLE_MIN } = {}) {
  const t = String(texte == null ? "" : texte).replace(/\s+/g, " ").trim();
  const utile = largeur - 2 * MARGE;
  const depart = Math.max(min, Math.min(max, Math.floor((hauteur - 3) * 2) / 2));
  const lignesPossibles = taille => Math.max(1, Math.floor((hauteur - 2 + 1e-6) / (taille * INTERLIGNE)));
  if (!t) return { taille: depart, lignes: [""], coupe: false };
  // 1. Une ligne, sans trop réduire.
  const plancherUneLigne = multiligne ? Math.max(min, depart - 1.5) : min;
  for (let taille = depart; taille >= plancherUneLigne; taille -= 0.5) if (mesure(t, taille) <= utile) return { taille, lignes: [t], coupe: false };
  // 2. Plusieurs lignes, si la case est prévue pour et assez haute.
  if (multiligne) {
    for (let taille = depart; taille >= min; taille -= 0.5) {
      const lignes = couperEnLignes(t, taille, utile, mesure);
      if (lignes.length <= lignesPossibles(taille) && lignes.every(l => mesure(l, taille) <= utile)) return { taille, lignes, coupe: false };
    }
  }
  // 3. Trop long : plus petite taille, autant de lignes que la case en contient, la dernière finit par « ... ».
  const n = multiligne ? lignesPossibles(min) : 1;
  const toutes = n > 1 ? couperEnLignes(t, min, utile, mesure) : [t];
  const lignes = toutes.slice(0, n).map(l => (mesure(l, min) <= utile ? l : raccourcir(l, min, utile, mesure)));
  if (toutes.length > n) lignes[n - 1] = raccourcir(lignes[n - 1].replace(/\.\.\.$/, ""), min, utile, mesure);
  return { taille: min, lignes, coupe: true };
}

// Position verticale de la première ligne (ligne de base), l'origine étant en bas de la case.
export function premiereLigne(hauteur, taille, nombre) {
  const total = nombre * taille * INTERLIGNE;
  return nombre > 1 ? hauteur - (hauteur - total) / 2 - taille * 0.85 : (hauteur - taille * 0.72) / 2;
}
export const interligne = taille => taille * INTERLIGNE;
