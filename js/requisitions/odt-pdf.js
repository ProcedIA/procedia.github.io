// Contenu .odt d'une réquisition → PDF, sans LibreOffice (le téléphone n'en a pas). Ne connaît que ce que produit odt.js :
// paragraphes, tableaux, passages mis en forme, images posées dans le texte. Les mesures viennent des styles du document.
const CM = 72 / 2.54;
const PAGE = { l: 21 * CM, h: 29.7 * CM, haut: CM, bas: CM, gauche: 1.2 * CM, droite: 1.2 * CM };   // celles de STYLES_XML
const INTERLIGNE = 1.149, ASCENSION = 0.905;   // Arial
const pt = v => { const m = String(v || "").match(/^(-?[\d.]+)(cm|mm|pt|in)?$/); return m ? +m[1] * ({ cm: CM, mm: CM / 10, in: 72 }[m[2]] || 1) : 0; };

async function pdfLib() { if (!window.PDFLib) await import("/vendor/pdf-lib.min.js"); return window.PDFLib; }

// ---------- Styles ----------
function lireStyles(xml) {
  const styles = {};
  for (const s of xml.getElementsByTagName("style:style")) {
    const o = {};
    for (const e of s.children) for (const a of e.attributes) o[a.name] = a.value;
    styles[s.getAttribute("style:name")] = o;
  }
  return n => styles[n] || {};
}
const graisse = s => ({ ...(s["fo:font-weight"] ? { gras: s["fo:font-weight"] === "bold" } : {}), ...(s["fo:font-style"] ? { italique: s["fo:font-style"] === "italic" } : {}),
  ...(s["style:text-underline-style"] ? { souligne: s["style:text-underline-style"] !== "none" } : {}), ...(s["fo:font-size"] ? { taille: pt(s["fo:font-size"]) } : {}), ...(s["fo:background-color"] ? { fond: s["fo:background-color"] } : {}) });
const trait = v => { const m = String(v || "").match(/^([\d.]+pt) solid (#[0-9a-f]{6})$/i); return m ? { e: pt(m[1]), c: m[2] } : null; };

export async function pdfDepuisOdt({ contenu, images }, { titre = "Réquisition" } = {}) {
  const L = await pdfLib(), doc = await L.PDFDocument.create();
  const xml = new DOMParser().parseFromString(contenu, "text/xml");
  if (xml.getElementsByTagName("parsererror").length) throw new Error("document-illisible");
  const style = lireStyles(xml), fichiers = new Map(images || []);
  const polices = {}; for (const [k, n] of [["", "Helvetica"], ["g", "HelveticaBold"], ["i", "HelveticaOblique"], ["gi", "HelveticaBoldOblique"]]) polices[k] = await doc.embedFont(L.StandardFonts[n]);
  const couleur = c => L.rgb(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255));
  doc.setTitle(titre); doc.setLanguage("fr-FR"); doc.setCreator("Procédia"); doc.setProducer("Procédia");

  // ---------- Mesures ----------
  const police = f => polices[(f.gras ? "g" : "") + (f.italique ? "i" : "")];
  const largeurs = new Map(), connu = new Map();
  // Lettre par lettre : le texte est écrit sans crénage, la mesure doit l'ignorer aussi.
  function largeurLettre(c, f) { const k = (f.gras ? "g" : "n") + c; if (!largeurs.has(k)) largeurs.set(k, police(f).widthOfTextAtSize(c, 1000) / 1000); return largeurs.get(k); }
  function imprimable(t) { for (const c of t) { if (!connu.has(c)) { let ok = true; try { polices[""].encodeText(c); } catch { ok = false; } connu.set(c, ok); } if (!connu.get(c)) return false; } return true; }
  const toile = document.createElement("canvas").getContext("2d");
  const policeToile = (f, n) => `${f.italique ? "italic " : ""}${f.gras ? "bold " : ""}${n}px Arial, Helvetica, "Liberation Sans", Roboto, sans-serif`;
  const largeur = (t, f) => { if (imprimable(t)) { let l = 0; for (const c of t) l += largeurLettre(c, f); return l * f.taille; } toile.font = policeToile(f, 100); return toile.measureText(t).width * f.taille / 100; };
  // Lettre absente de la police du PDF (nom turc, roumain…) : le morceau est dessiné, jamais transcrit.
  const dessines = new Map();
  async function dessiner(t, f) {
    const cle = policeToile(f, 1) + t;
    if (!dessines.has(cle)) dessines.set(cle, (async () => {
      const n = 96, c = document.createElement("canvas"), x = c.getContext("2d"); toile.font = policeToile(f, n);
      c.width = Math.ceil(toile.measureText(t).width) + 2; c.height = Math.ceil(n * 1.3);
      x.font = policeToile(f, n); x.fillText(t, 0, n);
      return { image: await doc.embedPng(c.toDataURL("image/png")), l: c.width / n, h: 1.3 };
    })());
    return dessines.get(cle);
  }
  const posees = new Map();
  const image = nom => { if (!posees.has(nom)) { const o = fichiers.get(nom); if (!o) throw new Error("image-absente"); posees.set(nom, doc.embedPng(o)); } return posees.get(nom); };

  // ---------- Paragraphe → lignes ----------
  // Morceaux : { t, f } texte, { saut } retour à la ligne, { img, l, h }. Les blancs suivent la règle du format : un seul, jamais en tête.
  function morceaux(p) {
    const base = { taille: 10, ...graisse(style(p.getAttribute("text:style-name"))) }; delete base.fond;
    const out = []; let blanc = true;
    const lire = (n, f) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { let t = c.data.normalize("NFC").replace(/[ \t\r\n]+/g, " ").replace(/[  ]/g, " "); if (blanc) t = t.replace(/^ /, ""); if (t) { out.push({ t, f }); blanc = t.endsWith(" "); } }
        else if (c.nodeType !== 1) continue;
        else if (c.tagName === "text:line-break") { out.push({ saut: true }); blanc = true; }
        else if (c.tagName === "text:s") { out.push({ t: " ".repeat(+c.getAttribute("text:c") || 1), f }); blanc = false; }
        else if (c.tagName === "draw:frame") { out.push({ img: c.firstElementChild.getAttribute("xlink:href").replace(/^Pictures\//, ""), l: pt(c.getAttribute("svg:width")), h: pt(c.getAttribute("svg:height")) }); blanc = false; }
        else lire(c, { ...f, ...graisse(style(c.getAttribute("text:style-name"))) });
      }
    };
    lire(p, base);
    return { base, liste: out };
  }
  function lignesDe(p, dispo) {
    const s = style(p.getAttribute("text:style-name")), { base, liste } = morceaux(p);
    const gauche = pt(s["fo:margin-left"]), retrait = pt(s["fo:text-indent"]), large = dispo - gauche;
    // Mots : suites de morceaux sans blanc ; un trait d'union permet aussi la coupure.
    const mots = []; let mot = null;
    const ajouter = (x, l) => { if (!mot) mots.push(mot = { parts: [], l: 0, blanc: 0 }); mot.parts.push({ ...x, l }); mot.l += l; };
    for (const m of liste) {
      if (m.saut) { mots.push({ saut: true }); mot = null; continue; }
      if (m.img) { ajouter(m, m.l); continue; }
      for (const b of (m.t.match(/ |[^ -]+-(?=[A-Za-zÀ-ÿ])|[^ -]+|-/g) || [])) {
        if (b === " ") { if (mot) { mot.blanc += largeur(" ", m.f); mot.espace = m.f; } else if (mots.length && !mots.at(-1).saut) mots.at(-1).blanc += largeur(" ", m.f); mot = null; }
        else { ajouter({ t: b, f: m.f }, largeur(b, m.f)); if (/-$/.test(b)) mot = null; }
      }
    }
    const lignes = []; let l = null;
    const ouvrir = () => { l = { mots: [], l: 0, place: large - (lignes.length ? 0 : retrait), retrait: lignes.length ? 0 : retrait }; };
    const fermer = fin => { l.fin = fin; lignes.push(l); ouvrir(); };
    ouvrir();
    for (const m of mots) {
      if (m.saut) { fermer(true); continue; }
      if (l.mots.length && l.l + m.l > l.place + 0.01) fermer(false);
      if (m.l > l.place && m.parts.every(x => x.t)) {   // plus large que la ligne : coupé entre deux lettres
        let reste = { parts: [], l: 0, blanc: 0 };
        for (const x of m.parts) for (const c of x.t) {
          const lc = largeur(c, x.f);
          if (reste.l + lc > l.place) { l.mots.push(reste); l.l = reste.l; fermer(false); reste = { parts: [], l: 0, blanc: 0 }; }
          const d = reste.parts.at(-1); if (d && d.f === x.f) { d.t += c; d.l += lc; } else reste.parts.push({ t: c, f: x.f, l: lc });
          reste.l += lc;
        }
        l.mots.push({ ...reste, blanc: m.blanc }); l.l = reste.l + m.blanc; continue;
      }
      l.mots.push(m); l.l += m.l + m.blanc;
    }
    fermer(true);
    const align = s["fo:text-align"] || "start";
    return lignes.map((x, i) => {
      let haut = base.taille * ASCENSION, bas = base.taille * (INTERLIGNE - ASCENSION);
      for (const m of x.mots) for (const q of m.parts) if (q.img) haut = Math.max(haut, q.h); else { haut = Math.max(haut, q.f.taille * ASCENSION); bas = Math.max(bas, q.f.taille * (INTERLIGNE - ASCENSION)); }
      const utile = x.l - (x.mots.length ? x.mots.at(-1).blanc : 0), jeu = x.place - utile, entre = x.mots.slice(0, -1).filter(m => m.blanc).length;
      return { mots: x.mots, haut, h: haut + bas, image: x.mots.some(m => m.parts.some(q => q.img)), x: gauche + x.retrait + (align === "center" ? jeu / 2 : align === "end" ? jeu : 0), plus: align === "justify" && !x.fin && entre ? jeu / entre : 0,
        avant: i ? 0 : pt(s["fo:margin-top"]), apres: i === lignes.length - 1 ? pt(s["fo:margin-bottom"]) : 0 };
    });
  }

  // ---------- Pages ----------
  let page = null, y = 0;   // y : haut du prochain élément, mesuré depuis le haut de la page
  const fond = PAGE.h - PAGE.bas, pleine = fond - PAGE.haut;
  const nouvellePage = () => { page = doc.addPage([PAGE.l, PAGE.h]); y = PAGE.haut; };
  const enHaut = () => y <= PAGE.haut + 0.01;
  async function ecrireLigne(li, x0, haut) {
    let x = x0 + li.x; const base = PAGE.h - haut - li.haut;
    for (const m of li.mots) {
      for (const q of m.parts) {
        if (q.img) page.drawImage(await image(q.img), { x, y: base, width: q.l, height: q.h });
        else {
          const { f } = q;
          if (f.fond) page.drawRectangle({ x, y: base - f.taille * 0.21, width: q.l, height: f.taille * 1.1, color: couleur(f.fond) });
          if (imprimable(q.t)) page.drawText(q.t, { x, y: base, size: f.taille, font: police(f) });
          else { const d = await dessiner(q.t, f); page.drawImage(d.image, { x, y: base - (d.h - 1) * f.taille, width: d.l * f.taille, height: d.h * f.taille }); }
          if (f.souligne) page.drawRectangle({ x, y: base - f.taille * 0.13, width: q.l + (m.blanc && m.espace?.souligne && q === m.parts.at(-1) && m !== li.mots.at(-1) ? m.blanc + li.plus : 0), height: f.taille * 0.06, color: L.rgb(0, 0, 0) });
        }
        x += q.l;
      }
      if (m.blanc) x += m.blanc + li.plus;
    }
  }
  async function paragraphe(p) {
    for (const li of lignesDe(p, PAGE.l - PAGE.gauche - PAGE.droite)) {
      if (y + li.avant + li.h > fond && !enHaut()) nouvellePage();
      if (!enHaut()) y += li.avant;
      await ecrireLigne(li, PAGE.gauche, y); y += li.h + li.apres;
    }
  }
  function mesurerTableau(t) {
    const s = style(t.getAttribute("table:style-name")), cols = [], rangs = [];
    for (const e of t.children) {
      if (e.tagName === "table:table-column") for (let i = +e.getAttribute("table:number-columns-repeated") || 1; i--;) cols.push(pt(style(e.getAttribute("table:style-name"))["style:column-width"]));
      if (e.tagName === "table:table-row") rangs.push(e);
    }
    const bords = cols.reduce((a, l) => [...a, a.at(-1) + l], [0]);
    const rows = rangs.map(r => {
      const cases = [...r.children].map((c, i) => {
        if (c.tagName !== "table:table-cell") return null;
        const cs = style(c.getAttribute("table:style-name")), marge = pt(cs["fo:padding"]), n = +c.getAttribute("table:number-columns-spanned") || 1, l = bords[i + n] - bords[i];
        const cote = k => trait(cs["fo:border-" + k] ?? cs["fo:border"]), ep = k => cote(k)?.e || 0;   // l'épaisseur du trait s'ajoute à la marge
        const lignes = [...c.children].flatMap(p => lignesDe(p, l - 2 * marge - ep("left") - ep("right")));
        return { x: bords[i], l, marge: marge + ep("left"), dessus: marge + ep("top"), vide: 2 * marge + ep("top") + ep("bottom"), lignes, h: lignes.reduce((a, x) => a + x.avant + x.h + x.apres, 0) + 2 * marge + ep("top") + ep("bottom"), rangs: +c.getAttribute("table:number-rows-spanned") || 1, milieu: cs["style:vertical-align"] === "middle", fond: cs["fo:background-color"],
          bords: { haut: cote("top"), bas: cote("bottom"), gauche: cote("left"), droite: cote("right") } };
      }).filter(Boolean);
      return { cases, h: Math.max(pt(style(r.getAttribute("table:style-name"))["style:min-row-height"]), ...cases.filter(c => c.rangs === 1).map(c => c.h), 0) };
    });
    return { nom: t.getAttribute("table:name") || "", x: PAGE.gauche + pt(s["fo:margin-left"]), avant: pt(s["fo:margin-top"]), apres: pt(s["fo:margin-bottom"]), saut: s["fo:break-before"] === "page", rows, h: rows.reduce((a, r) => a + r.h, 0) };
  }
  async function cadre(c, x0, haut, h, lignes) {
    const x = x0 + c.x, bas = PAGE.h - haut - h;
    if (c.fond) page.drawRectangle({ x, y: bas, width: c.l, height: h, color: couleur(c.fond) });
    const bord = (b, a, z) => { if (b) page.drawLine({ start: a, end: z, thickness: b.e, color: couleur(b.c) }); };
    bord(c.bords.haut, { x, y: bas + h }, { x: x + c.l, y: bas + h }); bord(c.bords.bas, { x, y: bas }, { x: x + c.l, y: bas });
    bord(c.bords.gauche, { x, y: bas }, { x, y: bas + h }); bord(c.bords.droite, { x: x + c.l, y: bas }, { x: x + c.l, y: bas + h });
    const pris = lignes.reduce((a, l) => a + l.avant + l.h + l.apres, 0); let yy = haut + c.dessus + (c.milieu ? Math.max(0, (h - c.vide - pris) / 2) : 0);
    for (const l of lignes) { yy += l.avant; await ecrireLigne(l, x + c.marge, yy); yy += l.h + l.apres; }
  }
  async function tableau(t) {
    const T = mesurerTableau(t);
    if (T.saut && page && !enHaut()) nouvellePage();
    if (!enHaut()) y += T.avant;
    // Signatures et en-tête restent d'un seul tenant.
    if (/^(Signatures|Entete|Serment)_/.test(T.nom) && y + T.h > fond && !enHaut() && T.h <= pleine) nouvellePage();
    for (const [i, r] of T.rows.entries()) {
      let reste = r.cases.map(c => c.lignes), h = r.h;
      const coupable = r.cases.every(c => c.rangs === 1 && !c.lignes.some(l => l.image)) && r.cases.some(c => c.lignes.length > 1);
      while (y + h > fond + 0.01 && (!enHaut() || coupable)) {
        if (coupable) {
          const tient = r.cases.map((c, k) => { let n = 0, pris = c.vide; for (const l of reste[k]) { pris += l.avant + l.h + l.apres; if (y + pris > fond) break; n++; } return n; });
          if (tient.some((n, k) => n || !reste[k].length) && tient.every((n, k) => n || !reste[k].length)) {
            for (const [k, c] of r.cases.entries()) { await cadre(c, T.x, y, fond - y, reste[k].slice(0, tient[k])); }
            reste = reste.map((l, k) => l.slice(tient[k]));
            h = Math.max(...r.cases.map((c, k) => c.vide + reste[k].reduce((a, l) => a + l.avant + l.h + l.apres, 0)));
          } else if (enHaut()) break;
        }
        nouvellePage();
      }
      for (const [k, c] of r.cases.entries()) await cadre(c, T.x, y, c.rangs > 1 ? T.rows.slice(i, i + c.rangs).reduce((a, x) => a + x.h, 0) : h, reste[k]);
      y += h;
    }
    y += T.apres;
  }
  const corps = xml.getElementsByTagName("office:text")[0];
  nouvellePage();
  for (const e of corps.children) { if (e.tagName === "text:p") await paragraphe(e); else if (e.tagName === "table:table") await tableau(e); }
  return doc.save();
}
