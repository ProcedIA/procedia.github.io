// Heures clés d'une garde à vue : le bandeau au-dessus des onglets et l'onglet où l'on note les avis. Commun au poste et au
// téléphone. Chaque morceau rend sa fonction « suivre », rappelée à chaque saisie et au fil du temps, sans toucher aux champs.
import { el, champs } from "./registre-ecran.js";
import { AVIS, PROLONGATIONS, MAX_PROLONGATIONS, DUREE_PROPOSEE, OBS_MAX, calculer, phraseReste, listeProlongations, etatAvis, avisMontres, direAvis, dire, dureeCourte, noterFait, noterSansObjet, remettreAFaire, jourPour, verifierAvis, momentDe } from "./heures.js";

const Maj = t => t && t[0].toUpperCase() + t.slice(1);
const btn = (nom, texte, onclick, classe = "btn sec petit") => el("button", { type: "button", classe, texte, "data-gav": nom, onclick });
const montrer = (e, oui) => { e.hidden = !oui; };

// Temps restant d'une fiche de la liste.
export function resteDeListe(f, maintenant) {
  const noeud = el("span", { classe: "gav-reste", "data-gav": "reste" });
  const suivre = () => { const c = calculer(f, maintenant()); noeud.textContent = Maj(phraseReste(c)); noeud.dataset.etat = c.etat; montrer(noeud, noeud.textContent); };
  suivre(); return { noeud, suivre };
}

const TITRE_RESTE = { depassee: "Dépassée depuis", terminee: "Mesure", proche: "Fin proche, reste" };
function valeurReste(c) {
  if (c.etat === "terminee") return "terminée"; if (c.reste === null) return "—";
  return c.etat === "a-venir" ? "début à venir" : dureeCourte(Math.abs(c.reste));
}
export function monterBandeau(f, { maintenant, aller }) {
  const cle = nom => { const titre = el("span", { classe: "aide" }), valeur = el("b", { "data-gav": nom }); return { titre, valeur, noeud: el("div", {}, [titre, valeur]) }; };
  const debut = cle("cle-debut"), fin = cle("cle-fin"), reste = cle("cle-reste"), puces = el("div", { classe: "gav-puces" }), dit = el("p", { classe: "aide", "data-gav": "dit-bandeau" });
  const noeud = el("section", { classe: "gav-heures", "aria-label": "Heures clés", "data-gav": "bandeau" }, [el("div", { classe: "gav-cles" }, [debut.noeud, fin.noeud, reste.noeud]), puces, dit]);
  let avant = "";
  function suivre() {
    const c = calculer(f, maintenant()), finie = c.etat === "terminee"; noeud.dataset.etat = c.etat;
    debut.titre.textContent = "Début"; debut.valeur.textContent = c.debut ? dire(c.debut) : "à indiquer";
    fin.titre.textContent = finie ? "Fin inscrite" : `Fin prévue (${c.total} h${c.proposee ? ", à confirmer" : ""})`; fin.valeur.textContent = finie ? dire(c.finie) : c.fin ? dire(c.fin) : "—";
    reste.titre.textContent = TITRE_RESTE[c.etat] || "Reste"; reste.valeur.textContent = valeurReste(c);
    dit.textContent = "Aide-mémoire : aucun délai légal n'est vérifié.";
    const l = avisMontres(f).map(([k, t]) => { const e = etatAvis(f, k); return [k, e.etat, `${t} : ${direAvis(e)}`]; }), cle = JSON.stringify(l);
    if (cle !== avant) { avant = cle; puces.replaceChildren(...l.map(([k, etat, texte]) => el("button", { type: "button", classe: "gav-puce", texte, "data-puce": k, "data-etat": etat, onclick: () => aller(k) }))); }
  }
  suivre(); return { noeud, suivre };
}

// La fiche est modifiée sur place ; change() la fait garder.
export function monterHeures(zone, { fiche: f, change = () => {}, maintenant = () => new Date() }) {
  const h = f.heures, dit = el("p", { "data-gav": "dit-fin" }), prol = el("p", { "data-gav": "dit-prolongations" }), rappel = el("p", { classe: "info", "data-gav": "rappel-prolongation", texte: "Le registre porte une notification de droits en prolongation : indiquez ici la durée de cette prolongation." });
  const note = () => { suivre(); change(f); }, { champ, groupe } = champs(f, note);
  const duree = el("input", { classe: "input", id: "gav-h-duree", type: "text", inputMode: "numeric", maxLength: 3, autocomplete: "off", placeholder: `${DUREE_PROPOSEE} proposées`, value: h.duree, "data-gav": "duree" });
  duree.addEventListener("input", () => { const v = duree.value.replace(/\D/g, "").replace(/^0+/, ""); if (v !== duree.value) duree.value = v; if (h.duree !== v) { h.duree = v; note(); } });
  const poser = l => { h.prolongations = l.join(","); note(); };
  const plus = PROLONGATIONS.map(n => btn("prolonger-" + n, `+ ${n} h`, () => poser([...listeProlongations(f), n]))), retirer = btn("retirer-prolongation", "Retirer la dernière", () => poser(listeProlongations(f).slice(0, -1)));

  // Un cadre par avis. Les champs restent en place pendant la saisie : seuls les textes et les boutons changent.
  function cadre([k, titre]) {
    const id = "gav-h-" + k, a = () => f.heures.avis[k]; let repere = a().jour;
    const etat = el("b", { "data-avis-etat": k }), origine = el("p", { classe: "aide" }), alerte = el("p", { classe: "gav-verifier" }), reprises = el("div", { classe: "actions" });
    const fait = moment => { noterFait(f, k, moment); repere = a().jour; note(); }, b = (nom, texte, fn, classe) => btn(`${nom}-${k}`, texte, fn, classe);
    const bFait = b("fait", "Fait maintenant", () => fait(momentDe(maintenant())), "btn petit"), bSans = b("sans", "Sans objet", () => { noterSansObjet(f, k); note(); }), bRemettre = b("remettre", "Remettre à faire", () => { remettreAFaire(f, k); note(); });
    const bAutre = b("autre", "Indiquer une autre heure", () => { const e = etatAvis(f, k); fait(`${e.jour}T${e.heure}`); });
    const jour = el("input", { classe: "input", type: "date", id: id + "-jour", "data-avis-jour": k }), heure = el("input", { classe: "input", type: "time", id: id + "-heure", "data-avis-heure": k });
    const obs = el("input", { classe: "input", id: id + "-obs", maxLength: OBS_MAX, autocomplete: "off", value: a().obs, "data-avis-obs": k, placeholder: "ex. message laissé, rappeler" });
    for (const ev of ["input", "change"]) {
      jour.addEventListener(ev, () => { if (a().etat === "fait" && a().jour !== jour.value) { a().jour = repere = jour.value; note(); } });
      // repere : le jour choisi, pour qu'une heure tapée chiffre par chiffre ne recule pas la date plusieurs fois.
      heure.addEventListener(ev, () => { if (a().etat !== "fait" || a().heure === heure.value) return; a().heure = heure.value; if (heure.value && repere) a().jour = jourPour(heure.value, repere, maintenant()); note(); });
      obs.addEventListener(ev, () => { if (a().obs !== obs.value) { a().obs = obs.value; note(); } });
    }
    const quand = el("div", { classe: "gav-champs" }, [[jour, "Date"], [heure, "Heure"]].map(([x, t]) => el("div", {}, [el("label", { classe: "champ", for: x.id, texte: t }), x])));
    const noeud = el("fieldset", { classe: "gav-groupe gav-avis", "data-avis": k }, [el("legend", { texte: titre }), etat, origine, alerte, el("div", { classe: "actions" }, [bFait, bSans, bAutre, bRemettre]), reprises, quand, el("label", { classe: "champ", for: obs.id, texte: "Observation" }), obs]);
    return { k, noeud, suivre() {
      const e = etatAvis(f, k), ici = !e.source; noeud.dataset.etat = e.etat; montrer(noeud, avisMontres(f).some(x => x[0] === k));
      etat.textContent = e.etat === "fait" && e.jour && e.heure ? `Fait le ${direAvis(e)}` : Maj(direAvis(e));
      origine.textContent = e.note + (e.source === "registre" ? " Pour la corriger, modifiez la ligne du registre." : ""); montrer(origine, e.note);
      alerte.textContent = verifierAvis(f, e, maintenant()); montrer(alerte, alerte.textContent);
      montrer(bFait, e.etat !== "fait"); montrer(bSans, e.etat !== "sans"); montrer(bAutre, e.source === "registre"); montrer(bRemettre, e.etat !== "afaire" && e.source !== "registre");
      montrer(quand, ici && e.etat === "fait"); if (jour.value !== e.jour) jour.value = e.jour; if (heure.value !== e.heure) heure.value = e.heure;
      reprises.replaceChildren(...e.reprises.map(r => btn("reprendre-" + k, `Reprendre l'heure du registre : ${dire(r.moment)} (${r.texte.slice(0, 80)})`, () => fait(r.moment)))); montrer(reprises, e.reprises.length);
    } };
  }
  const cadres = AVIS.map(cadre);
  function suivre() {
    const c = calculer(f, maintenant()), l = listeProlongations(f);
    dit.textContent = c.etat === "terminee" ? `Fin inscrite : ${dire(c.finie)}.` : !c.debut ? "Indiquez la date et l'heure de début : la fin prévue se calcule seule." : `Fin prévue le ${dire(c.fin)}${c.proposee ? `, avec ${DUREE_PROPOSEE} h proposées d'office : confirmez ou corrigez la durée` : ""}. ${Maj(phraseReste(c))}.`;
    prol.textContent = l.length ? `Prolongations : ${l.map(n => `+ ${n} h`).join(", ")}. Total : ${c.total} h.` : "Aucune prolongation indiquée.";
    montrer(retirer, l.length); for (const b of plus) b.disabled = l.length >= MAX_PROLONGATIONS;
    montrer(rappel, !l.length && f.periodes.some(p => p.type === "droits-prolongation"));
    cadres.forEach(x => x.suivre());
  }
  zone.classList.add("gav");
  zone.replaceChildren(el("p", { classe: "info", texte: "Aide-mémoire. Il compte avec les durées que vous indiquez et ne vérifie aucun délai légal. Application fermée, il ne prévient de rien. Le registre, la fiche de surveillance et le message ne changent pas." }),
    groupe("Durée de la mesure", [champ("debutJour", "Date de début", { type: "date" }), champ("debutHeure", "Heure de début", { type: "time" }), el("div", {}, [el("label", { classe: "champ", for: duree.id, texte: "Durée de départ, en heures" }), duree]),
      el("div", { classe: "large" }, [el("span", { classe: "champ", texte: "Prolongation" }), prol, rappel, el("div", { classe: "actions" }, [...plus, retirer]), dit])]),
    el("div", { classe: "gav-grille" }, cadres.map(x => x.noeud)));
  suivre();
  return { suivre, montrer: k => { const n = cadres.find(x => x.k === k)?.noeud; n?.scrollIntoView({ block: "center" }); n?.querySelector("button:not([hidden])")?.focus({ preventScroll: true }); } };
}
