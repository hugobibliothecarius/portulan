// Noms des dossiers que Portulan crée : ceux des notes de l'ordinateur, et ceux d'un autre logiciel, comme OneDrive. La même règle s'applique partout.
// Structure : groupe, domaine, puis titre.
import { estEspaceEquipe, estMandatEquipe, FOURNIS, JOURNAL, MANDATS, NOM_EQUIPE, PROJETS, RESSOURCES, situerSorte } from "./espace.js";
import { simplifier } from "./notes.js";

export const ARCHIVES = "Archives"; // dans chaque domaine, sauf le Journal (voir archives.js). Un projet, un mandat, une idée ou un contact de ce nom reçoit un numéro
export const AVEC_DOSSIER = FOURNIS.filter(({ aDossiers }) => aDossiers).map(({ sorte }) => sorte);
// Domaine d'un projet, d'un mandat du groupe ou de l'espace du groupe. Celui d'une note personnelle est le premier dossier de son nom, comme « Idées ».
export const lireDomaine = (projet) => (estEspaceEquipe(projet) ? NOM_EQUIPE : estMandatEquipe(projet) ? MANDATS : PROJETS);

// Dossier d'une note de Journal, d'après sa date : « Journal/2026/2026-12 ».
export const classerJour = (date) => `${situerSorte(JOURNAL)}/${date.slice(0, 4)}/${date.slice(0, 7)}`;

// Dossier des documents d'une note dans un autre logiciel, d'après son fichier (voir nommer, dossiers.js) : { domaine, nom }. nom est absent si la note n'a pas son propre dossier :
// ses documents vont dans celui de son mois, dans « Ressources » ou, pour une note du groupe, dans le dossier du groupe. domaine est alors une chaîne vide.
export function situerDocuments(fichier) {
  const parties = fichier.split("/").slice(0, -1);
  const [domaine, ...suite] = parties;
  if (domaine === situerSorte(RESSOURCES)) return { domaine };
  const aDossier = AVEC_DOSSIER.some((sorte) => situerSorte(sorte) === domaine) && suite.length > 0 && suite.join("/") !== ARCHIVES;
  return aDossier ? { domaine: parties.slice(0, -1).join("/"), nom: parties.at(-1) } : { domaine: parties.join("/") };
}

// Nom de dossier permis par macOS, Windows et OneDrive. Windows réserve aussi quelques noms, comme « CON ». rechange : nom d'un dossier dont le titre est vide.
export function nommerDossier(titre = "", rechange = "Sans titre") {
  const nom = titre.normalize("NFC").replace(/["*:<>?/\\|\p{Cc}]/gu, "-").slice(0, 100).replace(/^[\s.]+|[\s.]+$/gu, "");
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(nom) ? `${rechange} ${nom}` : nom || rechange;
}

// Premier nom libre : « Guide », puis « Guide (2) ». estPris reçoit un nom simplifié : macOS et Windows confondent « Guide » et « guide ».
export function choisirLibre(nom, estPris) {
  if (!estPris(simplifier(nom))) return nom;
  let rang = 2;
  while (estPris(simplifier(`${nom} (${rang})`))) rang += 1;
  return `${nom} (${rang})`;
}
