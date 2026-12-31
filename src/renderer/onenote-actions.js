// Actions sur les pages de OneNote à préparer, les mêmes dans la page « Importation OneNote » et dans la page qui affiche le texte.
import { t } from "../shared/langue.js";
import { adresserNote, adresserProjet } from "../shared/adresses.js";
import { signalerCommande } from "./banniere.js";
import { ESPACE, listerEspaces, MANDATS } from "../shared/espace.js";
import { ouvrirChoix } from "./formulaire.js";
import { ouvrirNouveauMandat } from "./nouveau-mandat.js";
import { ouvrirNouveauProjet } from "./nouveau-projet.js";
import { estChoix, estPartage, listerChoix } from "../shared/onenote-pages.js";
import { nommerFenetre } from "../shared/verbes.js";

export const DOMAINE = t("Espace");
export const APPLIQUER_DOMAINE = t("Appliquer l'espace"); // commande sur les éléments cochés
export const IMPORTER = t("Importer");
export const RETIRER = t("Retirer");

// Menu d'un domaine. page : facultative, sa valeur actuelle a une coche. attribuer(choix) : { domaine, genre }.
export const ouvrirDomaines = (ancre, page, attribuer) => ouvrirChoix(ancre, DOMAINE, listerChoix(listerEspaces()).map(({ domaine, genre, texte }) => ({
  contenu: [texte], actif: Boolean(page) && estChoix({ domaine, genre }, page), choisir: () => attribuer({ domaine, genre }),
})));

// Raison pour laquelle des pages ne peuvent pas être importées, ou une chaîne vide. offreMandats : le serveur conserve les mandats.
export function expliquerImportation(pages, { offreMandats, horsLigne }) {
  const partagees = pages.filter(({ domaine }) => estPartage(domaine, offreMandats));
  if (pages.length > 0 && pages.every(({ manques }) => manques.length > 0)) return pages.length > 1 ? t("Ces pages ont des champs à remplir") : t`À remplir : ${pages[0].manques.join(", ").toLowerCase()}`;
  if (partagees.length > 0 && pages.length > 1) return t("Un projet ou un mandat s'importe seul, à partir de son formulaire.");
  return partagees.length > 0 && horsLigne ? t("Un projet ou un mandat s'importe seulement en ligne.") : "";
}

// Fait passer des pages dans les notes. Les pages incomplètes demeurent dans la liste. Un projet ou un mandat ouvre son formulaire habituel, déjà rempli.
// personne : nom de la personne. surImportation([{ titre, adresse }]) : pages qui sont maintenant des notes.
export async function importer(ancre, pages, { personne, offreMandats, surImportation }) {
  const pretes = pages.filter(({ manques }) => manques.length === 0);
  const [page] = pretes;
  if (!page) return;
  if (!estPartage(page.domaine, offreMandats)) {
    const { importees, erreur } = await window.pont.importerPages(pretes.map(({ id }) => id));
    signalerCommande(erreur);
    if (importees.length > 0) await surImportation(importees.map(({ id, titre }) => ({ titre, adresse: adresserNote({ projet: ESPACE, id }) })));
    return;
  }
  const estMandat = page.domaine === MANDATS;
  const options = {
    titre: page.titre, bouton: IMPORTER, page: await window.pont.lirePage(page.id), intitule: `${nommerFenetre(IMPORTER, page.titre)} ${estMandat ? t("comme mandat") : t("comme projet")}`,
    async surCreation(titre, projet) {
      const refus = await window.pont.terminerImportation(page.id, { projet, titre });
      if (!refus) await surImportation([{ titre, adresse: adresserProjet(projet) }]);
      return refus || undefined;
    },
  };
  if (estMandat) await ouvrirNouveauMandat(ancre, options);
  else await ouvrirNouveauProjet(ancre, personne, options);
}
