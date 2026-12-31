// Section « Espaces » de la page « Réglages » du groupe : les notes du groupe, puis les espaces que Portulan fournit et ceux que le groupe ajoute, dans l'ordre des onglets. Chacun a sa page, avec son nom, son niveau d'accès et ses champs. Le propriétaire et les administrateurs les modifient.
// Le serveur conserve la liste au complet, espaces supprimés compris : leurs notes demeurent, et un espace supprimé peut être ajouté de nouveau (voir composerEspaces, espace.js). Un espace ajouté qui n'a aucune note est supprimé définitivement.
import { traduireListes } from "../shared/valeurs.js";
import { t } from "../shared/langue.js";
import { associerMenu } from "./contexte.js";
import { ajouterPoignee } from "./deplacement.js";
import { fort } from "./effets.js";
import { abregerEspaces, estAjoute, listerReglables, nommerGroupe } from "../shared/espace.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { creer } from "./commun.js";
import { completer, corrigerReglages, corrigerTexte, listerDisposition, verifierReglages } from "../shared/listes-equipe.js";
import { ACCES_MEMBRES, decrireNiveau, GROUPE, nommerNiveau } from "../shared/niveaux.js";
import { adresserEspaceRegle, suivreSurPlace } from "./section-affichee.js";
import { creerAbsence, creerTableauReglages } from "./tableau-reglages.js";
import { AJOUTER, MODIFIER, nommerFenetre, SUPPRIMER } from "../shared/verbes.js";
import { ECRITURE, NIVEAUX } from "../shared/visibilite.js";

// Clé d'un nouvel espace : le groupe en a peu, et huit chiffres hexadécimaux suffisent pour qu'aucun autre groupe n'ait la même.
const creerCleEspace = () => `espace-${crypto.randomUUID().slice(0, 8)}`;

// equipe, signaler et estInactif : comme dans creerListes. changer(reglages, niveaux) : enregistre tous les réglages, et retourne la promesse d'un message si le serveur refuse. creerNiveau(type, nom) : niveau d'accès d'un espace, à afficher. ouvrir(cle) : affiche la page d'un espace.
export function creerEspaces({ equipe, changer, signaler, estInactif, creerNiveau, ouvrir }) {
  const espaces = listerReglables(equipe.reglages);
  const completes = traduireListes(completer(equipe.reglages));
  const [presents, retires] = [false, true].map((voulu) => espaces.filter(({ retire }) => retire === voulu));
  const estModifiable = equipe.role !== "membre";

  async function enregistrer(nouveaux, niveaux) {
    const reglages = corrigerReglages({ ...equipe.reglages, espaces: abregerEspaces(nouveaux, equipe.reglages) });
    return verifierReglages(reglages, equipe.reglages) || changer(reglages, niveaux);
  }
  const executer = async (promesse) => signaler(await promesse);
  const remplacer = (espace, changement) => espaces.map((autre) => (autre === espace ? { ...autre, ...changement } : autre));

  // Le niveau se modifie ensuite dans le tableau, ou dans la page de l'espace.
  const ouvrirNouveau = (ancre) => ouvrirFormulaire({
    ancre, titre: t("Ajouter un espace"), bouton: AJOUTER,
    champs: [
      { nom: "nom", libelle: t("Nom"), requis: true },
      { nom: "niveau", libelle: ACCES_MEMBRES, type: "choix", valeur: ECRITURE, options: NIVEAUX.map((niveau) => ({ valeur: niveau, titre: nommerNiveau(niveau), precision: decrireNiveau(undefined, niveau) })) },
    ],
    enregistrer({ nom, niveau }) {
      const cle = creerCleEspace();
      return enregistrer([...presents, { cle, nom: corrigerTexte(nom) }, ...retires], { [cle]: niveau });
    },
  });
  const renommer = (cle, nom) => enregistrer(espaces.map((espace) => (espace.cle === cle ? { ...espace, nom: corrigerTexte(nom) } : espace)));
  // Un serveur plus ancien n'envoie pas le nombre de notes : il conserve alors l'espace sous « Supprimés ».
  async function ouvrirSuppression(ancre, espace) {
    const nombres = estAjoute(espace.cle) ? (await window.pont.demanderUsages())?.espaces : undefined;
    const estVide = nombres !== undefined && !nombres[espace.cle];
    ouvrirFormulaire({
      ancre, titre: nommerFenetre(t("Supprimer l'espace"), espace.nom), bouton: SUPPRIMER, danger: true, champs: [],
      effets: () => [
        { texte: estVide ? [t("Cet espace sera "), fort(t("supprimé définitivement")), t(", avec ses métadonnées.")] : [t("Les notes de cet espace "), fort(t("demeureront")), "."] },
        { texte: [t("L'onglet demeurera pour les membres qui y ont "), fort(t("encore des notes")), "."] },
      ],
      enregistrer: () => enregistrer(remplacer(espace, { retire: true })),
    });
  }
  // Un espace supprimé revient à la fin, avec ses notes, ses champs et son niveau d'accès.
  const reprendre = (espace) => executer(enregistrer([...presents, { ...espace, retire: false }, ...retires.filter((autre) => autre !== espace)]));
  function ouvrirAjout(ancre) {
    if (retires.length === 0) return ouvrirNouveau(ancre);
    const [ajoutes, fournis] = [true, false].map((voulu) => retires.filter(({ cle }) => estAjoute(cle) === voulu));
    const lister = (choix, groupe) => choix.map((espace, rang) => ({ contenu: [espace.nom], groupe: rang === 0 ? groupe : undefined, choisir: () => reprendre(espace) }));
    return ouvrirChoix(ancre, AJOUTER, [{ contenu: [t("Nouveau")], choisir: () => ouvrirNouveau(ancre) }, ...lister(fournis, t("Prédéfinis")), ...lister(ajoutes, t("Supprimés"))]);
  }

  function creerLien({ cle, nom }) {
    const lien = creer("a", "", nom);
    lien.href = adresserEspaceRegle(cle);
    suivreSurPlace(lien, () => ouvrir(cle));
    return lien;
  }
  const tableau = creerTableauReglages({
    titre: "titre-espaces", colonnes: [t("Nom"), ACCES_MEMBRES, t("Métadonnées")], classe: "espaces",
    rangees: [
      { nom: nommerGroupe(), cellules: [creerNiveau(GROUPE, nommerGroupe()), creerAbsence(t("Aucune"))] }, // les notes du groupe : ni espace, ni champ
      ...presents.map((espace) => ({
        nom: espace.nom, contenu: [creerLien(espace)],
        cellules: [creerNiveau(espace.cle, espace.nom), listerDisposition(espace.cle, completes).map(({ nom }) => nom).join(", ") || creerAbsence(t("Aucune"))],
        ...(estModifiable && { commandes: () => [] }), // remplacées ci-dessous, avec les déplacements
      })),
    ],
  });
  tableau.id = "liste-espaces";
  [...tableau.tBodies[0].rows].slice(1).forEach((ligne, rang) => {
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
      const deplacements = [{ titre: t("Déplacer"), commandes: [placer(t("Monter"), rang - 1, rang === 0), placer(t("Descendre"), rang + 1, rang === presents.length - 1), placer(t("Déplacer en haut"), 0, rang === 0)] }];
      return { titre: espace.nom, commandes: [{ titre: MODIFIER, executer: () => ouvrir(espace.cle) }, ...(estDeplacable ? deplacements : []), ...(espace.cle === "journal" ? [] : [null, creerCommande(SUPPRIMER, ouvrirSuppression)])] };
    });
  });
  return { tableau, ouvrirAjout, renommer };
}
