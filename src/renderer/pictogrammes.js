// Pictogrammes des états, comme dans Portulan, et des documents. Tracés d'Iconoir 7.12.2 (https://iconoir.com),
// licence MIT, © 2021 Luca Burgio : un trait sur une grille de 24, dont la couleur et l'épaisseur sont dans commun.css.
// Adaptés pour Portulan : « En cours » et « À commencer » (cercle d'Iconoir), le triangle et la poignée. Dessinés pour Portulan avec le même trait : la page avec un « P », pour un PDF, et le signe de Markdown, une marque du domaine public (CC0, https://github.com/dcurtis/markdown-mark).
import { estAjoute } from "../shared/espace.js";
import { lireListes } from "../shared/listes-equipe.js";

const PICTOGRAMMES = {
  "En cours": {
    classe: "en-cours",
    trace: "M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z M11.1 12A0.9 0.9 0 1 1 12.9 12A0.9 0.9 0 1 1 11.1 12",
  },
  "En attente": {
    classe: "en-attente",
    trace: "M12 6L12 12L18 12 M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z",
  },
  "À commencer": {
    classe: "a-commencer",
    trace: "M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z",
  },
  "Terminé": {
    classe: "termine",
    trace: "M7 12.5L10 15.5L17 8.5 M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z",
  },
  "Annulé": {
    classe: "annule",
    trace: "M19.14 5C17.33 3.15 14.8 2 12 2C6.48 2 2 6.48 2 12C2 14.73 3.09 17.2 4.86 19M19.14 5C20.91 6.8 22 9.27 22 12C22 17.52 17.52 22 12 22C9.2 22 6.67 20.85 4.86 19M19.14 5L4.86 19",
  },
  "En retard": {
    classe: "en-retard",
    trace: "M20.04 21H3.96C2.42 21 1.46 19.34 2.22 18L10.27 4.02C11.04 2.68 12.96 2.68 13.73 4.02L21.78 18C22.54 19.34 21.58 21 20.04 21Z M12 9V13 M12 17.01L12.01 17",
  },
};
// États d'une idée : les mêmes signes, avec les couleurs des états d'un projet.
for (const [idee, projet] of [["À explorer", "À commencer"], ["En réflexion", "En attente"], ["Retenue", "Terminé"], ["Abandonnée", "Annulé"]]) PICTOGRAMMES[idee] = PICTOGRAMMES[projet];
// États d'un mandat : « Actif » a le signe d'un projet en cours. « Inactif » est gris, car un mandat inactif n'est pas nécessairement terminé.
PICTOGRAMMES["Actif"] = PICTOGRAMMES["En cours"];
PICTOGRAMMES["Inactif"] = { classe: "inactif", trace: "M8 12H16 M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z" };
// État propre à une équipe, par exemple « À titre optionnel » : un cercle gris.
const AUTRE = { classe: "autre", trace: "M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z" };

// Documents. Le nom de chaque pictogramme vient de formats.js.
const DOCUMENTS = {
  markdown: { classe: "document", trace: "M2 18V6C2 5.45 2.45 5 3 5H21C21.55 5 22 5.45 22 6V18C22 18.55 21.55 19 21 19H3C2.45 19 2 18.55 2 18Z M6 15V9.5L9 12.5L12 9.5V15 M17 9V15M17 15L15 12.8M17 15L19 12.8" },
  web: { classe: "document", trace: "M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z M2.5 12.5L8 14.5L7 18L8 21 M17 20.5L16.5 18L14 17V13.5L17 12.5L21.5 13 M19 5.5L18.5 7L15 7.5V10.5L17.5 9.5H19.5L21.5 10.5 M2.5 10.5L5 8.5L7.5 8L9.5 5L8.5 3" },
  fichier: { classe: "document", trace: "M4 21.4V2.6C4 2.27 4.27 2 4.6 2H16.25C16.41 2 16.56 2.06 16.68 2.18L19.82 5.32C19.94 5.44 20 5.59 20 5.75V21.4C20 21.73 19.73 22 19.4 22H4.6C4.27 22 4 21.73 4 21.4Z M16 2V5.4C16 5.73 16.27 6 16.6 6H20" },
  texte: { classe: "document", trace: "M4 21.4V2.6C4 2.27 4.27 2 4.6 2H16.25C16.41 2 16.56 2.06 16.68 2.18L19.82 5.32C19.94 5.44 20 5.59 20 5.75V21.4C20 21.73 19.73 22 19.4 22H4.6C4.27 22 4 21.73 4 21.4Z M16 2V5.4C16 5.73 16.27 6 16.6 6H20 M8 10L16 10 M8 18L16 18 M8 14L12 14" },
  pdf: { classe: "document", trace: "M4 21.4V2.6C4 2.27 4.27 2 4.6 2H16.25C16.41 2 16.56 2.06 16.68 2.18L19.82 5.32C19.94 5.44 20 5.59 20 5.75V21.4C20 21.73 19.73 22 19.4 22H4.6C4.27 22 4 21.73 4 21.4Z M16 2V5.4C16 5.73 16.27 6 16.6 6H20 M9.5 18V10H12.5C13.9 10 15 11.1 15 12.4C15 13.7 13.9 14.8 12.5 14.8H9.5" },
  presentation: { classe: "document", trace: "M22 4.6V17.4C22 17.73 21.73 18 21.4 18H2.6C2.27 18 2 17.73 2 17.4V4.6C2 4.27 2.27 4 2.6 4H21.4C21.73 4 22 4.27 22 4.6Z M8.5 21.5L12 18L15.5 21.5 M12 2V4 M9 12V14 M12 10V14 M15 8V14" },
  dossier: { classe: "document", trace: "M2 11V4.6C2 4.27 2.27 4 2.6 4H8.78C8.92 4 9.06 4.05 9.17 4.14L12.33 6.86C12.44 6.95 12.58 7 12.72 7H21.4C21.73 7 22 7.27 22 7.6V11M2 11V19.4C2 19.73 2.27 20 2.6 20H21.4C21.73 20 22 19.73 22 19.4V11M2 11H22" },
  tableau: { classe: "document", trace: "M3 20.4V3.6C3 3.27 3.27 3 3.6 3H20.4C20.73 3 21 3.27 21 3.6V20.4C21 20.73 20.73 21 20.4 21H3.6C3.27 21 3 20.73 3 20.4Z M3 16.5H21 M3 12H21 M21 7.5H3 M12 21V3" },
  code: { classe: "document", trace: "M13.5 6L10 18.5 M6.5 8.5L3 12L6.5 15.5 M17.5 8.5L21 12L17.5 15.5" },
  media: { classe: "document", trace: "M21 3.6V20.4C21 20.73 20.73 21 20.4 21H3.6C3.27 21 3 20.73 3 20.4V3.6C3 3.27 3.27 3 3.6 3H20.4C20.73 3 21 3.27 21 3.6Z M3 16L10 13L21 18 M16 10C14.9 10 14 9.1 14 8C14 6.9 14.9 6 16 6C17.1 6 18 6.9 18 8C18 9.1 17.1 10 16 10Z" },
  video: { classe: "document", trace: "M21 3.6V20.4C21 20.73 20.73 21 20.4 21H3.6C3.27 21 3 20.73 3 20.4V3.6C3 3.27 3.27 3 3.6 3H20.4C20.73 3 21 3.27 21 3.6Z M9.9 8.51C9.5 8.28 9 8.57 9 9.03V14.97C9 15.43 9.5 15.72 9.9 15.49L15.09 12.52C15.49 12.29 15.49 11.71 15.09 11.48L9.9 8.51Z" },
  archive: { classe: "document", trace: "M7 6L17 6 M7 9L17 9 M9 17H15 M3 12H2.6C2.27 12 2 12.27 2 12.6V21.4C2 21.73 2.27 22 2.6 22H21.4C21.73 22 22 21.73 22 21.4V12.6C22 12.27 21.73 12 21.4 12H21M3 12V2.6C3 2.27 3.27 2 3.6 2H20.4C20.73 2 21 2.27 21 2.6V12M3 12H21" },
  courriel: { classe: "document", trace: "M7 9L12 12.5L17 9 M2 17V7C2 5.9 2.9 5 4 5H20C21.1 5 22 5.9 22 7V17C22 18.1 21.1 19 20 19H4C2.9 19 2 18.1 2 17Z" },
  discussion: { classe: "document", trace: "M8 10L12 10L16 10 M8 14L10 14L12 14 M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 13.82 2.49 15.53 3.34 17L2.5 21.5L7 20.66C8.47 21.51 10.18 22 12 22Z" },
  github: { classe: "document", trace: "M16 22.03V19.16C16.04 18.68 15.97 18.2 15.81 17.75C15.65 17.3 15.39 16.89 15.06 16.55C18.2 16.2 21.5 15.01 21.5 9.55C21.5 8.15 20.96 6.81 20 5.8C20.46 4.58 20.42 3.23 19.91 2.03C19.91 2.03 18.73 1.68 16 3.51C13.71 2.89 11.29 2.89 9 3.51C6.27 1.68 5.09 2.03 5.09 2.03C4.58 3.23 4.54 4.58 5 5.8C4.03 6.82 3.49 8.17 3.5 9.58C3.5 15 6.8 16.19 9.94 16.58C9.61 16.92 9.36 17.32 9.2 17.77C9.03 18.21 8.97 18.68 9 19.16V22.03 M9 20.03C6 21 3.5 20.03 2 17.03" },
};

// Signes de l'interface : ajout, valeur choisie, calendrier, retrait, départ, menu, flèches, jalon, réglage d'une section, mot-clé, recherche, liste, onglets, partage, commentaires, notifications et mise en forme.
const SIGNES = {
  // etroit : le dessin laisse un vide de chaque côté, retiré dans un bouton (voir commun.css).
  plus: { classe: "signe etroit", trace: "M6 12H12M18 12H12M12 12V6M12 12V18" },
  ouvrir: { classe: "signe", trace: "M8.6 10.5H15.4L12 13.9Z M12 11.7H12.01" },
  calendrier: { classe: "signe", trace: "M15 4V2M15 4V6M15 4H10.5M3 10V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V10H3Z M3 10V6C3 4.9 3.9 4 5 4H7 M7 2V6 M21 10V6C21 4.9 20.1 4 19 4H18.5" },
  retrait: { classe: "signe etroit", trace: "M6.76 17.24L12 12M17.24 6.76L12 12M12 12L6.76 6.76M12 12L17.24 17.24" },
  sortie: { classe: "signe", trace: "M12 12H19M19 12L16 15M19 12L16 9 M19 6V5C19 3.9 18.1 3 17 3H7C5.9 3 5 3.9 5 5V19C5 20.1 5.9 21 7 21H17C18.1 21 19 20.1 19 19V18" }, // log-out
  liste: { classe: "signe", trace: "M1 2.75A.75.75 0 0 1 1.75 2h12.5a.75.75 0 0 1 0 1.5H1.75A.75.75 0 0 1 1 2.75Zm0 5A.75.75 0 0 1 1.75 7h12.5a.75.75 0 0 1 0 1.5H1.75A.75.75 0 0 1 1 7.75ZM1.75 12h12.5a.75.75 0 0 1 0 1.5H1.75a.75.75 0 0 1 0-1.5Z" }, // three-bars
  menu: { classe: "signe", trace: "M20 12.5C20.28 12.5 20.5 12.28 20.5 12C20.5 11.72 20.28 11.5 20 11.5C19.72 11.5 19.5 11.72 19.5 12C19.5 12.28 19.72 12.5 20 12.5Z M12 12.5C12.28 12.5 12.5 12.28 12.5 12C12.5 11.72 12.28 11.5 12 11.5C11.72 11.5 11.5 11.72 11.5 12C11.5 12.28 11.72 12.5 12 12.5Z M4 12.5C4.28 12.5 4.5 12.28 4.5 12C4.5 11.72 4.28 11.5 4 11.5C3.72 11.5 3.5 11.72 3.5 12C3.5 12.28 3.72 12.5 4 12.5Z" },
  poignee: { classe: "signe", trace: "M8.5 5.5A0.5 0.5 0 1 1 9.5 5.5A0.5 0.5 0 1 1 8.5 5.5 M14.5 5.5A0.5 0.5 0 1 1 15.5 5.5A0.5 0.5 0 1 1 14.5 5.5 M8.5 12A0.5 0.5 0 1 1 9.5 12A0.5 0.5 0 1 1 8.5 12 M14.5 12A0.5 0.5 0 1 1 15.5 12A0.5 0.5 0 1 1 14.5 12 M8.5 18.5A0.5 0.5 0 1 1 9.5 18.5A0.5 0.5 0 1 1 8.5 18.5 M14.5 18.5A0.5 0.5 0 1 1 15.5 18.5A0.5 0.5 0 1 1 14.5 18.5" },
  deplier: { classe: "signe", trace: "M6 9L12 15L18 9" },
  replier: { classe: "signe", trace: "M6 15L12 9L18 15" },
  coche: { classe: "signe", trace: "M5 13L9 17L19 7" },
  precedent: { classe: "signe", trace: "M21 12L3 12M3 12L11.5 3.5M3 12L11.5 20.5" },
  suivant: { classe: "signe", trace: "M3 12L21 12M21 12L12.5 3.5M21 12L12.5 20.5" },
  jalon: { classe: "signe", trace: "M8 21L8 16M8 16V3.58C8 3.11 8.52 2.82 8.92 3.07L17.71 8.51C18.08 8.74 18.09 9.28 17.72 9.52L8 16Z" },
  crayon: { classe: "signe", trace: "M14.36 5.65L15.84 4.17C16.62 3.39 17.89 3.39 18.67 4.17L20.09 5.59C20.87 6.37 20.87 7.63 20.09 8.41L18.61 9.89M14.36 5.65L4.75 15.27C4.42 15.6 4.21 16.04 4.17 16.51L3.93 19.25C3.87 19.87 4.39 20.38 5.01 20.33L7.75 20.09C8.22 20.05 8.66 19.84 8.99 19.51L18.61 9.89M14.36 5.65L18.61 9.89" },
  engrenage: { classe: "signe", trace: "M12 15C13.66 15 15 13.66 15 12C15 10.34 13.66 9 12 9C10.34 9 9 10.34 9 12C9 13.66 10.34 15 12 15Z M19.62 10.4L18.52 7.74L20 6L18 4L16.26 5.48L13.56 4.37L12.94 2H10.98L10.35 4.4L7.7 5.52L6 4L4 6L5.45 7.79L4.37 10.45L2 11V13L4.4 13.66L5.52 16.3L4 18L6 20L7.79 18.54L10.4 19.61L11 22H13L13.6 19.61L16.26 18.52C16.7 18.83 18 20 18 20L20 18L18.52 16.25L19.61 13.6L22 12.98L22 11L19.62 10.4Z" },
  "mot-cle": { classe: "signe", trace: "M3 17.4V6.6C3 6.27 3.27 6 3.6 6H16.68C16.88 6 17.07 6.1 17.18 6.27L20.78 11.67C20.91 11.87 20.91 12.13 20.78 12.33L17.18 17.73C17.07 17.9 16.88 18 16.68 18H3.6C3.27 18 3 17.73 3 17.4Z" },
  recherche: { classe: "signe", trace: "M17 17L21 21 M3 11C3 15.42 6.58 19 11 19C13.21 19 15.22 18.1 16.66 16.65C18.11 15.2 19 13.21 19 11C19 6.58 15.42 3 11 3C6.58 3 3 6.58 3 11Z" },
  triangle: { classe: "signe", trace: "M8.6 10.5H15.4L12 13.9Z M12 11.7H12.01" },
  projets: { classe: "signe", trace: "M3 3.6V20.4C3 20.73 3.27 21 3.6 21H20.4C20.73 21 21 20.73 21 20.4V3.6C21 3.27 20.73 3 20.4 3H3.6C3.27 3 3 3.27 3 3.6Z M6 6L6 16 M10 6V9 M14 6V13 M18 6V11" },
  journal: { classe: "signe", trace: "M12 21V7C12 5.9 12.9 5 14 5H21.4C21.73 5 22 5.27 22 5.6V18.71 M12 21V7C12 5.9 11.1 5 10 5H2.6C2.27 5 2 5.27 2 5.6V18.71 M14 19L22 19 M10 19L2 19 M12 21C12 19.9 12.9 19 14 19 M12 21C12 19.9 11.1 19 10 19" },
  mandats: { classe: "signe", trace: "M8 7H4C2.9 7 2 7.9 2 9V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V9C22 7.9 21.1 7 20 7H16M8 7V3.6C8 3.27 8.27 3 8.6 3H15.4C15.73 3 16 3.27 16 3.6V7M8 7H16" },
  contacts: { classe: "signe", trace: "M7 18V17C7 14.24 9.24 12 12 12V12C14.76 12 17 14.24 17 17V18 M12 12C13.66 12 15 10.66 15 9C15 7.34 13.66 6 12 6C10.34 6 9 7.34 9 9C9 10.66 10.34 12 12 12Z M21 3.6V20.4C21 20.73 20.73 21 20.4 21H3.6C3.27 21 3 20.73 3 20.4V3.6C3 3.27 3.27 3 3.6 3H20.4C20.73 3 21 3.27 21 3.6Z" },
  idees: { classe: "signe", trace: "M9 18H15 M10 21H14 M9 15C9 13 8.5 12.5 7.5 11.5C6.5 10.5 6.02 9.49 6 8C5.95 4.95 8 3 12 3C16 3 18.05 4.95 18 8C17.98 9.49 17.5 10.5 16.5 11.5C15.5 12.5 15 13 15 15" },
  ressources: { classe: "signe", trace: "M4 21.4V2.6C4 2.27 4.27 2 4.6 2H16.25C16.41 2 16.56 2.06 16.68 2.18L19.82 5.32C19.94 5.44 20 5.59 20 5.75V21.4C20 21.73 19.73 22 19.4 22H4.6C4.27 22 4 21.73 4 21.4Z M16 2V5.4C16 5.73 16.27 6 16.6 6H20" },
  personne: { classe: "signe", trace: "M5 20V19C5 15.13 8.13 12 12 12V12C15.87 12 19 15.13 19 19V20 M12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12Z" },
  organisation: { classe: "signe", trace: "M10 9.01L10.01 9 M14 9.01L14.01 9 M10 13.01L10.01 13 M14 13.01L14.01 13 M10 17.01L10.01 17 M14 17.01L14.01 17 M6 20.4V5.6C6 5.27 6.27 5 6.6 5H12V3.6C12 3.27 12.27 3 12.6 3H17.4C17.73 3 18 3.27 18 3.6V20.4C18 20.73 17.73 21 17.4 21H6.6C6.27 21 6 20.73 6 20.4Z" },
  proprietaire: { classe: "signe", trace: "M19.2 17L21 7L14.7 10L12 7L9.3 10L3 7L4.8 17H19.2Z" }, // propriétaire du groupe
  equipe: { classe: "signe", trace: "M7 18V17C7 14.24 9.24 12 12 12V12C14.76 12 17 14.24 17 17V18 M1 18V17C1 15.34 2.34 14 4 14V14 M23 18V17C23 15.34 21.66 14 20 14V14 M12 12C13.66 12 15 10.66 15 9C15 7.34 13.66 6 12 6C10.34 6 9 7.34 9 9C9 10.66 10.34 12 12 12Z M4 14C5.1 14 6 13.1 6 12C6 10.9 5.1 10 4 10C2.9 10 2 10.9 2 12C2 13.1 2.9 14 4 14Z M20 14C21.1 14 22 13.1 22 12C22 10.9 21.1 10 20 10C18.9 10 18 10.9 18 12C18 13.1 18.9 14 20 14Z" }, // groupe de collaboration : une organisation est un contact
  partage: { classe: "signe", trace: "M1 20V19C1 15.13 4.13 12 8 12V12C11.87 12 15 15.13 15 19V20 M13 14V14C13 11.24 15.24 9 18 9V9C20.76 9 23 11.24 23 14V14.5 M8 12C10.21 12 12 10.21 12 8C12 5.79 10.21 4 8 4C5.79 4 4 5.79 4 8C4 10.21 5.79 12 8 12Z M18 9C19.66 9 21 7.66 21 6C21 4.34 19.66 3 18 3C16.34 3 15 4.34 15 6C15 7.66 16.34 9 18 9Z" },
  information: { classe: "signe", trace: "M12 11.5V16.5 M12 7.51L12.01 7.5 M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z" },
  ouvert: { classe: "signe", trace: "M6 9L12 15L18 9" },
  suite: { classe: "signe", trace: "M9 6L15 12L9 18" },
  suppression: { classe: "signe", trace: "M20 9L18 20.35C17.84 21.3 17.01 22 16.04 22H7.96C6.99 22 6.16 21.3 5.99 20.35L4 9 M21 6L15.38 6M3 6L8.62 6M8.62 6V4C8.62 2.9 9.52 2 10.62 2H13.38C14.48 2 15.38 2.9 15.38 4V6M8.62 6L15.38 6" },
  lien: { classe: "signe", trace: "M14 12C14 9.51 11.68 7 8.86 7C8.52 7 7.42 7 7.14 7C4.3 7 2 9.24 2 12C2 14.38 3.71 16.37 6 16.87C6.37 16.95 6.75 17 7.14 17 M10 12C10 14.49 12.32 17 15.14 17C15.48 17 16.58 17 16.86 17C19.7 17 22 14.76 22 12C22 9.62 20.29 7.63 18 7.12C17.63 7.04 17.25 7 16.86 7" },
  mentions: { classe: "signe", trace: "M22 5H16M16 5L19 2M16 5L19 8 M13 2.05C12.67 2.02 12.34 2 12 2C6.48 2 2 6.48 2 12C2 13.82 2.49 15.53 3.34 17L2.5 21.5L7 20.66C8.47 21.51 10.18 22 12 22C17.52 22 22 17.52 22 12C22 11.66 21.98 11.33 21.95 11" },
  serveur: { classe: "signe", trace: "M6 18.01L6.01 18 M6 6.01L6.01 6 M2 9.4V2.6C2 2.27 2.27 2 2.6 2H21.4C21.73 2 22 2.27 22 2.6V9.4C22 9.73 21.73 10 21.4 10H2.6C2.27 10 2 9.73 2 9.4Z M2 21.4V14.6C2 14.27 2.27 14 2.6 14H21.4C21.73 14 22 14.27 22 14.6V21.4C22 21.73 21.73 22 21.4 22H2.6C2.27 22 2 21.73 2 21.4Z" },
  historique: { classe: "signe", trace: "M12 6L12 12L18 12 M21.89 10.5C21.16 5.69 17.01 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C16.1 22 19.62 19.53 21.17 16 M17 16H21.4C21.73 16 22 16.27 22 16.6V21" },
  fusion: { classe: "signe", trace: "M18 20C19.1 20 20 19.1 20 18C20 16.9 19.1 16 18 16C16.9 16 16 16.9 16 18C16 19.1 16.9 20 18 20Z M6 21V7 M6 7V9C6 12.5 8.5 18 14.5 18H16 M6 7C7.1 7 8 6.1 8 5C8 3.9 7.1 3 6 3C4.9 3 4 3.9 4 5C4 6.1 4.9 7 6 7Z" },
  choix: { classe: "signe", trace: "m5.06 7.356 2.795 2.833c.08.081.21.081.29 0l2.794-2.833c.13-.131.038-.356-.145-.356H5.206c-.183 0-.275.225-.145.356Z M1 2.75C1 1.784 1.784 1 2.75 1h10.5c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0 1 13.25 15H2.75A1.75 1.75 0 0 1 1 13.25Zm1.75-.25a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25V2.75a.25.25 0 0 0-.25-.25Z" }, // single-select
  cadenas: { classe: "signe", trace: "M16 12H17.4C17.73 12 18 12.27 18 12.6V19.4C18 19.73 17.73 20 17.4 20H6.6C6.27 20 6 19.73 6 19.4V12.6C6 12.27 6.27 12 6.6 12H8M16 12V8C16 6.67 15.2 4 12 4C8.8 4 8 6.67 8 8V12M16 12H8" },
  commentaire: { classe: "signe", trace: "M3 20.29V5C3 3.9 3.9 3 5 3H19C20.1 3 21 3.9 21 5V15C21 16.1 20.1 17 19 17H7.96C7.35 17 6.78 17.28 6.4 17.75L4.07 20.66C3.71 21.11 3 20.86 3 20.29Z" },
  notifications: { classe: "signe", trace: "M18 8.4C18 6.7 17.37 5.07 16.24 3.87C15.12 2.67 13.59 2 12 2C10.41 2 8.88 2.67 7.76 3.87C6.63 5.07 6 6.7 6 8.4C6 15.87 3 18 3 18H21C21 18 18 15.87 18 8.4Z M13.73 21C13.55 21.3 13.3 21.55 13 21.73C12.69 21.9 12.35 22 12 22C11.65 22 11.31 21.9 11 21.73C10.7 21.55 10.45 21.3 10.27 21" },
  reponse: { classe: "signe", trace: "M2 10C2 10 13 10 16 10C24 10 24 21 16 21M2 10L9 3M2 10L9 17" },
  adresse: { classe: "signe", trace: "M17.5 19.12C15.98 20.3 14.07 21 12 21C7.03 21 3 16.97 3 12C3 7.03 7.03 3 12 3C16.97 3 21 7.03 21 12C21 17.5 15 17.5 15 14C15 12 15 8 15 8 M15 12V10.5C15 9.12 13.66 8 12 8C10.34 8 9 9.12 9 10.5V12 M15 12V13.5C15 14.88 13.66 16 12 16C10.34 16 9 14.88 9 13.5V12" },
  importation: { classe: "signe", trace: "M4 13V19C4 20.1 4.9 21 6 21H18C19.1 21 20 20.1 20 19V13 M12 3L12 15M12 15L8.5 11.5M12 15L15.5 11.5" },
  domaine: { classe: "signe", trace: "M2 11V4.6C2 4.27 2.27 4 2.6 4H8.78C8.92 4 9.06 4.05 9.17 4.14L12.33 6.86C12.44 6.95 12.58 7 12.72 7H21.4C21.73 7 22 7.27 22 7.6V11M2 11V19.4C2 19.73 2.27 20 2.6 20H21.4C21.73 20 22 19.73 22 19.4V11M2 11H22" },
  restauration: { classe: "signe", trace: "M4.5 8C8.5 8 11 8 15 8C15 8 15 8 15 8C15 8 20 8 20 12.71C20 18 15 18 15 18C11.57 18 9.71 18 6.29 18 M7.5 11.5C6.13 10.13 5.37 9.37 4 8C5.37 6.63 6.13 5.87 7.5 4.5" },
  "non-lue": { classe: "signe", trace: "M7 9L12 12.5L17 9 M2 17V7C2 5.9 2.9 5 4 5H20C21.1 5 22 5.9 22 7V17C22 18.1 21.1 19 20 19H4C2.9 19 2 18.1 2 17Z" },
  important: { classe: "signe", trace: "M12 7V9 M12 13.01L12.01 13 M3 20.29V5C3 3.9 3.9 3 5 3H19C20.1 3 21 3.9 21 5V15C21 16.1 20.1 17 19 17H7.96C7.35 17 6.78 17.28 6.4 17.75L4.07 20.66C3.71 21.11 3 20.86 3 20.29Z" },
  attention: { classe: "signe", trace: "M1.17 12.3C1.07 12.11 1.07 11.89 1.17 11.7L6.33 2.77C6.43 2.59 6.63 2.47 6.85 2.47H17.15C17.37 2.47 17.57 2.59 17.67 2.77L22.83 11.7C22.93 11.89 22.93 12.11 22.83 12.3L17.67 21.23C17.57 21.41 17.37 21.53 17.15 21.53H6.85C6.63 21.53 6.43 21.41 6.33 21.23L1.17 12.3Z M12 8L12 12 M12 16.01L12.01 16" },
  // « sidebar-collapse » et « sidebar-expand » d'Iconoir, tournées vers la droite
  "colonne-affichee": { classe: "signe", trace: "M19 21L5 21C3.9 21 3 20.1 3 19L3 5C3 3.9 3.9 3 5 3L19 3C20.1 3 21 3.9 21 5L21 19C21 20.1 20.1 21 19 21Z M14.5 21V3 M16.75 10L18.5 12L16.75 14" },
  "colonne-masquee": { classe: "signe", trace: "M19 21L5 21C3.9 21 3 20.1 3 19L3 5C3 3.9 3.9 3 5 3L19 3C20.1 3 21 3.9 21 5L21 19C21 20.1 20.1 21 19 21Z M14.5 21V3 M18.5 10L16.75 12L18.5 14" },
  "mise-en-forme": { classe: "signe", trace: "M3 7L3 5L17 5V7 M10 5L10 19M10 19H12M10 19H8 M13 14L13 12H21V14 M17 12V19M17 19H15.5M17 19H18.5" },
  gras: { classe: "signe", trace: "M12 11.67H8M12 11.67C12 11.67 15.33 11.67 15.33 8.33C15.33 5 12 5 12 5C12 5 12 5 12 5H8.6C8.27 5 8 5.27 8 5.6V11.67M12 11.67C12 11.67 16 11.67 16 15.33C16 19 12 19 12 19C12 19 12 19 12 19H8.6C8.27 19 8 18.73 8 18.4V11.67" },
  italique: { classe: "signe", trace: "M11 5L14 5M17 5L14 5M14 5L10 19M10 19L7 19M10 19L13 19" },
  barre: { classe: "signe", trace: "M3 12L21 12 M16.29 3L10.07 3C7.82 3 6 4.82 6 7.07C6 8.82 7.12 10.37 8.78 10.93L12 12M6 21H13.93C16.18 21 18 19.18 18 16.93C18 16.24 17.83 15.58 17.51 15" },
  code: { classe: "signe", trace: "M13.5 6L10 18.5 M6.5 8.5L3 12L6.5 15.5 M17.5 8.5L21 12L17.5 15.5" },
  puces: { classe: "signe", trace: "M8 6L20 6 M4 6.01L4.01 6 M4 12.01L4.01 12 M4 18.01L4.01 18 M8 12L20 12 M8 18L20 18" },
  numeros: { classe: "signe", trace: "M9 5L21 5 M5 7L5 3L3.5 4.5 M5.5 14L3.5 14L5.4 11.04C5.47 10.94 5.5 10.83 5.48 10.71C5.42 10.46 5.22 10 4.5 10C3.5 10 3.5 10.89 3.5 10.89C3.5 10.89 3.5 10.89 3.5 10.89L3.5 11.11 M4 19L4.5 19C5.05 19 5.5 19.45 5.5 20V20C5.5 20.55 5.05 21 4.5 21L3.5 21 M3.5 17L5.5 17L4 19 M9 12L21 12 M9 19L21 19" },
  taches: { classe: "signe", trace: "M9 6L20 6 M3.8 5.8L4.6 6.6L6.6 4.6 M3.8 11.8L4.6 12.6L6.6 10.6 M3.8 17.8L4.6 18.6L6.6 16.6 M9 12L20 12 M9 18L20 18" },
  citation: { classe: "signe", trace: "M10 12H5C4.45 12 4 11.55 4 11V7.5C4 6.95 4.45 6.5 5 6.5H9C9.55 6.5 10 6.95 10 7.5V12ZM10 12C10 14.5 9 16 6 17.5 M20 12H15C14.45 12 14 11.55 14 11V7.5C14 6.95 14.45 6.5 15 6.5H19C19.55 6.5 20 6.95 20 7.5V12ZM20 12C20 14.5 19 16 16 17.5" },
  tableau: { classe: "signe", trace: "M3 20.4V3.6C3 3.27 3.27 3 3.6 3H20.4C20.73 3 21 3.27 21 3.6V20.4C21 20.73 20.73 21 20.4 21H3.6C3.27 21 3 20.73 3 20.4Z M3 16.5H21 M3 12H21 M21 7.5H3 M12 21V3" },
  "note-de-bas": { classe: "signe", trace: "M12 8L12 16M12 8H8M12 8H16 M21 13.5V19C21 20.1 20.1 21 19 21H5C3.9 21 3 20.1 3 19V13.5M21 10.5V5C21 3.9 20.1 3 19 3H5C3.9 3 3 3.9 3 5V10.5 M19.5 13.5V10.5H22.5V13.5H19.5Z M1.5 13.5V10.5H4.5V13.5H1.5Z" },
  nuage: { classe: "signe", trace: "M12 4C6 4 6 8 6 10C4.33 10 1 11 1 15C1 19 4.33 20 6 20H18C19.67 20 23 19 23 15C23 11 19.67 10 18 10C18 8 18 4 12 4Z" },
  things: { classe: "signe", trace: "M7 12.5L10 15.5L17 8.5 M12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22Z" },
  langue: { classe: "signe", trace: "M2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2C6.48 2 2 6.48 2 12Z M13 2.05C13 2.05 16 6 16 12C16 18 13 21.95 13 21.95 M11 21.95C11 21.95 8 18 8 12C8 6 11 2.05 11 2.05 M2.63 15.5H21.37 M2.63 8.5H21.37" },
  filet: { classe: "signe", trace: "M6 12H18" },
};
SIGNES.note = DOCUMENTS.markdown;
SIGNES.dossier = DOCUMENTS.dossier;
SIGNES.web = DOCUMENTS.web;
SIGNES.image = DOCUMENTS.media;
SIGNES.avertissement = { ...PICTOGRAMMES["En retard"], classe: "avertissement" };
// Tous les espaces que le groupe a ajoutés ont le même pictogramme.
export const creerSigne = (nom) => dessiner(SIGNES[estAjoute(nom) ? "domaine" : nom]);

// Un état renommé conserve le pictogramme de son nom livré. etat : son nom actuel.
export function creerPictogramme(etat) {
  const anciens = Object.values(lireListes()).flatMap(({ etats = [] }) => etats).filter(({ nom }) => nom === etat).flatMap((trouve) => trouve.anciens ?? []);
  const nom = [etat, ...anciens].find((autre) => Object.hasOwn(PICTOGRAMMES, autre));
  return dessiner(nom ? PICTOGRAMMES[nom] : AUTRE);
}
export const creerPictogrammeDocument = ({ pictogramme }) => dessiner(DOCUMENTS[pictogramme]);

function dessiner({ classe, trace }) {
  const image = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  image.setAttribute("viewBox", "0 0 24 24");
  image.setAttribute("class", `pictogramme ${classe}`);
  image.setAttribute("aria-hidden", "true"); // le nom de l'état ou du document est écrit à côté
  const dessin = document.createElementNS("http://www.w3.org/2000/svg", "path");
  dessin.setAttribute("d", trace);
  image.append(dessin);
  return image;
}
