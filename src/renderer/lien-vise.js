// Lien où se trouve le curseur dans Milkdown : le trouver, changer sa destination ou le retirer. Un lien est un passage du texte, ou un élément « [[note]] » (voir liens-notes.js).
import { lireLienNomme } from "../shared/lien.js";
import { nommerLien } from "./liens-notes.js";

const estAdresse = (adresse) => /^[a-z][a-z\d+.-]*:/i.test(adresse); // « https: » ou « mailto: », et non le chemin d'une note
export const nommerAdresse = (adresse) => adresse.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");

function nommerNote(adresse) {
  const nom = adresse.replace(/^\[\[|\]\]$/g, "").replace(/#.*$/, "").split("/").at(-1).replace(/\.md$/i, "");
  try {
    return adresse.startsWith("[[") ? nom : decodeURIComponent(nom);
  } catch {
    return nom; // un « % » écrit tel quel
  }
}

// Une adresse écrite dans le texte est toujours lue comme un lien, même avec « \ » : la retirer n'aurait aucun effet.
const ADRESSE_LUE = /https?:\/\/|www\.|\S@\S+\.\S/i;

// Liens d'un paragraphe, dans l'ordre : { from, to, adresse, texte, suitCible, estRetirable }. suitCible : le texte est le nom de la destination, et change avec elle.
function listerLiens(parent, debut) {
  const liens = [];
  parent.forEach((noeud, decalage) => {
    const from = debut + decalage;
    const to = from + noeud.nodeSize;
    if (noeud.type.name === "lienNote") {
      const { valeur } = noeud.attrs;
      const lu = valeur.startsWith("!") ? null : lireLienNomme(valeur.slice(2, -2).replace("\\|", "|"));
      if (lu) liens.push({ from, to, adresse: lu.adresse, texte: nommerLien(valeur), suitCible: !valeur.includes("|") });
      return;
    }
    const marque = noeud.marks.find(({ type }) => type.name === "link");
    if (!marque) return;
    const precedent = liens.at(-1);
    const texte = noeud.isText ? noeud.text : "";
    if (precedent?.to === from && precedent.marque?.eq(marque)) Object.assign(precedent, { to, texte: precedent.texte + texte }); // une partie est en gras, par exemple
    else liens.push({ from, to, adresse: marque.attrs.href, texte, marque });
  });
  return liens.map(({ marque, suitCible, ...lien }) => ({
    ...lien, estRetirable: !ADRESSE_LUE.test(lien.texte), suitCible: suitCible ?? (estAdresse(lien.adresse) ? [lien.adresse, nommerAdresse(lien.adresse)] : [nommerNote(lien.adresse)]).includes(lien.texte),
  }));
}

// Lien qui contient la sélection. Pour un curseur entre deux liens, celui qui le suit. undefined : aucun lien.
export function trouverLien({ selection: { from, to, $from, $to } }) {
  if (!$from.sameParent($to) || !$from.parent.inlineContent) return undefined;
  const liens = listerLiens($from.parent, $from.start()).filter((lien) => lien.from <= from && lien.to >= to);
  return liens.find((lien) => lien.to > from) ?? liens[0];
}

// Ce qui désigne la destination d'un lien dans le champ « Note ou adresse Web ».
export const ecrireCible = ({ adresse }) => (estAdresse(adresse) ? adresse : nommerNote(adresse));

// Remplace un lien par du texte de même style.
const remplacer = (tr, { from, to }, texte, marques = []) => {
  const { schema } = tr.doc.type;
  const { marks } = tr.doc.nodeAt(from);
  return tr.replaceWith(from, to, schema.text(texte, marques.reduce((toutes, marque) => marque.addToSet(toutes), marks.filter(({ type }) => type !== schema.marks.link))));
};

// choix : { titre, adresse } de la nouvelle destination.
export function changerLien(tr, lien, { titre, adresse }) {
  const { type } = tr.doc;
  const marque = type.schema.marks.link.create({ href: adresse });
  const estElement = tr.doc.nodeAt(lien.from).type.name === "lienNote";
  if (estElement || lien.suitCible) return remplacer(tr, lien, lien.suitCible ? titre : lien.texte, [marque]);
  return tr.addMark(lien.from, lien.to, marque);
}

// Le texte affiché demeure.
export function retirerLien(tr, lien) {
  if (tr.doc.nodeAt(lien.from).type.name === "lienNote") return remplacer(tr, lien, lien.texte);
  return tr.removeMark(lien.from, lien.to, tr.doc.type.schema.marks.link);
}
