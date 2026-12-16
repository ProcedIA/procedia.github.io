// Ouverture par le visage ou l'empreinte : une clé d'accès du téléphone (WebAuthn) rend, après vérification de la personne,
// un secret toujours identique (extension PRF) qui ouvre le coffre. Aucun serveur : tout se passe entre la page et le téléphone.
import { envelopperAvecSecret, ouvrirAvecSecret, versB64, depuisB64 } from "/js/coffre.js";
import { lireEntete, ecrireEntete, cleStockage } from "/js/stockage.js";
import { ouvrirAvecCle, pendantAction } from "./verrou.js";

export const MESSAGES = {
  annule: "Reconnaissance annulée ou refusée. Réessayez, ou tapez votre code.",
  "non-prise-en-charge": "Ce téléphone ne sait pas garder cette clé. Mettez à jour son système, ou continuez avec le code.",
  "secret-incorrect": "Cette clé n'ouvre plus l'application. Tapez votre code, puis désactivez et réactivez la reconnaissance dans les réglages.",
  echec: "La reconnaissance n'a pas abouti. Tapez votre code.",
};
const aleatoire = n => crypto.getRandomValues(new Uint8Array(n));
let api = () => navigator.credentials;
export const remplacerApi = fn => { api = fn || (() => navigator.credentials); };   // pour les essais

export async function possible() {
  try { return !!api()?.create && typeof PublicKeyCredential === "function" && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; }
}
const enveloppe = async () => (await lireEntete())?.visage || null;
export const active = async () => !!(await enveloppe());

const demande = async fn => {
  try { const r = await fn(); if (!r) throw new Error("annule"); return r; }
  catch (e) { throw new Error(e.message === "annule" || ["NotAllowedError", "AbortError"].includes(e.name) ? "annule" : e.name === "NotSupportedError" ? "non-prise-en-charge" : "echec", { cause: e }); }
};
const secretDe = c => c.getClientExtensionResults?.().prf?.results?.first || null;
const lire = (id, sel) => demande(() => api().get({ publicKey: { challenge: aleatoire(32), allowCredentials: [{ type: "public-key", id }], userVerification: "required", timeout: 60000, extensions: { prf: { eval: { first: sel } } } } }));

export async function activer() {
  const cle = cleStockage(), sel = aleatoire(32);
  // La feuille du téléphone peut couvrir la page : l'application ne doit pas se refermer pendant ce temps.
  const { id, secret } = await pendantAction(async () => {
    const c = await demande(() => api().create({ publicKey: {
      rp: { name: "Procédia" }, user: { id: aleatoire(16), name: "Procédia", displayName: "Procédia" }, challenge: aleatoire(32),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" }, timeout: 60000, extensions: { prf: { eval: { first: sel } } } } }));
    const id = new Uint8Array(c.rawId);
    // Certains téléphones ne rendent le secret qu'à la lecture suivante.
    return { id, secret: secretDe(c) || secretDe(await lire(id, sel)) };
  });
  if (!secret) throw new Error("non-prise-en-charge");
  await ecrireEntete({ ...(await lireEntete()), visage: { id: versB64(id), prf: versB64(sel), enveloppe: await envelopperAvecSecret(cle, secret) } });
}

export async function desactiver() {
  const { visage, ...reste } = await lireEntete();
  if (visage) await ecrireEntete(reste);
}

export async function ouvrirParVisage() {
  const v = await enveloppe();
  if (!v) throw new Error("echec");
  const secret = secretDe(await lire(depuisB64(v.id), depuisB64(v.prf)));
  if (!secret) throw new Error("non-prise-en-charge");
  ouvrirAvecCle(await ouvrirAvecSecret(v.enveloppe, secret));
}
