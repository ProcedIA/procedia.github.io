// Registre de garde à vue en .odt : mise en page du registre du service (outils/gabarit-registre-gav.py), texte de registre.js.
import { zip } from "../zip.js";
import { xe } from "../requisitions/odt.js";
import { blocsRegistre } from "./registre.js";

const MIME = "application/vnd.oasis.opendocument.text";
let gabarit = null;
export const chargerGabarit = () => (gabarit ||= fetch("/requisitions/gav-registre-gabarit.json").then(r => { if (!r.ok) throw new Error("gabarit"); return r.json(); }).catch(e => { gabarit = null; throw e; }));

const para = ([st, t]) => (st === "P5" ? `<text:p text:style-name="P5"><text:span text:style-name="T1">${xe(t)}</text:span></text:p>` : `<text:p text:style-name="${st}">${xe(t)}</text:p>`);
export function remplir(g, fiche) {
  const b = blocsRegistre(fiche);
  // Un seul passage : un texte saisi qui ressemble à un repère reste un texte.
  const poser = t => t.replace(/«([A-Z_]+)»/g, (r, k) => (!Object.hasOwn(b, k) ? r : Array.isArray(b[k]) ? b[k].map(para).join("") : xe(b[k])));
  return { contenu: poser(g.contenu), styles: g.styles };
}
export function registreOdt(g, fiche) {
  const { contenu, styles } = remplir(g, fiche);
  return zip([["mimetype", MIME], ["META-INF/manifest.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">\n <manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${MIME}"/>\n <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>\n <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>\n</manifest:manifest>`],
    ["styles.xml", styles], ["content.xml", contenu]], MIME);
}
