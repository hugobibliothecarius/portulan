// Dossiers des notes sans les règles de classement : le chemin d'un fichier est celui de la note. Les tests des autres modules lisent ainsi un fichier à une place connue.
import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { creerAcces, listerFichiers, retirerVide } from "../../src/server/dossiers.js";
import { ESPACE, estAjoute, SORTES } from "../../src/shared/espace.js";

export function ouvrirDossiersDirects(textes) {
  const situer = (note) => join(textes, `${note}.md`);
  const memeTexte = (_, texte) => texte;
  return {
    ...creerAcces({ situer, preparer: situer, nommer: (note) => note, versDisque: memeTexte, deDisque: memeTexte }),
    deplacer(ancienne, nouvelle) {
      mkdirSync(dirname(situer(nouvelle)), { recursive: true });
      renameSync(situer(ancienne), situer(nouvelle));
    },
    lister: (sorte) => listerFichiers(join(textes, ESPACE, sorte)).map((nom) => `${sorte}/${nom}`),
    listerSortes: () => [...SORTES, ...(existsSync(join(textes, ESPACE)) ? readdirSync(join(textes, ESPACE)).filter(estAjoute) : [])],
    suivre: () => {}, lireNom: () => undefined, retirer: (projet) => retirerVide(join(textes, projet)),
  };
}
