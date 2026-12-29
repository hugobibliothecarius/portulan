// Commandes d'un texte de note : une seule liste pour la barre, le clic droit, le menu Édition et la page, qui les exécute (voir commandes-visuelles.js).
// cle : nom de l'action. nom : titre complet, dans la liste des raccourcis de « Réglages ». signe : icône (voir icones.js). null : séparateur.
export const METTRE_EN_FORME = {
  titre: "Mettre en forme", signe: "mise-en-forme", commandes: [
    { cle: "gras", titre: "Gras", signe: "gras", raccourci: "CmdOrCtrl+B" },
    { cle: "italique", titre: "Italique", signe: "italique", raccourci: "CmdOrCtrl+I" },
    { cle: "barre", titre: "Barré", signe: "barre" },
    { cle: "surligne", titre: "Surligné", signe: "surligne" },
    { cle: "code", titre: "Code", signe: "code" },
    null,
    { cle: "sans-style", titre: "Retirer la mise en forme", signe: "sans-style" },
  ],
};
// Une coche montre la forme actuelle : ces lignes n'ont pas d'icône.
export const PARAGRAPHE = {
  titre: "Paragraphe", signe: "paragraphe", choix: true, commandes: [
    { cle: "texte", titre: "Texte", nom: "Paragraphe : texte" },
    { cle: "titre-1", titre: "Titre 1" },
    { cle: "titre-2", titre: "Titre 2" },
    { cle: "titre-3", titre: "Titre 3" },
    { cle: "titre-4", titre: "Titre 4" },
    null,
    { cle: "puces", titre: "Liste à puces" },
    { cle: "numeros", titre: "Liste numérotée" },
    { cle: "taches", titre: "Liste de tâches" },
    null,
    { cle: "citation", titre: "Citation" },
  ],
};
export const INSERER = {
  titre: "Insérer", signe: "insertion", commandes: [
    { cle: "tableau", titre: "Tableau", nom: "Insérer un tableau", signe: "tableau" },
    { cle: "encadre", titre: "Encadré", nom: "Insérer un encadré", signe: "encadre" },
    { cle: "bloc-code", titre: "Bloc de code", nom: "Insérer un bloc de code", signe: "bloc-code" },
    { cle: "note-de-bas", titre: "Note de bas de page", nom: "Insérer une note de bas de page", signe: "note-de-bas" },
    { cle: "filet", titre: "Ligne horizontale", nom: "Insérer une ligne horizontale", signe: "filet" },
  ],
};
export const MENUS_TEXTE = [METTRE_EN_FORME, PARAGRAPHE, INSERER];
