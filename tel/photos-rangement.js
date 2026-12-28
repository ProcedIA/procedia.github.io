// Photos de terrain gardées sur le téléphone, chiffrées. La liste des séries est sous « photos-series » ; chaque image a sa
// propre case : photo:<numéro>:l (allégée), :o (telle que prise) et :v (vignette).
import { lire, ecrire, lireOctets, ecrireOctets, nomsCommencant, effacerNoms, estOuvert } from "/js/stockage.js";
import { avantVerrou, surVerrou, surEffacement } from "./verrou.js";
import { MAX_PHOTOS, MAX_LEGERE, MAX_ORIGINAL, sha256, typePhoto, lireExif, heureLocale } from "/js/terrain/photos.js";

const CLE = "photos-series";
const nomDe = (id, forme) => `photo:${id}:${forme}`;
const nomsDe = photos => photos.flatMap(p => ["l", "o", "v"].map(f => nomDe(p.id, f)));

// ---------- La liste : en mémoire tant que l'application est ouverte, écrite à chaque changement ----------
let liste = null, chargement = null, aEcrire = false, minuteur = null, file = Promise.resolve();
async function charger() {
  if (liste) return liste;
  chargement ||= file.then(() => lire(CLE)).then(l => { if (estOuvert()) liste ||= l || []; }).finally(() => { chargement = null; });
  if (chargement) await chargement;
  if (!liste) throw new Error("stockage-verrouille");
  return liste;
}
// Écrit tout de suite. La clé est prise ici : possible jusqu'au dernier instant avant le verrouillage.
function ecrireMaintenant() {
  clearTimeout(minuteur);
  if (!aEcrire || !liste || !estOuvert()) return file;
  aEcrire = false;
  const e = ecrire(CLE, liste, file);
  file = e.catch(x => { aEcrire = !!liste; console.error(x); });
  return e;
}
// fn(liste) rend la liste changée. Le calcul et la remise en place se font d'un trait : deux changements ne se perdent pas.
async function garder(fn) { await charger(); liste = fn(liste); aEcrire = true; return ecrireMaintenant(); }
avantVerrou(ecrireMaintenant);
surVerrou(() => { liste = null; aEcrire = false; });
surEffacement(async () => { clearTimeout(minuteur); aEcrire = false; liste = null; enAttente = []; await file; });

export const lister = async () => structuredClone(await charger());
export const trouver = async id => (await lister()).find(s => s.id === id) || null;
const suivante = s => ({ ...s, modifie: new Date(Math.max(Date.now(), Date.parse(s.modifie) + 1)).toISOString() });   // toujours après la précédente
const remplacer = (l, id, fn) => l.map(s => (s.id === id ? fn(s) : s));

export async function creer({ pv = "", lieu = "", note = null } = {}) {
  const quand = new Date().toISOString(), s = { id: crypto.randomUUID(), pv, lieu, note, positions: false, cree: quand, modifie: quand, photos: [], envois: {} };
  await garder(l => [...l, s]);
  return structuredClone(s);
}
// Changement voulu par l'utilisateur : la série est de nouveau à envoyer. fn(série) rend la série changée.
export async function changer(id, fn) { await garder(l => remplacer(l, id, s => suivante(fn(s)))); }
// Pendant la frappe : en mémoire aussitôt, écrit peu après ou au verrouillage.
export async function changerBientot(id, fn) {
  if (!liste) await charger();   // sinon tout de suite : un verrouillage aussitôt après la frappe ne perd rien
  liste = remplacer(liste, id, s => suivante(fn(s))); aEcrire = true;
  clearTimeout(minuteur); minuteur = setTimeout(() => ecrireMaintenant().catch(e => console.error(e)), 300);
}
// Suivi d'un envoi : ne change pas la série elle-même.
export async function noterEnvoi(id, vers, fn) { await garder(l => remplacer(l, id, s => ({ ...s, envois: { ...s.envois, [vers]: fn(s.envois[vers]) } }))); }
export async function supprimerSerie(id) {
  const s = (await charger()).find(x => x.id === id); if (!s) return;
  await garder(l => l.filter(x => x.id !== id)); await effacerNoms(nomsDe(s.photos));
}
export async function supprimerPhoto(id, photo) {
  await changer(id, s => ({ ...s, photos: s.photos.filter(p => p.id !== photo) })); await effacerNoms(nomsDe([{ id: photo }]));
}
// Libère la place des originaux que l'utilisateur n'a pas cochés.
export async function retirerOriginaux(id) {
  const s = (await charger()).find(x => x.id === id), l = s.photos.filter(p => p.o && !p.original);
  await garder(m => remplacer(m, id, x => ({ ...x, photos: x.photos.map(p => (p.original ? p : { ...p, o: null })) })));
  await effacerNoms(l.map(p => nomDe(p.id, "o")));
}
export const deplacer = (id, photo, de) => changer(id, s => {
  const photos = [...s.photos], i = photos.findIndex(p => p.id === photo), j = i + de;
  if (i >= 0 && j >= 0 && j < photos.length) [photos[i], photos[j]] = [photos[j], photos[i]];
  return { ...s, photos };
});
export const lireImage = (photo, forme) => lireOctets(nomDe(photo, forme));

// ---------- Poids ----------
export const poidsGarde = s => s.photos.reduce((n, p) => n + p.l.octets + (p.o?.octets || 0), 0);
export const poidsEnvoi = s => s.photos.reduce((n, p) => n + p.l.octets + (p.original && p.o ? p.o.octets : 0), 0);
export const originauxInutiles = s => s.photos.reduce((n, p) => n + (p.o && !p.original ? p.o.octets : 0), 0);
let estimer = () => navigator.storage?.estimate?.();
export const reglerPlace = f => { estimer = f; };   // essais
export async function placeLibre() {
  try { const e = await estimer(); return e && e.quota ? Math.max(0, e.quota - (e.usage || 0)) : Infinity; } catch { return Infinity; }
}
const estPleine = e => e?.name === "QuotaExceededError" || /quota/i.test(e?.message || "");

// ---------- Allègement ----------
// 2000 points sur le grand côté : environ 230 points par pouce sur une page A4. L'image est redressée par le navigateur.
const COTE = 2000, VIGNETTE = 360;
export async function alleger(fichier) {
  const url = URL.createObjectURL(fichier), image = new Image();
  try {
    await new Promise((ok, ko) => { image.onload = ok; image.onerror = ko; image.src = url; }).catch(() => { throw new Error("photo"); });
    const L = image.naturalWidth, H = image.naturalHeight;
    if (!L || !H) throw new Error("photo");
    const rendre = async (cote, q) => {
      const r = Math.min(1, cote / Math.max(L, H)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(L * r)); c.height = Math.max(1, Math.round(H * r));
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(image, 0, 0, c.width, c.height);
      const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", q)), o = { largeur: c.width, hauteur: c.height };
      c.width = c.height = 0;   // un iPhone garde sinon la mémoire de chaque dessin
      if (!b) throw new Error("photo");
      return { ...o, octets: new Uint8Array(await b.arrayBuffer()) };
    };
    let l = null;
    for (const q of [0.82, 0.7, 0.55]) { l = await rendre(COTE, q); if (l.octets.length <= 1.2 * 1048576) break; }
    if (l.octets.length > MAX_LEGERE) throw new Error("photo");
    return { l, v: await rendre(VIGNETTE, 0.7) };
  } finally { URL.revokeObjectURL(url); }
}

// ---------- Ajout ----------
// Photos revenues de l'appareil alors que l'application s'était verrouillée : gardées en mémoire jusqu'à la réouverture.
let enAttente = [];
export async function reprendreEnAttente() {
  const l = enAttente; enAttente = [];
  let id = null, bilan = null;
  for (const x of l) { bilan = await ajouter(x.id, x.fichiers, x.plus); id = x.id; }
  return id ? { id, bilan } : null;
}
let enCours = 0;
// Chaque photo est écrite avant la suivante : une application fermée au milieu garde les premières.
// Rend { ajoutees, illisibles, sansOriginal, plein, limite }. position : celle du téléphone, si l'utilisateur la veut.
export async function ajouter(id, fichiers, { position = null, suivi = () => {} } = {}) {
  const b = { ajoutees: 0, illisibles: 0, sansOriginal: 0, plein: false, limite: false };
  if (!estOuvert()) { enAttente.push({ id, fichiers: [...fichiers], plus: { position } }); return { ...b, attente: true }; }
  enCours++;
  try {
    for (const [i, f] of [...fichiers].entries()) {
      suivi(i + 1, fichiers.length);
      if (!estOuvert()) { enAttente.push({ id, fichiers: [...fichiers].slice(i), plus: { position } }); return { ...b, attente: true }; }
      const serie = (await charger()).find(s => s.id === id); if (!serie) break;
      if (serie.photos.length >= MAX_PHOTOS) { b.limite = true; break; }
      let brut, a, type;
      try { brut = new Uint8Array(await f.arrayBuffer()); type = typePhoto(brut); a = await alleger(f); } catch { b.illisibles++; continue; }
      const exif = lireExif(brut), num = crypto.randomUUID(), place = await placeLibre(), besoin = a.l.octets.length + a.v.octets.length;
      if (place < besoin * 1.1) { b.plein = true; break; }
      const p = { id: num, legende: "", prise: exif.prise || heureLocale(new Date(f.lastModified || Date.now())), source: exif.prise ? "photo" : "fichier", largeur: a.l.largeur, hauteur: a.l.hauteur,
        l: { octets: a.l.octets.length, sha: await sha256(a.l.octets) }, o: null, original: false, position: exif.position || position, gps: !!exif.position };
      let ecrite = false, original = false;
      try {
        await ecrireOctets(nomDe(num, "l"), a.l.octets); await ecrireOctets(nomDe(num, "v"), a.v.octets);
        await changer(id, s => ({ ...s, photos: [...s.photos, p] }));   // dès maintenant : la photo est sauve
        b.ajoutees++; ecrite = true;
        // L'original passe après : sans la place de le garder, la photo allégée reste.
        if (type && brut.length <= MAX_ORIGINAL && place > (besoin + brut.length) * 1.1) {
          try {
            await ecrireOctets(nomDe(num, "o"), brut); const o = { octets: brut.length, sha: await sha256(brut), type };
            await changer(id, s => ({ ...s, photos: s.photos.map(x => (x.id === num ? { ...x, o } : x)) })); original = true;
          } catch (e) { if (!estPleine(e)) throw e; await effacerNoms([nomDe(num, "o")]).catch(() => {}); }
        }
        if (!original) b.sansOriginal++;
      } catch (e) {
        if (!estOuvert()) { enAttente.push({ id, fichiers: [...fichiers].slice(ecrite ? i + 1 : i), plus: { position } }); return { ...b, attente: true }; }
        if (!ecrite) await effacerNoms(nomsDe([p])).catch(() => {});
        if (!estPleine(e)) throw e;
        b.plein = true; break;
      }
    }
  } finally { enCours--; }
  return b;
}
// Images sans série (application fermée entre l'écriture de l'image et celle de la liste) : effacées, elles ne servent plus.
export async function nettoyer() {
  if (enCours) return;
  const noms = await nomsCommencant("photo:"), connus = new Set((await charger()).flatMap(s => nomsDe(s.photos)));
  if (!enCours) await effacerNoms(noms.filter(n => !connus.has(n)));
}
