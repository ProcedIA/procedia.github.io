// Contenu HTML d'une fiche, ramené à sa mise en forme. Partagé par le poste et le téléphone.
// ---------- Nettoyage : seule la mise en forme passe ----------
const BALISES = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "sub", "sup", "br",
  "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption", "img"]);
const SUPPRIMEES = new Set(["script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math", "head", "title"]);
const IMAGE_SURE = /^data:image\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=\s]*$/i;

export function nettoyerHtml(html) {
  const source = new DOMParser().parseFromString(String(html || ""), "text/html");
  const cible = document.implementation.createHTMLDocument("");
  const racine = cible.createElement("div");
  (function copier(de, vers) {
    for (const n of de.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) { vers.append(cible.createTextNode(n.data)); continue; }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      const nom = n.localName;
      if (SUPPRIMEES.has(nom)) continue;
      if (!BALISES.has(nom)) { copier(n, vers); continue; }
      if (nom === "img") {
        const src = n.getAttribute("src") || "";
        if (!IMAGE_SURE.test(src)) continue;
        const img = cible.createElement("img");
        img.setAttribute("src", src);
        if (n.getAttribute("alt")) img.setAttribute("alt", n.getAttribute("alt"));
        vers.append(img);
        continue;
      }
      const e = cible.createElement(nom);
      if (nom === "td" || nom === "th") {
        for (const a of ["colspan", "rowspan"]) {
          const v = n.getAttribute(a);
          if (v && /^\d{1,3}$/.test(v) && +v > 1) e.setAttribute(a, v);
        }
      }
      copier(n, e);
      vers.append(e);
    }
  })(source.body, racine);
  return racine.innerHTML;
}
