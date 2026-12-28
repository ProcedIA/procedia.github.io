// Mariannes (cachets d'unité) rangées par code unité dans le paramétrage des réquisitions (coffre chiffré).
// Chaque poste importe les siennes : une image, ou un document .odt qui en contient une. Rien n'est livré avec l'application.

// « 1234 » et « 01234 » désignent la même unité.
export const codeUnite = v => {
  const c = String(v == null ? "" : v).replace(/\D/g, "");
  return c && c.length <= 5 ? c.padStart(5, "0") : "";
};

export function marianneDe(mariannes, code) {
  const c = codeUnite(code);
  const m = c && mariannes ? mariannes[c] : null;
  return m && m.png ? m : null;
}

// Attestation d'un relevé d'interprétariat : le code unité est lu dans la référence de procédure quand elle a la forme
// CODE/PV/ANNEE (ou CODE_PV_ANNEE). Sinon, si le poste n'a qu'une seule Marianne, c'est celle de son unité.
export function marianneDeProcedure(mariannes, procedure) {
  const m = String(procedure == null ? "" : procedure).trim().match(/^(\d{4,5})\s*[\/_-]\s*\d{1,5}\s*[\/_-]\s*\d{2,4}$/);
  if (m) return marianneDe(mariannes, m[1]);
  const toutes = Object.values(normaliserMariannes(mariannes));
  return toutes.length === 1 ? toutes[0] : null;
}

// Réglage venu d'une ancienne version ou d'un autre poste : ne garder que des entrées complètes, sous leur code normalisé.
export function normaliserMariannes(mariannes) {
  const propres = {};
  for (const [code, m] of Object.entries(mariannes && typeof mariannes === "object" ? mariannes : {})) {
    const c = codeUnite(code);
    if (c && m && /^data:image\/png;base64,/.test(m.png || "") && /^data:image\/jpeg;base64,/.test(m.jpg || "") && m.w > 0 && m.h > 0)
      propres[c] = { png: m.png, jpg: m.jpg, w: m.w, h: m.h };
  }
  return propres;
}

export function octetsDe(dataUrl) {
  const bin = atob(String(dataUrl || "").split(",")[1] || "");
  const o = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
  return o;
}

// Taille d'une image dans un cadre, proportions gardées, sans jamais l'agrandir au-delà du cadre.
export function dansCadre(w, h, maxW, maxH) {
  const k = Math.min(maxW / w, maxH / h);
  return { w: w * k, h: h * k };
}

// Taille du vrai cachet : 4 cm visibles, sur tous les documents (réquisitions, attestations ; écran, impression, .odt, PDF).
export const MARIANNE_CM = 4;
const POINTS_CM = 72 / 2.54;   // points PDF par centimètre

// Place du cachet sur une attestation, en points PDF : 4 cm, centré sur la case de signature { x, y, w, h } qu'il dépasse
// dessus et dessous, sans sortir de la page. `aDroite` : poussé au bord droit de la case, pour laisser voir la signature.
export function placeMarianne(m, cadre, page, aDroite = false) {
  const t = dansCadre(m.w, m.h, MARIANNE_CM * POINTS_CM, MARIANNE_CM * POINTS_CM);
  const borner = (v, max) => Math.max(0, Math.min(v, max));
  return {
    ...t,
    x: borner(aDroite ? cadre.x + cadre.w - 3 - t.w : cadre.x + (cadre.w - t.w) / 2, page.w - t.w),
    y: borner(cadre.y + (cadre.h - t.h) / 2, page.h - t.h),
  };
}

// Partie visible d'une Marianne : une image importée avec des marges donnerait un cachet plus petit que 4 cm.
// Calculée à l'usage et gardée en mémoire seulement ; l'image rangée par l'utilisateur ne change pas.
const CADREES = new Map();   // image PNG d'origine → { png, jpg, w, h } de sa partie visible ; null : rien à retirer
export const marianneCadree = m => (m && CADREES.get(m.png)) || m;   // sans attendre, une fois calculée
export async function cadrerMarianne(m) {
  if (!m) return m;
  if (!CADREES.has(m.png)) {
    let r = null;
    try { r = await partieVisible(m); } catch { /* image illisible : posée telle quelle */ }
    CADREES.set(m.png, r);
  }
  return marianneCadree(m);
}
export const cadrerMariannes = mariannes => Promise.all(Object.values(mariannes || {}).map(cadrerMarianne));

async function partieVisible(m) {
  const img = await chargerImage(new Blob([octetsDe(m.png)], { type: "image/png" }));
  const l = img.width, h = img.height;
  const toile = (x, y, w, haut, fond) => {
    const c = document.createElement("canvas"); c.width = w; c.height = haut;
    const p = c.getContext("2d");
    if (fond) { p.fillStyle = "#fff"; p.fillRect(0, 0, w, haut); }
    p.drawImage(img, -x, -y);
    return c;
  };
  const points = toile(0, 0, l, h, true).getContext("2d").getImageData(0, 0, l, h).data;
  const clarte = (x, y) => { const i = (y * l + x) * 4; return Math.min(points[i], points[i + 1], points[i + 2]); };
  // Fond : la clarté habituelle du bord (papier blanc ou un peu gris). Bord sombre : le cachet touche les bords.
  const bord = [];
  for (let x = 0; x < l; x++) bord.push(clarte(x, 0), clarte(x, h - 1));
  for (let y = 0; y < h; y++) bord.push(clarte(0, y), clarte(l - 1, y));
  const papier = bord.sort((a, b) => a - b)[bord.length >> 1], seuil = (papier < 170 ? 255 : papier) - 30;
  const lignes = new Array(h).fill(0), colonnes = new Array(l).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) if (clarte(x, y) < seuil) { lignes[y]++; colonnes[x]++; }
  // Un point isolé (poussière du scan) ne compte pas : il faut 1 % de la longueur encrée.
  const bornes = (t, longueur) => { const min = Math.max(1, Math.round(longueur / 100)), a = t.findIndex(n => n >= min); let b = t.length - 1; while (b > a && t[b] < min) b--; return [a, b + 1 - a]; };
  const [y, haut] = bornes(lignes, l), [x, w] = bornes(colonnes, h);
  if (x < 0 || y < 0 || (w >= l * 0.98 && haut >= h * 0.98)) return null;   // rien d'encré, ou pas de marge
  return { png: toile(x, y, w, haut).toDataURL("image/png"), jpg: toile(x, y, w, haut, true).toDataURL("image/jpeg", 0.9), w, h: haut };
}

const TYPES_IMAGE = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp" };

// Le fichier choisi → l'image à utiliser. Un .odt : la plus grande image qu'il contient (dossier Pictures).
export async function imageDuFichier(fichier) {
  const nom = String(fichier.name || "").toLowerCase();
  if (/^image\//.test(fichier.type || "") || /\.(png|jpe?g|gif|bmp|webp)$/.test(nom)) return fichier;
  if (!/\.odt$/.test(nom)) throw new Error("type");
  if (!window.JSZip) await import("/vendor/jszip.min.js");
  let archive;
  try { archive = await window.JSZip.loadAsync(await fichier.arrayBuffer()); } catch { throw new Error("illisible"); }
  let meilleure = null;
  for (const [chemin, entree] of Object.entries(archive.files)) {
    const ext = (chemin.match(/^Pictures\/[^/]+\.([a-z0-9]+)$/i) || [])[1];
    const type = ext && TYPES_IMAGE[ext.toLowerCase()];
    if (!type || entree.dir) continue;
    const octets = await entree.async("uint8array");
    if (!meilleure || octets.length > meilleure.octets.length) meilleure = { octets, type };
  }
  if (!meilleure) throw new Error("sans-image");
  return new Blob([meilleure.octets], { type: meilleure.type });
}

function chargerImage(blob) {
  return new Promise((resoudre, rejeter) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resoudre(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rejeter(new Error("illisible")); };
    img.src = url;
  });
}

// Image réduite (400 px au plus) en deux formes : PNG (aperçu, impression, .odt) et JPEG sur fond blanc (PDF).
export async function preparerMarianne(fichier, max = 400) {
  const img = await chargerImage(await imageDuFichier(fichier));
  if (!img.width || !img.height) throw new Error("illisible");
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const toile = fond => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d");
    if (fond) { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); }
    x.drawImage(img, 0, 0, w, h);
    return c;
  };
  return { png: toile(false).toDataURL("image/png"), jpg: toile(true).toDataURL("image/jpeg", 0.9), w, h };
}

export const MESSAGES_MARIANNE = {
  type: "Choisissez une image (PNG, JPEG) ou un document .odt qui contient la Marianne.",
  illisible: "Ce fichier n'a pas pu être lu.",
  "sans-image": "Ce document .odt ne contient aucune image.",
};
