// Verbes communs à toute l'application : le même mot pour la même action, dans un titre, une infobulle ou un bouton.
export const AJOUTER = "Ajouter"; // créer une donnée, ou cocher ce qu'une section contient
export const ASSOCIER = "Associer"; // relier une note ou une ressource à un projet, à un mandat, à l'équipe ou à une autre note
export const SELECTION = "Sélection"; // cocher les notes d'un domaine à synchroniser
export const FILTRER = "Filtrer"; // réduire une liste
export const OUVRIR = "Ouvrir"; // un dossier de l'ordinateur
export const PARTAGER = "Partager"; // donner accès à une note, à des participants ou aux membres de l'équipe
export const SUPPRIMER = "Supprimer"; // une note, une ressource
export const RESTAURER = "Restaurer"; // remettre une note supprimée à sa place, ou remplacer son texte par celui d'une version
export const EFFACER = "Supprimer définitivement"; // titre de la fenêtre pour une note déjà supprimée, sans retour possible. Sa commande est « Supprimer »
export const EXPORTER = "Exporter"; // enregistrer une note dans un fichier d'un autre format
export const ARCHIVER = "Archiver"; // retirer un contact ou une ressource des listes, sans le supprimer
export const DESARCHIVER = "Désarchiver"; // le remettre dans les listes
export const RETABLIR = "Rétablir"; // remettre un raccourci clavier à sa valeur de départ
export const REESSAYER = "Réessayer"; // une action qui a échoué
export const RESOUDRE = "Résoudre"; // une erreur, ou une conversation
export const METTRE_A_JOUR = "Mettre à jour"; // télécharger une nouvelle version de l'application
export const REDEMARRER = "Redémarrer"; // fermer l'application, puis l'ouvrir dans sa nouvelle version
export const TROUVER = "Trouver"; // l'adresse Web de OneDrive, avec l'autorisation de la personne
export const MODIFIER = "Modifier"; // changer un texte ou une valeur
// Titre d'une fenêtre qui porte sur une seule note : « Supprimer la note « Compte rendu » ». La fenêtre ne répète pas ce titre dans « objet ».
export const nommerFenetre = (action, titre) => `${action} «\u00a0${titre}\u00a0»`;
export const DROITS = "Droits"; // titre du menu qui change le rôle d'une personne, ou la retire
// États d'un réglage qui s'active, et valeurs qu'une page envoie au lieu d'un dossier pour arrêter ou reprendre une sauvegarde.
export const [DESACTIVE, ACTIVE, ARRET, REPRISE] = ["Désactivé", "Activé", "aucune", "reprendre"];
