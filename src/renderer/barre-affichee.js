// Barre de mise en forme affichée ou masquée.
import { creerAffichage } from "./affichage-choisi.js";

export const { estAffiche: estBarreAffichee, basculer: basculerBarre, surChangement: surBarre, installerBouton: installerBoutonBarre } = creerAffichage({
  cle: "barre-texte-masquee",
  commande: "barre-mise-en-forme",
  nom: "Barre de mise en forme",
  objet: "la barre de mise en forme",
  lireSigne: () => "mise-en-forme",
});
