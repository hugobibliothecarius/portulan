// Icônes des menus du système : tracés d'Iconoir 7.12.2 (https://iconoir.com, licence MIT, © 2021 Luca Burgio), avec un trait de 2 sur une grille de 24, en PNG, car Electron ne lit pas le SVG.
import { join } from "node:path";
import { nativeImage, nativeTheme } from "electron";
import { t } from "../shared/langue.js";
import { PLACES } from "../shared/libelles.js";
import { ARCHIVER, DESARCHIVER } from "../shared/verbes.js";

const DOSSIER = join(import.meta.dirname, "icones");
const COULEURS = { clair: [0x5e, 0x5e, 0x5e], sombre: [0x9a, 0x9a, 0x9a] }; // gris du texte secondaire des thèmes « Blanc » et « Noir » (commun.css)

const lues = new Map();
export function lireIcone(nom) {
  const theme = nativeTheme.shouldUseDarkColors ? "sombre" : "clair";
  const cle = process.platform === "darwin" ? nom : `${nom} ${theme}`;
  if (!lues.has(cle)) lues.set(cle, creerIcone(nom, theme));
  return lues.get(cle);
}

function creerIcone(nom, theme) {
  const image = nativeImage.createFromPath(join(DOSSIER, `${nom}.png`)); // avec « @2x » pour un écran de haute densité
  if (process.platform === "darwin") {
    image.setTemplateImage(true); // macOS choisit la couleur, aussi pour la ligne active
    return image;
  }
  // Ailleurs, le système affiche l'image telle quelle : elle prend ici la couleur du thème.
  const coloree = nativeImage.createEmpty();
  for (const scaleFactor of [1, 2]) {
    const pixels = image.toBitmap({ scaleFactor }); // bleu, vert, rouge, opacité, multipliés par l'opacité
    for (let place = 0; place < pixels.length; place += 4) {
      const opacite = pixels[place + 3] / 255;
      COULEURS[theme].forEach((valeur, rang) => { pixels[place + 2 - rang] = Math.round(valeur * opacite); });
    }
    coloree.addRepresentation({ scaleFactor, width: 16 * scaleFactor, height: 16 * scaleFactor, buffer: nativeImage.createFromBitmap(pixels, { width: 16 * scaleFactor, height: 16 * scaleFactor, scaleFactor }).toPNG() });
  }
  return coloree;
}

// Les titres sont dans la langue de la personne, comme ceux des menus.
const traduireCles = (signes) => Object.fromEntries(Object.entries(signes).map(([titre, signe]) => [t(titre), signe]));
// Icône de chaque commande des pages, d'après son titre : la même commande a la même icône dans tous les menus.
const SIGNES = traduireCles({
  Ouvrir: "ouvrir", [PLACES.onglet]: "onglet", [PLACES.droite]: "colonne", [PLACES.fenetre]: "fenetre", "Copier le lien": "copier",
  Modifier: "modifier", Fusionner: "fusion", Exporter: "exportation", Importer: "importation", "Appliquer l'espace": "domaine", "Mots-clés": "mot-cle", Retirer: "retrait", Supprimer: "suppression", Restaurer: "restauration", Rétablir: "restauration",
  "Renouveler l'invitation": "restauration", "Retirer l'invitation": "retrait", "Retirer du groupe": "retrait", Remplacer: "restauration",
  [ARCHIVER]: "archive", [DESARCHIVER]: "restauration",
  "Ajouter un élément attendu": "ajout", "Ajouter un appareil": "ajout", Masquer: "masque", Afficher: "visible",
  Déplacer: "deplacer", Monter: "monter", Descendre: "descendre", "Déplacer en haut": "tete",
  Ligne: "ligne", Colonne: "colonne", "Supprimer le tableau": "suppression",
  "Marquer comme lu": "coche", "Marquer comme non lu": "non-lue",
});
export const trouverSigne = (titre) => SIGNES[titre.replace(/ \([^)]*\)$/, "")]; // sans la raison d'une commande en gris
