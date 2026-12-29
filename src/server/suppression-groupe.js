// Suppression d'un groupe, demandée par son propriétaire. Le serveur efface aussitôt les données du groupe et ses sauvegardes, puis demeure prêt pour un autre groupe.
// registres/groupe-supprime.json : { date, enCours }, sans aucun renseignement sur le groupe. Il permet de dire aux appareils des membres que le groupe est supprimé. enCours : présent jusqu'à la fin. Un arrêt du serveur est repris au démarrage suivant.
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { remplacerFichier } from "./conservation.js";
import { DOSSIERS_GROUPE } from "./deplacement.js";
import { situerRegistre } from "./fichiers-serveur.js";
import { effacerArchives } from "./sauvegarde-serveur.js";

const situer = (donnees) => situerRegistre(donnees, "groupe-supprime");
const noter = (donnees, etat) => remplacerFichier(situer(donnees), `${JSON.stringify(etat, null, 2)}\n`);
export const estSupprime = (donnees) => existsSync(situer(donnees));
// Le serveur reçoit un autre groupe.
export const oublierSuppression = (donnees) => rmSync(situer(donnees), { force: true });

// Réglages de cette machine, et non du groupe.
const CONSERVES = ["port", "dossier-sauvegarde", "groupe-supprime.json"];
const AUTRES = ["copies", "reception", "reception-complete"];
// Seuls les fichiers du serveur sont effacés : le dossier des données peut en contenir d'autres.
function effacerDonnees(donnees) {
  const registres = join(donnees, "registres");
  for (const nom of readdirSync(registres)) if (!CONSERVES.includes(nom)) rmSync(join(registres, nom), { recursive: true, force: true });
  for (const nom of [...DOSSIERS_GROUPE.filter((dossier) => dossier !== "registres"), ...AUTRES]) rmSync(join(donnees, nom), { recursive: true, force: true });
}

// Lance une erreur, avant tout effacement, si des sauvegardes ne peuvent pas être effacées. dossier : celui que la personne a choisi pour les sauvegardes.
export function supprimerGroupe(donnees, dossier) {
  effacerArchives(donnees, dossier, { verifier: true });
  const date = new Date().toISOString();
  noter(donnees, { date, enCours: true });
  terminerSuppression(donnees);
}

// Termine aussi, au démarrage, une suppression qu'un arrêt a interrompue.
export function terminerSuppression(donnees) {
  if (!estSupprime(donnees)) return;
  const { date, enCours } = JSON.parse(readFileSync(situer(donnees), "utf8"));
  if (!enCours) return;
  effacerArchives(donnees);
  effacerDonnees(donnees);
  noter(donnees, { date });
}
