// Texte d'un PDF, retranscrit pour un téléphone : paragraphes, titres, listes, et tableaux refaits d'après leurs traits.
// Rien n'est inventé ni omis : chaque caractère du PDF se retrouve une fois, sinon la page est rendue ligne par ligne.
import { el } from "./ui.js";
import { chargerPdf } from "./pdf-vue.js";

const PUCE = /^(?:[•▪■●○◦‣–—✓✔☐☑➢➔→]|-(?=\s)|o(?=\s\S)|\d{1,2}[.)°](?=\s)|[a-zA-Z][.)](?=\s))\s*/;
const net = t => t.replace(/\s+/g, "");
const fois = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const point = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

// ---------- Traits dessinés ----------
function traits({ fnArray, argsArray }, OPS, base) {
  let m = base, pile = [], chemin = [];
  const h = [], v = []; let images = 0;
  const trait = (x0, y0, x1, y1) => {
    const [a, b, c, d] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
    if (d - b <= 3 && c - a > 6) h.push({ p: (b + d) / 2, a, b: c }); else if (c - a <= 3 && d - b > 6) v.push({ p: (a + c) / 2, a: b, b: d });
  };
  const boite = s => [Math.min(...s.map(p => p[0])), Math.min(...s.map(p => p[1])), Math.max(...s.map(p => p[0])), Math.max(...s.map(p => p[1]))];
  const peindre = contour => {
    for (const s of chemin) {
      if (s.length < 2) continue;
      const b = boite(s);
      if (b[2] - b[0] <= 3 || b[3] - b[1] <= 3) trait(...b); else if (contour) for (let i = 1; i < s.length; i++) trait(...s[i - 1], ...s[i]);
    }
  };
  fnArray.forEach((f, i) => {
    const a = argsArray[i];
    if (f === OPS.save) pile.push(m); else if (f === OPS.restore) m = pile.pop() || m; else if (f === OPS.transform) m = fois(m, a);
    else if (f === OPS.paintFormXObjectBegin) { pile.push(m); if (a?.[0]) m = fois(m, a[0]); } else if (f === OPS.paintFormXObjectEnd) m = pile.pop() || m;
    else if (f === OPS.constructPath) {
      const [ops, c] = a; let k = 0;
      const p = (x, y) => point(m, x, y);
      for (const o of ops) {
        if (o === OPS.rectangle) { const [x, y, w, t] = c.slice(k, k += 4); chemin.push([p(x, y), p(x + w, y), p(x + w, y + t), p(x, y + t), p(x, y)]); }
        else if (o === OPS.moveTo) chemin.push([p(c[k++], c[k++])]);
        else if (o === OPS.lineTo) { const q = p(c[k++], c[k++]); chemin.length ? chemin.at(-1).push(q) : chemin.push([q]); }
        else if (o === OPS.curveTo) k += 6; else if (o === OPS.curveTo2 || o === OPS.curveTo3) k += 4;
        else if (o === OPS.closePath && chemin.length) chemin.at(-1).push(chemin.at(-1)[0]);
      }
    } else if ([OPS.stroke, OPS.closeStroke].includes(f)) { peindre(true); chemin = []; }
    else if ([OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(f)) { peindre(true); chemin = []; }
    else if (f === OPS.fill || f === OPS.eoFill) { peindre(false); chemin = []; } else if (f === OPS.endPath) chemin = [];
    else if ([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject].includes(f) && Math.abs(m[0] * m[3] - m[1] * m[2]) > 2500) images++;
  });
  return { h: souder(h), v: souder(v), images };
}
// Traits bout à bout ou superposés : un seul.
function souder(l) {
  const r = [];
  for (const t of l.sort((x, y) => x.p - y.p || x.a - y.a)) {
    const m = r.find(u => Math.abs(u.p - t.p) < 2 && t.a <= u.b + 2 && t.b >= u.a - 2);
    if (m) { m.a = Math.min(m.a, t.a); m.b = Math.max(m.b, t.b); } else r.push({ ...t });
  }
  return r;
}

// ---------- Tableaux tracés ----------
const distincts = l => l.sort((a, b) => a - b).reduce((r, x) => (r.length && x - r.at(-1) < 3 ? r : [...r, x]), []);
export function tableauxTraces(h, v) {
  const tous = [...h.map(t => ({ ...t, h: true })), ...v], groupe = tous.map((_, i) => i);
  const chef = i => (groupe[i] === i ? i : (groupe[i] = chef(groupe[i])));
  tous.forEach((a, i) => tous.forEach((b, j) => { if (a.h && !b.h && b.p >= a.a - 3 && b.p <= a.b + 3 && a.p >= b.a - 3 && a.p <= b.b + 3) groupe[chef(i)] = chef(j); }));
  const paquets = Map.groupBy ? Map.groupBy(tous, (_, i) => chef(i)) : tous.reduce((m, t, i) => m.set(chef(i), [...(m.get(chef(i)) || []), t]), new Map());
  const r = [];
  for (const p of paquets.values()) {
    const H = p.filter(t => t.h), V = p.filter(t => !t.h);
    if (H.length < 2 || !V.length) continue;
    const xs = distincts([...V.map(t => t.p), Math.min(...H.map(t => t.a)), Math.max(...H.map(t => t.b))]), ys = distincts([...H.map(t => t.p), Math.min(...V.map(t => t.a)), Math.max(...V.map(t => t.b))]);
    const nx = xs.length - 1, ny = ys.length - 1;
    if (nx < 1 || ny < 1 || nx * ny < 2 || nx * ny > 4000) continue;
    const lot = Array.from({ length: nx * ny }, (_, i) => i), tete = i => (lot[i] === i ? i : (lot[i] = tete(lot[i])));
    const couvre = (l, pos, x) => l.some(t => Math.abs(t.p - pos) < 3 && t.a <= x && t.b >= x);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x, mx = (xs[x] + xs[x + 1]) / 2, my = (ys[y] + ys[y + 1]) / 2;
      if (x + 1 < nx && !couvre(V, xs[x + 1], my)) lot[tete(i)] = tete(i + 1);
      if (y + 1 < ny && !couvre(H, ys[y + 1], mx)) lot[tete(i)] = tete(i + nx);
    }
    const cellules = new Map();
    for (let i = 0; i < nx * ny; i++) { const t = tete(i), x = i % nx, y = (i / nx) | 0, c = cellules.get(t) || { x0: x, y0: y, x1: x, y1: y, n: 0 }; c.n++; c.x0 = Math.min(c.x0, x); c.y0 = Math.min(c.y0, y); c.x1 = Math.max(c.x1, x); c.y1 = Math.max(c.y1, y); cellules.set(t, c); }
    const l = [...cellules.values()];
    // Une cellule en L n'est pas un tableau : on laisse le texte se lire ligne à ligne.
    if (l.length < 2 || l.some(c => c.n !== (c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1))) continue;
    r.push({ haut: ys[0], bas: ys[ny], gauche: xs[0], droite: xs[nx], ny, cellules: l.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).map(c => ({ ...c, gauche: xs[c.x0], droite: xs[c.x1 + 1], haut: ys[c.y0], bas: ys[c.y1 + 1] })) });
  }
  // Un tableau posé dans la cellule d'un autre est déjà lu par celui qui l'entoure.
  return r.filter(a => !r.some(b => b !== a && b.gauche <= a.gauche + 1 && b.droite >= a.droite - 1 && b.haut <= a.haut + 1 && b.bas >= a.bas - 1));
}

// ---------- Texte ----------
function lignes(items) {
  const l = [];
  for (const t of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const d = l.findLast(x => Math.abs(x.y - t.y) < Math.max(2, Math.min(x.t, t.t) * 0.45));
    if (d) { d.items.push(t); d.t = Math.max(d.t, t.t); } else l.push({ y: t.y, t: t.t, items: [t] });
  }
  for (const x of l) {
    x.items.sort((a, b) => a.x - b.x); x.segments = [];
    for (const t of x.items) {
      const s = x.segments.at(-1);
      if (s && t.x - s.b < Math.max(9, t.t * 1.3)) { s.texte += (t.x - s.b > t.t * 0.16 && !/\s$/.test(s.texte) && !/^\s/.test(t.s) ? " " : "") + t.s; s.b = Math.max(s.b, t.x + t.l); s.gras = s.gras && t.gras; }
      else x.segments.push({ a: t.x, b: t.x + t.l, texte: t.s, gras: t.gras });
    }
    x.a = x.segments[0].a; x.b = Math.max(...x.segments.map(s => s.b)); x.gras = x.segments.every(s => s.gras); x.texte = x.segments.map(s => s.texte.trim()).join("  ");
  }
  return l.sort((a, b) => a.y - b.y);
}

function paragraphes(l, corps) {
  const r = []; let d = null, avant = null;
  const droite = Math.max(...l.map(x => x.b)), gauche = Math.min(...l.map(x => x.a));
  for (const x of l) {
    const texte = x.texte.trim(); if (!texte) continue;
    const titre = x.t >= corps * 1.18 && texte.length < 160, puce = PUCE.test(texte);
    const suite = d && avant && !puce && titre === d.titre && x.gras === d.gras && x.y - avant.y < Math.max(x.t, avant.t) * 1.65 && (titre || avant.b > gauche + (droite - gauche) * 0.72) && !(titre ? false : /[:;]$/.test(d.texte));
    if (suite) d.texte += (/[-‐]$/.test(d.texte) ? "" : " ") + texte; else r.push(d = { titre, puce, gras: x.gras, texte });
    avant = x;
  }
  const sortie = [];
  for (const p of r) {
    const e = el(p.titre ? "h3" : "p", { classe: p.puce ? "puce" : "" });
    e.append(p.gras && !p.titre ? el("strong", { texte: p.texte }) : p.texte); sortie.push(e);
  }
  return sortie;
}

// Colonnes sans trait : des blancs verticaux traversent plusieurs lignes de suite.
const libres = x => x.segments.slice(1).map((s, i) => [x.segments[i].b, s.a]);
function suiteEnColonnes(l, i) {
  let g = libres(l[i]), fin = i + 1, doubles = 1;
  const s = l[i + 1], decalees = !g.length && s && s.segments.length === 1 && s.y - l[i].y < l[i].t;
  // Colonnes dont les lignes ne sont pas à la même hauteur : deux lignes voisines, l'une à côté de l'autre.
  if (decalees) { const [a, b] = [l[i], s].sort((x, y) => x.a - y.a); if (b.a - a.b >= 9) g = [[a.b, b.a]]; }
  if (!g.length) return null;
  for (; fin < l.length; fin++) {
    const x = l[fin]; if (x.y - l[fin - 1].y > Math.max(x.t, l[fin - 1].t) * 4) break;
    const n = g.map(([a, b]) => { let r = [a, b]; for (const s of x.segments) { if (s.b <= a + 1 || s.a >= b - 1) continue; if (s.a <= a && s.b >= b) return null; r = s.a > a ? [r[0], Math.min(r[1], s.a)] : [Math.max(r[0], s.b), r[1]]; } return r[1] - r[0] >= 7 ? r : null; }).filter(Boolean);
    if (!n.length) break;
    g = n; if (x.segments.length > 1) doubles++;
  }
  if (decalees) { const m = (g[0][0] + g[0][1]) / 2, bloc = l.slice(i, fin), aGauche = bloc.filter(x => x.a < m).length; return aGauche >= 3 && bloc.length - aGauche >= 3 ? { fin, bords: [m] } : null; }
  return doubles >= 2 ? { fin, bords: g.map(([a, b]) => (a + b) / 2) } : null;
}
function enBlocs(items, corps) {
  const l = lignes(items), r = []; let simple = [];
  const vider = () => { if (simple.length) r.push(...paragraphes(simple, corps)); simple = []; };
  for (let i = 0; i < l.length;) {
    const s = suiteEnColonnes(l, i);
    if (!s) { simple.push(l[i++]); continue; }
    vider();
    const bloc = l.slice(i, s.fin), col = x => s.bords.filter(b => x > b).length, n = s.bords.length + 1;
    const parLigne = bloc.map(x => { const c = Array.from({ length: n }, () => []); for (const t of x.items) c[col(t.x + t.l / 2)].push(t); return { x, c }; });
    const pleines = parLigne.filter(p => p.c.filter(k => k.length).length > 1).length, plusCourte = Math.min(...Array.from({ length: n }, (_, k) => parLigne.filter(p => p.c[k].length).length));
    const long = bloc.flatMap(x => x.segments).reduce((a, x) => a + x.texte.length, 0) / bloc.flatMap(x => x.segments).length;
    if (pleines >= plusCourte * 0.6 && long < 48) {
      // Lignes en regard : un tableau sans traits. Une ligne dont la première colonne est vide continue la précédente.
      const rangs = [];
      for (const p of parLigne) { const d = rangs.at(-1), serre = d && p.x.y - d.y < p.x.t * 1.5; if (d && serre && (!p.c[0].length || p.c.slice(1).every(k => !k.length))) { p.c.forEach((k, j) => d.c[j].push(...k)); d.y = p.x.y; } else rangs.push({ y: p.x.y, c: p.c }); }
      r.push(el("table", {}, rangs.map(x => el("tr", {}, x.c.map(k => el("td", {}, k.length ? paragraphes(lignes(k), corps) : []))))));
    } else for (let k = 0; k < n; k++) { const t = parLigne.flatMap(p => p.c[k]); if (t.length) r.push(...enBlocs(t, corps)); }
    i = s.fin;
  }
  vider();
  return r;
}

// items : [{ s, x, y (ligne de base, vers le bas), l, t (taille), gras }]. Rend les éléments de la page.
export function composerPage(items, h = [], v = []) {
  const utiles = items.filter(t => t.s.trim());
  if (!utiles.length) return [];
  const poids = new Map(); for (const t of utiles) { const k = Math.round(t.t * 2) / 2; poids.set(k, (poids.get(k) || 0) + t.s.length); }
  const corps = [...poids].sort((a, b) => b[1] - a[1])[0][0], restants = new Set(utiles), blocs = [];
  const dedans = (t, c) => { const x = t.x + t.l / 2, y = t.y - t.t * 0.3; return x >= c.gauche && x <= c.droite && y >= c.haut && y <= c.bas; };
  for (const tab of tableauxTraces(h, v)) {
    if (!utiles.some(t => dedans(t, tab))) continue;
    const trs = Array.from({ length: tab.ny }, () => el("tr"));
    for (const c of tab.cellules) {
      const pris = [...restants].filter(t => dedans(t, c)); pris.forEach(t => restants.delete(t));
      trs[c.y0].append(el("td", { colSpan: c.x1 - c.x0 + 1, rowSpan: c.y1 - c.y0 + 1 }, pris.length ? enBlocs(pris, corps) : []));
    }
    blocs.push({ y: tab.haut, bas: tab.bas, e: [el("table", {}, trs)] });
  }
  blocs.sort((a, b) => a.y - b.y);
  const sortie = []; let reste = [...restants];
  for (const b of blocs) { const avant = reste.filter(t => t.y < b.bas && t.y <= b.y + t.t); reste = reste.filter(t => !avant.includes(t)); if (avant.length) sortie.push(...enBlocs(avant, corps)); sortie.push(...b.e); }
  if (reste.length) sortie.push(...enBlocs(reste, corps));
  // Contrôle : autant de caractères à l'arrivée qu'au départ. Sinon, les lignes telles quelles.
  const tri = t => [...net(t)].sort().join("");
  return tri(sortie.map(e => e.textContent).join("")) === tri(utiles.map(t => t.s).join("")) ? sortie : lignes(utiles).map(x => el("p", { texte: x.texte }));
}

// Rend { corps, pages, images, vides } : le texte de tout le document, et les numéros des pages à voir dans l'original.
export async function lireTexte(octets) {
  const lib = await chargerPdf(), doc = await lib.getDocument({ data: octets.slice(), isEvalSupported: false }).promise;
  const corps = el("div"), images = [], vides = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n), base = page.getViewport({ scale: 1 }).transform, ops = await page.getOperatorList(), { items } = await page.getTextContent();
      const gras = nom => { try { const f = page.commonObjs.get(nom); return !!f && (f.bold || f.black || /bold|black|heavy/i.test(f.name || "")); } catch { return false; } };
      const t = items.filter(i => i.str).map(i => { const m = fois(base, i.transform); return { s: i.str, x: m[4], y: m[5], l: i.width, t: Math.hypot(m[2], m[3]) || 10, gras: gras(i.fontName) }; });
      const tr = traits(ops, lib.OPS, base), e = composerPage(t, tr.h, tr.v);
      if (doc.numPages > 1 && n > 1) corps.append(el("hr"));
      corps.append(...e);
      if (!e.length) vides.push(n); else if (tr.images) images.push(n);
      page.cleanup();
    }
    return { corps, pages: doc.numPages, images, vides };
  } finally { await doc.destroy(); }
}
