// Photos de terrain : forme d'une série, lots envoyés au poste, contrôle à l'arrivée, date et position lues dans la photo,
// noms des fichiers extraits. Partagé par le poste et le téléphone ; ne touche ni à la page, ni au stockage, ni au réseau.
import { versB64, depuisB64 } from "../coffre.js";

// Un lot : 2,5 Mo de photo donnent un fichier chiffré d'environ 4,5 Mo (deux passages en base64). Il passe ainsi par un
// courriel (5 Mo), sous la limite d'import du poste (25 Mo) et celle d'un dépôt par internet (40 Mo). Les mêmes lots servent
// aux deux voies : un envoi commencé par internet se finit par fichier.
export const TAILLE_LOT = 2.5 * 1024 * 1024;
export const MAX_PHOTOS = 200, MAX_LEGERE = 6 * 1024 * 1024, MAX_ORIGINAL = 60 * 1024 * 1024;
export const LONGUEURS = { pv: 60, lieu: 200, legende: 500 };
export const FORMES = { l: "allégée", o: "originale" };
const TYPES = { "image/jpeg": "jpg", "image/heic": "heic", "image/png": "png", "image/webp": "webp" };

export async function sha256(octets) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", octets))].map(o => o.toString(16).padStart(2, "0")).join("");
}
// Nature du fichier d'après ses premiers octets ; null si ce n'est pas une photo connue.
export function typePhoto(o) {
  const t = (d, f) => String.fromCharCode(...o.subarray(d, f));
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "image/jpeg";
  if (o[0] === 0x89 && t(1, 4) === "PNG") return "image/png";
  if (t(0, 4) === "RIFF" && t(8, 12) === "WEBP") return "image/webp";
  if (t(4, 8) === "ftyp" && /^(hei[cxms]|hev[cx]|mif1|msf1)$/.test(t(8, 12))) return "image/heic";
  return null;
}

// ---------- Ce que l'appareil a écrit dans un JPEG : date et heure de prise, position ----------
// Rend { prise: "2026-12-25T14:32:10" | "", position: { lat, lon } | null }. Une donnée abîmée est ignorée.
export function lireExif(octets) {
  const rien = { prise: "", position: null };
  try {
    const v = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
    if (v.getUint16(0) !== 0xffd8) return rien;
    for (let p = 2; p + 10 < v.byteLength;) {
      const marque = v.getUint16(p), taille = v.getUint16(p + 2);
      if ((marque & 0xff00) !== 0xff00 || marque === 0xffda || taille < 2) return rien;
      if (marque === 0xffe1 && v.getUint32(p + 4) === 0x45786966 && v.getUint16(p + 8) === 0) return lireTiff(new DataView(v.buffer, v.byteOffset + p + 10, Math.min(taille - 8, v.byteLength - p - 10)));
      p += 2 + taille;
    }
  } catch { /* fichier tronqué */ }
  return rien;
}
function lireTiff(v) {
  const petit = v.getUint16(0) === 0x4949, u16 = p => v.getUint16(p, petit), u32 = p => v.getUint32(p, petit);
  const rep = p => { const r = new Map(); for (let i = 0, n = Math.min(u16(p), 500); i < n; i++) { const e = p + 2 + 12 * i; r.set(u16(e), e); } return r; };
  const texte = e => { const n = u32(e + 4), d = n > 4 ? u32(e + 8) : e + 8; let s = ""; for (let i = 0; i < Math.min(n, 40); i++) { const c = v.getUint8(d + i); if (!c) break; s += String.fromCharCode(c); } return s; };
  const degres = e => { const d = u32(e + 8), q = i => u32(d + 8 * i) / u32(d + 8 * i + 4); return q(0) + q(1) / 60 + q(2) / 3600; };
  const essai = (f, defaut) => { try { return f(); } catch { return defaut; } };
  const base = rep(u32(4)), exif = base.has(0x8769) ? essai(() => rep(u32(base.get(0x8769) + 8)), new Map()) : new Map();
  const date = essai(() => { const e = exif.get(0x9003) ?? exif.get(0x9004) ?? base.get(0x0132); return e === undefined ? "" : texte(e); }, "");
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(date), prise = m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}` : "";
  const position = essai(() => {
    if (!base.has(0x8825)) return null;
    const g = rep(u32(base.get(0x8825) + 8));
    if (![1, 2, 3, 4].every(k => g.has(k))) return null;
    const lat = degres(g.get(2)) * (texte(g.get(1)) === "S" ? -1 : 1), lon = degres(g.get(4)) * (texte(g.get(3)) === "W" ? -1 : 1);
    return positionValable({ lat, lon });
  }, null);
  return { prise: RE_PRISE.test(prise) && !Number.isNaN(Date.parse(prise)) ? prise : "", position };
}
const RE_PRISE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
function positionValable(p) {
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180 || (!p.lat && !p.lon)) return null;
  return { lat: Math.round(p.lat * 1e6) / 1e6, lon: Math.round(p.lon * 1e6) / 1e6 };
}
const deux = n => String(n).padStart(2, "0");
export const heureLocale = d => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${deux(d.getHours())}:${deux(d.getMinutes())}:${deux(d.getSeconds())}`;

// ---------- Contrôle ----------
const refuser = () => { throw new Error("dossier-invalide"); };
const texte = (v, max) => (v == null ? "" : typeof v === "string" && v.length <= max ? v : refuser());
const id = v => (typeof v === "string" && /^[\w-]{8,60}$/.test(v) ? v : refuser());
const iso = v => (typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : refuser());
const entier = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : refuser());
const fichier = (f, max) => { if (!f || typeof f !== "object" || !/^[0-9a-f]{64}$/.test(f.sha)) refuser(); return { octets: entier(f.octets, 1, max), sha: f.sha }; };
export function controlerPhoto(p) {
  if (!p || typeof p !== "object") refuser();
  const o = p.o ? { ...fichier(p.o, MAX_ORIGINAL), type: Object.hasOwn(TYPES, p.o.type) ? p.o.type : refuser() } : null, prise = texte(p.prise, 19);
  if (prise && (!RE_PRISE.test(prise) || Number.isNaN(Date.parse(prise)))) refuser();
  return { id: id(p.id), legende: texte(p.legende, LONGUEURS.legende), prise, source: p.source === "photo" ? "photo" : "fichier", largeur: entier(p.largeur, 1, 20000), hauteur: entier(p.hauteur, 1, 20000),
    l: fichier(p.l, MAX_LEGERE), o, position: positionValable(p.position) };
}
// La série telle qu'elle voyage : la note liée n'est désignée que par son numéro et son titre.
export function controlerSerie(s) {
  if (!s || typeof s !== "object" || !Array.isArray(s.photos) || !s.photos.length || s.photos.length > MAX_PHOTOS) refuser();
  const photos = s.photos.map(controlerPhoto);
  if (new Set(photos.map(p => p.id)).size < photos.length) refuser();
  return { id: id(s.id), pv: texte(s.pv, LONGUEURS.pv), lieu: texte(s.lieu, LONGUEURS.lieu), note: s.note ? { id: id(s.note.id), titre: texte(s.note.titre, 200) } : null, cree: iso(s.cree), modifie: iso(s.modifie), photos };
}

// ---------- Lots ----------
export const cleFichier = (photo, forme) => `${photo}:${forme}`;
// Fichiers d'une série : chaque photo allégée, puis son original s'il est demandé.
export const fichiersDe = photos => photos.flatMap(p => [{ photo: p.id, forme: "l", octets: p.l.octets }, ...(p.o ? [{ photo: p.id, forme: "o", octets: p.o.octets }] : [])]);
// Une photo n'est coupée que si elle dépasse un lot à elle seule. Rend au moins un lot : les légendes seules peuvent partir.
export function decouperEnLots(fichiers, taille = TAILLE_LOT) {
  const lots = [[]]; let reste = taille;
  for (const { photo, forme, octets } of fichiers) {
    if (octets > reste && octets <= taille) { lots.push([]); reste = taille; }
    for (let debut = 0; debut < octets;) {
      if (!reste) { lots.push([]); reste = taille; }
      const fin = Math.min(octets, debut + reste);
      lots.at(-1).push({ photo, forme, debut, fin }); reste -= fin - debut; debut = fin;
    }
  }
  return lots.filter((l, i) => l.length || (!i && lots.length === 1));
}
// Numéro d'un lot : toujours le même pour le même lot, pour que le poste reconnaisse un lot reçu deux fois.
const idLot = (envoi, n) => `${envoi}-${n}`;
// Un lot porte toujours la fiche entière (contenu : la série de photos, ou la liste de scellés), et une part des images.
// morceaux : [{ photo, forme, debut, donnees: Uint8Array }]
export const faireLot = (nature, contenu, { envoi, n, total, morceaux }) => ({ v: 1, id: idLot(envoi, n), nature, cree: new Date().toISOString(), envoi: { id: envoi, n, total }, ...contenu,
  morceaux: morceaux.map(m => ({ photo: m.photo, forme: m.forme, debut: m.debut, donnees: versB64(m.donnees) })) });
// photos : celles de la fiche, déjà contrôlées.
export function lireLot(o, nature, photos) {
  if (!o || o.v !== 1 || o.nature !== nature || !o.envoi || !Array.isArray(o.morceaux) || o.morceaux.length > 2 * MAX_PHOTOS) refuser();
  const total = entier(o.envoi.total, 1, 5000), envoi = { id: id(o.envoi.id), total, n: entier(o.envoi.n, 1, total) };
  if (id(o.id) !== idLot(envoi.id, envoi.n)) refuser();
  const morceaux = o.morceaux.map(m => {
    const p = photos.find(x => x.id === m?.photo), f = m?.forme === "l" ? p?.l : m?.forme === "o" ? p?.o : null;
    if (!f || typeof m.donnees !== "string") refuser();
    let donnees; try { donnees = depuisB64(m.donnees); } catch { refuser(); }
    entier(m.debut, 0, f.octets - 1);
    if (!donnees.length || m.debut + donnees.length > f.octets) refuser();
    return { photo: p.id, forme: m.forme, debut: m.debut, donnees };
  });
  return { id: o.id, envoi, morceaux };
}
export const composerLot = ({ serie, ...lot }) => faireLot("photos", { serie: controlerSerie(serie) }, lot);
export function controlerLot(o) {
  const serie = controlerSerie(o?.serie);
  return { ...lireLot(o, "photos", serie.photos), serie };
}
// Plages reçues d'un fichier → nombre d'octets couverts, sans compter deux fois ce qui se recouvre.
export function octetsCouverts(plages) {
  let fin = 0, n = 0;
  for (const p of [...plages].sort((a, b) => a.debut - b.debut)) { if (p.fin > fin) { n += p.fin - Math.max(fin, p.debut); fin = p.fin; } }
  return n;
}

// ---------- Libellés et noms de fichiers ----------
export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
export const poidsLisible = n => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`);
const jourFr = j => j.split("-").reverse().join("/");
export const quandPhoto = p => (p.prise ? `${jourFr(p.prise.slice(0, 10))} à ${p.prise.slice(11)}${p.source === "photo" ? "" : " (heure du fichier)"}` : "date inconnue");
export const titreSerie = s => String(s.lieu || "").trim() || (String(s.pv || "").trim() && "PV " + s.pv.trim()) || `Série du ${jourFr(heureLocale(new Date(s.cree)).slice(0, 10))}`;
export const nomSur = (t, max = 40) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").slice(0, max).replace(/^_+|_+$/g, "");
// « Photo_03_Porte_d_entree.jpg » ; l'original : « Photo_03_Porte_d_entree_original.heic ». numero : à partir de 1.
export function nomPhoto(p, numero, total, forme = "l") {
  const n = String(numero).padStart(Math.max(2, String(total).length), "0");
  return ["Photo", n, nomSur(p.legende), forme === "o" ? "original" : ""].filter(Boolean).join("_") + "." + (forme === "o" ? TYPES[p.o.type] : "jpg");
}
