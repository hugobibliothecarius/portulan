// Surlignage d'Obsidian dans Milkdown : « ==texte== ». Les signes touchent le texte.
import { $mark, $remark } from "@milkdown/kit/utils";

const SIGNE = /==/g;

// Réunit dans un élément « surlignage » ce qui se trouve entre deux signes d'un même paragraphe, mise en forme comprise.
function reunir(parent) {
  if (!parent.children) return;
  parent.children.forEach(reunir);
  const suite = [];
  let ouverture; // rang, dans suite, de l'élément qui suit le premier signe
  const fermer = (avant) => {
    const contenu = [...suite.splice(ouverture), ...avant];
    suite.push({ type: "surlignage", children: contenu });
    ouverture = undefined;
  };
  for (const enfant of parent.children) {
    if (enfant.type !== "text" || !enfant.value.includes("==")) {
      suite.push(enfant);
      continue;
    }
    const { value } = enfant;
    const ecrire = (debut, fin) => (fin > debut ? [{ type: "text", value: value.slice(debut, fin) }] : []);
    let debut = 0;
    for (const { index } of value.matchAll(SIGNE)) {
      const [avant, apres] = [value[index - 1], value[index + 2]];
      if (avant === "=" || apres === "=") continue;
      if (ouverture !== undefined && !/\s/.test(avant ?? "") && (index > debut || suite.length > ouverture)) {
        fermer(ecrire(debut, index));
      } else if (ouverture === undefined && !/\s/.test(apres ?? "") && aFermeture(parent, enfant, index + 2)) {
        suite.push(...ecrire(debut, index));
        ouverture = suite.length;
      } else continue;
      debut = index + 2;
    }
    suite.push(...ecrire(debut, value.length));
  }
  parent.children = suite;
}

// Un signe sans fermeture est du texte.
function aFermeture(parent, enfant, place) {
  const rang = parent.children.indexOf(enfant);
  const estFermeture = (texte, debut, estSuite) => [...texte.matchAll(SIGNE)].some(({ index }) => index >= debut + (estSuite ? 0 : 1) && !/[\s=]/.test(texte[index - 1] ?? "") && texte[index + 2] !== "=");
  return estFermeture(enfant.value, place, false) || parent.children.slice(rang + 1).some(({ type, value }) => type === "text" && estFermeture(value, 0, true));
}

const lecture = $remark("surlignage", () => function () {
  (this.data().toMarkdownExtensions ??= []).push({
    handlers: { surlignage: (noeud, _, etat, place) => `==${etat.containerPhrasing(noeud, { ...place, before: "=", after: "=" })}==` },
  });
  return reunir;
});

const marque = $mark("surlignage", () => ({
  parseDOM: [{ tag: "mark" }],
  toDOM: () => ["mark", 0],
  parseMarkdown: {
    match: ({ type }) => type === "surlignage",
    runner(etat, noeud, type) {
      etat.openMark(type);
      etat.next(noeud.children);
      etat.closeMark(type);
    },
  },
  toMarkdown: { match: ({ type }) => type.name === "surlignage", runner: (etat, noeud) => { etat.withMark(noeud, "surlignage"); } },
}));

export const surlignage = [lecture, marque].flat();
