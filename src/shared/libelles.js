// Libellés communs aux pages et au menu de l'application, qu'Electron crée hors des pages.
// Places où ouvrir une note. Les clés sont celles des commandes du menu « Note », et les places que principal.js reçoit.
import { t } from "./langue.js";
export const PLACES = { onglet: t("Ouvrir dans un nouvel onglet"), droite: t("Ouvrir à droite"), fenetre: t("Ouvrir dans une nouvelle fenêtre") };
// Motif d'un réglage que seul le propriétaire de l'équipe modifie.
export const GERE = t("Géré par le propriétaire du groupe");
export const GERE_REGLAGES = t("Géré dans les réglages du groupe"); // le même motif, pour le propriétaire
// Titre et texte d'une page dont l'appareil n'a plus accès au groupe, faute d'usage.
export const ACCES_EXPIRE = [t("Accès expiré"), t("Cet appareil n'a pas été utilisé depuis plus de 90 jours. Ses notes y sont conservées. Pour rétablir l'accès, ajoutez de nouveau l'appareil à partir d'un autre appareil lié à votre profil, ou demandez un lien au propriétaire du groupe.")];
// Dossier d'une note dans OneDrive, dans iCloud Drive, ou adresse d'un autre site.
export const INFONUAGIQUE = t("Infonuagique");
export const AUCUN_NUAGE = t("Aucun service infonuagique n'est choisi");
// Rôle d'un membre dans l'équipe.
export const ROLES_EQUIPE = { proprietaire: t("Propriétaire"), administrateur: t("Administrateur"), membre: t("Membre") };
// Rôle d'une personne dans une note, un projet ou un mandat, d'après son droit dans le registre.
export const ROLES_NOTES = { modification: t("Contributeur"), lecture: t("Lecteur") };
// Ce que donne chaque rôle d'une note, sous son nom dans le menu : les termes sont ceux du tableau « Rôles » (voir droits.js).
export const DROITS_NOTES = { responsable: t("Modifier le titre, partager et supprimer"), modification: t("Ajouter et modifier le contenu"), lecture: t("Consulter et commenter") };
// Ce que chaque rôle permet : texte discret, sous le rôle, là où il est choisi. Voir les vérifications de serveur.js.
export const DROITS_EQUIPE = {
  proprietaire: t("Dispose de tous les droits sur le groupe, les réglages avancés et les rôles d'administration"),
  administrateur: t("Tient à jour le groupe et assure les accès, organise les métadonnées des notes et configure l'application"),
  membre: t("Crée, modifie et consulte les notes"),
};
