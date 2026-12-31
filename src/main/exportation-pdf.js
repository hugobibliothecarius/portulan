// Exportation d'une note en PDF. S'exécute dans le processus principal : la note est dessinée dans une page cachée (exportation.html).
import { lireLangue, t } from "../shared/langue.js";
import { app, BrowserWindow, dialog } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { remplacerFichier } from "../server/conservation.js";

const PAGE = join(import.meta.dirname, "..", "renderer", "exportation.html");
// Pagination au bas de chaque feuille. Chromium n'y applique pas les styles de la page : les siens sont ici.
const PIED = `<div style="width: 100%; padding: 0 1in; color: #5e5e5e; font: 9pt -apple-system, 'Segoe UI', sans-serif; text-align: right"><span class="pageNumber"></span> / <span class="totalPages"></span></div>`;
const FEUILLE = {
  pageSize: "Letter", margins: { top: 1, bottom: 1, left: 1, right: 1 }, printBackground: true, // en pouces
  displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: PIED,
  generateTaggedPDF: true, generateDocumentOutline: true, // structure pour un lecteur d'écran, et signets tirés des titres
};

// Retourne { pdf }, ou { erreur } si la note ne peut pas être exportée. note : voir afficherNote (exportation.js).
async function dessiner(note) {
  // Une session distincte : l'agrandissement des pages de l'application ne change pas la feuille.
  const fenetre = new BrowserWindow({ show: false, webPreferences: { partition: "exportation" } });
  try {
    await fenetre.loadFile(PAGE, { query: { langue: lireLangue() } });
    const erreur = await fenetre.webContents.executeJavaScript(`afficherNote(${JSON.stringify(note)})`);
    return erreur ? { erreur } : { pdf: await fenetre.webContents.printToPDF(FEUILLE) };
  } finally {
    fenetre.destroy();
  }
}

// chemin : fichier qui conserve le dernier dossier choisi, d'un démarrage à l'autre. Forme : { dossier }.
export function ouvrirExportation(chemin) {
  function lireDossier() {
    try {
      const { dossier } = JSON.parse(readFileSync(chemin, "utf8"));
      if (existsSync(dossier)) return dossier;
    } catch { /* aucune note n'a encore été exportée */ }
    return app.getPath("documents");
  }

  // Demande où enregistrer le fichier, puis l'écrit. lireNote() : appelée après ce choix, pour exporter le texte le plus récent. Elle retourne la note, ou { erreur }.
  // Retourne la promesse d'un message, ou d'une chaîne vide.
  return async function exporter(fenetre, titre, lireNote) {
    const { filePath } = await dialog.showSaveDialog(fenetre, {
      title: t("Exporter la note"), defaultPath: join(lireDossier(), `${titre.replace(/[\\/:*?"<>|]/g, "-")}.pdf`), filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!filePath) return "";
    try {
      const note = lireNote();
      const { pdf, erreur } = note.erreur ? note : await dessiner(note);
      if (erreur) return erreur;
      writeFileSync(filePath, pdf);
      remplacerFichier(chemin, JSON.stringify({ dossier: dirname(filePath) }));
      return "";
    } catch (erreur) {
      console.error(`Note « ${titre} » non exportée :`, erreur.message);
      return erreur.syscall ? t("La note n'est pas exportée : ce dossier refuse l'écriture, ou le fichier est ouvert dans un autre logiciel.") : t("La note n'est pas exportée. La page « Activité » donne accès aux erreurs.");
    }
  };
}
