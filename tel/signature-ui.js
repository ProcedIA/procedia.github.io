// Signature au doigt, en plein écran. Le tracé ne vit que le temps de signer le document.
import { el, bouton } from "./ui.js";
import { creerPad, imageDeSignature } from "/js/requisitions/signature.js";

// Tracée en grand, elle est ramenée à la taille d'une signature : sur le document, le trait garde ainsi une épaisseur lisible.
export function reduireSignature(s, l = 320, h = 160) {
  const k = Math.min(1, l / s.w, h / s.h);
  return { ...s, w: s.w * k, h: s.h * k, traits: s.traits.map(t => t.map(p => ({ x: p.x * k, y: p.y * k, e: p.e }))) };
}

// Un quart de tour vers la droite, quand elle a été tracée de travers. Toujours recalculée depuis le tracé d'origine (brut).
export function tournerSignature(s) {
  const brut = s.brut || s, quarts = ((s.quarts || 0) + 1) % 4;
  let t = brut;
  for (let i = 0; i < quarts; i++) { const { h } = t; t = { w: h, h: t.w, traits: t.traits.map(l => l.map(p => ({ x: h - p.y, y: p.x, e: p.e }))) }; }
  return { ...reduireSignature(t), url: imageDeSignature(t), brut, quarts };
}
// Signature à poser dans un document .odt ou son PDF.
export const enImage = sig => ({ w: sig.w, h: sig.h, url: imageDeSignature(sig, 3) });

// Ouvre la zone et rend la signature, ou null si elle est annulée.
// La zone est toujours en largeur. Page en hauteur (rotation verrouillée, ou téléphone pas encore basculé) : elle est affichée
// couchée, boutons compris, et le signataire tourne le téléphone pour la lire. Le tracé est droit dans les deux cas.
export function signerPleinEcran(zone, nom) {
  return new Promise(resoudre => {
    const enHauteur = matchMedia("(orientation: portrait)");
    const toile = el("canvas", { classe: "signature" }); toile.setAttribute("aria-label", "Zone de signature");
    const arreter = () => { window.removeEventListener("resize", ajuster); taille?.disconnect(); };
    const fin = s => { arreter(); if (d.open) d.close(); d.remove(); resoudre(s); };
    const valider = bouton("valider-signature", "Valider", () => { const s = pad.signature(); fin(s && { ...reduireSignature(s), brut: s }); });
    const d = el("dialog", { classe: "plein" }, el("div", { classe: "plein-cadre" }, [
      el("div", { classe: "plein-tete" }, [bouton("annuler-signature", "Annuler", () => fin(null), "sec"), bouton("recommencer-signature", "Effacer", () => pad.effacer(), "sec"), valider]),
      el("div", { classe: "feuille-signature" }, [el("div", { classe: "ligne-signature" }), toile]),
      el("p", { classe: "aide", texte: (nom ? nom + " · " : "") + "signez au doigt, sur la ligne." })]));
    const pad = creerPad(toile, { surChange: () => { valider.disabled = pad.vide(); }, tourne: () => enHauteur.matches });
    // Le verrouillage retire la fenêtre de la page : plus rien à ajuster.
    const ajuster = () => { if (d.isConnected) pad.ajuster(); else arreter(); };
    // Selon le téléphone, « resize » arrive avant ou après la nouvelle mise en page : la zone elle-même est suivie aussi.
    const taille = typeof ResizeObserver === "function" ? new ResizeObserver(ajuster) : null;
    valider.disabled = true;
    d.addEventListener("cancel", e => { e.preventDefault(); fin(null); });
    window.addEventListener("resize", ajuster);
    zone.append(d); d.showModal(); pad.ajuster(); taille?.observe(toile);
  });
}
