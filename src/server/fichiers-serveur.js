// Place des fichiers du serveur, dans son dossier de données. Les dossiers ont les mêmes noms que ceux de l'application (voir src/server/fichiers-internes.js).
//   registres : fichiers .json, comme les accès, les membres, les projets, le titre des notes et l'activité;
//   notes : texte de chaque note, commentaires, versions antérieures et notes hors projet synchronisées;
//   corbeille : notes supprimées, pendant le délai de restauration.
// Le journal n'est pas dans les données : le système en choisit la place (voir installation.js).
import { join } from "node:path";
import { decrireDossiers, situerRegistre } from "./fichiers-internes.js";

export { situerRegistre };
export const situerTextes = (donnees) => join(donnees, "notes", "textes");
export const situerCommentaires = (donnees) => join(donnees, "notes", "commentaires");
export const situerHistorique = (donnees) => join(donnees, "notes", "historique");
export const situerPersonnelles = (donnees, personne) => join(donnees, "notes", "personnelles", personne);
export const situerCorbeille = (donnees) => join(donnees, "corbeille");
export const situerPort = (donnees) => join(donnees, "registres", "port");
export const situerDossierSauvegarde = (donnees) => join(donnees, "registres", "dossier-sauvegarde"); // chemin choisi à l'installation

const LISEZ_MOI = `Fichiers internes du serveur de Portulan

Ce dossier contient les données du groupe. Aucun fichier n'est à modifier à la main.

registres : membres et accès, réglages du groupe, projets, titre des notes, activité et notifications.
notes : texte des notes partagées, commentaires, versions antérieures et notes hors projet que les membres synchronisent.
corbeille : notes supprimées, que Portulan peut encore restaurer.

Les fichiers ont pour nom l'identifiant de la note. Le fichier registres/notes.json donne le titre de chaque note.
`;
export const decrireDonnees = (donnees) => decrireDossiers(donnees, LISEZ_MOI);
