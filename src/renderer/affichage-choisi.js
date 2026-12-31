// Partie d'une note que la personne affiche ou masque : la barre de mise en forme (barre-affichee.js) et la colonne de droite (colonne-affichee.js).
// Le menu « Affichage » et un bouton à droite du titre de la note ont le même effet.
import { t } from "../shared/langue.js";
import { ecrireInfobulle } from "./infobulle-raccourci.js";
import { creerSigne } from "./pictogrammes.js";

// Le choix est conservé sur l'appareil et vaut pour toutes ses fenêtres et toutes ses notes. La partie est affichée au départ.
// cle : celle du choix dans localStorage. commande : clé de la commande dans menu.js. nom : celui du bouton. objet : ce que l'infobulle dit de masquer. lireSigne(estAffiche) : icône du bouton.
export function creerAffichage({ cle, commande, nom, objet, lireSigne }) {
  const signaux = new EventTarget();
  const estAffiche = () => localStorage.getItem(cle) === null;
  function basculer() {
    if (estAffiche()) localStorage.setItem(cle, "oui");
    else localStorage.removeItem(cle);
    signaux.dispatchEvent(new Event("changement"));
  }
  // action() : le choix a changé, ici ou dans une autre fenêtre.
  function surChangement(action) {
    signaux.addEventListener("changement", action);
    window.addEventListener("storage", ({ key }) => key === cle && action());
  }
  // Le bouton est enfoncé quand la partie est affichée : son nom ne change donc pas pour un lecteur d'écran, et l'infobulle dit l'effet d'un clic.
  function installerBouton(bouton) {
    bouton.ariaLabel = nom;
    bouton.addEventListener("mousedown", (evenement) => evenement.preventDefault()); // la souris laisse le curseur dans le texte
    bouton.addEventListener("click", basculer);
    async function actualiser() {
      const lignes = await window.pont.lireRaccourcis();
      bouton.ariaPressed = String(estAffiche());
      bouton.dataset.infobulle = ecrireInfobulle(`${estAffiche() ? t("Masquer") : t("Afficher")} ${objet}`, lignes, commande);
      bouton.replaceChildren(creerSigne(lireSigne(estAffiche()))); // en dernier : une icône remplacée sous la souris affiche de nouveau l'infobulle
    }
    actualiser();
    surChangement(actualiser);
    window.pont.surRaccourcis(actualiser);
  }
  return { estAffiche, basculer, surChangement, installerBouton };
}
