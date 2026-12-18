// Fiche de surveillance en .odt : la fiche vierge du service (outils/gabarit-surveillance-gav.py), remplie, photo en encart.
import { zip } from "../zip.js";
import { xe } from "../requisitions/odt.js";
import { valeursSurveillance } from "./registre.js";

const MIME = "application/vnd.oasis.opendocument.text";
let gabarit = null;
export const chargerGabarit = () => (gabarit ||= fetch("/requisitions/gav-surveillance-gabarit.json").then(r => { if (!r.ok) throw new Error("gabarit"); return r.json(); }).catch(e => { gabarit = null; throw e; }));
// Cadre de la photo : 3,5 × 4,5 cm au plus, en haut à droite de l'identité, l'image gardant ses proportions.
export function cadrePhoto(p, largeur = 3.5, hauteur = 4.5) { const r = Math.min(largeur / p.largeur, hauteur / p.hauteur); return { l: +(p.largeur * r).toFixed(2), h: +(p.hauteur * r).toFixed(2) }; }
const octets = d => Uint8Array.from(atob(d.slice(d.indexOf(",") + 1)), c => c.charCodeAt(0));

export function remplir(g, f) {
  const v = valeursSurveillance(f), c = f.photo && cadrePhoto(f.photo);
  const photo = c ? `<draw:frame draw:style-name="XPhoto" draw:name="Photo" text:anchor-type="paragraph" svg:width="${c.l}cm" svg:height="${c.h}cm" draw:z-index="0"><draw:image xlink:href="Pictures/photo.jpg" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>` : "";
  const style = c ? '<style:style style:name="XPhoto" style:family="graphic"><style:graphic-properties style:wrap="left" style:number-wrapped-paragraphs="no-limit" style:vertical-pos="top" style:vertical-rel="paragraph" style:horizontal-pos="right" style:horizontal-rel="paragraph" fo:border="0.05pt solid #000000" fo:padding="0cm"/></style:style>' : "";
  // Un seul passage : un texte saisi qui ressemble à un repère reste un texte. Une case vide garde le blanc du modèle.
  const contenu = g.contenu.replace(/«([A-Z_]+)»/g, (r, k) => (k === "PHOTO" ? photo : k === "STYLES" ? style : Object.hasOwn(v, k) ? (v[k] ? xe(v[k]) : g.vides[k] ?? "") : r));
  return { contenu, styles: g.styles, image: c ? octets(f.photo.donnees) : null };
}
export function surveillanceOdt(g, f) {
  const { contenu, styles, image } = remplir(g, f);
  return zip([["mimetype", MIME], ["META-INF/manifest.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">\n <manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${MIME}"/>\n <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>\n <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>\n${image ? ' <manifest:file-entry manifest:full-path="Pictures/photo.jpg" manifest:media-type="image/jpeg"/>\n' : ""}</manifest:manifest>`],
    ["styles.xml", styles], ["content.xml", contenu], ...(image ? [["Pictures/photo.jpg", image]] : [])], MIME);
}
