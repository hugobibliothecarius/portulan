// Raccourcis changés par la personne dans « Réglages ». Ils valent pour toutes les fenêtres de cet ordinateur.
// Forme de raccourcis.json : { cle: raccourci }, où null retire le raccourci de la commande. Un fichier absent ou abîmé donne les raccourcis de départ.
import { readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";

const estValide = (raccourci) => raccourci === null || (typeof raccourci === "string" && /^((Control|Alt|Shift|Command)\+)*([A-Z0-9,.;-]|F\d{1,2}|Left|Right|Up|Down)$/.test(raccourci)); // Electron refuse tout le menu si un raccourci est mal écrit

export function ouvrirRaccourcis(chemin) {
  let choisis = {};
  try {
    choisis = Object.fromEntries(Object.entries(JSON.parse(readFileSync(chemin, "utf8")) ?? {}).filter(([, raccourci]) => estValide(raccourci)));
  } catch { /* les raccourcis de départ sont employés */ }

  // Le raccourci d'une commande : celui de la personne, sinon celui de départ.
  const lire = (cle, depart) => (Object.hasOwn(choisis, cle) ? choisis[cle] ?? undefined : depart);
  // raccourci : null le retire, et undefined rétablit celui de départ.
  function choisir(cle, raccourci) {
    const { [cle]: _, ...autres } = choisis;
    if (raccourci !== undefined && !estValide(raccourci)) return;
    choisis = raccourci === undefined ? autres : { ...autres, [cle]: raccourci };
    remplacerFichier(chemin, JSON.stringify(choisis, null, 2));
  }
  return { lire, choisir };
}
