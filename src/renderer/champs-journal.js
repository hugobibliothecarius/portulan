// Champs d'une note de Journal ou d'une note de l'équipe, les mêmes à l'ajout et dans « Description » : projet, puis noms selon le type, sous le nom et dans l'ordre que le groupe a choisis. À l'ajout, la catégorie et les champs que le groupe a créés s'y joignent.
import { t } from "../shared/langue.js";
import { CHAMP_PROJETS, enLignes, preparerChampsAjout } from "./champs-equipe.js";
import { ajouterFiches, creerChampNoms } from "./champs-noms.js";
import { estPresent, listerCrees, listerDisposition } from "../shared/listes-equipe.js";
import { modifierListe } from "../shared/modification.js";
import { simplifier } from "../shared/notes.js";
import { estDeType, EVENEMENT, NOMS } from "../shared/types.js";

const reunir = (inscrits, offerts) => [...inscrits, ...offerts.filter((nom) => !inscrits.some((autre) => simplifier(autre) === simplifier(nom)))];

// noms : voir lireNoms. projets : noms à offrir. suivi : celui de la note, ou undefined pour un ajout. Un projet lié conserve son nom écrit.
// Retourne { champs, verifier, ecrire } : verifier(saisie) retourne un message si une valeur n'est pas valide, et ecrire(saisie) crée les fiches des noms ajoutés, et retourne la promesse d'une fonction qui écrit les champs dans le texte de la note.
export function preparerChampsJournal(noms, projets, suivi) {
  const { projets: lies = [] } = suivi ?? {};
  const lire = (cle) => suivi?.[cle] ?? [];
  const presents = listerDisposition("journal");
  // Les participants sont dans toutes les notes : ils ne font pas partie des champs du groupe.
  const definis = Object.entries(NOMS).flatMap(([type, siens]) => siens.map((champ) => ({ ...champ, type }))).filter(({ propriete }) => propriete === "participants" || estPresent("journal", propriete));
  const champsNoms = definis.map(({ propriete, cle, type, libelle, ...champ }) =>
    creerChampNoms(noms, lire(cle), { ...champ, libelle: presents.find((present) => present.cle === propriete)?.nom ?? libelle, nom: propriete, visible: (saisie) => estDeType(saisie.type, type) }));
  const crees = listerCrees("journal");
  const groupe = preparerChampsAjout(suivi ? [] : presents.flatMap((champ) => (champ.cle === "categorie" ? [{ ...champ, visible: ({ type }) => estDeType(type, EVENEMENT), depart: estPresent("journal", "type") ? champ.valeurs[0].nom : "" }] : crees.filter(({ cle }) => cle === champ.cle))), noms);
  const placer = ({ nom }) => presents.findIndex(({ cle }) => nom === cle || nom === `champ-${cle}`);
  const relier = (texte, propriete, avant, choisis, estRelie) => (texte === null || choisis.join("\n") === avant.join("\n") ? texte
    : modifierListe(texte, propriete, choisis.map((nom) => (!avant.includes(nom) && estRelie(nom) ? `[[${nom}]]` : nom))));
  return {
    champs: [
      { nom: "projet", libelle: t("Projet"), type: "liens", valeur: lies, options: reunir(lies, projets).map((nom) => ({ valeur: nom, titre: nom })), ...CHAMP_PROJETS },
      ...[...champsNoms, ...groupe.champs].sort((a, b) => placer(a) - placer(b)),
    ],
    verifier: groupe.verifier,
    async ecrire(saisie) {
      const voulus = definis.filter(({ type }) => suivi || estDeType(saisie.type, type));
      const fiches = [...noms.fiches]; // un nom qui a une fiche est écrit comme un lien, à la façon de Portulan
      for (const { propriete } of voulus) fiches.push(...await ajouterFiches(noms, champsNoms.find(({ nom }) => nom === propriete), enLignes(saisie[propriete] ?? "")));
      await groupe.ajouter(saisie);
      return (texte) => {
        const lie = relier(texte, "projet", lies, enLignes(saisie.projet), () => true);
        const complete = lie === null ? null : groupe.ecrire(lie, saisie);
        return voulus.reduce((resultat, { propriete, cle }) => relier(resultat, propriete, lire(cle), enLignes(saisie[propriete] ?? ""), (nom) => fiches.includes(nom)), complete);
      };
    },
  };
}
