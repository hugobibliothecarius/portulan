// Raccourcis clavier affichés dans « Réglages ». Ceux du menu de l'application sont lus dans ce menu : ils ne sont écrits qu'à un seul endroit, menu.js.
// Une personne peut changer ceux des commandes de Portulan (voir raccourcis-choisis.js). Les raccourcis des pages et du système sont fixes.
import { dans, t } from "./langue.js";

// Raccourcis que les pages reçoivent elles-mêmes, dans la notation du menu.
export const RECHERCHER_PARTOUT = t("Rechercher dans toutes les notes");
export const TOUCHE_RECHERCHE = "/"; // au départ : voir touche-recherche.js
export const CLE_TOUCHE = "touche-recherche";
const RACCOURCIS_PAGE = [
  { cle: CLE_TOUCHE, commande: t("Ouvrir la recherche, hors d'un texte"), raccourci: TOUCHE_RECHERCHE },
  { commande: t("Enregistrer un formulaire"), raccourci: "CmdOrCtrl+Enter" },
  { commande: t("Afficher le menu du clic droit"), raccourci: "Shift+F10" },
];

// Touches, dans l'ordre où chaque système les écrit : [signe, nom].
const MODIFICATEURS_MAC = { controle: ["⌃", t("Contrôle")], option: ["⌥", t("Option")], majuscule: ["⇧", t("Majuscule")], commande: ["⌘", t("Commande")] };
const MODIFICATEURS = { controle: ["Ctrl", t("Contrôle")], option: ["Alt", "Alt"], majuscule: [t("Maj"), t("Majuscule")], commande: ["Win", "Windows"] };
const TOUCHES = { left: ["←", t("Flèche gauche")], right: ["→", t("Flèche droite")], up: ["↑", t("Flèche haut")], down: ["↓", t("Flèche bas")], plus: ["+", dans("touche", "Plus")], "-": ["-", t("Moins")], ",": [",", t("Virgule")], ".": [".", t("Point")], ";": [";", t("Point-virgule")], "/": ["/", t("Barre oblique")], enter: [t("Entrée"), t("Entrée")], tab: ["Tab", t("Tabulation")] };

function trouverModificateur(mot, mac) {
  if (["cmdorctrl", "commandorcontrol"].includes(mot)) return mac ? "commande" : "controle";
  return { cmd: "commande", command: "commande", ctrl: "controle", control: "controle", alt: "option", option: "option", shift: "majuscule" }[mot];
}

// « Shift+CmdOrCtrl+N » donne [["⇧", "Majuscule"], ["⌘", "Commande"], ["N", "N"]] sur macOS.
export function decrireTouches(raccourci, mac) {
  const mots = raccourci.split("+");
  const touche = mots.pop();
  const presents = mots.map((mot) => trouverModificateur(mot.toLowerCase(), mac));
  const modificateurs = Object.entries(mac ? MODIFICATEURS_MAC : MODIFICATEURS).filter(([nom]) => presents.includes(nom)).map(([, decrit]) => decrit);
  return [...modificateurs, TOUCHES[touche.toLowerCase()] ?? [touche.toUpperCase(), touche.toUpperCase()]];
}

// Forme commune d'un raccourci, pour comparer le menu, un choix et une frappe : « Control+Y » et « CmdOrCtrl+Y » sont pareils sous Windows.
export const normaliser = (raccourci, mac) => decrireTouches(raccourci, mac).map(([signe]) => signe).join(" ");

const FLECHES = { ArrowLeft: "Left", ArrowRight: "Right", ArrowUp: "Up", ArrowDown: "Down" };
const estModificateur = (key) => ["Control", "Shift", "Alt", "Meta", "AltGraph"].includes(key);

// frappe : { key, code, ctrl, option, majuscule, commande }. Retourne le raccourci dans la notation du menu, undefined si seule une touche comme Majuscule est enfoncée, ou « » si la touche ne convient pas.
// Avec Option ou Majuscule, « key » est un autre caractère : la place de la touche donne alors la lettre ou le chiffre.
export function lireFrappe({ key, code, ctrl, option, majuscule, commande }) {
  if (estModificateur(key)) return undefined;
  const touche = /^[a-z]$/i.test(key) ? key.toUpperCase()
    : FLECHES[key] ?? (/^F([1-9]|1[0-2])$/.test(key) || [",", ".", ";", "-"].includes(key) ? key : /^(?:Digit(\d)|Key([A-Z]))$/.exec(option || code.startsWith("Digit") ? code : "")?.slice(1).find(Boolean));
  if (!touche) return "";
  return [ctrl && "Control", option && "Alt", majuscule && "Shift", commande && "Command", touche].filter(Boolean).join("+");
}

// Raison de refuser un nouveau raccourci, ou undefined. Le raccourci de départ d'une commande est seulement comparé aux autres.
// lignes : voir listerRaccourcis.
export function refuserRaccourci({ cle, raccourci, estDepart = false }, lignes, mac) {
  if (!raccourci) return t("Utilisez une lettre, un chiffre, une flèche ou une touche de fonction.");
  const voulu = normaliser(raccourci, mac);
  const [touche, ...modificateurs] = voulu.split(" ").reverse();
  const a = (nom) => modificateurs.includes((mac ? MODIFICATEURS_MAC : MODIFICATEURS)[nom][0]);
  if (!estDepart) {
    if (!/^F\d+$/.test(touche) && !a("commande") && !a("controle") && !(!mac && a("option"))) return t`Ajouter la touche ${mac ? t("Commande ou Contrôle") : t("Ctrl ou Alt")}.`;
    if (!mac && a("commande")) return t("La touche Windows est réservée au système.");
    if (!mac && a("controle") && a("option")) return t("Ctrl et Alt ensemble écrivent un caractère sur certains claviers."); // AltGr
    const forts = modificateurs.filter((signe) => !["⇧", t("Maj")].includes(signe));
    if (/^[←→↑↓]$/.test(touche) && forts.length < 2 && !(!mac && a("option"))) return t("Ces touches déplacent le curseur dans un texte.");
  }
  const autre = lignes.find((ligne) => ligne.cle !== cle && ligne.raccourcis.some((touches) => touches.map(([signe]) => signe).join(" ") === voulu));
  if (autre) return t`«\u00a0${autre.commande}\u00a0» emploie déjà ces touches.`;
}

// elements : ceux du menu de l'application (MenuItem d'Electron). cle, depart et nom sont ajoutés par menu.js : une commande qui a une clé est modifiable, depart est son raccourci de départ,
// et nom remplace son titre, qui n'est pas toujours clair hors du menu. systeme : une commande du système sans rôle.
// Retourne [{ commande, raccourcis: [touches], cle, estModifie }] : les commandes de Portulan, celles des pages, celles qui n'ont pas de raccourci au départ, puis celles du système. L'ordre ne change pas quand un raccourci change.
export function listerRaccourcis(elements, mac) {
  const aplatir = (liste) => liste.flatMap((element) => [element, ...aplatir(element.submenu?.items ?? [])]);
  const duMenu = aplatir(elements).filter(({ accelerator, cle }) => accelerator || cle)
    .map(({ label, nom, role, systeme, accelerator, cle, depart }) => ({ commande: nom ?? label, raccourci: accelerator, cle, estModifie: Boolean(cle) && (accelerator || undefined) !== depart, rang: role || systeme ? 3 : cle && !depart ? 2 : 0 }));
  const lignes = new Map();
  for (const { commande, raccourci, cle, estModifie = false } of [...duMenu, ...RACCOURCIS_PAGE.map((ligne) => ({ ...ligne, rang: 1 }))].sort((a, b) => a.rang - b.rang)) {
    const ligne = lignes.get(commande) ?? { commande, raccourcis: [], cle, estModifie };
    if (raccourci) ligne.raccourcis.push(decrireTouches(raccourci, mac));
    lignes.set(commande, ligne);
  }
  return [...lignes.values()];
}
