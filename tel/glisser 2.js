// Glisser une tuile : à droite ou à gauche, elle découvre ses raccourcis. Rien ne s'exécute sans un appui.
// Un téléphone refuse un partage sans appui franc : le geste montre le bouton, l'appui envoie.
import { el, bouton } from "./ui.js";

const SEUIL = 40, HESITATION = 10;
let ouverte = null;   // une seule tuile ouverte à la fois
const fermer = () => { ouverte?.(0); ouverte = null; };

// droite, gauche : [{ nom, texte, classe, fn }]. surOuverture(cote) : appelé quand les raccourcis apparaissent.
export function glissable(tuile, { droite = [], gauche = [], surOuverture } = {}) {
  const faire = a => bouton(a.nom, a.texte, async () => { fermer(); await a.fn(); }, a.classe || "");
  const fonds = { 1: el("div", { classe: "raccourcis a-gauche" }, droite.map(faire)), [-1]: el("div", { classe: "raccourcis a-droite" }, gauche.map(faire)) };
  const boite = el("div", { classe: "glissable" }, [fonds[1], fonds[-1], tuile]);
  let depart = null, cote = 0, dx = 0, glisse = false;
  const large = c => (c ? fonds[c].scrollWidth : 0);
  const decaler = x => { tuile.style.transform = x ? `translateX(${x}px)` : ""; };
  const poser = c => {
    cote = c; tuile.classList.remove("suit"); decaler(c * large(c));
    // Cachés, les raccourcis ne doivent être ni atteints au clavier ni lus.
    for (const k of [1, -1]) fonds[k].inert = fonds[k].ariaHidden = k !== c;
    if (c) { if (ouverte && ouverte !== poser) ouverte(0); ouverte = poser; surOuverture?.(c); } else if (ouverte === poser) ouverte = null;
  };
  poser(0);
  tuile.addEventListener("pointerdown", e => { if (e.button) return; depart = { x: e.clientX, y: e.clientY, base: cote * large(cote), id: e.pointerId }; glisse = false; dx = 0; });
  tuile.addEventListener("pointermove", e => {
    if (!depart || e.pointerId !== depart.id) return;
    const x = e.clientX - depart.x, y = e.clientY - depart.y;
    if (!glisse) {
      if (Math.abs(x) < HESITATION || Math.abs(x) < Math.abs(y)) return;
      glisse = true; tuile.classList.add("suit"); try { tuile.setPointerCapture(e.pointerId); } catch { /* pointeur déjà levé */ }
    }
    dx = Math.max(gauche.length ? -large(-1) : 0, Math.min(droite.length ? large(1) : 0, depart.base + x)); decaler(dx);
  });
  const fin = e => {
    if (!depart || e.pointerId !== depart.id) return;
    depart = null;
    if (glisse) poser(e.type === "pointercancel" || Math.abs(dx) < SEUIL ? 0 : Math.sign(dx));
  };
  tuile.addEventListener("pointerup", fin); tuile.addEventListener("pointercancel", fin);
  // L'appui qui termine un glissement n'ouvre pas la tuile ; un appui sur une tuile ouverte la referme.
  tuile.addEventListener("click", e => { if (glisse || cote) { e.stopImmediatePropagation(); e.preventDefault(); if (!glisse) poser(0); glisse = false; } }, true);
  boite.montrer = poser;
  return boite;
}
