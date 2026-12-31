// Traduit les textes d'une page HTML, écrits en français, dans la langue de la personne. La page n'est pas encore affichée. À importer en premier : d'autres modules lisent ces textes au chargement.
import { estAnglais, t } from "../shared/langue.js";

const ATTRIBUTS = ["aria-label", "aria-description", "placeholder", "alt", "data-information"];
// Les retours à la ligne et les retraits du fichier ne font pas partie du texte.
const traduire = (texte) => texte.replace(/^([ \n]*)([^]*?)([ \n]*)$/, (_, avant, contenu, apres) => `${avant}${t(contenu.replace(/[ \n]+/g, " "))}${apres}`);

if (estAnglais()) {
  document.documentElement.lang = "en-US";
  document.title = t(document.title);
  const textes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (textes.nextNode()) if (textes.currentNode.data.trim()) textes.currentNode.data = traduire(textes.currentNode.data);
  for (const nom of ATTRIBUTS) for (const element of document.querySelectorAll(`[${nom}]`)) element.setAttribute(nom, traduire(element.getAttribute(nom)));
}
