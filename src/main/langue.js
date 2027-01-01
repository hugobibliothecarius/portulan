// Langue de l'application, réglée avant tout autre module : beaucoup de textes sont lus au chargement. Un changement vaut donc au prochain lancement.
import { app } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { suivreLangue } from "../shared/langue.js";
import { trouverLangue } from "./langue-depart.js";

export const DONNEES = join(process.env.PORTULAN_DOSSIER ?? app.getPath("appData"), "Portulan", "donnees");
export const JETONS = join(import.meta.dirname, "..", "..", ".env"); // d'un serveur configuré à la main. Une installation n'a pas ce fichier.

const langue = trouverLangue({ donnees: DONNEES, preferees: app.getPreferredSystemLanguages(), estConfigure: existsSync(JETONS) });
suivreLangue(() => langue);
