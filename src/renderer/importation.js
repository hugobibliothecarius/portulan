// Section « Profil » de la page « Réglages » : exporte les réglages dans un fichier, et importe ceux d'un autre fichier après un aperçu.
import { t } from "../shared/langue.js";
import { signalerCommande } from "./banniere.js";
import { creer } from "./commun.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { comparerProfil, composerProfil, lireProfil } from "./profil-equipe.js";

export async function exporterProfil(equipe) {
  signalerCommande(await window.pont.exporterProfil({ nom: equipe.nom, texte: composerProfil(equipe) }));
}

function creerGroupe(titre, lignes, classe) {
  const groupe = creer("section", `apercu ${classe}`);
  const liste = creer("ul", "");
  liste.append(...lignes.map(({ nom, texte }) => {
    const ligne = creer("li", "");
    ligne.append(creer("strong", "", nom), " ", texte);
    return ligne;
  }));
  groupe.append(creer("h3", "", `${titre} (${lignes.length})`), liste);
  return groupe;
}

// lireEquipe() : dernière équipe reçue. changer({ reglages, niveaux, nouveaux }) : enregistre, et retourne la promesse d'un message si le serveur refuse.
export function ouvrirImportation(ancre, { lireEquipe, changer }) {
  let choisi; // { comparaison } ou { erreur }
  async function choisir() {
    const fichier = await window.pont.choisirProfil();
    if (!fichier) return undefined;
    const { profil, erreur } = fichier.erreur ? fichier : lireProfil(fichier.texte);
    choisi = erreur ? { erreur } : comparerProfil(profil, lireEquipe(), await window.pont.demanderUsages());
    if (choisi.erreur) return { nom: fichier.nom, apercu: [creer("p", "retard", choisi.erreur)] };
    const groupes = [[t("À ajouter"), choisi.ajouts, "ajout"], [t("À modifier"), choisi.modifications, "modification"], [t("À supprimer"), choisi.suppressions, "retrait"], [t("Conservés (absents du fichier)"), choisi.conserves, ""]].filter(([, lignes]) => lignes.length > 0);
    const estIdentique = [choisi.ajouts, choisi.modifications, choisi.suppressions].every((lignes) => lignes.length === 0);
    return { nom: fichier.nom, apercu: [...(estIdentique ? [creer("p", "", t("Le groupe a déjà les réglages de ce fichier."))] : []), ...groupes.map((groupe) => creerGroupe(...groupe))] };
  }
  ouvrirFormulaire({
    ancre,
    titre: t("Importer un profil"),
    bouton: t("Importer"),
    champs: [{ nom: "fichier", libelle: t("Fichier"), type: "fichier", requis: true, choisir }],
    enregistrer: () => choisi.erreur ?? changer(choisi),
  });
}
