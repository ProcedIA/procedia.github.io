// Liaison entre le poste et un téléphone, et les quatre fichiers chiffrés qu'ils s'échangent :
// - le pack (poste → téléphone) : réglages et fiches, jamais de donnée de procédure ;
// - l'envoi (téléphone → poste) : seul le poste relié peut l'ouvrir, pas même le téléphone qui l'a produit ;
// - la synchronisation (poste → téléphone) : les gardes à vue, chiffrées comme un pack, pour ce seul téléphone ;
// - le fichier collègue : ouvert par un code propre à ce fichier.
// Module partagé par le poste et le téléphone. Il ne touche ni à la page, ni au stockage, ni au réseau.
import { versB64, depuisB64, chiffrer, dechiffrer, envelopperTransfert, ouvrirTransfert, normaliserCleSecours, genererCleSecours } from "../coffre.js";

const QR = "procedia-terrain", PACK = QR + "/pack", ENVOI = QR + "/envoi", COLLEGUE = QR + "/collegue", SYNCHRO = QR + "/synchro";
const VERSION = 1;
export const TAILLE_MAX_FICHIER = 25 * 1024 * 1024;
const TAILLE_MAX_CONTENU = 60 * 1024 * 1024;
const ECDH = { name: "ECDH", namedCurve: "P-256" };
const enc = new TextEncoder(), dec = new TextDecoder();
const aleatoire = n => crypto.getRandomValues(new Uint8Array(n));
const b64url = o => versB64(o).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64url = s => depuisB64(String(s).replace(/-/g, "+").replace(/_/g, "/"));
const octetsDe = (s, n) => { try { const o = deB64url(s); return o.length === n ? o : null; } catch { return null; } };

// ---------- Clés, liaison et QR code ----------
export async function creerClesPoste() {
  const p = await crypto.subtle.generateKey(ECDH, true, ["deriveBits"]);
  return { publique: b64url(await crypto.subtle.exportKey("raw", p.publicKey)), privee: await crypto.subtle.exportKey("jwk", p.privateKey) };
}

export const creerLiaison = nom => ({ id: b64url(aleatoire(8)), nom: String(nom || "").trim() || "Téléphone", secret: b64url(aleatoire(32)), creee: new Date().toISOString() });

// Ce que ce poste sait recevoir d'un téléphone, en plus des dossiers. Une lettre chacun dans le QR code : les initiales
// doivent rester différentes (d'où « liste-scelles », le « s » étant pris).
export const ACCEPTE = ["ajouts", "familles", "notes", "cameras", "video", "gav", "photos", "synchro", "requisitions-gav", "liste-scelles"];
// Nom d'ordinateur : court, sans caractère invisible ni sens de lecture inversé.
export const nomOrdinateur = v => (typeof v === "string" ? v : "").replace(/\s+/g, " ").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, "").replace(/ +/g, " ").trim().slice(0, 40).trim();

// ordinateur : son nom, montré par un téléphone relié à plusieurs. Un téléphone plus ancien ignore « n » et « a ».
export const contenuQr = (cles, liaison, ordinateur = "") => JSON.stringify({ f: QR, v: VERSION, i: liaison.id, k: cles.publique, s: liaison.secret, ...(ordinateur ? { n: nomOrdinateur(ordinateur), a: ACCEPTE.map(x => x[0]).join("") } : {}) });

export function lireQr(texte) {
  let o;
  try { o = JSON.parse(texte); } catch { throw new Error("qr-inconnu"); }
  if (!o || o.f !== QR) throw new Error("qr-inconnu");
  if (o.v !== VERSION) throw new Error("version-inconnue");
  if (!octetsDe(o.i, 8) || !octetsDe(o.k, 65) || !octetsDe(o.s, 32)) throw new Error("qr-inconnu");
  const nom = nomOrdinateur(o.n);
  return { id: o.i, publique: o.k, secret: o.s, ...(nom ? { nom } : {}), ...(typeof o.a === "string" ? { accepte: ACCEPTE.filter(x => o.a.includes(x[0])) } : {}) };
}

async function hkdf(secret, sel, info, bits) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info: enc.encode(info) }, base, bits));
}
const cleAes = async (secret, sel, info) => crypto.subtle.importKey("raw", await hkdf(secret, sel, info, 256), "AES-GCM", false, ["encrypt", "decrypt"]);

// Six chiffres affichés par le téléphone et recopiés sur le poste : c'est bien ce QR code qui a été lu.
export async function codeConfirmation({ publique, secret }) {
  const o = await hkdf(deB64url(secret), deB64url(publique), QR + "/confirmation/v1", 32);
  return String(new DataView(o.buffer).getUint32(0) % 1000000).padStart(6, "0");
}

// ---------- Fichiers ----------
function lireFichier(texte, format) {
  if (String(texte).length > TAILLE_MAX_FICHIER) throw new Error("trop-gros");
  let o;
  try { o = JSON.parse(texte); } catch { throw new Error("fichier-illisible"); }
  if (!o || o.format !== format) throw new Error("fichier-illisible");
  if (o.v !== VERSION) throw new Error("version-inconnue");
  return o;
}

export function natureFichier(texte) {
  let f;
  try { f = JSON.parse(texte).format; } catch { return null; }
  return { [PACK]: "pack", [ENVOI]: "poste", [COLLEGUE]: "collegue", [SYNCHRO]: "synchro" }[f] || null;
}

// Les champs en clair sont liés au chiffré : en changer un le rend illisible.
async function sceller(entete, cle, octets) {
  const iv = aleatoire(12);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(JSON.stringify(entete)) }, cle, octets);
  return JSON.stringify({ ...entete, iv: versB64(iv), ct: versB64(ct) });
}
async function desceller(entete, o, cle) {
  let iv, ct;
  try { iv = depuisB64(o.iv); ct = depuisB64(o.ct); if (iv.length !== 12) throw 0; } catch { throw new Error("fichier-illisible"); }
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: enc.encode(JSON.stringify(entete)) }, cle, ct)); }
  catch { throw new Error("fichier-modifie"); }
}

async function lireFlux(flux, limite = Infinity) {
  const lecteur = flux.getReader(), morceaux = [];
  let n = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    n += value.length;
    if (n > limite) { lecteur.cancel().catch(() => {}); throw new Error("trop-gros"); }
    morceaux.push(value);
  }
  const tout = new Uint8Array(n);
  let k = 0;
  for (const m of morceaux) { tout.set(m, k); k += m.length; }
  return tout;
}

const entetePack = o => ({ format: o.format, v: VERSION, liaison: o.liaison, creeLe: o.creeLe, compression: o.compression, sel: o.sel });

export const chiffrerPack = (liaison, objet, creeLe) => versTelephone(PACK, liaison, objet, creeLe);
export const chiffrerSynchro = (liaison, objet) => versTelephone(SYNCHRO, liaison, objet);
export const ouvrirPack = (lien, texte, options) => duPoste(PACK, lien, texte, options);
export const ouvrirSynchro = async (lien, texte) => (await duPoste(SYNCHRO, lien, texte)).objet;

async function versTelephone(format, liaison, objet, creeLe = new Date().toISOString()) {
  let octets = enc.encode(JSON.stringify(objet)), compression = "aucune";
  if (typeof CompressionStream === "function") {
    octets = await lireFlux(new Blob([octets]).stream().pipeThrough(new CompressionStream("gzip")));
    compression = "gzip";
  }
  const sel = aleatoire(16);
  const cle = await cleAes(deB64url(liaison.secret), sel, format + "/v1");
  return sceller(entetePack({ format, liaison: liaison.id, creeLe, compression, sel: versB64(sel) }), cle, octets);
}

async function duPoste(format, lien, texte, { limite = TAILLE_MAX_CONTENU } = {}) {
  const o = lireFichier(texte, format);
  if (o.liaison !== lien.id) throw new Error("autre-telephone");
  let sel;
  try { sel = depuisB64(o.sel); } catch { throw new Error("fichier-illisible"); }
  let octets = await desceller(entetePack(o), o, await cleAes(deB64url(lien.secret), sel, format + "/v1"));
  if (o.compression === "gzip") {
    if (typeof DecompressionStream !== "function") throw new Error("navigateur-trop-ancien");
    octets = await lireFlux(new Blob([octets]).stream().pipeThrough(new DecompressionStream("gzip")), limite);
  }
  return { objet: JSON.parse(dec.decode(octets)), creeLe: o.creeLe };
}

// Clé d'un envoi : accord ECDH (seul le poste a la clé privée) et secret du téléphone (seul un téléphone relié l'a).
async function cleEnvoi(privee, publique, secret, ephemere) {
  const commun = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: publique }, privee, 256));
  const s = deB64url(secret), tout = new Uint8Array(commun.length + s.length);
  tout.set(commun); tout.set(s, commun.length);
  return cleAes(tout, ephemere, ENVOI + "/v1");
}
const publiqueDepuis = octets => crypto.subtle.importKey("raw", octets, ECDH, false, []);
const enteteEnvoi = o => ({ format: ENVOI, v: VERSION, liaison: o.liaison, cle: o.cle });

export async function chiffrerPourPoste(lien, objet) {
  const paire = await crypto.subtle.generateKey(ECDH, false, ["deriveBits"]);
  const ephemere = new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey));
  const cle = await cleEnvoi(paire.privateKey, await publiqueDepuis(deB64url(lien.publique)), lien.secret, ephemere);
  return sceller(enteteEnvoi({ liaison: lien.id, cle: b64url(ephemere) }), cle, enc.encode(JSON.stringify(objet)));
}

export async function ouvrirDuTelephone(cles, liaisons, texte) {
  const o = lireFichier(texte, ENVOI);
  const liaison = (liaisons || []).find(l => l.id === o.liaison);
  if (!liaison) throw new Error("telephone-inconnu");
  const ephemere = octetsDe(o.cle, 65);
  if (!ephemere) throw new Error("fichier-illisible");
  let publique;
  try { publique = await publiqueDepuis(ephemere); } catch { throw new Error("fichier-illisible"); }
  const privee = await crypto.subtle.importKey("jwk", cles.privee, ECDH, false, ["deriveBits"]);
  const octets = await desceller(enteteEnvoi(o), o, await cleEnvoi(privee, publique, liaison.secret, ephemere));
  return { objet: JSON.parse(dec.decode(octets)), liaison };
}

// ---------- Fichier pour un collègue : un fichier, un code ----------
export const genererCodeCollegue = () => genererCleSecours().slice(0, 14); // 3 groupes de 4 : 60 bits tirés au hasard

export async function chiffrerPourCollegue(objet, code) {
  const cle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  return JSON.stringify({ format: COLLEGUE, v: VERSION, transfert: await envelopperTransfert(cle, normaliserCleSecours(code)), ...(await chiffrer(cle, objet)) });
}

export async function ouvrirDeCollegue(texte, code) {
  const o = lireFichier(texte, COLLEGUE);
  let cle;
  try { cle = await ouvrirTransfert(o.transfert, normaliserCleSecours(code)); }
  catch (e) { throw new Error(e.message === "mot-de-passe-incorrect" ? "code-incorrect" : "fichier-illisible"); }
  try { return await dechiffrer(cle, o); } catch { throw new Error("fichier-modifie"); }
}
