// Langue de l'application, réglée avant tout autre module : beaucoup de textes sont lus au chargement. Un changement vaut donc au prochain lancement.
// Celle que la personne a choisie dans « Réglages », sinon celle du système.
import { app } from "electron";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { situerRegistre } from "../server/fichiers-internes.js";
import { choisirLangue, estLangue, suivreLangue } from "../shared/langue.js";

export const DONNEES = join(process.env.PORTULAN_DOSSIER ?? app.getPath("appData"), "Portulan", "donnees");

function lireChoix() {
  try {
    const { langue } = JSON.parse(readFileSync(situerRegistre(DONNEES, "reglages"), "utf8"));
    return estLangue(langue) ? langue : undefined;
  } catch { /* aucun réglage : la langue du système est employée */ }
}
const langue = lireChoix() ?? choisirLangue(app.getPreferredSystemLanguages());
suivreLangue(() => langue);
