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
