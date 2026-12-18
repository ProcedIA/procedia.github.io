// Décor de saison sur la bande du haut : Noël (« Joyeux Noël », sapins, neige, traîneau du père Noël qui passe de temps en temps)
// du 18 au 29 décembre, Nouvel An (« Bonne année » et feux d'artifice) du 30 décembre au 2 janvier.
// Symboles en images locales (img/fetes), sans réseau. Le décor ne capte aucun clic et reste dans la bande (rien ne déborde).

export function saisonDu(date = new Date()) {
  const m = date.getMonth(), j = date.getDate();
  if (m === 11 && j >= 18 && j <= 29) return "noel";
  if ((m === 11 && j >= 30) || (m === 0 && j <= 2)) return "nouvel-an";
  return null;
}

// Année souhaitée : celle qui commence (le 30 décembre 2026 → 2027).
export function anneeSouhaitee(date = new Date()) {
  return date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
}

const IMG = "img/fetes/"; // symboles fournis (découpés de la planche du 2026-12-18)

function decorNoel() {
  const flocons = Array.from({ length: 18 }, (_, i) =>
    `<i class="flocon" style="left:${(i * 37 + 11) % 100}%;animation-delay:${-(i * 1.7) % 12}s;animation-duration:${9 + (i % 5) * 1.5}s"></i>`).join("");
  return `<div class="sapins"></div>${flocons}<img class="traineau" src="${IMG}traineau.png" alt="">`;
}

function decorNouvelAn() {
  return Array.from({ length: 5 }, (_, i) =>
    `<img class="feu" src="${IMG}feux.png" alt="" style="left:calc((100% - 110px) * ${[0.36, 0.5, 0.62, 0.44, 0.57][i]});top:${[2, 26, 4, 30, 14][i]}px;animation-delay:${(i * 1.1).toFixed(1)}s">`).join("");
}

function voeux(doc, saison, date) {
  const v = doc.createElement("p"); v.id = "voeux-saison"; v.className = "voeux-saison";
  const texte = saison === "noel" ? "Joyeux Noël !" : `Bonne année ${anneeSouhaitee(date)} !`;
  v.setAttribute("aria-label", texte); v.title = texte;
  v.innerHTML = saison === "noel"
    ? `<img class="v-sapin" src="${IMG}sapin.png" alt=""><span>Joyeux Noël !</span>`
    : `<img class="v-coupes" src="${IMG}coupes.png" alt=""><img class="v-bonne" src="${IMG}bonne-annee.png" alt=""><span>${anneeSouhaitee(date)}</span><img class="v-horloge" src="${IMG}horloge.png" alt="">`;
  return v;
}

// Pose (ou retire) le décor du jour. Rappelée toutes les heures : l'application peut rester ouverte d'un jour à l'autre.
export function poserSaison(doc = document, date = new Date()) {
  const saison = saisonDu(date), entete = doc.querySelector("header.site .entete");
  let deco = doc.getElementById("deco-saison");
  doc.getElementById("voeux-saison")?.remove();
  if (!saison || !entete) { deco?.remove(); doc.documentElement.removeAttribute("data-saison"); return null; }
  if (!deco || deco.dataset.saison !== saison) {
    deco?.remove();
    deco = doc.createElement("div"); deco.id = "deco-saison"; deco.className = "deco-saison"; deco.dataset.saison = saison;
    deco.setAttribute("aria-hidden", "true");
    deco.innerHTML = saison === "noel" ? decorNoel() : decorNouvelAn();
    entete.prepend(deco);
  }
  entete.querySelector(".wrap-outils")?.before(voeux(doc, saison, date));
  doc.documentElement.dataset.saison = saison;
  return saison;
}

export function demarrerSaison(doc = document) {
  poserSaison(doc);
  setInterval(() => poserSaison(doc), 60 * 60 * 1000);
}
