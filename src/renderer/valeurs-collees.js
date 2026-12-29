// Valeurs d'un tableur dans le presse-papiers : texte séparé par des tabulations, ou tableau d'une page Web.

// Lit un texte séparé par des tabulations. Excel entoure de guillemets une cellule qui contient un retour à la ligne ou un guillemet. Retourne null si le texte n'est pas un tableau.
export function lireTexteTableur(texte) {
  if (!texte.includes("\t")) return null;
  const rangs = [[]];
  let position = 0;
  while (position <= texte.length) {
    const citee = texte.slice(position).match(/^"((?:[^"]|"")*)"(?=\t|\r?\n|$)/);
    const brute = citee?.[0] ?? texte.slice(position).match(/^[^\t\r\n]*/)[0];
    rangs.at(-1).push((citee ? citee[1].replace(/""/g, "\"") : brute).trim());
    position += brute.length;
    const separateur = texte.slice(position).match(/^(?:\t|\r\n?|\n)/)?.[0];
    if (!separateur) break;
    position += separateur.length;
    if (separateur !== "\t") {
      if (position === texte.length) break; // Excel termine chaque ligne par un retour
      rangs.push([]);
    }
  }
  const largeur = rangs[0].length;
  return largeur > 1 && rangs.every((rang) => rang.length === largeur) ? rangs : null;
}

// Cellules du tableau d'une page Web, s'il est seul dans le presse-papiers, ou null. Une cellule fusionnée donne une cellule remplie, puis des places vides (undefined).
export function lirePageTableur(html) {
  if (!/<table/i.test(html)) return null;
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const element of body.querySelectorAll("style, script")) element.remove();
  const tableaux = body.querySelectorAll("table");
  if (tableaux.length !== 1 || body.textContent.trim() !== tableaux[0].textContent.trim()) return null;
  const rangs = [...tableaux[0].rows].map(({ cells }) => [...cells].flatMap((cellule) => [cellule, ...Array(cellule.colSpan - 1).fill(undefined)]));
  const largeur = Math.max(0, ...rangs.map(({ length }) => length));
  return largeur > 0 ? rangs.map((rang) => [...rang, ...Array(largeur - rang.length).fill(undefined)]) : null;
}
