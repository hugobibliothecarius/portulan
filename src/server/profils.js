// Profils des membres de l'équipe : ce que chacun écrit à son sujet, et sa photo. Tous les membres les voient.
// profils.json contient { identifiant: { fonction, unite, organisation, courriel, presentation, photo, attribution } }. Une valeur vide est absente.
// attribution : valeur du champ attribué aux membres (voir trouverAttribution, src/shared/listes-equipe.js), que le propriétaire et les administrateurs choisissent. La personne ne la change pas.
// photo : adresse « data: » d'une petite image JPEG, préparée par l'application (voir photo.js). Le profil d'un membre retiré est supprimé.
import { t } from "../shared/langue.js";
import { existsSync, readFileSync } from "node:fs";
import { remplacerFichier } from "./conservation.js";
import { situerRegistre } from "./fichiers-serveur.js";

const LONGUEURS = { fonction: 100, unite: 100, organisation: 100, courriel: 254, presentation: 500 }; // nombre maximal de caractères
const PREFIXE = "data:image/jpeg;base64,";
const POIDS = 30_000; // nombre maximal d'octets d'une photo : la liste des projets la contient

const trouverChemin = (donnees) => situerRegistre(donnees, "profils");
const estObjet = (valeur) => typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);

export function lireProfils(donnees) {
  const chemin = trouverChemin(donnees);
  const profils = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
  if (!estObjet(profils) || !Object.values(profils).every(estObjet)) throw new Error("Profils illisibles : profils.json");
  return profils;
}

function conserver(donnees, id, profil) {
  const { [id]: _, ...autres } = lireProfils(donnees);
  const rempli = Object.fromEntries(Object.entries(profil).filter(([, valeur]) => valeur));
  const profils = Object.keys(rempli).length > 0 ? { ...autres, [id]: rempli } : autres;
  remplacerFichier(trouverChemin(donnees), `${JSON.stringify(profils, null, 2)}\n`);
}

// Remplace les textes d'un profil. Sa photo reste. textes : déjà vérifiés.
export const modifierProfil = (donnees, id, textes) => conserver(donnees, id, { ...lireProfils(donnees)[id], ...textes });
// photo : null pour la retirer.
export const modifierPhoto = (donnees, id, photo) => conserver(donnees, id, { ...lireProfils(donnees)[id], photo });
// valeur : déjà vérifiée. Vide, elle est retirée.
export const attribuerValeur = (donnees, id, attribution) => conserver(donnees, id, { ...lireProfils(donnees)[id], attribution });
export const supprimerProfil = (donnees, id) => conserver(donnees, id, {});

// Retient les champs connus, sans espace superflu. Retourne null si l'un d'eux n'est pas un texte.
export function corrigerProfil(demande) {
  const champs = Object.keys(LONGUEURS);
  if (!champs.every((champ) => typeof demande[champ] === "string")) return null;
  return Object.fromEntries(champs.map((champ) => [champ, demande[champ].trim().replace(/\s+/g, " ").normalize("NFC")]));
}

// Retourne un message si un texte ne peut pas être conservé, ou un texte vide. profil : déjà corrigé.
export function verifierProfil(profil) {
  for (const [champ, longueur] of Object.entries(LONGUEURS)) if (profil[champ].length > longueur) return t`Un des textes dépasse ${longueur} caractères.`;
  return profil.courriel === "" ? "" : verifierCourriel(profil.courriel);
}
export function verifierCourriel(courriel) {
  if (courriel.length > LONGUEURS.courriel) return t`L'adresse de courriel dépasse ${LONGUEURS.courriel} caractères.`;
  return /^[^\s@<>?&]+@[^\s@<>?&]+$/.test(courriel) ? "" : t("Cette adresse de courriel n'est pas valide.");
}

// Vrai pour une petite image JPEG. Un autre format, dont SVG, pourrait contenir autre chose qu'une image.
export function estPhoto(photo) {
  if (typeof photo !== "string" || !photo.startsWith(PREFIXE)) return false;
  const texte = photo.slice(PREFIXE.length);
  const contenu = Buffer.from(texte, "base64");
  return contenu.toString("base64") === texte && contenu.length <= POIDS && contenu.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
}
