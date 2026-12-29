// Liens d'Obsidian dans Milkdown : [[note]], [[note|texte]] et ![[fichier]]. Ils sont lus et réécrits tels quels.
import { InputRule } from "@milkdown/kit/prose/inputrules";
import { $inputRule, $node, $remark } from "@milkdown/kit/utils";

const OUVRANT = "[".charCodeAt(0);
const FERMANT = "]".charCodeAt(0);
const EXCLAMATION = "!".charCodeAt(0);

// Lecture d'un lien, un caractère à la fois, selon les règles de micromark, le lecteur de Markdown de Milkdown.
function lireLien(effets, reussir, refuser) {
  let vide = true;
  const attendre = (attendu, suite) => (caractere) => {
    if (caractere !== attendu) return refuser(caractere);
    effets.consume(caractere);
    return suite;
  };
  const fin = (caractere) => {
    if (caractere !== FERMANT) return refuser(caractere);
    effets.consume(caractere);
    effets.exit("lienNote");
    return reussir;
  };
  const nom = (caractere) => {
    // null : fin du texte. Un nombre négatif : fin de ligne.
    if (caractere === null || caractere < 0 || caractere === OUVRANT || (caractere === FERMANT && vide)) return refuser(caractere);
    vide = false;
    effets.consume(caractere);
    return caractere === FERMANT ? fin : nom;
  };
  const crochets = attendre(OUVRANT, attendre(OUVRANT, nom));
  return (caractere) => {
    effets.enter("lienNote");
    return caractere === EXCLAMATION ? attendre(EXCLAMATION, crochets)(caractere) : crochets(caractere);
  };
}

const lecture = $remark("lienNote", () => function () {
  const reglages = this.data();
  const regle = { name: "lienNote", tokenize: lireLien };
  (reglages.micromarkExtensions ??= []).push({ text: { [OUVRANT]: regle, [EXCLAMATION]: regle } });
  (reglages.fromMarkdownExtensions ??= []).push({
    enter: { lienNote(jeton) { this.enter({ type: "lienNote", value: this.sliceSerialize(jeton) }, jeton); } },
    exit: { lienNote(jeton) { this.exit(jeton); } },
  });
  (reglages.toMarkdownExtensions ??= []).push({ handlers: { lienNote: ({ value }) => value } });
});

// Texte affiché : celui qui suit la barre, sinon le nom de la note.
export const nommerLien = (valeur) => valeur.replace(/^!?\[\[|\]\]$/g, "").replace("\\|", "|").split("|").at(-1);

const lien = $node("lienNote", () => ({
  group: "inline",
  inline: true,
  atom: true,
  attrs: { valeur: { default: "" } },
  parseDOM: [{ tag: "a[data-lien-note]", getAttrs: (element) => ({ valeur: element.dataset.lienNote }) }],
  toDOM: ({ attrs: { valeur } }) => ["a", { "data-lien-note": valeur }, nommerLien(valeur)],
  parseMarkdown: { match: ({ type }) => type === "lienNote", runner: (etat, noeud, type) => etat.addNode(type, { valeur: noeud.value }) },
  toMarkdown: { match: ({ type }) => type.name === "lienNote", runner: (etat, noeud) => etat.addNode("lienNote", undefined, noeud.attrs.valeur) },
}));

// Taper [[note]] crée le lien au dernier crochet.
const saisie = $inputRule((ctx) => new InputRule(/!?\[\[[^[\]]+\]\]$/, (etat, [valeur], debut, fin) =>
  etat.tr.replaceWith(debut, fin, lien.type(ctx).create({ valeur }))));

export const liensNotes = [lecture, lien, saisie].flat();
