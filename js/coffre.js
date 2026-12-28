// Coffre : chiffrement des données, code d'accès et clé de secours.
// AES-256-GCM ; clés d'enveloppe dérivées par PBKDF2-SHA256 (600 000 itérations).
// La clé de données est enveloppée deux fois : par le code et par la clé de secours.

const ITERATIONS = 600000;
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford, sans I L O U
const CODE_MIN = 6;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function versB64(octets) {
  const u = new Uint8Array(octets);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
export function depuisB64(s) {
  const b = atob(s);
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}
const aleatoire = n => crypto.getRandomValues(new Uint8Array(n));

export function genererCleSecours() {
  // 24 caractères tirés sans biais (32 symboles = 5 bits exacts par octet masqué).
  const o = aleatoire(24);
  let s = "";
  for (let i = 0; i < 24; i++) s += ALPHABET[o[i] & 31];
  return s.match(/.{4}/g).join("-");
}

export function normaliserCleSecours(s) {
  const brut = String(s ?? "").normalize("NFKC").toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0").replace(/[IL]/g, "1");
  return (brut.match(/.{1,4}/g) || []).join("-");
}

async function deriver(secret, sel, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: sel, iterations },
    base, { name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"]);
}

async function envelopper(cle, secret, sel) {
  const kek = await deriver(secret, sel, ITERATIONS);
  const iv = aleatoire(12);
  const ct = await crypto.subtle.wrapKey("raw", cle, kek, { name: "AES-GCM", iv });
  return { iv: versB64(iv), ct: versB64(ct), iter: ITERATIONS };
}

async function desenvelopper(enveloppe, secret, sel, iterations) {
  const kek = await deriver(secret, sel, iterations);
  return crypto.subtle.unwrapKey(
    "raw", depuisB64(enveloppe.ct), kek, { name: "AES-GCM", iv: depuisB64(enveloppe.iv) },
    { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

const secretSecours = cleSecours => normaliserCleSecours(cleSecours).replace(/-/g, "");
const normaliserCode = code => String(code ?? "").normalize("NFC");

function verifierCode(code) {
  if ([...code].length < CODE_MIN) throw new Error("code-trop-court");
}

function verifierCleSecours(cleSecours) {
  const s = secretSecours(cleSecours);
  if (s.length !== 24 || [...s].some(c => !ALPHABET.includes(c))) throw new Error("cle-secours-invalide");
}

// Lit une enveloppe de l'entête ; toute anomalie de structure lève « entete-invalide ».
function lireEnveloppe(entete, nomEnveloppe, nomSel) {
  try {
    const env = entete[nomEnveloppe];
    const iter = env.iter ?? entete.iter;
    if (!Number.isInteger(iter) || iter < 100000) throw new Error();
    const sel = depuisB64(entete[nomSel]), iv = depuisB64(env.iv), ct = depuisB64(env.ct);
    if (sel.length !== 16 || iv.length !== 12 || ct.length < 32) throw new Error();
    return { sel, iter, enveloppe: env };
  } catch {
    throw new Error("entete-invalide");
  }
}

export async function creerCoffre(code, cleSecours) {
  code = normaliserCode(code);
  verifierCode(code);
  verifierCleSecours(cleSecours);
  const cle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const selCode = aleatoire(16), selSecours = aleatoire(16);
  const entete = {
    v: 1, iter: ITERATIONS,
    selCode: versB64(selCode), selSecours: versB64(selSecours),
    enveloppeCode: await envelopper(cle, code, selCode),
    enveloppeSecours: await envelopper(cle, secretSecours(cleSecours), selSecours),
  };
  return { entete, cle };
}

export async function ouvrirAvecCode(entete, code) {
  const { sel, iter, enveloppe } = lireEnveloppe(entete, "enveloppeCode", "selCode");
  try {
    return await desenvelopper(enveloppe, normaliserCode(code), sel, iter);
  } catch {
    throw new Error("code-incorrect");
  }
}

export async function ouvrirAvecSecours(entete, cleSecours) {
  const { sel, iter, enveloppe } = lireEnveloppe(entete, "enveloppeSecours", "selSecours");
  try {
    return await desenvelopper(enveloppe, secretSecours(cleSecours), sel, iter);
  } catch {
    throw new Error("cle-incorrecte");
  }
}

export async function changerCode(entete, cle, nouveauCode) {
  nouveauCode = normaliserCode(nouveauCode);
  verifierCode(nouveauCode);
  const selCode = aleatoire(16);
  return {
    ...entete,
    selCode: versB64(selCode),
    enveloppeCode: await envelopper(cle, nouveauCode, selCode),
  };
}

// ---------- Troisième enveloppe : secret de 32 octets rendu par le téléphone (visage, empreinte) ----------
// Le secret est déjà aléatoire : HKDF suffit, sans itérations. Le code et la clé de secours continuent d'ouvrir.
async function cleDuSecret(secret, sel) {
  const octets = new Uint8Array(secret);
  if (octets.length < 32) throw new Error("secret-invalide");
  const base = await crypto.subtle.importKey("raw", octets, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: sel, info: enc.encode("procedia-visage") }, base, { name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"]);
}
export async function envelopperAvecSecret(cle, secret) {
  const sel = aleatoire(16), iv = aleatoire(12), ct = await crypto.subtle.wrapKey("raw", cle, await cleDuSecret(secret, sel), { name: "AES-GCM", iv });
  return { sel: versB64(sel), iv: versB64(iv), ct: versB64(ct) };
}
export async function ouvrirAvecSecret(enveloppe, secret) {
  try {
    return await crypto.subtle.unwrapKey("raw", depuisB64(enveloppe.ct), await cleDuSecret(secret, depuisB64(enveloppe.sel)), { name: "AES-GCM", iv: depuisB64(enveloppe.iv) },
      { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  } catch { throw new Error("secret-incorrect"); }
}

// ---------- Fichier de transfert : mot de passe propre au fichier ----------
// Distinct du code d'accès et de la clé de secours : le donner à un collègue n'ouvre que ce fichier.
export const TRANSFERT_MIN = 8;
const normaliserMotDePasse = m => String(m ?? "").normalize("NFC").trim();

export async function envelopperTransfert(cle, motDePasse) {
  const secret = normaliserMotDePasse(motDePasse);
  if ([...secret].length < TRANSFERT_MIN) throw new Error("mot-de-passe-trop-court");
  const sel = aleatoire(16);
  return { v: 1, sel: versB64(sel), enveloppe: await envelopper(cle, secret, sel) };
}

export async function ouvrirTransfert(transfert, motDePasse) {
  const { sel, iter, enveloppe } = lireEnveloppe(transfert || {}, "enveloppe", "sel");
  try {
    return await desenvelopper(enveloppe, normaliserMotDePasse(motDePasse), sel, iter);
  } catch {
    throw new Error("mot-de-passe-incorrect");
  }
}

export async function chiffrer(cle, objet) {
  const json = JSON.stringify(objet);
  if (json === undefined) throw new Error("valeur-non-serialisable");
  const iv = aleatoire(12);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, enc.encode(json));
  return { iv: versB64(iv), ct: versB64(ct) };
}

export async function dechiffrer(cle, { iv, ct } = {}) {
  try {
    const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: depuisB64(iv) }, cle, depuisB64(ct));
    return JSON.parse(dec.decode(clair));
  } catch {
    throw new Error("dechiffrement-impossible");
  }
}

// ---------- Octets (photos) : chiffrés tels quels, sans passer par du texte. Le nom est lié au chiffré. ----------
export async function chiffrerOctets(cle, octets, nom) {
  const iv = aleatoire(12);
  return { iv, ct: await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(nom) }, cle, octets) };
}
export async function dechiffrerOctets(cle, { iv, ct } = {}, nom) {
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: enc.encode(nom) }, cle, ct)); }
  catch { throw new Error("dechiffrement-impossible"); }
}
