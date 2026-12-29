// Champs d'une note de Journal ou d'une note de l'équipe, les mêmes à l'ajout et dans « Modifier la description » : projet, puis catégorie et noms, selon le type.
import { CHAMP_PROJETS, enLignes } from "./champs-equipe.js";
import { ajouterFiches, creerChampNoms } from "./champs-noms.js";
import { modifierListe, modifierPropriete } from "../shared/modification.js";
import { simplifier } from "../shared/notes.js";
import { CATEGORIES, EVENEMENT, NOMS } from "../shared/types.js";

const reunir = (inscrits, offerts) => [...inscrits, ...offerts.filter((nom) => !inscrits.some((autre) => simplifier(autre) === simplifier(nom)))];

// noms : voir lireNoms. projets : noms à offrir. suivi : celui de la note, ou undefined pour un ajout. Un projet lié conserve son nom écrit.
// Retourne { champs, ecrire } : ecrire(saisie) crée les fiches des noms ajoutés, et retourne la promesse d'une fonction qui écrit les champs dans le texte de la note.
export function preparerChampsJournal(noms, projets, suivi) {
  const { projets: lies = [], categorie = suivi ? "" : CATEGORIES[0] } = suivi ?? {};
  const lire = (cle) => suivi?.[cle] ?? [];
  const champsNoms = Object.entries(NOMS).flatMap(([type, definis]) => definis.map(({ propriete, cle, ...champ }) =>
    creerChampNoms(noms, lire(cle), { ...champ, nom: propriete, visible: (saisie) => saisie.type === type })));
  const relier = (texte, propriete, avant, choisis, estRelie) => (texte === null || choisis.join("\n") === avant.join("\n") ? texte
    : modifierListe(texte, propriete, choisis.map((nom) => (!avant.includes(nom) && estRelie(nom) ? `[[${nom}]]` : nom))));
  return {
    champs: [
      { nom: "projet", libelle: "Projet", type: "liens", valeur: lies, options: reunir(lies, projets).map((nom) => ({ valeur: nom, titre: nom })), ...CHAMP_PROJETS },
      {
        nom: "categorie", libelle: "Catégorie", type: "choix", valeur: categorie, visible: ({ type }) => type === EVENEMENT,
        options: ["", ...reunir(categorie ? [categorie] : [], CATEGORIES).sort((a, b) => CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b))].map((nom) => ({ valeur: nom, titre: nom })),
      },
      ...champsNoms,
    ],
    async ecrire(saisie) {
      const definis = NOMS[saisie.type] ?? [];
      const fiches = [...noms.fiches]; // un nom qui a une fiche est écrit comme un lien, à la façon de Portulan
      for (const { propriete } of definis) fiches.push(...await ajouterFiches(noms, champsNoms.find(({ nom }) => nom === propriete), enLignes(saisie[propriete])));
      return (texte) => {
        const lie = relier(texte, "projet", lies, enLignes(saisie.projet), () => true);
        const classe = lie === null || saisie.type !== EVENEMENT || saisie.categorie === (suivi?.categorie ?? "") ? lie : modifierPropriete(lie, "categorie", saisie.categorie || null);
        return definis.reduce((resultat, { propriete, cle }) => relier(resultat, propriete, lire(cle), enLignes(saisie[propriete]), (nom) => fiches.includes(nom)), classe);
      };
    },
  };
}
