// Décor de saison de l'accueil, comme sur le poste : Noël du 18 au 29 décembre (sapins, neige, traîneau qui passe,
// « Joyeux Noël ! »), Nouvel An du 30 décembre au 2 janvier (feux d'artifice, « Bonne année »). Chaque année.
import { el } from "./ui.js";
import { saisonDu, anneeSouhaitee } from "/js/saison.js";

const IMG = "/img/fetes/";
const image = (nom, classe) => el("img", { src: IMG + nom + ".png", alt: "", classe });

// Ce qui se pose par-dessus la vidéo de l'accueil (sans capter de toucher), et la ligne de vœux sous elle.
export function decorAccueil(date = new Date()) {
  const saison = saisonDu(date);
  if (!saison) return { saison: null, sur: null, voeux: null };
  const sur = el("div", { classe: "deco-tel", "aria-hidden": "true", "data-saison": saison });
  if (saison === "noel") {
    sur.append(...Array.from({ length: 14 }, (_, i) => el("i", { classe: "flocon", style: `left:${(i * 37 + 11) % 100}%;animation-delay:${-((i * 1.7) % 12)}s;animation-duration:${8 + (i % 5) * 1.5}s` })),
      el("div", { classe: "sapins" }), image("traineau", "traineau"));
  } else {
    sur.append(...[0.08, 0.36, 0.62, 0.84].map((x, i) => el("img", { src: IMG + "feux.png", alt: "", classe: "feu", style: `left:calc((100% - 90px) * ${x});top:${[6, 22, 2, 18][i]}%;animation-delay:${(i * 1.1).toFixed(1)}s` })));
  }
  const texte = saison === "noel" ? "Joyeux Noël !" : `Bonne année ${anneeSouhaitee(date)} !`;
  const voeux = el("p", { classe: "voeux-tel", "data-saison": saison, "aria-label": texte, title: texte }, saison === "noel"
    ? [image("sapin", "v-sapin"), el("span", { texte })]
    : [image("coupes", "v-coupes"), image("bonne-annee", "v-bonne"), el("span", { texte: String(anneeSouhaitee(date)) }), image("horloge", "v-horloge")]);
  return { saison, sur, voeux };
}
