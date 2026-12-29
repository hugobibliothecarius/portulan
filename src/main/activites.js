// Activités de l'appareil, affichées dans la page « Activité » de « Réglages » : synchronisations et sauvegardes, avec leurs erreurs. Elles sont conservées sur l'ordinateur pendant 14 jours.
// Forme de activites.json : [{ date, type, action, elements, raisons }], de la plus récente à la plus ancienne. elements : titres des notes, ou nom de l'archive.
// raisons, pour une erreur seulement : [{ raison, elements }]. Une erreur a pour action « echec », puis « resolue ».
import { readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";
import { situerRegistre } from "../server/fichiers-internes.js";

const JOUR = 24 * 60 * 60_000;
const [CONSERVATION, REUNION] = [14 * JOUR, JOUR / 24]; // une note écrite pendant une heure donne une seule ligne, et non une ligne à chaque envoi

// lireDate : remplacée dans les tests. surChangement() : la liste a changé.
export function ouvrirActivites({ bases, surChangement = () => {}, lireDate = () => new Date() }) {
  const chemin = situerRegistre(bases, "activites");
  let activites = lireFichier();

  function lireFichier() {
    try {
      const lues = JSON.parse(readFileSync(chemin, "utf8"));
      return Array.isArray(lues) ? lues : [];
    } catch {
      return [];
    }
  }
  // Conserver une activité ne doit jamais arrêter une synchronisation ni une sauvegarde.
  function conserver(nouvelles) {
    activites = nouvelles.filter(({ date }) => lireDate() - new Date(date) < CONSERVATION);
    try {
      remplacerFichier(chemin, JSON.stringify(activites, null, 2));
    } catch (erreur) {
      console.error("Activité non conservée :", erreur.message);
    }
    surChangement();
  }
  const ajouter = (activite, remplacee) => conserver([{ date: lireDate().toISOString(), ...activite }, ...activites.filter((autre) => autre !== remplacee)]);
  const trouverEchec = (type) => activites.find((activite) => activite.type === type && activite.action === "echec");

  // Une activité semblable de la dernière heure, ou la même archive, est remplacée : ses éléments s'ajoutent à la nouvelle.
  function noter(type, action, elements) {
    if (elements.length === 0) return;
    const semblable = activites.find((activite) => activite.type === type && activite.action === action
      && (lireDate() - new Date(activite.date) < REUNION && type === "synchronisation" || type === "sauvegarde" && activite.elements.join() === elements.join()));
    ajouter({ type, action, elements: [...new Set([...elements, ...(semblable?.elements ?? [])])] }, semblable);
  }
  // Un nouvel essai sans succès remplace l'erreur précédente : elle demeure en tête, avec l'heure du dernier essai.
  const signaler = (type, raisons) => ajouter({ type, action: "echec", elements: raisons.flatMap(({ elements }) => elements), raisons }, trouverEchec(type));
  function resoudre(type) {
    const echec = trouverEchec(type);
    if (echec) conserver(activites.map((activite) => (activite === echec ? { ...echec, action: "resolue" } : activite)));
  }
  return { noter, signaler, resoudre, lire: () => activites.filter(({ date }) => lireDate() - new Date(date) < CONSERVATION) };
}

// Pour un module employé sans cette liste, comme dans un test.
export const SANS_ACTIVITES = { noter() {}, signaler() {}, resoudre() {} };
