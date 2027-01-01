// Langue de l'application au lancement. Ce fichier ne dépend pas d'Electron (voir langue.js).
// La première fenêtre de Portulan s'ouvre en anglais, quelle que soit la langue du système : une icône y change la langue (voir premiere-ouverture.js).
// Un groupe déjà sur l'appareil, sans langue choisie, vient d'une version qui suivait le système : il ne change pas de langue avec la mise à jour.
import { readFileSync } from "node:fs";
import { situerRegistre } from "../server/fichiers-internes.js";
import { choisirLangue, estLangue } from "../shared/langue.js";

function lire(donnees, nom) {
  try {
    return JSON.parse(readFileSync(situerRegistre(donnees, nom), "utf8")) ?? {};
  } catch { return {}; } // un fichier abîmé est signalé par le module qui l'emploie
}

// donnees : dossier des données. preferees : langues du système, dans l'ordre. estConfigure : vrai si un fichier .env donne déjà un groupe.
export function trouverLangue({ donnees, preferees, estConfigure = false }) {
  const { langue } = lire(donnees, "reglages");
  if (estLangue(langue)) return langue;
  const aGroupe = estConfigure || Object.values(lire(donnees, "serveurs")).some(({ serveurs }) => serveurs?.length > 0);
  return aGroupe ? choisirLangue(preferees) : "en";
}
