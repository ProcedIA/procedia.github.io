// Dessin du plan sur une toile : déplacement, zoom, rues, bâtiments, noms, caméras. Aucun appel au réseau.
import { desserrer } from "../geo.js";
import { ANGLES, SANS_DETENTEUR } from "./cameras.js";

const merX = lon => (lon + 180) / 360, merY = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const lonDe = x => x * 360 - 180, latDe = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
const ZMIN = 7, ZMAX = 20;
export const COULEURS = {
  light: { fond: "#f4f1ea", 20: "#a9d3ee", 21: "#d5cabd", 22: "#cfe3c0", 23: "#e0edcf", 24: "#ebe6de", 25: "#e6dfe9", bord: "#b9a998", route: "#ffffff", contour: "#b7aea2", 1: "#f2a65e", 2: "#f7c777", 3: "#fbe59a", 7: "#a58f74", 8: "#7d7d88", eau: "#7bb7dc", limite: "#c9191e", texte: "#2b2b2b", halo: "#ffffff" },
  dark: { fond: "#1b1d22", 20: "#20415a", 21: "#3a3b43", 22: "#22322a", 23: "#26362a", 24: "#23252b", 25: "#2a2733", bord: "#55565f", route: "#5a5d68", contour: "#14151a", 1: "#b8742f", 2: "#a8843a", 3: "#8d7d44", 7: "#75674f", 8: "#8a8a96", eau: "#3d7396", limite: "#ff5655", texte: "#eeeeee", halo: "#15161a" },
};
// classe : [zoom minimal, largeur au zoom 16]
const LARGEURS = { 7: [14, 1.6], 6: [14, 3.5], 5: [12.5, 7], 4: [11, 8], 3: [9, 9], 2: [8, 10], 1: [7, 11] };

// Une fois pour toutes : coordonnées projetées, rectangle de chaque objet (pour n'écrire que ce qui se voit).
export function preparer(plan) {
  const couches = new Map(), b = [Infinity, Infinity, -Infinity, -Infinity];
  const anneau = a => { const d = desserrer(a), r = new Float64Array(d.length); for (let i = 0; i < d.length; i += 2) { r[i] = merX(d[i] / 1e6); r[i + 1] = merY(d[i + 1] / 1e6); } return r; };
  const poser = (c, traits, nom = "") => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const t of traits) for (let i = 0; i < t.length; i += 2) { if (t[i] < x0) x0 = t[i]; if (t[i] > x1) x1 = t[i]; if (t[i + 1] < y0) y0 = t[i + 1]; if (t[i + 1] > y1) y1 = t[i + 1]; }
    if (!couches.has(c)) couches.set(c, []); couches.get(c).push({ traits, nom, x0, y0, x1, y1 }); return [x0, y0, x1, y1];
  };
  for (const [c, n, g] of plan.lignes) poser(c, [anneau(g)], n < 0 ? "" : plan.noms[n]);
  for (const [c, l] of plan.surfaces) poser(c, l.map(anneau));
  for (const c of plan.communes) { const r = poser(40, c.anneaux.map(anneau), c.nom); b[0] = Math.min(b[0], r[0]); b[1] = Math.min(b[1], r[1]); b[2] = Math.max(b[2], r[2]); b[3] = Math.max(b[3], r[3]); }
  const points = plan.points.map(([c, t, , x, y]) => ({ c, t, x: merX(x / 1e6), y: merY(y / 1e6) })).sort((a, d) => a.c - d.c);
  // Le cœur : l'endroit le plus bâti, montré à l'ouverture (une grande commune n'est parfois que forêt).
  const cases = new Map(), pas = 4e-5; let coeur = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], plein = 0;
  for (const o of couches.get(21) || []) { const k = Math.floor(o.x0 / pas) + ":" + Math.floor(o.y0 / pas), n = (cases.get(k) || 0) + 1; cases.set(k, n); if (n > plein) { plein = n; coeur = [(Math.floor(o.x0 / pas) + 0.5) * pas, (Math.floor(o.y0 / pas) + 0.5) * pas]; } }
  return { couches, points, cadre: b, coeur: plein ? coeur : null };
}

export function creerToile(toile, { surClic = () => {}, theme = () => "light" } = {}) {
  const cx = toile.getContext("2d");
  let prep = null, cameras = [], choisie = "", cochees = new Set(), repere = null, vue = { x: merX(2.5), y: merY(46.6), z: ZMIN }, l = 0, h = 0, dpr = 1, demande = 0;
  const ech = () => 256 * 2 ** vue.z;
  const ecran = (x, y) => [(x - vue.x) * ech() + l / 2, (y - vue.y) * ech() + h / 2];
  const monde = (px, py) => [vue.x + (px - l / 2) / ech(), vue.y + (py - h / 2) / ech()];
  const tracer = () => { if (!demande) demande = requestAnimationFrame(() => { demande = 0; dessiner(); }); };
  function tailler() {
    const r = toile.getBoundingClientRect(); dpr = window.devicePixelRatio || 1; l = r.width; h = r.height;
    if (!l || !h) return false;
    const w = Math.round(l * dpr), k = Math.round(h * dpr); if (toile.width !== w || toile.height !== k) { toile.width = w; toile.height = k; } return true;
  }
  function dessiner() {
    if (!tailler()) return;
    const co = COULEURS[theme()] || COULEURS.light, e = ech(), z = vue.z;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.fillStyle = co.fond; cx.fillRect(0, 0, l, h);
    if (prep) {
      const [vx0, vy0] = monde(-20, -20), [vx1, vy1] = monde(l + 20, h + 20), ox = l / 2 - vue.x * e, oy = h / 2 - vue.y * e, mini = 1.2 / e;
      const visibles = (c, petit) => (prep.couches.get(c) || []).filter(o => o.x1 >= vx0 && o.x0 <= vx1 && o.y1 >= vy0 && o.y0 <= vy1 && (!petit || o.x1 - o.x0 > mini || o.y1 - o.y0 > mini));
      const chemin = (objets, ferme) => { cx.beginPath(); for (const o of objets) for (const t of o.traits) { cx.moveTo(t[0] * e + ox, t[1] * e + oy); for (let i = 2; i < t.length; i += 2) cx.lineTo(t[i] * e + ox, t[i + 1] * e + oy); if (ferme) cx.closePath(); } };
      // Chaque surface est remplie à part : deux surfaces qui se recouvrent ne doivent pas s'annuler.
      const remplir = (c, zmin) => { if (z < zmin) return; cx.fillStyle = co[c]; for (const o of visibles(c, true)) { chemin([o], true); cx.fill("evenodd"); } };
      const trait = (c, coul, larg, tirets = []) => { const v = visibles(c, true); if (!v.length) return; chemin(v); cx.setLineDash(tirets); cx.strokeStyle = coul; cx.lineWidth = larg; cx.stroke(); cx.setLineDash([]); };
      cx.lineJoin = cx.lineCap = "round";
      remplir(24, 11); remplir(25, 11); remplir(22, 8); remplir(23, 12); remplir(20, 7);
      if (z >= 12) trait(10, co.eau, 1); trait(9, co.eau, Math.max(1, z - 10)); trait(11, co.eau, 1.5);
      if (z >= 14.5) { cx.fillStyle = co[21]; const v = visibles(21, true); for (const o of v) { chemin([o], true); cx.fill("evenodd"); } if (z >= 16) { chemin(v, true); cx.strokeStyle = co.bord; cx.lineWidth = 0.6; cx.stroke(); } }
      trait(12, co[8], Math.max(2, 30 * 2 ** (z - 16)));
      const large = c => Math.max(c <= 4 ? 1.4 : 1, LARGEURS[c][1] * 2 ** ((z - 16) * 0.75)), ordre = [7, 6, 5, 4, 3, 2, 1].filter(c => z >= LARGEURS[c][0]);
      if (z >= 13) for (const c of ordre) if (c !== 7) trait(c, co.contour, large(c) + 1.6);
      for (const c of ordre) trait(c, c === 7 ? co[7] : c <= 3 ? co[c] : z < 13 ? co.contour : co.route, large(c), c === 7 ? [4, 3] : []);
      if (z >= 11) trait(8, co[8], 1.6, [6, 3]);
      trait(40, co.limite, 1.6, [9, 5]);
      ecrire(co, z, visibles);
    }
    if (repere) { const [x, y] = ecran(repere.x, repere.y); cx.strokeStyle = co.limite; cx.lineWidth = 2; cx.beginPath(); cx.arc(x, y, 9, 0, 7); cx.moveTo(x - 14, y); cx.lineTo(x + 14, y); cx.moveTo(x, y - 14); cx.lineTo(x, y + 14); cx.stroke(); }
    for (const c of [...cameras].sort((a, b) => (a.id === choisie) - (b.id === choisie))) camera(c, co);
  }
  // Noms : chacun réserve sa place, aucun n'en recouvre un autre ni ne sort de la toile.
  function ecrire(co, z, visibles) {
    const pris = [];
    const poser = (t, x, y, taille, gras, angle = 0) => {
      cx.font = `${gras ? "600 " : ""}${taille}px system-ui, sans-serif`;
      const w = cx.measureText(t).width, lw = Math.abs(Math.cos(angle)) * w + Math.abs(Math.sin(angle)) * taille + 4, lh = Math.abs(Math.sin(angle)) * w + Math.abs(Math.cos(angle)) * taille + 4;
      const r = [x - lw / 2, y - lh / 2, x + lw / 2, y + lh / 2];
      if (r[0] < 2 || r[1] < 2 || r[2] > l - 2 || r[3] > h - 2 || pris.some(p => r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1])) return false;
      pris.push(r); cx.save(); cx.translate(x, y); cx.rotate(angle); cx.textAlign = "center"; cx.textBaseline = "middle"; cx.lineWidth = 3; cx.strokeStyle = co.halo; cx.strokeText(t, 0, 0); cx.fillStyle = co.texte; cx.fillText(t, 0, 0); cx.restore(); return true;
    };
    const ici = c => prep.points.filter(p => p.c === c).map(p => ({ ...p, s: ecran(p.x, p.y) })).filter(p => p.s[0] > 0 && p.s[0] < l && p.s[1] > 0 && p.s[1] < h);
    if (z < 15.5) for (const p of ici(30)) poser(p.t, p.s[0], p.s[1], 14, true);
    if (z >= 12.5) for (const p of ici(31)) poser(p.t, p.s[0], p.s[1], 12, true);
    for (const c of [1, 2, 3, 4, 5, 6, 9].filter(k => z >= (k === 9 ? 11 : k <= 3 ? 13 : k <= 4 ? 14 : 15))) {
      const deja = new Map();
      for (const o of visibles(c, true)) {
        if (!o.nom) continue;
        let m = 0, s = null;   // le plus long morceau droit, à l'écran
        for (const t of o.traits) for (let i = 0; i + 3 < t.length; i += 2) { const a = ecran(t[i], t[i + 1]), b = ecran(t[i + 2], t[i + 3]), d = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (d > m && x > 0 && x < l && y > 0 && y < h) { m = d; s = [x, y, Math.atan2(b[1] - a[1], b[0] - a[0])]; } }
        if (!s || m < o.nom.length * (z >= 16.5 ? 3.2 : 4.5)) continue;
        if ((deja.get(o.nom) || []).some(q => Math.hypot(q[0] - s[0], q[1] - s[1]) < 260)) continue;
        let g = s[2]; if (g > Math.PI / 2) g -= Math.PI; if (g < -Math.PI / 2) g += Math.PI;
        if (poser(o.nom, s[0], s[1], 11.5, false, g)) deja.set(o.nom, [...(deja.get(o.nom) || []), s]);
      }
    }
    if (z >= 16) for (const p of ici(32)) poser(p.t, p.s[0], p.s[1], 11, false);
    if (z >= 17.5) for (const p of ici(33)) poser(p.t, p.s[0], p.s[1], 10, false);
  }
  function camera(c, co) {
    const [x, y] = ecran(c.x, c.y); if (x < -30 || y < -30 || x > l + 30 || y > h + 30) return;
    const r = c.id === choisie ? 10 : 7.5, coul = c.couleur;
    if (c.direction) {
      const tout = c.direction === "T", a = (ANGLES[c.direction] - 90) * Math.PI / 180;
      cx.globalAlpha = 0.35; cx.fillStyle = coul; cx.beginPath(); if (tout) cx.arc(x, y, 20, 0, 7); else { cx.moveTo(x, y); cx.arc(x, y, 30, a - 0.5, a + 0.5); } cx.fill(); cx.globalAlpha = 1;
    }
    cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fillStyle = coul; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = cochees.has(c.id) ? co.limite : "#ffffff"; cx.stroke();
    if (c.id === choisie) { cx.beginPath(); cx.arc(x, y, r + 4, 0, 7); cx.lineWidth = 2; cx.strokeStyle = co.texte; cx.stroke(); }
  }
  const sous = (px, py) => { let m = 15, r = null; for (const c of cameras) { const [x, y] = ecran(c.x, c.y), d = Math.hypot(x - px, y - py); if (d < m) { m = d; r = c.id; } } return r; };
  const borner = () => { vue.z = Math.min(ZMAX, Math.max(ZMIN, vue.z)); if (prep) { const [a, b, c, d] = prep.cadre, m = 0.2 * Math.max(c - a, d - b); vue.x = Math.min(c + m, Math.max(a - m, vue.x)); vue.y = Math.min(d + m, Math.max(b - m, vue.y)); } };
  function zoomer(dz, px = l / 2, py = h / 2) { const [x, y] = monde(px, py); vue.z = Math.min(ZMAX, Math.max(ZMIN, vue.z + dz)); vue.x = x - (px - l / 2) / ech(); vue.y = y - (py - h / 2) / ech(); borner(); tracer(); }
  function bouger(dx, dy) { vue.x += dx / ech(); vue.y += dy / ech(); borner(); tracer(); }
  function toutVoir() { if (!prep || !tailler()) return; const [a, b, c, d] = prep.cadre; vue = { x: (a + c) / 2, y: (b + d) / 2, z: Math.log2(Math.min((l - 30) / (c - a), (h - 30) / (d - b)) / 256) }; borner(); tracer(); }

  function ouvrir() { if (!prep) return; toutVoir(); if (prep.coeur && vue.z < 14) { vue = { x: prep.coeur[0], y: prep.coeur[1], z: 14 }; borner(); } tracer(); }

  const doigts = new Map(); let parcours = 0, ecart = 0;
  const place = ev => { const r = toile.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  toile.addEventListener("pointerdown", ev => { try { toile.setPointerCapture(ev.pointerId); } catch { /* pointeur d'essai */ } doigts.set(ev.pointerId, place(ev)); parcours = doigts.size > 1 ? 99 : 0; ecart = 0; });
  toile.addEventListener("pointermove", ev => {
    const avant = doigts.get(ev.pointerId); if (!avant) return;
    const p = place(ev); doigts.set(ev.pointerId, p); parcours += Math.hypot(p[0] - avant[0], p[1] - avant[1]);
    if (doigts.size === 1) { if (parcours > 4) bouger(avant[0] - p[0], avant[1] - p[1]); }
    else { const [a, b] = [...doigts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (ecart) zoomer(Math.log2(d / ecart), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); ecart = d; }
  });
  const lever = ev => { const p = doigts.get(ev.pointerId); doigts.delete(ev.pointerId); ecart = 0; if (p && ev.type === "pointerup" && parcours <= 4 && !doigts.size) { const [x, y] = monde(...p); surClic({ lon: lonDe(x), lat: latDe(y), camera: sous(...p) }); } };
  toile.addEventListener("pointerup", lever); toile.addEventListener("pointercancel", lever);
  toile.addEventListener("wheel", ev => { ev.preventDefault(); zoomer(Math.max(-0.6, Math.min(0.6, -ev.deltaY * (ev.deltaMode ? 0.06 : 0.0025))), ...place(ev)); }, { passive: false });
  toile.addEventListener("keydown", ev => { const t = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[ev.key]; if (t) { ev.preventDefault(); bouger(...t); } else if (ev.key === "+" || ev.key === "=") zoomer(0.5); else if (ev.key === "-") zoomer(-0.5); });
  let vueFaite = false;
  new ResizeObserver(() => { if (!toile.getBoundingClientRect().width) return; if (!vueFaite && prep) { vueFaite = true; ouvrir(); } else tracer(); }).observe(toile);

  return {
    plan(p) { prep = p ? preparer(p) : null; vueFaite = false; if (prep && toile.getBoundingClientRect().width) { vueFaite = true; ouvrir(); } else tracer(); },
    cameras(liste, coches = new Set(), couleurDe = () => SANS_DETENTEUR) { cameras = liste.map(c => ({ id: c.id, couleur: couleurDe(c.id), direction: c.direction, x: merX(c.lon), y: merY(c.lat) })); cochees = coches; tracer(); },
    choisir(id) { choisie = id || ""; tracer(); },
    repere(p) { repere = p ? { x: merX(p.lon), y: merY(p.lat) } : null; tracer(); },
    aller(lon, lat, z = 17) { vueFaite = true; vue = { x: merX(lon), y: merY(lat), z: Math.max(vue.z, z) }; borner(); tracer(); },
    vue: () => ({ lon: lonDe(vue.x), lat: latDe(vue.y), z: vue.z }),
    position: (lon, lat) => ecran(merX(lon), merY(lat)),
    zoomer, toutVoir, tracer, dessiner,
  };
}
