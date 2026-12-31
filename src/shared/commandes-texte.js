// Commandes d'un texte de note : une seule liste pour la barre, le clic droit, le menu Édition et la page, qui les exécute (voir commandes-visuelles.js).
// cle : nom de l'action. nom : titre complet, dans la liste des raccourcis de « Réglages ». signe : icône (voir icones.js). null : séparateur.
import { t } from "./langue.js";
export const METTRE_EN_FORME = {
  titre: t("Mettre en forme"), signe: "mise-en-forme", commandes: [
    { cle: "gras", titre: t("Gras"), signe: "gras", raccourci: "CmdOrCtrl+B" },
    { cle: "italique", titre: t("Italique"), signe: "italique", raccourci: "CmdOrCtrl+I" },
    { cle: "barre", titre: t("Barré"), signe: "barre" },
    { cle: "surligne", titre: t("Surligné"), signe: "surligne" },
    { cle: "code", titre: "Code", signe: "code" },
    null,
    { cle: "sans-style", titre: t("Retirer la mise en forme"), signe: "sans-style" },
  ],
};
// Une coche montre la forme actuelle : ces lignes n'ont pas d'icône.
export const PARAGRAPHE = {
  titre: t("Paragraphe"), signe: "paragraphe", choix: true, commandes: [
    { cle: "texte", titre: t("Texte"), nom: t("Paragraphe : texte") },
    { cle: "titre-1", titre: t("Titre 1") },
    { cle: "titre-2", titre: t("Titre 2") },
    { cle: "titre-3", titre: t("Titre 3") },
    { cle: "titre-4", titre: t("Titre 4") },
    null,
    { cle: "puces", titre: t("Liste à puces") },
    { cle: "numeros", titre: t("Liste numérotée") },
    { cle: "taches", titre: t("Liste de tâches") },
    null,
    { cle: "citation", titre: t("Citation") },
  ],
};
export const INSERER = {
  titre: t("Insérer"), signe: "insertion", commandes: [
    { cle: "tableau", titre: t("Tableau"), nom: t("Insérer un tableau"), signe: "tableau" },
    { cle: "encadre", titre: t("Encadré"), nom: t("Insérer un encadré"), signe: "encadre" },
    { cle: "bloc-code", titre: t("Bloc de code"), nom: t("Insérer un bloc de code"), signe: "bloc-code" },
    { cle: "note-de-bas", titre: t("Note de bas de page"), nom: t("Insérer une note de bas de page"), signe: "note-de-bas" },
    { cle: "filet", titre: t("Ligne horizontale"), nom: t("Insérer une ligne horizontale"), signe: "filet" },
  ],
};
export const MENUS_TEXTE = [METTRE_EN_FORME, PARAGRAPHE, INSERER];
