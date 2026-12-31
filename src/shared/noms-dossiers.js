// Noms des dossiers que Portulan crée : ceux des notes de l'ordinateur, et ceux d'un autre logiciel, comme OneDrive. La même règle s'applique partout.
// Structure : groupe, espace, puis titre.
import { t } from "./langue.js";
import { ecrireDossier } from "./langue-groupe.js";
import { estAjoute, estEspaceEquipe, estMandatEquipe, FOURNIS, JOURNAL, MANDATS, NOM_EQUIPE, PROJETS, RESSOURCES } from "./espace.js";
import { simplifier } from "./notes.js";

export const nommerArchives = () => ecrireDossier("Archives"); // dans chaque espace, sauf le Journal (voir archives.js). Un projet, un mandat, une idée ou un contact de ce nom reçoit un numéro
export const AVEC_DOSSIER = FOURNIS.filter(({ aDossiers }) => aDossiers).map(({ sorte }) => sorte);
// Espace d'un projet, d'un mandat du groupe ou de l'espace du groupe. Celui d'une note personnelle est le premier dossier de son nom, comme « Idées ».
export const lireDomaine = (projet) => (estEspaceEquipe(projet) ? NOM_EQUIPE : estMandatEquipe(projet) ? MANDATS : PROJETS);

// Dossier d'une note de Journal, d'après sa date : « Journal/2026/2026-12 ». dossier : celui de Journal, que le groupe a pu renommer.
export const classerJour = (date, dossier = JOURNAL) => `${dossier}/${date.slice(0, 4)}/${date.slice(0, 7)}`;

// Dossier des documents d'une note dans un autre logiciel, d'après son fichier (voir nommer, dossiers.js) : { domaine, nom }. nom est absent si la note n'a pas son propre dossier :
// ses documents vont dans celui de son mois, dans « Ressources » ou, pour une note du groupe, dans le dossier du groupe. domaine est alors une chaîne vide.
// dossiers : { sorte: dossier }, pour chaque espace du groupe.
export function situerDocuments(fichier, dossiers) {
  const parties = fichier.split("/").slice(0, -1);
  const [domaine, ...suite] = parties;
  const sorte = Object.keys(dossiers).find((autre) => dossiers[autre] === domaine);
  if (sorte === RESSOURCES || estAjoute(sorte)) return { domaine };
  const aDossier = AVEC_DOSSIER.includes(sorte) && suite.length > 0 && suite.join("/") !== nommerArchives();
  return aDossier ? { domaine: parties.slice(0, -1).join("/"), nom: parties.at(-1) } : { domaine: parties.join("/") };
}

// Nom de dossier permis par macOS, Windows et OneDrive. Windows réserve aussi quelques noms, comme « CON ». rechange : nom d'un dossier dont le titre est vide.
export function nommerDossier(titre = "", rechange = t("Sans titre")) {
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
