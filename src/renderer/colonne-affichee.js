// Colonne de droite d'une note, affichée ou masquée. Masquée, elle laisse sa place au texte.
// Dans une fenêtre étroite, elle est sous le texte : elle y reste, et la commande n'est pas offerte (voir projet.css).
import { t } from "../shared/langue.js";
import { creerAffichage } from "./affichage-choisi.js";

export const { estAffiche: estColonneAffichee, basculer: basculerColonne, surChangement: surColonne, installerBouton: installerBoutonColonne } = creerAffichage({
  cle: "colonne-masquee",
  commande: "colonne",
  nom: t("Colonne de droite"),
  objet: t("la colonne"),
  lireSigne: (estAffichee) => (estAffichee ? "colonne-affichee" : "colonne-masquee"),
});
export const LARGE = window.matchMedia("(min-width: 768px)"); // la colonne est à côté du texte
