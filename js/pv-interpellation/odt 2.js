// PV d'interpellation en .odt : le gabarit tiré du modèle du service est rempli tel quel, sans macro.
import { zip } from "../zip.js";
import { valeurs } from "./regles.js";

const MIME = "application/vnd.oasis.opendocument.text";
const MANIFESTE = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
 <manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${MIME}"/>
 <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;
const xml = v => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
const RECIT = /<text:p text:style-name="([^"]+)">«RECIT_LIBRE»<\/text:p>/;

export function remplir(gabarit, saisie) {
  const v = valeurs(saisie);
  const [avant, style, apres] = gabarit.contenu.split(RECIT);
  if (apres === undefined) throw new Error("gabarit");
  // Un seul passage par morceau : un texte saisi qui ressemble à un repère reste un texte.
  const poser = t => t.replace(/«([A-Z_]+)»/g, (repere, nom) => (Object.hasOwn(v, nom) ? xml(v[nom]) : repere));
  // Une ligne blanche entre deux paragraphes du récit, comme dans le modèle.
  const recit = v.RECIT_LIBRE.map(p => `<text:p text:style-name="${style}">${xml(p)}</text:p>`).join(`<text:p text:style-name="${style}"/>`);
  return { contenu: poser(avant) + recit + poser(apres), styles: poser(gabarit.styles) };
}
export function pvOdt(gabarit, saisie) {
  const { contenu, styles } = remplir(gabarit, saisie);
  return zip([["mimetype", MIME], ["META-INF/manifest.xml", MANIFESTE], ["styles.xml", styles], ["content.xml", contenu]], MIME);
}
export function nomPv(saisie) {
  const sur = t => String(t || "").trim().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 40);
  return ["PV_Interpellation", sur(saisie.nom), saisie.pv && "PV" + sur(saisie.pv)].filter(Boolean).join("_") + ".odt";
}
