// Bouton qui déroule ou replie une partie de la page, sur place. Le chevron annonce un contenu à dérouler, et le triangle, un menu (Primer, « Progressive disclosure »).
import { creerSigne } from "./pictogrammes.js";

// surChangement() : après un clic. Retourne { estDeroule(), derouler(etat) }, où derouler ne prévient pas la page.
export function rendreDeroulant(bouton, surChangement) {
  let deroule = false;
  let signe;
  function derouler(etat) {
    deroule = etat;
    bouton.ariaExpanded = String(etat);
    signe?.remove();
    signe = creerSigne(etat ? "replier" : "deplier");
    bouton.append(signe);
  }
  bouton.addEventListener("click", () => {
    derouler(!deroule);
    surChangement();
  });
  derouler(false);
  return { derouler, estDeroule: () => deroule };
}
