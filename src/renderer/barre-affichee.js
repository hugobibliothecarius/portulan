// Barre de mise en forme affichée ou masquée.
import { t } from "../shared/langue.js";
import { creerAffichage } from "./affichage-choisi.js";

export const { estAffiche: estBarreAffichee, basculer: basculerBarre, surChangement: surBarre, installerBouton: installerBoutonBarre } = creerAffichage({
  cle: "barre-texte-masquee",
  commande: "barre-mise-en-forme",
  nom: t("Barre de mise en forme"),
  objet: t("la barre de mise en forme"),
  lireSigne: () => "mise-en-forme",
});
