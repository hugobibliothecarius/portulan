// Thèmes offerts dans « Réglages », réunis par mode. Le premier, « Système », est celui du départ et n'a pas de mode. Les couleurs sont dans commun.css.
// apparence : forme de reglages.json. « theme » a les valeurs d'Electron (nativeTheme.themeSource) : l'application suit le système, ou demeure claire ou sombre.
import { lireRegion, t } from "./langue.js";
export const APPARENCES = [
  { themes: [
    { cle: "systeme", nom: t("Système"), apparence: { theme: "system", clair: "blanc", sombre: "noir" } },
  ] },
  { mode: t("Clair"), themes: [
    { cle: "clair", nom: t("Monochrome"), apparence: { theme: "light", clair: "blanc", sombre: "noir" } },
    { cle: "clair-papier", nom: t("Papier et encre"), apparence: { theme: "light", clair: "papier", sombre: "papier" } },
  ] },
  { mode: t("Sombre"), themes: [
    { cle: "sombre", nom: t("Monochrome"), apparence: { theme: "dark", clair: "blanc", sombre: "noir" } },
    { cle: "sombre-papier", nom: t("Papier et encre"), apparence: { theme: "dark", clair: "papier", sombre: "papier" } },
  ] },
];
const THEMES = APPARENCES.flatMap(({ themes }) => themes);

export const trouverApparence = (cle) => THEMES.find((theme) => theme.cle === cle)?.apparence;

// Thème d'une apparence conservée. « Système » a un seul thème : une personne qui l'employait avec « Papier et encre » conserve « Système ».
export function trouverTheme({ theme, clair, sombre } = {}) {
  if (theme !== "light" && theme !== "dark") return "systeme";
  const estPapier = (theme === "light" ? clair : sombre) === "papier";
  return THEMES.find(({ apparence }) => apparence.theme === theme && (apparence.clair === "papier") === estPapier).cle;
}

// Polices offertes. La première, celle du départ, est celle du système. Les autres sont déjà sur macOS et sous Windows : Portulan n'inclut aucune police. Leurs styles sont dans commun.css. separe : un filet la précède dans le menu.
export const POLICES = [
  { cle: "systeme", nom: t("Système") },
  { cle: "arial", nom: "Arial", separe: true },
  { cle: "verdana", nom: "Verdana" },
  { cle: "trebuchet", nom: "Trebuchet MS" },
  { cle: "georgia", nom: "Georgia", separe: true },
  { cle: "times", nom: "Times New Roman" },
];
export const trouverPolice = (cle) => POLICES.find((police) => police.cle === cle) ?? POLICES[0];

// Tailles offertes pour le texte d'une note, en pixels de l'écran. Toute l'application suit dans le même rapport (voir disposition-onglets.js).
export const TAILLES = [13, 14, 15, 16, 17, 18, 20];
export const TAILLE_DEPART = 15;
export const trouverTaille = (taille) => (TAILLES.includes(taille) ? taille : TAILLE_DEPART);

// Formats des dates affichées. Le premier est celui du départ. langue et options : ceux de toLocaleDateString. La Suède écrit AAAA-MM-JJ.
export const FORMATS_DATE = [
  { cle: "abrege", get langue() { return lireRegion(); }, options: { day: "numeric", month: "short", year: "numeric" } },
  { cle: "long", get langue() { return lireRegion(); }, options: { day: "numeric", month: "long", year: "numeric" } },
  { cle: "chiffres", langue: "sv-SE" },
];
export const trouverFormatDate = (cle) => FORMATS_DATE.find((format) => format.cle === cle) ?? FORMATS_DATE[0];
