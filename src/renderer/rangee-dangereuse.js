// Rangée de la section qui supprime une note ou un groupe : ce que la commande fait, puis son bouton.
import { creer } from "./commun.js";
import { reglerMotif } from "./infobulle.js";

// motif : raison pour laquelle le bouton est désactivé, ou undefined. Elle est affichée au survol, au clavier et au clic, et un lecteur d'écran la dit (voir reglerMotif).
export function creerRangeeDangereuse(titre, bouton, motif) {
  reglerMotif(bouton, motif);
  const rangee = creer("div", "rangee-dangereuse");
  rangee.append(creer("div", "", titre), bouton);
  return rangee;
}
