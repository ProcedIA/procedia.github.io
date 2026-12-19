// Lecture du QR code : lecteur du navigateur (Android), sinon jsQR (iPhone), si la version en ligne le contient.
import { pendantAction } from "./verrou.js";

let detecteur;
async function lecteur() {
  if (detecteur !== undefined) return detecteur;
  if ("BarcodeDetector" in window && (await window.BarcodeDetector.getSupportedFormats().catch(() => [])).includes("qr_code")) {
    const d = new window.BarcodeDetector({ formats: ["qr_code"] });
    detecteur = async toile => (await d.detect(toile))[0]?.rawValue || null;
  } else {
    try { await import("/vendor/jsQR.js"); } catch { /* absent de cette version */ }
    detecteur = typeof window.jsQR === "function" ? async toile => {
      const i = toile.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, toile.width, toile.height);
      return window.jsQR(i.data, i.width, i.height)?.data || null;
    } : null;
  }
  return detecteur;
}
export const qrPossible = async () => !!(await lecteur());

function reduire(source, l, h, max = 1000) {
  const k = Math.min(1, max / Math.max(l, h)), c = document.createElement("canvas");
  c.width = Math.round(l * k); c.height = Math.round(h * k);
  c.getContext("2d", { willReadFrequently: true }).drawImage(source, 0, 0, c.width, c.height);
  return c;
}

export async function lirePhoto(fichier) {
  const lire = await lecteur(); if (!lire) throw new Error("qr-impossible");
  const i = await createImageBitmap(fichier);
  for (const max of [1000, 1800, 600]) { const t = await lire(reduire(i, i.width, i.height, max)); if (t) return t; }
  throw new Error("qr-introuvable");
}

// Caméra dans `video` ; surTexte reçoit chaque QR code lu. Renvoie la fonction qui éteint la caméra.
export async function filmer(video, surTexte) {
  const lire = await lecteur(); if (!lire) throw new Error("qr-impossible");
  const flux = await pendantAction(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }));
  let actif = true;
  const arreter = () => { actif = false; flux.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  video.srcObject = flux; video.muted = true; video.setAttribute("playsinline", "");
  await video.play().catch(() => {});
  (async () => {
    while (actif) {
      if (video.videoWidth) try { const t = await lire(reduire(video, video.videoWidth, video.videoHeight)); if (t && actif) surTexte(t); } catch { /* image suivante */ }
      await new Promise(r => setTimeout(r, 200));
    }
  })();
  return arreter;
}
