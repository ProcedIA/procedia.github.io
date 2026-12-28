// Affichage d'un PDF page par page : iPhone et Android n'en montrent pas toujours un dans un cadre.
import "./complements.js";
import { el, bouton } from "./ui.js";

let lib;
export async function chargerPdf() {
  if (!lib) { lib = await import("/vendor/pdf.min.mjs"); lib.GlobalWorkerOptions.workerPort = new Worker("/tel/pdf-worker.js", { type: "module" }); }
  return lib;
}
const PAR_LOT = 5;   // pages gardées en même temps : la mémoire d'un téléphone est comptée

export async function afficherPdf(zone, octets) {
  // Images lues par pdf.js et non par le décodeur du navigateur : Safari pose les siennes sans tenir compte de la
  // transparence du blanc, et les textes placés sous la Marianne disparaissaient à la relecture.
  const doc = await (await chargerPdf()).getDocument({ data: octets.slice(), isEvalSupported: false, isImageDecoderSupported: false }).promise;
  const pages = el("div"), barre = el("div", { classe: "actions" });
  zone.replaceChildren(pages, barre);
  const montrer = async debut => {
    pages.replaceChildren(); barre.replaceChildren();
    const fin = Math.min(doc.numPages, debut + PAR_LOT - 1), largeur = Math.max(280, zone.clientWidth || 360);
    for (let n = debut; n <= fin; n++) {
      const page = await doc.getPage(n), v0 = page.getViewport({ scale: 1 }), d = Math.min(2, window.devicePixelRatio || 1), v = page.getViewport({ scale: largeur * d / v0.width });
      const c = el("canvas", { classe: "page-pdf", width: Math.round(v.width), height: Math.round(v.height) });
      c.setAttribute("role", "img"); c.setAttribute("aria-label", `Page ${n} sur ${doc.numPages}`);
      pages.append(c);
      await page.render({ canvasContext: c.getContext("2d"), viewport: v, intent: "print" }).promise;
      page.cleanup();
    }
    if (doc.numPages > PAR_LOT) {
      barre.append(el("p", { classe: "aide", texte: `Pages ${debut} à ${fin} sur ${doc.numPages}` }));
      if (fin < doc.numPages) barre.append(bouton("pages-suite", "Pages suivantes", async () => { await montrer(fin + 1); zone.scrollIntoView(); }, "sec"));
      if (debut > 1) barre.append(bouton("pages-avant", "Pages précédentes", async () => { await montrer(debut - PAR_LOT); zone.scrollIntoView(); }, "sec"));
    }
  };
  await montrer(1);
  return doc.numPages;
}
