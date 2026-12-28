// Signature manuscrite : tracée au stylet (tablette graphique), au doigt (pavé tactile, écran) ou à la souris.
// C'est une image de la signature, pas une signature électronique certifiée. Elle n'est jamais enregistrée :
// elle ne vit que le temps de l'export.

const ENCRE = "#10206a";

// Boîte englobante des traits, avec une marge. null si rien n'est tracé.
export function cadreDesTraits(traits, marge = 6) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of traits || []) for (const p of t) {
    if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y;
  }
  if (x0 === Infinity) return null;
  return { x: x0 - marge, y: y0 - marge, w: Math.max(1, x1 - x0) + 2 * marge, h: Math.max(1, y1 - y0) + 2 * marge };
}

// Traits ramenés à l'origine de leur cadre : { w, h, traits }.
export function rogner(traits, marge = 6) {
  const c = cadreDesTraits(traits, marge);
  if (!c) return null;
  return { w: c.w, h: c.h, traits: traits.filter(t => t.length).map(t => t.map(p => ({ x: p.x - c.x, y: p.y - c.y, e: p.e }))) };
}

// Largeur du trait selon la pression du stylet (0 à 1) ; sans pression connue (souris), trait régulier.
export const epaisseur = pression => (pression > 0 && pression < 1 ? 1.2 + 2.2 * pression : 2);

// Signature rognée → opérateurs PDF qui la dessinent dans un cadre (unités PDF, origine en bas à gauche).
export function traitsEnPdf(sig, cadre) {
  if (!sig || !sig.traits.length) return "";
  const k = Math.min(cadre.w / sig.w, cadre.h / sig.h);
  const dx = cadre.x + (cadre.w - sig.w * k) / 2, dy = cadre.y + (cadre.h - sig.h * k) / 2;
  const X = p => (dx + p.x * k).toFixed(2), Y = p => (dy + (sig.h - p.y) * k).toFixed(2);
  let ops = `q 0.063 0.125 0.416 RG 1 J 1 j ${Math.max(0.5, 2 * k).toFixed(2)} w\n`;
  for (const t of sig.traits) {
    ops += `${X(t[0])} ${Y(t[0])} m`;
    if (t.length === 1) ops += ` ${X(t[0])} ${Y(t[0])} l`;
    for (let i = 1; i < t.length; i++) ops += ` ${X(t[i])} ${Y(t[i])} l`;
    ops += " S\n";
  }
  return ops + "Q\n";
}

function dessiner(ctx, traits, echelle = 1) {
  ctx.strokeStyle = ENCRE; ctx.fillStyle = ENCRE; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const t of traits) {
    if (t.length === 1) { ctx.beginPath(); ctx.arc(t[0].x * echelle, t[0].y * echelle, echelle, 0, 2 * Math.PI); ctx.fill(); continue; }
    for (let i = 1; i < t.length; i++) {
      ctx.beginPath(); ctx.lineWidth = (t[i].e || 2) * echelle;
      ctx.moveTo(t[i - 1].x * echelle, t[i - 1].y * echelle); ctx.lineTo(t[i].x * echelle, t[i].y * echelle); ctx.stroke();
    }
  }
}

// Signature rognée → image PNG à fond transparent (aperçu, impression, .odt).
export function imageDeSignature(sig, echelle = 2) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(sig.w * echelle); c.height = Math.ceil(sig.h * echelle);
  dessiner(c.getContext("2d"), sig.traits, echelle);
  return c.toDataURL("image/png");
}

// Zone de signature posée sur un <canvas>. Événements « pointer » : stylet, doigt et souris d'un même geste.
// tourne (téléphone) : dit si la zone est affichée tournée d'un quart de tour vers la droite, pour rester en largeur quand la page
// est en hauteur. Les points sont toujours gardés dans le sens de la zone, jamais dans celui de l'écran.
export function creerPad(toile, { surChange, tourne = null } = {}) {
  let traits = [], trait = null, sens = !!tourne?.();
  const ctx = toile.getContext("2d");
  const taille = () => { const r = toile.getBoundingClientRect(); return tourne?.() ? { l: r.height, h: r.width } : { l: r.width, h: r.height }; };
  // Téléphone basculé en cours de route : ce qui est déjà tracé est réduit s'il ne tient plus dans la zone.
  const contenir = ({ l, h }) => {
    const c = cadreDesTraits(traits, 2), k = c ? Math.min(1, l / (c.x + c.w), h / (c.y + c.h)) : 1;
    if (k < 1) traits = traits.map(t => t.map(p => ({ x: p.x * k, y: p.y * k, e: p.e })));
  };
  const ajuster = () => {
    const r = taille(), d = window.devicePixelRatio || 1;
    if (!r.l) return;
    if (tourne) { if (tourne() !== sens) { sens = tourne(); lever(); } contenir(r); }
    toile.width = Math.round(r.l * d); toile.height = Math.round(r.h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    dessiner(ctx, traits);
  };
  const point = e => { const r = toile.getBoundingClientRect(); return { ...(tourne?.() ? { x: e.clientY - r.top, y: r.right - e.clientX } : { x: e.clientX - r.left, y: e.clientY - r.top }), e: epaisseur(e.pressure) }; };
  const poser = e => {
    if (e.button > 0) return;
    e.preventDefault();
    if ((tourne && tourne() !== sens) || !toile.width || Math.abs(toile.width - taille().l * (window.devicePixelRatio || 1)) > 2) ajuster();
    try { toile.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
    trait = [point(e)]; traits.push(trait);
    dessiner(ctx, [trait]);
  };
  const tracer = e => {
    if (!trait) return;
    e.preventDefault();
    if (tourne && tourne() !== sens) return ajuster();
    const suite = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
    for (const ev of suite.length ? suite : [e]) {
      trait.push(point(ev));
      dessiner(ctx, [trait.slice(-2)]);
    }
  };
  function lever() { if (trait) { trait = null; if (surChange) surChange(); } }
  toile.addEventListener("pointerdown", poser);
  toile.addEventListener("pointermove", tracer);
  toile.addEventListener("pointerup", lever);
  toile.addEventListener("pointercancel", lever);
  return {
    ajuster,
    vide: () => !traits.length,
    // Coin bas-droit de ce qui est tracé (0, 0 si rien) : la zone ne se réduit pas en dessous.
    etendue: () => { const c = cadreDesTraits(traits, 0); return c ? { w: c.x + c.w, h: c.y + c.h } : { w: 0, h: 0 }; },
    effacer: () => { traits = []; trait = null; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, toile.width, toile.height); ctx.restore(); if (surChange) surChange(); },
    // { url (PNG), w, h, traits } ou null si rien n'est tracé.
    signature: () => { const s = rogner(traits); return s ? { ...s, url: imageDeSignature(s) } : null; },
  };
}

// Poignée d'agrandissement : on la tire (stylet, doigt, souris) ou on la déplace aux flèches du clavier.
// depart() donne la taille de départ { l, h } ; surTire({ l, h }) reçoit la taille voulue ; surFin() clôt le geste.
export function creerPoignee(poignee, { depart, surTire, surFin }) {
  let origine = null;
  const poser = e => {
    if (e.button > 0) return;
    e.preventDefault();
    try { poignee.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
    origine = { x: e.clientX, y: e.clientY, ...depart() };
  };
  // La fenêtre est centrée : elle s'élargit des deux côtés, d'où le double en largeur pour que la poignée suive le geste.
  const tirer = e => { if (origine) { e.preventDefault(); surTire({ l: origine.l + 2 * (e.clientX - origine.x), h: origine.h + (e.clientY - origine.y) }); } };
  const lever = () => { if (origine) { origine = null; if (surFin) surFin(); } };
  poignee.addEventListener("pointerdown", poser);
  poignee.addEventListener("pointermove", tirer);
  poignee.addEventListener("pointerup", lever);
  poignee.addEventListener("pointercancel", lever);
  poignee.addEventListener("keydown", e => {
    const pas = { ArrowRight: [40, 0], ArrowLeft: [-40, 0], ArrowDown: [0, 20], ArrowUp: [0, -20] }[e.key];
    if (!pas) return;
    e.preventDefault();
    const d = depart();
    surTire({ l: d.l + pas[0], h: d.h + pas[1] });
    if (surFin) surFin();
  });
}
