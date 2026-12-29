// Vérifie le format affiché à côté d'un document, d'après son adresse.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lireFormat, MARKDOWN } from "../src/shared/formats.js";

const SHAREPOINT = "https://exemple.sharepoint.com";
const cas = [
  // L'extension l'emporte, même si la lettre d'une adresse SharePoint désigne un dossier.
  [`${SHAREPOINT}/:f:/s/equipe/Budget%202027.xlsx?web=1`, "Excel", "tableau"],
  ["https://exemple-my.sharepoint.com/personal/a/Plan.DOCX", "Word", "texte"],
  [`${SHAREPOINT}/:w:/s/equipe/abc`, "Word", "texte"],
  [`${SHAREPOINT}/:x:/s/equipe/abc`, "Excel", "tableau"],
  [`${SHAREPOINT}/:p:/s/equipe/abc`, "PowerPoint", "presentation"],
  [`${SHAREPOINT}/:b:/s/equipe/abc`, "PDF", "pdf"],
  [`${SHAREPOINT}/:u:/s/equipe/abc`, "Fichier", "fichier"],
  [`${SHAREPOINT}/:f:/s/equipe/abc`, "Dossier", "dossier"],
  [`${SHAREPOINT}/sites/equipe/Forms/AllItems.aspx`, "Dossier", "dossier"],
  ["https://1drv.ms/f/abc", "Dossier", "dossier"],
  // Autres adresses Web.
  ["https://exemple.org/affiche.pdf", "PDF", "pdf"],
  ["https://exemple.org/schema.drawio.svg", "draw.io", "fichier"],
  ["https://exemple.org/accueil.html", "Page web", "web"],
  ["https://exemple.org/v1.2", "Page web", "web"],
  ["https://exemple.org", "Page web", "web"],
  ["https://sharepoint.com.exemple.org/:w:/a", "Page web", "web"],
  ["https://github.com/exemple/outil/blob/main/README.md", "GitHub", "github"],
  ["https://www.youtube.com/watch?v=1", "Vidéo", "video"],
  ["https://teams.microsoft.com/l/channel/1", "Teams", "discussion"],
  // Adresses relatives et autres protocoles.
  ["R%C3%B4les.md", "Markdown", "markdown"],
  ["../budget/Budget.md", "Markdown", "markdown"],
  ["maquettes/accueil.html", "HTML", "code"],
  ["maquettes/", "Dossier", "dossier"],
  ["100%.csv", "CSV", "tableau"],
  ["donnees.gpkg", "GPKG", "fichier"],
  ["mailto:alice@exemple.org", "Courriel", "courriel"],
  ["zotero://select/items/1", "Zotero", "fichier"],
];
for (const [adresse, nom, pictogramme] of cas) test(`format : ${adresse}`, () => assert.deepEqual(lireFormat(adresse), { nom, pictogramme }));

test("une note a toujours le format Markdown", () => assert.deepEqual(lireFormat("Note.md"), MARKDOWN));
