// Fusion d'une modification externe du fichier .md dans la note partagée.
import * as Y from "yjs";

// Compare deux listes d'éléments (lignes ou mots) et retourne les passages modifiés.
// Méthode de la plus longue sous-suite commune : les éléments inchangés servent de repères.
function comparer(a, n) {
  // communs[i][j] : nombre d'éléments communs entre la fin de a (dès i) et la fin de n (dès j).
  const communs = Array.from({ length: a.length + 1 }, () => new Uint32Array(n.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = n.length - 1; j >= 0; j--) {
      communs[i][j] = a[i] === n[j]
        ? communs[i + 1][j + 1] + 1
        : Math.max(communs[i + 1][j], communs[i][j + 1]);
    }
  }

  const passages = [];
  let i = 0, j = 0, position = 0;
  while (i < a.length || j < n.length) {
    if (i < a.length && j < n.length && a[i] === n[j]) {
      position += a[i].length;
      i++; j++;
      continue;
    }
    const passage = { position, retire: "", ajoute: "" };
    while ((i < a.length || j < n.length) && !(i < a.length && j < n.length && a[i] === n[j])) {
      if (j === n.length || (i < a.length && communs[i + 1][j] >= communs[i][j + 1])) passage.retire += a[i++];
      else passage.ajoute += n[j++];
    }
    position += passage.retire.length;
    passages.push(passage);
  }
  return passages;
}

const enLignes = (texte) => texte.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const enMots = (texte) => texte.match(/\s+|\S+/g) ?? [];

// Compare les lignes, puis les mots des lignes modifiées, pour toucher le moins de texte possible.
export const comparerTextes = (ancien, nouveau) => comparer(enLignes(ancien), enLignes(nouveau)).flatMap((lignes) =>
  comparer(enMots(lignes.retire), enMots(lignes.ajoute))
    .map((mots) => ({ ...mots, position: lignes.position + mots.position })));

// Début et fin communs de deux textes. Un emoji compte deux unités, à ne pas séparer.
function mesurerBords(ancien, nouveau) {
  const maximum = Math.min(ancien.length, nouveau.length);
  let debut = 0;
  while (debut < maximum && ancien[debut] === nouveau[debut]) debut++;
  if (debut && /[\uD800-\uDBFF]/.test(ancien[debut - 1])) debut--;
  let fin = 0;
  while (fin < maximum - debut && ancien.at(-1 - fin) === nouveau.at(-1 - fin)) fin++;
  if (fin && /[\uDC00-\uDFFF]/.test(ancien.at(-fin))) fin--;
  return [debut, fin];
}

// Comme comparerTextes, mais lettre par lettre dans un mot modifié : deux personnes peuvent écrire dans le même mot.
// Le début et la fin communs sont exclus d'abord : une frappe coûte peu, même dans une longue note.
export function comparerLettres(ancien, nouveau) {
  const [debut, fin] = mesurerBords(ancien, nouveau);
  return comparerTextes(ancien.slice(debut, ancien.length - fin), nouveau.slice(debut, nouveau.length - fin)).map(({ position, retire, ajoute }) => {
    const [avant, apres] = mesurerBords(retire, ajoute);
    return { position: debut + position + avant, retire: retire.slice(avant, retire.length - apres), ajoute: ajoute.slice(avant, ajoute.length - apres) };
  });
}

// etatBase : état Yjs de la note quand le fichier et la note étaient identiques.
// contenu : texte du fichier après la modification externe.
// Retourne un nouvel état, à fusionner avec la note partagée.
export function integrer(etatBase, contenu) {
  const copie = new Y.Doc();
  if (etatBase) Y.applyUpdate(copie, etatBase);
  const texte = copie.getText("contenu");
  // L'éditeur emploie "\n" : les fins de ligne de Windows sont converties.
  const nouveau = contenu.replaceAll("\r\n", "\n");

  const passages = comparerTextes(texte.toString(), nouveau);
  // De la fin vers le début, pour que les positions restantes demeurent exactes.
  copie.transact(() => {
    for (const { position, retire, ajoute } of passages.reverse()) {
      texte.delete(position, retire.length);
      texte.insert(position, ajoute);
    }
  });
  return Y.encodeStateAsUpdate(copie);
}
