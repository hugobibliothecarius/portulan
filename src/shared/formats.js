// Format d'un document, d'après son adresse : rien n'est inscrit dans la note. Règles et noms de Portulan (typeDocument).
import { t } from "./langue.js";
import { nommerService } from "./liens.js";

// Extensions connues : { extension: [nom affiché, pictogramme] }.
const definir = (extensions, ...format) => extensions.map((extension) => [extension, format]);
const EXTENSIONS = new Map([
  ...definir(["docx", "doc", "docm", "dotx"], "Word", "texte"),
  ...definir(["xlsx", "xls", "xlsm"], "Excel", "tableau"),
  ...definir(["csv"], "CSV", "tableau"),
  ...definir(["pptx", "ppt", "pptm"], "PowerPoint", "presentation"),
  ...definir(["pdf"], "PDF", "pdf"),
  ...definir(["md"], "Markdown", "markdown"),
  ...definir(["drawio"], "draw.io", "fichier"),
  ...definir(["txt"], t("Texte"), "fichier"),
  ...definir(["eml", "msg"], t("Courriel"), "courriel"),
  ...definir(["png", "jpg", "jpeg", "gif", "svg", "webp", "heic", "tif", "tiff"], t("Image"), "media"),
  ...definir(["zip", "7z", "rar", "gz"], t("Archive"), "archive"),
  ...definir(["mp4", "mov", "m4v", "webm"], t("Vidéo"), "video"),
  ...definir(["mp3", "m4a", "wav"], "Audio", "media"),
  ...definir(["html", "htm"], "HTML", "code"),
  ...definir(["json"], "JSON", "code"),
  ...definir(["xml"], "XML", "code"),
  ...definir(["py"], "Python", "code"),
  ...definir(["js"], "JavaScript", "code"),
  ...definir(["css"], "CSS", "code"),
  ...definir(["ipynb"], "Jupyter", "code"),
]);
const PAGES_WEB = new Set(["html", "htm", "php", "asp", "aspx", "jsp", "cfm"]);
// Lettre d'une adresse de partage de OneDrive ou de SharePoint, par exemple « /:w:/ ».
const LETTRES = { w: ["Word", "texte"], x: ["Excel", "tableau"], p: ["PowerPoint", "presentation"], b: ["PDF", "pdf"], u: [t("Fichier"), "fichier"] };
const DOSSIER = [t("Dossier"), "dossier"];

function lireExtension(chemin) {
  let nom = chemin;
  try {
    nom = decodeURIComponent(chemin);
  } catch {
    // signe « % » isolé : le chemin reste tel quel
  }
  nom = nom.replace(/[\\/]+$/, "").split(/[\\/]/).at(-1).toLowerCase();
  if (/\.drawio\.(svg|png)$/.test(nom)) return "drawio";
  return nom.match(/\.(?=\d*[a-z])([a-z\d]{1,5})$/)?.[1] ?? "";
}

function trouverFormat(adresse) {
  const url = URL.canParse(adresse) ? new URL(adresse) : null;
  const extension = lireExtension(url ? url.pathname : adresse.replace(/[?#].*$/, ""));
  const parExtension = () => EXTENSIONS.get(extension) ?? [extension.toUpperCase(), "fichier"]; // une extension inconnue est affichée en majuscules
  if (!url || url.protocol === "file:") return extension ? parExtension() : DOSSIER;
  if (["mailto:", "message:"].includes(url.protocol)) return [t("Courriel"), "courriel"];
  if (!["https:", "http:"].includes(url.protocol)) return [url.protocol[0].toUpperCase() + url.protocol.slice(1, -1), "fichier"];

  const service = nommerService(adresse);
  if (service === "Teams") return ["Teams", "discussion"];
  if (service === "OneDrive") {
    if (extension && extension !== "aspx") return parExtension();
    const lettre = url.pathname.match(/^\/:([a-z]):\//i)?.[1].toLowerCase();
    return LETTRES[lettre] ?? DOSSIER;
  }
  if (service === "GitHub") return ["GitHub", "github"];
  if (/(^|\.)(youtube\.com|youtu\.be|vimeo\.com|panopto\.com)$/.test(url.hostname)) return [t("Vidéo"), "video"];
  return EXTENSIONS.has(extension) && !PAGES_WEB.has(extension) ? parExtension() : [t("Page web"), "web"];
}

// Retourne { nom, pictogramme } : le nom est au survol du document dans la colonne d'une note, et dans une étiquette ailleurs.
export function lireFormat(adresse) {
  const [nom, pictogramme] = trouverFormat(adresse);
  return { nom, pictogramme };
}
export const MARKDOWN = { nom: "Markdown", pictogramme: "markdown" }; // toutes les notes
