// Signature au doigt, en plein écran. Le tracé ne vit que le temps de signer le document.
import { el, bouton } from "./ui.js";
import { creerPad } from "/js/requisitions/signature.js";

// Tracée en grand, elle est ramenée à la taille d'une signature : sur le document, le trait garde ainsi une épaisseur lisible.
export function reduireSignature(s, l = 320, h = 160) {
  const k = Math.min(1, l / s.w, h / s.h);
  return { ...s, w: s.w * k, h: s.h * k, traits: s.traits.map(t => t.map(p => ({ x: p.x * k, y: p.y * k, e: p.e }))) };
}

// Ouvre la zone et rend la signature, ou null si elle est annulée.
export function signerPleinEcran(zone, nom) {
  return new Promise(resoudre => {
    const toile = el("canvas", { classe: "signature" }); toile.setAttribute("aria-label", "Zone de signature");
    const fin = s => { window.removeEventListener("resize", ajuster); if (d.open) d.close(); d.remove(); resoudre(s); };
    const valider = bouton("valider-signature", "Valider", () => { const s = pad.signature(); fin(s && reduireSignature(s)); });
    const d = el("dialog", { classe: "plein" }, [
      el("div", { classe: "plein-tete" }, [bouton("annuler-signature", "Annuler", () => fin(null), "sec"), bouton("recommencer-signature", "Effacer", () => pad.effacer(), "sec"), valider]),
      toile, el("p", { classe: "aide", texte: (nom ? nom + " · " : "") + "signez au doigt. Tournez le téléphone pour plus de largeur." })]);
    const pad = creerPad(toile, { surChange: () => { valider.disabled = pad.vide(); } });
    // Le verrouillage retire la fenêtre de la page : plus rien à ajuster.
    const ajuster = () => { if (d.isConnected) pad.ajuster(); else window.removeEventListener("resize", ajuster); };
    valider.disabled = true;
    d.addEventListener("cancel", e => { e.preventDefault(); fin(null); });
    window.addEventListener("resize", ajuster);
    zone.append(d); d.showModal(); pad.ajuster();
  });
}
