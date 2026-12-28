// Envoi par internet : le fichier du téléphone, déjà chiffré pour un seul ordinateur, part dans un dépôt GitHub privé
// de l'utilisateur, sous une seconde enveloppe ouverte par un code qu'il choisit.
// Un fichier = une branche « envoi/<liaison>/<horodatage>-<aléa> » vers un commit sans parent qui ne contient que lui.
// L'ordinateur efface la branche après l'import : plus rien n'y mène dans le dépôt. Aucune course entre deux envois.
// Dans l'autre sens, le pack de l'ordinateur pour un téléphone : branche « pack/<liaison>/… », effacée par le
// téléphone après l'import ; un nouveau pack efface les précédents de la même liaison.
// Synchronisation : « gav-tel/<liaison>/… » et « gav-poste/<liaison>/… », « cameras-tel/… » et « cameras-poste/… », lues
// seulement quand on clique.
// Partagé avec le téléphone (outils/construire-mobile.py).
import { envelopperTransfert, ouvrirTransfert, chiffrer, dechiffrer, TRANSFERT_MIN } from "../coffre.js";

export const API = "https://api.github.com";
export const FORMAT = "procedia-internet";
export const CODE_MIN = TRANSFERT_MIN;
export const VERIFICATION = 5 * 60 * 1000;   // le poste regarde toutes les 5 minutes, page visible
const RE_DEPOT = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/;
const RE_CLE = /^[A-Za-z0-9_]{20,255}$/;
const RE_LIAISON = /^[A-Za-z0-9_-]{4,60}$/;
const RE_BRANCHE = /^(envoi|pack|(?:gav|cameras)-(?:tel|poste))\/([A-Za-z0-9_-]{4,60})\/(\d{8}T\d{6}Z)-([a-z0-9]{6,12})$/;
// envoi : téléphone → ordinateur ; pack : ordinateur → téléphone ; les autres : synchronisation, du téléphone ou du poste.
export const SENS = Object.freeze(Object.fromEntries(["envoi", "pack", "gav-tel", "gav-poste", "cameras-tel", "cameras-poste"].map(k => [k, k])));
const sensSur = s => { if (!Object.hasOwn(SENS, s)) throw new Error("sens-invalide"); return s; };

// « https://github.com/moi/procedia-envois », « github.com/moi/procedia-envois.git » ou « moi/procedia-envois ».
export function lireDepot(saisie) {
  const s = String(saisie ?? "").trim().replace(/^https?:\/\//i, "").replace(/^(www\.)?github\.com\//i, "").replace(/\/+$/, "").replace(/\.git$/i, "");
  const m = RE_DEPOT.exec(s);
  if (!m || m[2] === "." || m[2] === "..") throw new Error("depot-invalide");
  return `${m[1]}/${m[2]}`;
}

// Réglage complet, ou erreur nommée. Le code n'est pas exigé sur le poste (il peut être tapé à chaque fois).
export function controlerReglage({ depot, cle, code } = {}, { codeRequis = true } = {}) {
  const r = { depot: lireDepot(depot), cle: String(cle ?? "").trim() };
  if (!RE_CLE.test(r.cle)) throw new Error("cle-invalide");
  const c = String(code ?? "");
  if (codeRequis || c) {
    if ([...c.normalize("NFC").trim()].length < CODE_MIN) throw new Error("code-trop-court");
    r.code = c;
  }
  return r;
}

// ---------- Seconde enveloppe : le code de l'utilisateur ----------
export async function chiffrerAvecCode(texte, code) {
  const cle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  let transfert;
  try { transfert = await envelopperTransfert(cle, code); } catch { throw new Error("code-trop-court"); }
  return JSON.stringify({ format: FORMAT, v: 1, transfert, ...(await chiffrer(cle, String(texte))) });
}

export async function dechiffrerAvecCode(texte, code) {
  let o;
  try { o = JSON.parse(texte); } catch { throw new Error("fichier-illisible"); }
  if (!o || o.format !== FORMAT || o.v !== 1) throw new Error("fichier-illisible");
  let cle;
  try { cle = await ouvrirTransfert(o.transfert, code); } catch (e) { throw new Error(e.message === "mot-de-passe-incorrect" ? "code-incorrect" : "fichier-illisible"); }
  let t;
  try { t = await dechiffrer(cle, o); } catch { throw new Error("fichier-modifie"); }
  if (typeof t !== "string") throw new Error("fichier-illisible");
  return t;
}

// ---------- Dépôt GitHub ----------
const horodatage = (d = new Date()) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
const alea = () => [...crypto.getRandomValues(new Uint8Array(8))].map(o => "abcdefghijklmnopqrstuvwxyz0123456789"[o % 36]).join("");
export const dateDeBranche = h => `${h.slice(0, 4)}-${h.slice(4, 6)}-${h.slice(6, 8)}T${h.slice(9, 11)}:${h.slice(11, 13)}:${h.slice(13, 15)}Z`;
const utf8 = t => new TextEncoder().encode(t);
const depuisBase64 = s => { const b = atob(String(s).replace(/\s+/g, "")); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new TextDecoder().decode(u); };
export const TAILLE_MAX = 40 * 1024 * 1024;   // fichier du téléphone (25 Mo) + enveloppe et base64

// f : fetch, remplacé dans les essais par un faux GitHub. Erreurs : reseau, cle-refusee, depot-introuvable, depot-public, depot-vide, github.
export function creerDepot({ depot, cle }, { f = (...a) => fetch(...a) } = {}) {
  const base = `${API}/repos/${lireDepot(depot)}`;
  async function appel(chemin, { methode = "GET", corps, attendus = [200] } = {}) {
    let r;
    try {
      r = await f(base + chemin, {
        method: methode, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${cle}`, "X-GitHub-Api-Version": "2022-11-28", ...(corps ? { "Content-Type": "application/json" } : {}) },
        ...(corps ? { body: JSON.stringify(corps) } : {}),
      });
    } catch { throw new Error("reseau"); }
    if (attendus.includes(r.status)) return r.status === 204 ? null : r.json();
    // Trop d'écritures à la suite (GitHub en admet 500 par heure, 4 par fichier envoyé) : à reprendre plus tard.
    if (r.status === 429 || (r.status === 403 && (r.headers?.get("retry-after") || r.headers?.get("x-ratelimit-remaining") === "0"))) throw new Error("trop-d-envois");
    if (r.status === 401 || r.status === 403) throw new Error("cle-refusee");
    if (r.status === 404) throw new Error("depot-introuvable");
    if (r.status === 409) throw new Error("depot-vide");
    throw new Error("github");
  }
  return {
    // Dépôt joignable avec cette clé, et privé : un dépôt public est refusé.
    async verifier() {
      const d = await appel("");
      if (!d || d.private !== true) throw new Error("depot-public");
      return { nom: d.full_name || lireDepot(depot) };
    },
    async deposer(liaison, texte, { sens = "envoi" } = {}) {
      sensSur(sens);
      if (!RE_LIAISON.test(String(liaison))) throw new Error("liaison-invalide");
      if (utf8(texte).length > TAILLE_MAX) throw new Error("trop-gros");
      await this.verifier();
      const h = horodatage(), nom = `${sens}/${liaison}/${h}-${alea()}`;
      const blob = await appel("/git/blobs", { methode: "POST", corps: { content: texte, encoding: "utf-8" }, attendus: [201] });
      const arbre = await appel("/git/trees", { methode: "POST", corps: { tree: [{ path: "envoi.json", mode: "100644", type: "blob", sha: blob.sha }] }, attendus: [201] });
      const commit = await appel("/git/commits", { methode: "POST", corps: { message: "Envoi", tree: arbre.sha, parents: [] }, attendus: [201] });
      await appel("/git/refs", { methode: "POST", corps: { ref: "refs/heads/" + nom, sha: commit.sha }, attendus: [201] });
      return { branche: nom, quand: dateDeBranche(h) };
    },
    // Fichiers en attente pour ces liaisons (celles de ce poste), du plus ancien au plus récent.
    async lister(liaisons, { sens = "envoi" } = {}) {
      sensSur(sens);
      const l = [];
      for (const id of new Set(liaisons)) {
        if (!RE_LIAISON.test(String(id))) continue;
        const refs = await appel(`/git/matching-refs/heads/${sens}/${id}/`);
        for (const r of Array.isArray(refs) ? refs : []) {
          const nom = String(r?.ref || "").replace(/^refs\/heads\//, ""), m = RE_BRANCHE.exec(nom);
          if (m && m[1] === sens && m[2] === id && /^[0-9a-f]{40}$/.test(r?.object?.sha || "")) l.push({ branche: nom, liaison: id, quand: dateDeBranche(m[3]), commit: r.object.sha });
        }
      }
      return l.sort((a, b) => a.branche.localeCompare(b.branche));
    },
    async telecharger({ commit }) {
      const c = await appel(`/git/commits/${commit}`);
      const t = await appel(`/git/trees/${c?.tree?.sha}`);
      const e = (t?.tree || []).find(x => x.path === "envoi.json" && x.type === "blob");
      if (!e) throw new Error("fichier-illisible");
      if (e.size > TAILLE_MAX) throw new Error("trop-gros");
      const b = await appel(`/git/blobs/${e.sha}`);
      if (b?.encoding !== "base64") throw new Error("fichier-illisible");
      return depuisBase64(b.content);
    },
    async supprimer({ branche }) {
      if (!RE_BRANCHE.test(branche)) throw new Error("branche-invalide");
      try { await appel(`/git/refs/heads/${branche}`, { methode: "DELETE", attendus: [204] }); }
      catch (e) { if (e.message !== "depot-introuvable" && e.message !== "github") throw e; }   // déjà effacée (422 ou 404)
    },
  };
}

export const MESSAGES = {
  reseau: "Pas de connexion à GitHub. Vérifiez le réseau, ou envoyez par courriel.",
  "cle-refusee": "GitHub refuse la clé d'accès : elle est fausse, expirée, ou ne donne pas accès à ce dépôt.",
  "depot-introuvable": "Dépôt introuvable avec cette clé. Vérifiez son nom et l'accès donné à la clé.",
  "depot-public": "Ce dépôt est public : rien n'y est envoyé. Rendez-le privé, ou créez un dépôt privé.",
  "depot-vide": "Le dépôt est vide : sur GitHub, ajoutez-y un fichier (par exemple un README), puis réessayez.",
  "depot-invalide": "Nom de dépôt non reconnu. Écrivez « propriétaire/dépôt » ou collez son adresse GitHub.",
  "cle-invalide": "Clé d'accès non reconnue : collez-la telle que GitHub l'a affichée.",
  "code-trop-court": `Le code doit compter au moins ${CODE_MIN} caractères.`,
  "code-incorrect": "Ce code n'ouvre pas ce fichier.",
  "fichier-illisible": "Ce fichier n'est pas un envoi de Procédia.",
  "fichier-modifie": "Ce fichier a été modifié ou abîmé.",
  "trop-d-envois": "GitHub demande de patienter : trop d'envois à la suite. Reprenez dans une heure au plus, rien n'est perdu.",
  "trop-gros": "Fichier trop gros pour un envoi par internet.",
  github: "GitHub a répondu par une erreur. Réessayez plus tard, ou envoyez par courriel.",
};
export const message = e => MESSAGES[e?.message] || MESSAGES.github;
