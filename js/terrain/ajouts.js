// Ajouts et corrections faits sur le téléphone dans les listes (enquêteurs, magistrats, personnes requises…).
// Partagé par le poste et le téléphone : mêmes listes, même contrôle, même façon de les poser.
const norm = v => String(v ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
const c = (k, titre, plus = {}) => ({ k, titre, ...plus });
const texte = (titre, exemple) => [c(null, titre, { exemple, obligatoire: true })];
const DESTINATAIRE = [c("court", "Nom affiché", { obligatoire: true }), c("requerons", "Destinataire et adresse postale (REQUÉRONS)", { lignes: true, obligatoire: true }), c("envoi", "Adresse d'envoi", { exemple: "adresse électronique, ou remise en main propre" })];
const STATUTS = [["", "Non renseigné"], ["cosp", "COSP"], ["noncosp", "non COSP"], ["nonconc", "non concerné"]];

// champs : k null = la liste ne contient que du texte. dans : partie du pack qui porte la liste.
export const LISTES = {
  enqueteurs: { titre: "Enquêteurs", champs: [c("nom", "Grade, prénom, nom", { exemple: "Adjudant Prénom NOM, OPJ", obligatoire: true }), c("mail", "Courriel", { type: "email" })], cle: "nom", dans: "" },
  magistrats: { titre: "Magistrats du parquet", champs: texte("Nom et qualité", "Madame Prénom NOM, substitut du Procureur…"), dans: "requisitions" },
  juges: { titre: "Juges d'instruction", champs: texte("Nom et qualité", "Monsieur Prénom NOM, juge d'instruction…"), dans: "requisitions" },
  unites: { titre: "Unités", champs: texte("Nom de l'unité", "BTA …"), dans: "unite" },
  prestataires: { titre: "Prestataires", champs: [c("lib", "Nom ou structure, et qualité", { lignes: true, obligatoire: true }), c("adresse", "Adresse"), c("mail", "Courriel", { type: "email" }), c("tel", "Téléphone", { type: "tel" }), c("statut", "Statut", { options: STATUTS })], cle: "lib", dans: "", neuf: { type: "autre" }, caches: ["type", "metier"] },
  interpretes: { titre: "Interprètes", champs: [c("nom", "Nom et prénom", { obligatoire: true }), c("langues", "Langues"), c("adresse1", "Adresse"), c("adresse2", "Code postal et ville"), c("courriel", "Courriel", { type: "email" }), c("telephone", "Téléphone", { type: "tel" })], cle: "nom", dans: "" },
  orgs: { titre: "Organismes (environnement)", champs: [...DESTINATAIRE.slice(0, 1), c("titre", "Titre de la réquisition", { obligatoire: true }), ...DESTINATAIRE.slice(1), c("mission", "Mission", { lignes: true, obligatoire: true })], cle: "id", dans: "requisitions", caches: ["id"] },
  dcMedecins: { titre: "Médecins", champs: DESTINATAIRE, cle: "court", dans: "requisitions" },
  dcPF: { titre: "Pompes funèbres", champs: DESTINATAIRE, cle: "court", dans: "requisitions" },
  ops: { titre: "Opérateurs de téléphonie", champs: DESTINATAIRE, cle: "id", dans: "requisitions", caches: ["id"] },
  labos: { titre: "Laboratoires", champs: [c("nom", "Nom affiché", { obligatoire: true }), c("requerons", "Destinataire (REQUÉRONS)", { lignes: true, obligatoire: true }), c("adresse", "Adresse postale", { lignes: true }), c("tel", "Téléphone", { type: "tel" }), c("mail", "Courriel", { type: "email" }), c("devis", "Courriel pour les devis", { type: "email" }),
    c("bio", "Analyses génétiques", { case: true }), c("tox", "Toxicologie", { case: true }), c("ana", "Anatomopathologie", { case: true }), c("ircgn", "IRCGN", { case: true })], cle: "nom", dans: "requisitions" },
};
const MAX = 200, MAX_TEXTE = 3000;

export const cleDe = (liste, valeur) => norm(LISTES[liste].cle ? valeur?.[LISTES[liste].cle] : valeur);
export const libelleDe = (liste, valeur) => String(typeof valeur === "string" ? valeur : valeur.court || valeur.nom || valeur.lib || "").trim();

const refuser = () => { throw new Error("dossier-invalide"); };
// Rien d'autre que les champs connus n'entre dans les réglages du poste.
export function controlerAjouts(l) {
  if (l == null) return [];
  if (!Array.isArray(l) || l.length > MAX) refuser();
  const chaine = v => (typeof v === "string" && v.length <= MAX_TEXTE ? v.trim() : refuser());
  return l.map(a => {
    if (!a || typeof a !== "object" || !Object.hasOwn(LISTES, a.liste)) refuser();
    const def = LISTES[a.liste]; let valeur;
    if (!def.cle) valeur = chaine(a.valeur);
    else {
      if (!a.valeur || typeof a.valeur !== "object") refuser();
      valeur = {};
      for (const f of def.champs) if (a.valeur[f.k] !== undefined) valeur[f.k] = f.case ? a.valeur[f.k] === true : chaine(a.valeur[f.k]);
      for (const k of def.caches || []) if (a.valeur[k] !== undefined) valeur[k] = /^[\w-]{0,60}$/.test(a.valeur[k]) ? a.valeur[k] : refuser();
    }
    if (!cleDe(a.liste, valeur)) refuser();
    return { liste: a.liste, avant: a.avant ? norm(chaine(a.avant)) : "", valeur };
  });
}

// Pose un ajout dans une liste. fait : « ajoute », « modifie » ou « deja » (rien à changer). L'ordre ne bouge pas :
// les réglages du poste retiennent des rangs.
export function poser(liste, existants, a) {
  const l = [...(existants || [])], k = cleDe(liste, a.valeur), rang = cle => l.findIndex(x => cleDe(liste, x) === cle);
  const i = a.avant ? rang(a.avant) : -1;
  if (i < 0) {
    if (rang(k) >= 0) return { l, fait: "deja" };
    const neuf = LISTES[liste].cle ? { ...LISTES[liste].neuf, ...a.valeur } : a.valeur;
    return { l: [...l, neuf], fait: "ajoute" };
  }
  const autre = rang(k), nouveau = typeof a.valeur === "string" ? a.valeur : { ...l[i], ...a.valeur };
  // Le nouveau nom est déjà celui d'une autre entrée : une seconde du même nom n'apporterait que de la confusion.
  if (autre >= 0 && autre !== i) return { l, fait: "deja" };
  const pareil = typeof nouveau === "string" ? nouveau === l[i] : Object.keys(a.valeur).every(x => (l[i][x] ?? "") === a.valeur[x] || (l[i][x] === undefined && a.valeur[x] === false));
  if (pareil) return { l, fait: "deja" };
  const avant = l[i]; l[i] = nouveau;
  return { l, fait: "modifie", avant };
}

// objet : réglages du poste (listes à plat) ou pack (listes rangées par partie). Rend une copie et le sort de chaque ajout.
function poserTous(objet, ajouts, lire, ecrire) {
  let o = objet; const faits = [];
  for (const a of ajouts || []) {
    if (!lire(o, a.liste, true)) { faits.push({ fait: "impossible" }); continue; }
    const r = poser(a.liste, lire(o, a.liste), a); faits.push({ fait: r.fait, avant: r.avant });
    if (r.fait !== "deja") o = ecrire(o, a.liste, r.l);
  }
  return { objet: o, faits };
}
export const poserSurReglages = (reglages, ajouts) => poserTous(reglages, ajouts, (o, k) => o[k] || [], (o, k, l) => ({ ...o, [k]: l }));
const partie = (p, k) => (LISTES[k].dans ? p[LISTES[k].dans] : p);
// Une partie que le poste n'a pas mise dans le pack (réquisitions, unité) ne se crée pas d'ici.
export const poserSurPack = (pack, ajouts) => poserTous(pack, ajouts, (p, k) => partie(p, k) && (partie(p, k)[k] || []),
  (p, k, l) => (LISTES[k].dans ? { ...p, [LISTES[k].dans]: { ...p[LISTES[k].dans], [k]: l } } : { ...p, [k]: l }));
export const listeDuPack = (pack, k) => (partie(pack, k) ? partie(pack, k)[k] || [] : null);

// Sur le poste : ce que chaque ajout changerait, sans rien enregistrer.
export function examinerAjouts({ reglages, interpretes }, ajouts) {
  return ajouts.map(ajout => {
    const { faits: [f], objet } = poserSurReglages({ ...reglages, interpretes }, [ajout]);
    const cle = cleDe(ajout.liste, ajout.valeur), complet = (objet[ajout.liste] || []).find(v => cleDe(ajout.liste, v) === cle) || ajout.valeur;
    return { ajout, fait: f.fait, avant: f.avant, complet };
  });
}
