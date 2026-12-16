// Stockage local chiffré (IndexedDB). Rien ne quitte le poste.
// Magasins : "coffre" (entête du coffre, non secret), "donnees" (valeurs chiffrées),
// "poignees" (poignées de dossiers, non sérialisables donc non chiffrées : elles ne contiennent pas de données).
import { chiffrer, dechiffrer } from "./coffre.js";

let nomBase = "aides-enqueteur";
let cleCourante = null;

export function utiliserBase(nom) { nomBase = nom; }

function ouvrirBase() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(nomBase, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const m of ["coffre", "donnees", "poignees"]) {
        if (!db.objectStoreNames.contains(m)) db.createObjectStore(m);
      }
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

async function operation(magasin, mode, fn) {
  const db = await ouvrirBase();
  try {
    return await new Promise((ok, ko) => {
      const tx = db.transaction(magasin, mode);
      const req = fn(tx.objectStore(magasin));
      let resultat;
      if (req) req.onsuccess = () => { resultat = req.result; };
      tx.oncomplete = () => ok(resultat);
      tx.onerror = () => ko((req && req.error) || tx.error || new Error("erreur-stockage"));
      tx.onabort = () => ko((req && req.error) || tx.error || new Error("transaction-annulee"));
    });
  } finally {
    db.close();
  }
}

export async function lireEntete() {
  return (await operation("coffre", "readonly", s => s.get("entete"))) ?? null;
}
export function ecrireEntete(entete) {
  return operation("coffre", "readwrite", s => s.put(entete, "entete"));
}
// Création : échoue si un coffre existe déjà (évite qu'un 2e onglet écrase le premier).
export async function creerEntete(entete) {
  try {
    await operation("coffre", "readwrite", s => s.add(entete, "entete"));
  } catch (e) {
    if (e && e.name === "ConstraintError") throw new Error("coffre-existant");
    throw e;
  }
}

export function ouvrirStockage(cle) { cleCourante = cle; }
export function fermerStockage() { cleCourante = null; }
export function estOuvert() { return cleCourante !== null; }
export function cleStockage() {
  if (!cleCourante) throw new Error("stockage-verrouille");
  return cleCourante;
}

export async function lire(nom) {
  const cle = cleStockage();
  const brut = await operation("donnees", "readonly", s => s.get(nom));
  if (brut == null) return null;
  return dechiffrer(cle, brut);
}

export async function ecrire(nom, valeur) {
  const cle = cleStockage();
  const c = await chiffrer(cle, valeur);
  await operation("donnees", "readwrite", s => s.put(c, nom));
}

export async function effacer(nom) {
  cleStockage();
  await operation("donnees", "readwrite", s => s.delete(nom));
}

export function lirePoignee(nom) {
  return operation("poignees", "readonly", s => s.get(nom)).then(v => v ?? null);
}
export function ecrirePoignee(nom, poignee) {
  return operation("poignees", "readwrite", s => s.put(poignee, nom));
}

export async function effacerTout() {
  for (const m of ["coffre", "donnees", "poignees"]) {
    await operation(m, "readwrite", s => s.clear());
  }
}
