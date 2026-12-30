// Section « Espaces » de la page « Réglages » du groupe : ceux que Portulan fournit et ceux que le groupe ajoute, dans l'ordre des onglets. Le propriétaire et les administrateurs les modifient.
// Le serveur conserve la liste au complet, espaces supprimés compris : leurs notes demeurent, et un espace supprimé peut être ajouté de nouveau (voir composerEspaces, espace.js).
import { associerMenu } from "./contexte.js";
import { ajouterPoignee } from "./deplacement.js";
import { fort } from "./effets.js";
import { composerEspaces, estAjoute, FOURNIS } from "../shared/espace.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { corrigerReglages, corrigerTexte, verifierReglages } from "../shared/listes-equipe.js";
import { ACCES_MEMBRES, decrireNiveau, nommerNiveau } from "../shared/niveaux.js";
import { creerTableauReglages } from "./tableau-reglages.js";
import { AJOUTER, MODIFIER, nommerFenetre, SUPPRIMER } from "../shared/verbes.js";
import { ECRITURE, NIVEAUX } from "../shared/visibilite.js";

// Clé d'un nouvel espace : le groupe en a peu, et huit chiffres hexadécimaux suffisent pour qu'aucun autre groupe n'ait la même.
const creerCleEspace = () => `espace-${crypto.randomUUID().slice(0, 8)}`;
// Forme conservée : un espace fourni qui a son nom de départ n'en contient pas.
const abreger = ({ cle, nom, retire }) => ({ cle, ...(FOURNIS.find((fourni) => fourni.cle === cle)?.nom !== nom && { nom }), ...(retire && { retire }) });

// equipe, signaler et estInactif : comme dans creerListes. changer(reglages, niveaux) : enregistre tous les réglages, et retourne la promesse d'un message si le serveur refuse.
export function creerEspaces({ equipe, changer, signaler, estInactif }) {
  const espaces = composerEspaces(equipe.reglages);
  const [presents, retires] = [false, true].map((voulu) => espaces.filter(({ retire }) => retire === voulu));
  const estModifiable = equipe.role !== "membre";

  async function enregistrer(nouveaux, niveaux) {
    const reglages = corrigerReglages({ ...equipe.reglages, espaces: nouveaux.map(abreger) });
    return verifierReglages(reglages, equipe.reglages) || changer(reglages, niveaux);
  }
  const executer = async (promesse) => signaler(await promesse);
  const remplacer = (espace, changement) => espaces.map((autre) => (autre === espace ? { ...autre, ...changement } : autre));

  // Le niveau se modifie ensuite dans « Politique de partage ».
  const ouvrirNouveau = (ancre) => ouvrirFormulaire({
    ancre, titre: "Ajouter un espace", bouton: AJOUTER,
    champs: [
      { nom: "nom", libelle: "Nom", requis: true },
      { nom: "niveau", libelle: ACCES_MEMBRES, type: "choix", valeur: ECRITURE, options: NIVEAUX.map((niveau) => ({ valeur: niveau, titre: nommerNiveau(niveau), precision: decrireNiveau(undefined, niveau) })) },
    ],
    enregistrer({ nom, niveau }) {
      const cle = creerCleEspace();
      return enregistrer([...presents, { cle, nom: corrigerTexte(nom) }, ...retires], { [cle]: niveau });
    },
  });
  const ouvrirModification = (ancre, espace) => ouvrirFormulaire({
    ancre, titre: "Modifier l'espace",
    champs: [{ nom: "nom", libelle: "Nom", valeur: espace.nom, requis: true }],
    enregistrer: ({ nom }) => enregistrer(remplacer(espace, { nom: corrigerTexte(nom) })),
  });
  const ouvrirSuppression = (ancre, espace) => ouvrirFormulaire({
    ancre, titre: nommerFenetre("Supprimer l'espace", espace.nom), bouton: SUPPRIMER, danger: true, champs: [],
    effets: () => [
      { texte: ["Les notes de cet espace ", fort("demeureront"), "."] },
      { texte: ["L'onglet demeurera pour les membres qui y ont ", fort("encore des notes"), "."] },
    ],
    enregistrer: () => enregistrer(remplacer(espace, { retire: true })),
  });
  // Un espace supprimé revient à la fin, avec ses notes, ses champs et son niveau d'accès.
  const reprendre = (espace) => executer(enregistrer([...presents, { ...espace, retire: false }, ...retires.filter((autre) => autre !== espace)]));
  function ouvrirAjout(ancre) {
    if (retires.length === 0) return ouvrirNouveau(ancre);
    const [ajoutes, fournis] = [true, false].map((voulu) => retires.filter(({ cle }) => estAjoute(cle) === voulu));
    const lister = (choix, groupe) => choix.map((espace, rang) => ({ contenu: [espace.nom], groupe: rang === 0 ? groupe : undefined, choisir: () => reprendre(espace) }));
    return ouvrirChoix(ancre, AJOUTER, [{ contenu: ["Nouveau"], choisir: () => ouvrirNouveau(ancre) }, ...lister(fournis, "Prédéfinis"), ...lister(ajoutes, "Supprimés")]);
  }

  const tableau = creerTableauReglages({
    titre: "titre-espaces", colonnes: ["Nom"],
    rangees: presents.map(({ nom }) => ({ nom, contenu: [nom], cellules: [], ...(estModifiable && { commandes: () => [] }) })), // remplacées ci-dessous, avec les déplacements
  });
  tableau.id = "liste-espaces";
  [...tableau.tBodies[0].rows].forEach((ligne, rang) => {
    if (!estModifiable) return;
    const espace = presents[rang];
    const deplacer = (nouveau) => executer(enregistrer([...presents.toSpliced(rang, 1).toSpliced(nouveau, 0, espace), ...retires]));
    const estDeplacable = presents.length > 1;
    if (estDeplacable) {
      ajouterPoignee(ligne, espace.nom, async (nouveau) => {
        await deplacer(nouveau);
        document.getElementById(tableau.id)?.querySelectorAll(".poignee")[nouveau]?.focus();
      }, ligne.cells[0]);
    }
    associerMenu(ligne, () => {
      const inactif = estInactif();
      const creerCommande = (titre, agir) => ({ titre, inactif, executer: () => agir(ligne.querySelector(".actions"), espace) });
      const placer = (titre, nouveau, absent) => ({ titre, inactif: inactif || absent, executer: () => deplacer(nouveau) });
      const deplacements = [{ titre: "Déplacer", commandes: [placer("Monter", rang - 1, rang === 0), placer("Descendre", rang + 1, rang === presents.length - 1), placer("Mettre en tête", 0, rang === 0)] }];
      return { titre: espace.nom, commandes: [creerCommande(MODIFIER, ouvrirModification), ...(estDeplacable ? deplacements : []), ...(espace.cle === "journal" ? [] : [null, creerCommande(SUPPRIMER, ouvrirSuppression)])] };
    });
  });
  return { tableau, ouvrirAjout };
}
