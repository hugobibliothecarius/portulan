// Chemin d'un dossier, tel qu'une page l'affiche. Le dossier de la personne est remplacé par « ~ », comme dans le Finder et le terminal.
// Sous Windows, le chemin demeure complet : l'Explorateur de fichiers ne reconnaît pas « ~ ».
import { homedir } from "node:os";

export function abregerChemin(chemin, { accueil = homedir(), plateforme = process.platform } = {}) {
  if (!chemin || plateforme === "win32" || !accueil || accueil === "/") return chemin;
  return chemin === accueil || chemin.startsWith(`${accueil}/`) ? `~${chemin.slice(accueil.length)}` : chemin;
}
