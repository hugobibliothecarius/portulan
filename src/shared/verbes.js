// Verbes communs à toute l'application : le même mot pour la même action, dans un titre, une infobulle ou un bouton.
import { t } from "./langue.js";
export const AJOUTER = t("Ajouter"); // créer une donnée, ou cocher ce qu'une section contient
export const ASSOCIER = t("Associer"); // relier une note ou une ressource à un projet, à un mandat, à l'équipe ou à une autre note
export const SELECTION = t("Sélection"); // cocher les notes d'un domaine à synchroniser
export const FILTRER = t("Filtrer"); // réduire une liste
export const OUVRIR = t("Ouvrir"); // un dossier de l'ordinateur
export const PARTAGER = t("Partager"); // donner accès à une note, à des participants ou aux membres de l'équipe
export const SUPPRIMER = t("Supprimer"); // une note, une ressource
export const RESTAURER = t("Restaurer"); // remettre une note supprimée à sa place, ou remplacer son texte par celui d'une version
export const EFFACER = t("Supprimer définitivement"); // titre de la fenêtre pour une note déjà supprimée, sans retour possible. Sa commande est « Supprimer »
export const EXPORTER = t("Exporter"); // enregistrer une note dans un fichier d'un autre format
export const ARCHIVER = t("Archiver"); // retirer un contact ou une ressource des listes, sans le supprimer
export const DESARCHIVER = t("Désarchiver"); // le remettre dans les listes
export const RETABLIR = t("Rétablir"); // remettre un raccourci clavier à sa valeur de départ
export const REESSAYER = t("Réessayer"); // une action qui a échoué
export const RESOUDRE = t("Résoudre"); // une erreur, ou une conversation
export const METTRE_A_JOUR = t("Mettre à jour"); // télécharger une nouvelle version de l'application
export const REDEMARRER = t("Redémarrer"); // fermer l'application, puis l'ouvrir dans sa nouvelle version
export const TROUVER = t("Trouver"); // l'adresse Web de OneDrive, avec l'autorisation de la personne
export const MODIFIER = t("Modifier"); // changer un texte ou une valeur
// Titre d'une fenêtre qui porte sur une seule note : « Supprimer la note « Compte rendu » ». La fenêtre ne répète pas ce titre dans « objet ».
export const nommerFenetre = (action, titre) => t`${action} «\u00a0${titre}\u00a0»`;
export const DROITS = t("Droits"); // titre du menu qui change le rôle d'une personne, ou la retire
// États d'un réglage qui s'active, et valeurs qu'une page envoie au lieu d'un dossier pour arrêter ou reprendre une sauvegarde.
export const [DESACTIVE, ACTIVE, ARRET, REPRISE] = [t("Désactivé"), t("Activé"), "aucune", "reprendre"];
