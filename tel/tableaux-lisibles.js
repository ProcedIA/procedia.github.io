// Tableaux d'une fiche, refaits pour un téléphone : chaque ligne devient un bloc, les cellules s'y suivent.
// Une étiquette de colonne n'est écrite que si l'en-tête est certain : une étiquette fausse tromperait le lecteur.
import { el } from "./ui.js";

const plein = n => !!n.textContent.trim() || !!n.querySelector?.("img");
const gras = c => c.matches("th") || (!!c.textContent.trim() && [...c.childNodes].every(n => !n.textContent.trim() || (n.nodeType === 1 && (n.matches("b,strong") || toutGras(n)))));
const toutGras = n => n.nodeType === 1 && [...n.childNodes].every(x => !x.textContent.trim() || (x.nodeType === 1 && (x.matches("b,strong") || toutGras(x))));

// Grille réelle : une cellule fusionnée occupe toutes ses cases.
function grille(table) {
  const g = [];
  [...table.rows].forEach((tr, i) => {
    g[i] ||= []; let j = 0;
    for (const c of tr.cells) {
      while (g[i][j]) j++;
      const w = Math.min(c.colSpan || 1, 50), h = Math.min(c.rowSpan || 1, table.rows.length - i);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) (g[i + y] ||= [])[j + x] = { c, i, j };
      j += w;
    }
  });
  return g;
}

function refaire(table) {
  const g = grille(table), colonnes = Math.max(0, ...g.map(l => l.length)), sortie = el("div", { classe: "tableau" });
  const titre = table.caption ? table.caption.textContent.trim() : "";
  if (titre) sortie.append(el("p", { classe: "tableau-titre", texte: titre }));
  const uniques = l => [...new Set(l.filter(Boolean))].filter((x, n, t) => t.findIndex(y => y.c === x.c) === n);
  // En-tête : autant de cellules que de colonnes, toutes remplies, toutes en gras ou en <th>, et des lignes différentes dessous.
  const premiere = uniques(g[0] || []), entete = colonnes > 1 && g.length > 1 && premiere.length === colonnes && premiere.every(x => x.c.textContent.trim() && gras(x.c) && x.c.rowSpan <= 1)
    && !g.slice(1).every(l => uniques(l).every(x => gras(x.c))) ? premiere.map(x => x.c.textContent.trim().replace(/\s*:$/, "")) : null;
  g.slice(entete ? 1 : 0).forEach((ligne, n) => {
    const cellules = uniques(ligne).filter(x => plein(x.c));
    if (!cellules.length) return;
    // Une seule cellule sur toute la largeur : un titre ou un paragraphe, pas une ligne de données.
    if (cellules.length === 1 && cellules[0].c.colSpan >= colonnes) { const d = el("div", { classe: colonnes > 1 ? "tableau-titre" : "" }); d.append(...[...cellules[0].c.childNodes].map(x => x.cloneNode(true))); sortie.append(d); return; }
    const bloc = el("div", { classe: "ligne" });
    cellules.forEach((x, k) => {
      const d = el("div", { classe: k ? "case" : "case premiere" });
      if (entete && x.c.colSpan <= 1) d.append(el("span", { classe: "etiquette", texte: entete[x.j] }));
      d.append(...[...x.c.childNodes].map(y => y.cloneNode(true))); bloc.append(d);
    });
    sortie.append(bloc);
  });
  return sortie;
}

// Remplace sur place tous les tableaux de l'élément, les plus enfouis d'abord.
export function rendreLisible(racine) {
  for (let t; (t = [...racine.querySelectorAll("table")].find(x => !x.querySelector("table")));) t.replaceWith(refaire(t));
  return racine;
}
