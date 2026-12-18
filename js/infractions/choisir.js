// Fenêtre « Choisir une infraction » : recherche dans la liste NATINF, puis texte proposé, modifiable avant d'être inséré.
// Sert aux écrans que Procédia remplit lui-même (registre de garde à vue, étiquettes, bordereaux) ; jamais aux PV du logiciel de rédaction.

const el = (tag, props = {}, enfants = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null) continue; if (k === "texte") e.textContent = v; else if (k === "classe") e.className = v; else if (/^(data|aria)-/.test(k) || k === "for") e.setAttribute(k, v); else e[k] = v; }
  for (const c of [].concat(enfants)) if (c != null && c !== false) e.append(c);
  return e;
};

// Texte proposé : la qualification et son numéro NATINF, sans les articles (ils restent dans la fiche Infractions).
export const PROPOSITIONS = {
  avecNumero: i => `${String(i.qualification || "").trim()} (NATINF ${i.numero})`,
  qualification: i => String(i.qualification || "").trim(),
};

let numero = 0;
// Rend { numero, qualification, texte } ou null si l'on ferme sans insérer.
// Sans serveur (téléphone), la recherche se règle une fois pour tous les boutons « Choisir dans les infractions ».
let rechercheParDefaut = (...a) => fetch(...a);
export const reglerRecherche = f => { rechercheParDefaut = f; };
export function choisirInfraction({ titre = "Choisir une infraction", proposer = PROPOSITIONS.avecNumero, f = rechercheParDefaut, doc = document } = {}) {
  return new Promise(resolve => {
    const id = "inf-choix-" + ++numero, fen = el("dialog", { classe: "inf-choix", "aria-labelledby": id + "-t", "data-inf-choix": "" });
    const q = el("input", { classe: "input", type: "search", placeholder: "Numéro NATINF, mot-clé ou article", autocomplete: "off", spellcheck: false, "aria-label": "Rechercher une infraction", "data-choix": "q" });
    const etat = el("p", { classe: "aide", role: "status", "data-choix": "etat" }), liste = el("ul", { classe: "inf-liste", "data-choix": "liste" });
    const texte = el("textarea", { classe: "input", id: id + "-x", rows: 5, "data-choix": "texte" }), zoneTexte = el("div", { hidden: true }, [el("label", { classe: "champ", for: texte.id, texte: "Texte à insérer, modifiable" }), texte]);
    const inserer = el("button", { type: "button", classe: "btn", texte: "Insérer", disabled: true, "data-choix": "inserer" }), retour = el("button", { type: "button", classe: "btn sec", texte: "← Autre infraction", hidden: true, "data-choix": "retour" });
    const annuler = el("button", { type: "button", classe: "btn sec", texte: "Annuler", "data-choix": "annuler" });
    let choisie = null, demande = 0, attente = null, fini = false;
    const fermer = r => { if (fini) return; fini = true; clearTimeout(attente); if (fen.open) fen.close(); fen.remove(); resolve(r); };
    const voirListe = () => { choisie = null; zoneTexte.hidden = true; retour.hidden = true; inserer.disabled = true; liste.hidden = false; q.hidden = false; q.focus(); };
    const prendre = i => { choisie = i; texte.value = proposer(i); zoneTexte.hidden = false; retour.hidden = false; inserer.disabled = false; liste.hidden = true; q.hidden = true; etat.textContent = `NATINF ${i.numero} — ${i.nature || ""}`; texte.focus(); };
    async function chercher() {
      const v = q.value.trim(), n = ++demande; if (!v) { liste.replaceChildren(); etat.textContent = ""; return; }
      try {
        const r = await f("/api/infractions?" + new URLSearchParams({ q: v }), { cache: "no-store" }); if (!r.ok) throw new Error();
        const j = await r.json(); if (n !== demande) return;
        liste.replaceChildren(...j.resultats.map(i => el("li", {}, el("button", { type: "button", "data-natinf": String(i.numero), onclick: () => prendre(i) }, [el("b", { texte: String(i.numero) }), el("span", { texte: i.qualification }), el("small", { texte: i.nature })]))));
        etat.textContent = !j.total ? "Aucune infraction trouvée." : j.total > j.resultats.length ? `${j.total} infractions : précisez la recherche.` : `${j.total} infraction${j.total > 1 ? "s" : ""}.`;
      } catch { if (n === demande) etat.textContent = "La recherche n'a pas abouti : l'outil local ne répond pas."; }
    }
    q.addEventListener("input", () => { clearTimeout(attente); attente = setTimeout(chercher, 200); });
    inserer.addEventListener("click", () => { const t = texte.value.trim(); if (choisie && t) fermer({ numero: choisie.numero, qualification: choisie.qualification, texte: t }); });
    retour.addEventListener("click", voirListe); annuler.addEventListener("click", () => fermer(null));
    fen.addEventListener("cancel", e => { e.preventDefault(); fermer(null); });
    fen.append(el("h2", { id: id + "-t", texte: titre }), q, etat, liste, zoneTexte, el("div", { classe: "actions" }, [inserer, retour, annuler]));
    doc.body.append(fen); fen.showModal(); q.focus();
    fen.chercher = async v => { q.value = v; await chercher(); };
  });
}

// Ajoute le texte choisi à un champ : à la place du contenu d'une ligne simple, ou sur une nouvelle ligne d'une zone de texte.
// Un événement « input » prévient l'écran, qui garde et redessine comme pour une frappe.
export function ecrireDans(champ, texte) {
  champ.value = champ.tagName === "TEXTAREA" && champ.value.trim() ? champ.value.replace(/\s+$/, "") + "\n" + texte : texte;
  champ.dispatchEvent(new Event("input", { bubbles: true }));
}

// Un bouton « Choisir dans les infractions » qui remplit ce champ.
export function boutonChoix(champ, options = {}, classe = "btn sec petit") {
  const b = el("button", { type: "button", classe, texte: "Choisir dans les infractions", "data-choix-pour": champ.id || "" });
  b.addEventListener("click", async () => { const r = await choisirInfraction(options); if (r) { ecrireDans(champ, r.texte); champ.focus(); } });
  return b;
}
