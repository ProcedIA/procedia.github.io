// Liste NATINF sans serveur (téléphone) : même recherche que serveur.py (chercher_infractions), sur la base préparée
// par outils/construire-mobile.py (natinf/base.json). repondre() imite /api/infractions pour les écrans du poste.
const CHAMPS = ["numero", "nature", "qualification", "definie", "reprimee"];

// Comme sans_accents() du serveur : sans accents ni caractère hors ASCII, en minuscules, espaces réduits.
export const sansAccents = t => String(t ?? "").normalize("NFD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const RE_ARTICLE = /^(?:art(?:icle)?\.?\s*)?(?:([lrda])\s*\*?\s*\.?\s*)?(\d+(?:-\d+)+|\d{3,}(?:-\d+)*)$/;
const echapper = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// lignes : [numero, nature, qualification, définie, réprimée, citées en définition, citées en répression, brouillon ?]
export function preparerBase(brut) {
  if (!brut || !Array.isArray(brut.lignes)) throw new Error("base");
  const lignes = brut.lignes.map(l => ({ l, q: sansAccents(l[2]), a: sansAccents(l[3] + " " + l[4]) }));
  return { ...brut, lignes, parNumero: new Map(lignes.map(x => [x.l[0], x.l])) };
}
const resultat = l => Object.fromEntries(CHAMPS.map((c, i) => [c, l[i]]));

export function chercher(base, question, limite = 100) {
  const q = sansAccents(question).slice(0, 200);
  if (!q) return { total: 0, resultats: [] };
  if (/^\d+$/.test(q)) { const l = base.parNumero.get(+q); return { total: l ? 1 : 0, resultats: l ? [resultat(l)] : [] }; }
  const a = /^[\w.* -]+$/.test(q) ? q.replace(/ /g, "").match(RE_ARTICLE) : null;
  if (a && a[2].includes("-")) {
    // « 222-37 » ne trouve ni 222-37-1 ni 1222-37 ; « L.5132-7 » exige le L.
    const motif = new RegExp((a[1] ? `(?<![\\w-])${a[1]}\\*?\\.` : "(?<![\\w-])") + echapper(a[2]) + "(?!\\d|-\\d)");
    const l = base.lignes.filter(x => x.a.includes(a[2]) && motif.test(x.a)).map(x => resultat(x.l));
    return { total: l.length, resultats: l.slice(0, limite) };
  }
  const mots = q.split(/[^a-z0-9]+/).filter(m => m.length > 1).slice(0, 8);
  if (!mots.length) return { total: 0, resultats: [] };
  const l = base.lignes.filter(x => mots.every(m => x.q.includes(m)));
  return { total: l.length, resultats: l.slice(0, limite).map(x => resultat(x.l)) };
}

// Une fiche, comme le serveur la rend : textes cités (avec leur texte officiel quand la base l'a) et brouillon d'éléments.
export function fiche(base, numero) {
  const l = base.parNumero.get(+numero);
  if (!l) return null;
  const textes = cites => (cites || []).map(([code, num, precision]) => {
    const t = base.articles[`${code} ${num}`] || {};
    return { code, code_nom: base.codes[code] || code, num, precision, texte: t.texte ?? null, debut: t.debut ?? null, fin: t.fin ?? null, futur: t.futur ?? null, id: t.id ?? null };
  });
  return { ...resultat(l), textes_definie: textes(l[5]), textes_reprimee: textes(l[6]), elements: l[7] || null };
}

// Réponses de /api/infractions (?q= ou ?n=), pour brancherInfractions() et choisirInfraction().
export function repondre(base, adresse) {
  const u = new URL(adresse, "https://x/"), corps = j => new Response(JSON.stringify({ version: base.version, source: base.source, ...j }), { headers: { "Content-Type": "application/json" } });
  if (u.pathname !== "/api/infractions") return new Response("{}", { status: 404 });
  if (u.searchParams.has("n")) { const f = fiche(base, u.searchParams.get("n")); return corps(f ? { total: 1, resultats: [f], textes: base.textes } : { total: 0, resultats: [] }); }
  return corps(chercher(base, u.searchParams.get("q") || ""));
}

let promesse = null;
export const chargerBase = (adresse = "/natinf/base.json") => (promesse ||= fetch(adresse).then(r => { if (!r.ok) throw new Error("base"); return r.json(); }).then(preparerBase).catch(e => { promesse = null; throw e; }));
// Un fetch qui répond depuis la base locale.
export const rechercheLocale = () => async adresse => repondre(await chargerBase(), adresse);
