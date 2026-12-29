// Notes supprimées : la corbeille les conserve pendant le délai de restauration, avec une copie .md à récupérer à la main.
// Forme de suppressions.json : { identifiant: { projet, nom, empreinte, date, personne, copie, chiffree, type, motsCles, modification, commentaire, lectures, ligne } }.
// date et personne : la suppression. copie : chemin de la copie .md. modification, commentaire et lectures : voir activite.js. ligne : celle de la note dans « Ressources ».
// Après le délai, ou pour une note supprimée avant que ce délai existe, seuls le projet, le nom et l'empreinte sont connus :
// ils permettent de dire à une fenêtre, ou à un lien, que la note a été supprimée.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { simplifier } from "../shared/notes.js";
import { estDansDelai, estPerimee } from "../shared/suppressions-liste.js";
import { retirerCommentaires } from "./commentaires.js";
import { conserverNote, estConservee, lireNote, remplacerFichier, retirerNote } from "./conservation.js";
import { effacerVersions } from "./historique.js";

const cheminSuppressions = (corbeille) => join(corbeille, "suppressions.json");
export const lireSuppressions = (corbeille) => (existsSync(cheminSuppressions(corbeille)) ? JSON.parse(readFileSync(cheminSuppressions(corbeille), "utf8")) : {});
export const conserverSuppressions = (corbeille, suppressions) => remplacerFichier(cheminSuppressions(corbeille), JSON.stringify(suppressions, null, 2));

// Vrai si l'identifiant est celui d'une note supprimée de ce projet.
export const estSupprimee = (suppressions, projet, id) => Object.hasOwn(suppressions, id) && suppressions[id].projet === projet;

// Vrai si une note supprimée de ce projet avait ce nom.
export const estNomSupprime = (suppressions, projet, nom) =>
  Object.values(suppressions).some((note) => note.projet === projet && simplifier(note.nom) === simplifier(nom));

// L'état Yjs de la note est conservé avec son identifiant : une ancienne copie de la note restaurée se réunit alors à elle, sans texte en double.
const dossierNotes = (corbeille) => join(corbeille, "notes");
export const conserverSupprimee = (corbeille, id, etat) => conserverNote(dossierNotes(corbeille), id, etat);
export const lireSupprimee = (corbeille, id) => lireNote(dossierNotes(corbeille), id);
export const retirerSupprimee = (corbeille, id) => retirerNote(dossierNotes(corbeille), id);
export const estRestaurable = (corbeille, suppressions, id) => estDansDelai(suppressions[id]) && estConservee(dossierNotes(corbeille), id);

// Les commentaires d'une note supprimée attendent avec elle.
export const dossierCommentaires = (corbeille) => join(corbeille, "commentaires");

// Efface le texte, les commentaires et l'historique de notes supprimées. Rien ne permet ensuite de les restaurer.
export function effacerSupprimees(corbeille, suppressions, ids) {
  for (const id of ids) {
    const { projet, nom, empreinte, copie, responsable } = suppressions[id];
    retirerSupprimee(corbeille, id);
    if (copie) rmSync(join(corbeille, copie), { force: true });
    retirerCommentaires(dossierCommentaires(corbeille), id);
    effacerVersions(join(corbeille, "historique"), id);
    suppressions[id] = { projet, nom, empreinte, ...(responsable && { responsable }) }; // la même demande peut être reçue deux fois
  }
  if (ids.length > 0) conserverSuppressions(corbeille, suppressions);
}
// Le projet est supprimé définitivement : ses notes déjà supprimées le sont aussi, et leur nom est oublié.
export function oublierProjet(corbeille, suppressions, projet) {
  const ids = Object.keys(suppressions).filter((id) => suppressions[id].projet === projet);
  effacerSupprimees(corbeille, suppressions, ids);
  for (const id of ids) delete suppressions[id];
  if (ids.length > 0) conserverSuppressions(corbeille, suppressions);
}
// Le délai de ces notes est terminé.
export const effacerPerimees = (corbeille, suppressions, maintenant = new Date()) =>
  effacerSupprimees(corbeille, suppressions, Object.keys(suppressions).filter((id) => estPerimee(suppressions[id], maintenant)));
