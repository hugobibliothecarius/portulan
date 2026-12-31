// Icône d'information à côté d'un titre, partout la même : son texte est affiché au survol, au focus du clavier et au clic (voir infobulle.js).
// C'est un bouton, car une infobulle posée sur une image ne s'ouvre pas au clavier. Un lecteur d'écran lit le texte avec le nom du bouton.
import { t } from "../shared/langue.js";
import { creer } from "./commun.js";
import { creerSigne } from "./pictogrammes.js";

let nombre = 0;

// Place le titre et son icône dans un même élément, au même endroit de la page. Le retourne.
export function informer(titre, texte) {
  const ensemble = creer("div", "titre-informe");
  const explication = creer("span", "information", texte);
  Object.assign(explication, { id: `information-${nombre += 1}`, hidden: true });
  const bouton = creer("button", "informer");
  bouton.type = "button";
  bouton.ariaLabel = t`Information\u00a0: ${titre.textContent}`;
  bouton.setAttribute("aria-describedby", explication.id);
  Object.assign(bouton.dataset, { infobulle: texte, infobulleClic: "", sansServeur: "" }); // le texte se lit aussi hors ligne
  bouton.append(creerSigne("information"));
  titre.replaceWith(ensemble);
  ensemble.append(titre, bouton, explication);
  return ensemble;
}

// Titres écrits dans une page HTML : leur texte est dans l'attribut data-information.
export function informerTitres() {
  for (const titre of document.querySelectorAll("[data-information]")) informer(titre, titre.dataset.information);
}
