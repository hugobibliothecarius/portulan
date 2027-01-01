// Renseignements de la fenêtre « À propos » : version de Portulan, système de l'ordinateur et logiciels libres intégrés.
// La version et la licence de Portulan viennent de package.json, comme la version de chaque logiciel : rien n'est à corriger ici après une mise à jour.
import { t } from "../shared/langue.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Un logiciel par projet, du plus visible au moins visible. paquets : noms dans package.json. Le premier donne la version.
// role : description donnée par l'éditeur, rendue en français. Termes de l'OQLF : cadriciel, travail collaboratif, compression de données.
// adresse : dépôt du code. Celui de CodeMirror a quitté GitHub en avril 2026 : sa copie y est archivée.
// version : seulement pour un logiciel copié dans le code, donc absent de package.json. Un test compare cette liste à package.json et aux licences installées.
export const LOGICIELS = [
  { nom: "Electron", adresse: "https://github.com/electron/electron", role: t("Cadriciel pour applications de bureau"), auteur: t("Contributeurs d'Electron"), licence: "MIT", paquets: ["electron"] },
  { nom: "Milkdown", adresse: "https://github.com/Milkdown/milkdown", role: t("Éditeur Markdown visuel"), auteur: "Mirone", licence: "MIT", paquets: ["@milkdown/kit"] },
  { nom: "CodeMirror", adresse: "https://code.haverbeke.berlin/codemirror/dev", role: t("Éditeur de code pour le web"), auteur: "Marijn Haverbeke", licence: "MIT",
    paquets: ["@codemirror/view", "@codemirror/state", "@codemirror/language", "@codemirror/lang-markdown", "@codemirror/commands", "@codemirror/search", "@codemirror/autocomplete"] },
  { nom: "Yjs", adresse: "https://github.com/yjs/yjs", role: t("Bibliothèque de travail collaboratif"), auteur: "Kevin Jahns", licence: "MIT", paquets: ["yjs", "y-protocols", "y-codemirror.next"] },
  { nom: "Hocuspocus", adresse: "https://github.com/ueberdosis/hocuspocus", role: t("Serveur de travail collaboratif"), auteur: "Tiptap", licence: "MIT", paquets: ["@hocuspocus/server", "@hocuspocus/provider"] },
  { nom: "electron-updater", adresse: "https://github.com/electron-userland/electron-builder", role: t("Mise à jour d'une application Electron"), auteur: "Vladimir Krivosheev", licence: "MIT", paquets: ["electron-updater"] },
  { nom: "yaml", adresse: "https://github.com/eemeli/yaml", role: t("Bibliothèque pour le format YAML"), auteur: "Eemeli Aro", licence: "ISC", paquets: ["yaml"] },
  { nom: "fflate", adresse: "https://github.com/101arrowz/fflate", role: t("Bibliothèque de compression de données"), auteur: "Arjun Barrett", licence: "MIT", paquets: ["fflate"] },
  { nom: "libsodium", adresse: "https://github.com/jedisct1/libsodium.js", role: t("Bibliothèque de chiffrement"), auteur: "Ahmad Ben Mrad, Frank Denis", licence: "ISC", paquets: ["libsodium-wrappers"] },
  { nom: "onenote.rs", adresse: "https://github.com/msiemens/onenote.rs", role: t("Lecteur de fichiers de OneNote"), auteur: "Markus Siemens", licence: "MPL-2.0", version: "2.1.1", paquets: [] },
  { nom: "Iconoir", adresse: "https://github.com/iconoir-icons/iconoir", role: t("Bibliothèque d'icônes"), auteur: "Luca Burgio", licence: "MIT", version: "7.12.2", paquets: [] },
];

const SYSTEMES = { darwin: "macOS", win32: "Windows", linux: "Linux" };
const ARCHITECTURES = { arm64: "ARM64", x64: "x64" };

export function lireAPropos({ plateforme = process.platform, architecture = process.arch } = {}) {
  const { version, license, dependencies, devDependencies } = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "package.json"), "utf8"));
  const versions = { electron: process.versions.electron, ...devDependencies, ...dependencies }; // une application installée n'a plus devDependencies
  return {
    version, licence: license,
    systeme: SYSTEMES[plateforme] ?? plateforme,
    architecture: ARCHITECTURES[architecture] ?? architecture,
    logiciels: LOGICIELS.map(({ paquets, version: copiee, ...logiciel }) => ({ ...logiciel, version: versions[paquets[0]] ?? copiee })),
  };
}
