// Fenêtres de l'application. Chaque onglet est une page complète, avec son fil d'Ariane, ses flèches et son défilement.
// La page de la fenêtre elle-même est la barre des onglets, à la place de la barre de titre (voir barre-fenetre.js).
import { t } from "../shared/langue.js";
import { BrowserWindow, ipcMain, nativeTheme, screen, WebContentsView } from "electron";
import { join } from "node:path";
import { afficher, agrandir, ajouter, creerDisposition, deposer, lireAffiche, lireLargeurMinimale, listerAffiches, mesures, partager, placer, reglerTaille, retirer, trouverMoitie, trouverVoisin, trouverZone } from "./disposition-onglets.js";
import { TAILLE_DEPART } from "../shared/apparence.js";
import { PLACES } from "../shared/libelles.js";
import { COULEURS } from "./theme.js";

const mac = process.platform === "darwin";
const BARRE = join(import.meta.dirname, "..", "renderer", "barre-fenetre.html");
const PONT_BARRE = join(import.meta.dirname, "..", "preload", "pont-barre.cjs");
const APERCU = join(import.meta.dirname, "..", "renderer", "apercu-onglet.html");
const lirePreferencesBarre = () => ({ preload: PONT_BARRE, partition: "barre", zoomFactor: mesures.agrandissement });
const NOUVEL_ONGLET = t("Nouvel onglet");
const TITRE_ATTENTE = "Portulan"; // titre d'une page qui n'a pas encore lu sa note

// Couleurs du thème affiché : le fond des pages, celui de la fenêtre et les boutons que Windows dessine dans la barre.
let apparence = { clair: "blanc", sombre: "noir", taille: TAILLE_DEPART };
const lireTheme = () => (nativeTheme.shouldUseDarkColors ? COULEURS.sombre[apparence.sombre] : COULEURS.clair[apparence.clair]);
const lireCouleurs = () => ({ color: lireTheme().barre, symbolColor: lireTheme().signes });
function colorer() {
  for (const { fenetre, vues } of fenetres.values()) {
    fenetre.setBackgroundColor(lireCouleurs().color);
    if (!mac) fenetre.setTitleBarOverlay({ height: mesures.hauteur, ...lireCouleurs() });
    for (const vue of vues.values()) vue.setBackgroundColor(lireTheme().page);
  }
}
const situerBoutons = () => ({ x: 16, y: Math.round((mesures.hauteur - 16) / 2) }); // ceux de macOS, au milieu de la barre
function redimensionner() {
  for (const etat of fenetres.values()) {
    if (mac) etat.fenetre.setWindowButtonPosition(situerBoutons());
    for (const page of [etat.fenetre.webContents, ...[...etat.vues.values()].map((vue) => vue.webContents)]) page.setZoomFactor(mesures.agrandissement);
    actualiser(etat);
  }
}
// choisie : { clair, sombre, taille }, les thèmes et la taille du texte choisis dans « Réglages » (voir theme.js).
export function reglerApparence(choisie) {
  const { taille } = apparence;
  apparence = choisie;
  if (choisie.taille !== taille) {
    reglerTaille(choisie.taille);
    redimensionner();
  }
  colorer();
}

const fenetres = new Map(); // identifiant de la page de la barre : { fenetre, nom, vues, titres, differes, disposition, preparer }, où differes associe un onglet jamais affiché à son adresse
const etats = new Map(); // identifiant de chaque onglet : l'état de sa fenêtre, qui change quand l'onglet est déplacé
const trouver = (fenetre) => fenetres.get(fenetre?.webContents.id);

// Page affichée dans la moitié active d'une fenêtre.
export function lirePage(fenetre) {
  const etat = trouver(fenetre);
  return etat?.vues.get(lireAffiche(etat.disposition))?.webContents;
}
export const estActive = (page) => {
  const fenetre = BrowserWindow.fromWebContents(page);
  return Boolean(fenetre?.isFocused()) && lirePage(fenetre) === page;
};
// Position d'un point d'une page dans sa fenêtre, pour y ouvrir un menu.
export function situer(page, { x, y }) {
  const cadre = trouver(BrowserWindow.fromWebContents(page))?.vues.get(page.id)?.getBounds() ?? { x: 0, y: 0 };
  return { x: cadre.x + x, y: cadre.y + y };
}

// Place les pages et décrit les onglets à la barre. Une page cachée reste ouverte : son texte et son défilement ne changent pas.
function actualiser(etat) {
  const { fenetre, vues, titres, differes, disposition, nom } = etat;
  if (fenetre.isDestroyed() || etat.reprise) return;
  const [largeur, hauteur] = [lireLargeurMinimale(disposition), mesures.hauteurMinimale];
  const [largeurActuelle, hauteurActuelle] = fenetre.getMinimumSize();
  if (largeurActuelle !== largeur || hauteurActuelle !== hauteur) {
    fenetre.setMinimumSize(largeur, hauteur);
    const { width, height } = fenetre.getContentBounds();
    if (width < largeur || height < hauteur) fenetre.setContentSize(Math.max(width, largeur), Math.max(height, hauteur)); // deux pages côte à côte, ou un texte plus grand, demeurent lisibles
  }
  const affiches = listerAffiches(disposition);
  const cadres = placer(disposition, fenetre.getContentBounds());
  for (const [id, vue] of vues) {
    const rang = affiches.indexOf(id);
    if (rang !== -1) vue.setBounds(cadres[rang]);
    vue.setVisible(rang !== -1);
    if (rang !== -1 && differes.has(id)) { // un onglet rouvert au démarrage se charge quand il est affiché
      vue.webContents.loadURL(differes.get(id));
      differes.delete(id);
    }
  }
  const titre = titres.get(lireAffiche(disposition)) ?? TITRE_ATTENTE;
  fenetre.setTitle(nom ? `${nom} – ${titre}` : titre); // dans le menu « Fenêtre », le Dock et la barre des tâches
  fenetre.webContents.send("onglets", {
    hauteur: mesures.hauteur,
    filet: mesures.filet,
    active: disposition.active,
    moities: disposition.moities.map(({ onglets, affiche }, rang) => ({ largeur: cadres[rang].width, onglets: onglets.map((id) => ({ id, titre: titres.get(id) ?? "", affiche: id === affiche })) })),
  });
  etat.surChangement();
}
function changer(etat, disposition) {
  const avant = lireAffiche(etat.disposition);
  etat.disposition = disposition;
  actualiser(etat);
  const page = lirePage(etat.fenetre);
  if (page && !etat.reprise && lireAffiche(disposition) !== avant) {
    page.focus();
    etat.surAffichage(page);
  }
}

const fermerPage = (vue) => vue.webContents.close({ waitForBeforeUnload: true }); // la page écrit d'abord une modification en attente

// nom : celui de la personne, si l'application en réunit plusieurs. preferences : celles de chaque page.
// preparer(page) : relie une nouvelle page à l'application. surAffichage(page) : la page que la personne emploie a changé.
// personne : ses onglets passent seulement d'une de ses fenêtres à l'autre. ouvrirAutre(position) : crée pour elle une fenêtre vide.
// retenir(fenetre) : retourne vrai si la fenêtre ne doit pas se fermer maintenant.
// surChangement() : les onglets, leur page ou le cadre de la fenêtre ont pu changer. Elle reçoit vrai avant la fermeture de la fenêtre.
export function creerFenetre({ nom, personne, position, preferences, preparer, ouvrirAutre, retenir, surAffichage, surChangement }) {
  const fenetre = new BrowserWindow({
    ...position, minWidth: mesures.largeurMinimale, minHeight: mesures.hauteurMinimale, title: nom || TITRE_ATTENTE, backgroundColor: lireCouleurs().color,
    titleBarStyle: "hidden", titleBarOverlay: { height: mesures.hauteur, ...(!mac && lireCouleurs()) },
    ...(mac && { trafficLightPosition: situerBoutons() }),
    webPreferences: lirePreferencesBarre(), // une session distincte : agrandir une note n'agrandit pas la barre
  });
  const { id } = fenetre.webContents;
  const etat = { fenetre, nom, personne, ouvrirAutre, retenir, vues: new Map(), titres: new Map(), differes: new Map(), disposition: creerDisposition(), preferences, preparer, surAffichage, surChangement };
  fenetres.set(id, etat);
  fenetre.on("page-title-updated", (evenement) => evenement.preventDefault()); // le titre est celui de l'onglet affiché
  fenetre.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  fenetre.webContents.on("did-finish-load", () => actualiser(etat));
  fenetre.on("resize", () => actualiser(etat));
  // En plein écran, macOS réunit ses boutons et le titre de la fenêtre dans une barre qui descend quand le curseur atteint le haut de l'écran.
  // Portulan n'ajoute rien : les onglets commencent alors au bord gauche (titlebar-area-x, dans barre-fenetre.css).
  fenetre.on("move", () => etat.surChangement());
  fenetre.on("focus", () => {
    fenetres.delete(id); // la dernière est la fenêtre de devant (voir trouverDessous)
    fenetres.set(id, etat);
    const page = lirePage(fenetre);
    if (!page) return;
    // page.focus() met aussi sa fenêtre au premier plan : sans cette condition, deux fenêtres se redonnent le focus sans fin.
    if (fenetre.isFocused() && !page.isFocused()) page.focus();
    etat.surAffichage(page);
  });
  // La fenêtre se ferme après ses pages.
  fenetre.on("close", (evenement) => {
    if (etat.vues.size === 0) return;
    if (!etat.fermeture && etat.retenir(fenetre)) return void evenement.preventDefault();
    evenement.preventDefault();
    if (!etat.fermeture) etat.surChangement(true);
    etat.fermeture = true;
    etat.vues.forEach(fermerPage);
  });
  fenetre.on("closed", () => {
    fenetres.delete(id);
    etat.surChangement();
  });
  fenetre.loadFile(BARRE);
  return fenetre;
}

function oublier({ vues, titres, differes }, id) {
  for (const donnees of [vues, titres, differes]) donnees.delete(id);
}

// Ajoute un onglet et retourne sa page, encore vide. aDroite et auFond : voir ajouter.
// differe : { adresse, titre }, pour un onglet qui se charge seulement quand il est affiché.
export function creerOnglet(fenetre, { differe, ...options } = {}) {
  const etat = trouver(fenetre);
  const vue = new WebContentsView({ webPreferences: { ...etat.preferences, zoomFactor: mesures.agrandissement } });
  const page = vue.webContents;
  const { id } = page;
  const lire = () => etats.get(id);
  etats.set(id, etat);
  etat.vues.set(id, vue);
  fenetre.contentView.addChildView(vue);
  vue.setBackgroundColor(lireTheme().page);
  etat.preparer(page);
  if (differe) {
    etat.differes.set(id, differe.adresse);
    etat.titres.set(id, differe.titre);
  }
  // Chromium donne à une nouvelle page un ancien agrandissement : celui d'avant un changement de taille, ou celui qu'il conserve après « Agrandir », même d'un démarrage à l'autre.
  page.on("did-navigate", () => {
    page.setZoomFactor(mesures.agrandissement);
    lire().surChangement();
  });
  // Une adresse changée sans charger la page (section de « Réglages ») remet l'agrandissement à 1 : celui d'avant est rétabli.
  let agrandissement = mesures.agrandissement;
  page.on("did-start-navigation", ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && isSameDocument) agrandissement = page.getZoomFactor();
  });
  page.on("did-navigate-in-page", (_, adresse, estPrincipal) => {
    if (estPrincipal) page.setZoomFactor(agrandissement);
    lire().surChangement();
  });
  page.on("page-title-updated", (_, titre) => {
    if (titre === TITRE_ATTENTE) return;
    lire().titres.set(id, titre);
    actualiser(lire());
  });
  page.on("focus", () => {
    const { disposition } = lire();
    if (trouverMoitie(disposition, id) !== disposition.active) changer(lire(), afficher(disposition, id));
  });
  page.once("destroyed", () => {
    const lieu = lire();
    etats.delete(id);
    oublier(lieu, id);
    if (lieu.fenetre.isDestroyed()) return;
    lieu.fenetre.contentView.removeChildView(vue);
    if (lieu.vues.size === 0) lieu.fenetre.destroy();
    else if (!lieu.fermeture) changer(lieu, retirer(lieu.disposition, id));
  });
  changer(etat, ajouter(etat.disposition, id, options));
  return page;
}

// Rouvre les onglets d'une fenêtre vide : { active, partage, moities }, comme les donne onglets-conserves.js. Seuls les onglets affichés se chargent.
export function rouvrirOnglets(fenetre, { active, partage, moities }, lireUrl) {
  const etat = trouver(fenetre);
  etat.reprise = true;
  const pages = moities.map(({ onglets }) => onglets.map(({ adresse, titre }) => creerOnglet(fenetre, { differe: { adresse: lireUrl(adresse), titre } }).id));
  etat.reprise = false;
  changer(etat, { active, partage, moities: moities.map(({ affiche }, rang) => ({ onglets: pages[rang], affiche: pages[rang][affiche] })) });
  lirePage(fenetre).focus();
}

// Remplace les onglets d'une fenêtre par ceux d'un autre groupe. La fenêtre conserve sa place, sa taille et son plein écran. reglages : ceux de creerFenetre, sans la position. conservee : voir rouvrirOnglets.
export function remplacerOnglets(fenetre, reglages, conservee, lireUrl) {
  const etat = trouver(fenetre);
  const anciennes = [...etat.vues.values()];
  Object.assign(etat, reglages, { disposition: creerDisposition() });
  rouvrirOnglets(fenetre, conservee, lireUrl);
  anciennes.forEach(fermerPage);
}

// Décrit une fenêtre pour la rouvrir (voir onglets-conserves.js). lireAdresse(url) : adresse d'une page de l'application, ou undefined. Retourne null si la fenêtre se ferme.
export function decrireFenetre(fenetre, lireAdresse) {
  const etat = trouver(fenetre);
  if (!etat || etat.fermeture) return null;
  const { vues, titres, differes, disposition } = etat;
  const moities = disposition.moities.map(({ onglets, affiche }) => {
    const decrits = onglets.map((id) => ({ id, adresse: lireAdresse(differes.get(id) ?? vues.get(id)?.webContents.getURL() ?? ""), titre: titres.get(id) ?? "" })).filter(({ adresse }) => adresse);
    return { onglets: decrits.map(({ adresse, titre }) => ({ adresse, titre })), affiche: Math.max(0, decrits.findIndex(({ id }) => id === affiche)) };
  });
  return { cadre: fenetre.getNormalBounds(), active: disposition.active, partage: disposition.partage, moities };
}

export function fermerOnglet(page) {
  fermer(page.id);
}
// pas : 1 pour l'onglet suivant, -1 pour le précédent.
export function changerOnglet(fenetre, pas) {
  const etat = trouver(fenetre);
  if (etat) changer(etat, afficher(etat.disposition, trouverVoisin(etat.disposition, pas)));
}

// Déplace un onglet dans sa fenêtre ou dans une autre. place : voir deposer. La page n'est pas rechargée : le texte, le curseur et le défilement ne changent pas.
function placerOnglet(id, cible, place) {
  const origine = etats.get(id);
  if (origine === cible) return changer(cible, deposer(cible.disposition, id, place));
  const [vue, titre, differe] = [origine.vues.get(id), origine.titres.get(id), origine.differes.get(id)];
  origine.fenetre.contentView.removeChildView(vue);
  oublier(origine, id);
  etats.set(id, cible);
  cible.fenetre.contentView.addChildView(vue);
  cible.vues.set(id, vue);
  if (titre) cible.titres.set(id, titre);
  if (differe) cible.differes.set(id, differe);
  if (origine.vues.size === 0) origine.fenetre.destroy();
  else changer(origine, retirer(origine.disposition, id));
  changer(cible, deposer(cible.disposition, id, place));
  lirePage(cible.fenetre).focus();
}

const DECALAGE = { x: 120, y: 20 }; // du coin de la nouvelle fenêtre au curseur, qui demeure sur l'onglet
// Fait d'un onglet une fenêtre, sous le curseur ou un peu plus bas que la fenêtre d'origine. Le seul onglet d'une fenêtre la déplace.
// En plein écran, la fenêtre le quitte, et les deux fenêtres sont côte à côte.
function detacher(id, point) {
  const etat = etats.get(id);
  const { fenetre, vues, ouvrirAutre } = etat;
  if (fenetre.isFullScreen()) {
    if (vues.size === 1) return;
    fenetre.once("leave-full-screen", () => {
      if (etats.get(id) !== etat || vues.size === 1) return; // l'onglet, ou les autres, ont été fermés entre-temps
      const { x, y, width, height } = screen.getDisplayMatching(fenetre.getBounds()).workArea;
      const moitie = Math.floor(width / 2);
      placerOnglet(id, trouver(ouvrirAutre({ x: x + moitie, y, width: width - moitie, height })));
      fenetre.setBounds({ x, y, width: moitie, height });
    });
    fenetre.setFullScreen(false);
    return;
  }
  const { x, y, width, height } = fenetre.getNormalBounds();
  const ecran = screen.getDisplayNearestPoint(point ?? { x, y }).workArea;
  const coin = point ? { x: point.x - agrandir(DECALAGE.x), y: Math.max(ecran.y, point.y - agrandir(DECALAGE.y)) } : { x: x + 32, y: y + 32 };
  if (vues.size > 1) placerOnglet(id, trouver(ouvrirAutre({ ...coin, width, height })));
  else if (point) fenetre.setPosition(coin.x, coin.y);
}

// Glissement d'un onglet. La barre reçoit les mouvements de la souris, même hors de sa fenêtre, et ce fichier lit la place du curseur.
let glisse; // { id, carte, voile, survolee } : carte et voile montrent ce que deviendra l'onglet
const estDans = ({ x, y }, cadre) => x >= cadre.x && x < cadre.x + cadre.width && y >= cadre.y && y < cadre.y + cadre.height;
// Fenêtre de Portulan sous un point, la plus récemment active d'abord. Une fenêtre en plein écran occupe un autre bureau.
const trouverDessous = (point, origine) => [...fenetres.values()].reverse()
  .find((etat) => (etat === origine || !etat.fenetre.isFullScreen()) && etat.fenetre.isVisible() && !etat.fenetre.isMinimized() && estDans(point, etat.fenetre.getBounds()));

// Ce que fera l'onglet lâché ici : { zone, cible, x }.
function lireDestination(id) {
  const point = screen.getCursorScreenPoint();
  const origine = etats.get(id);
  const dessous = trouverDessous(point, origine);
  if (dessous?.personne !== origine.personne) return { zone: "fenetre", point };
  const cadre = dessous.fenetre.getContentBounds();
  const x = point.x - cadre.x;
  const zone = trouverZone({ x, y: point.y - cadre.y }, cadre);
  // Le seul onglet d'une moitié de gauche ne va pas à droite : il laisserait la moitié vide.
  if (zone === "droite" && dessous === origine && deposer(origine.disposition, id, { moitie: 1 }) === origine.disposition) return { zone: "fenetre", point };
  return { zone, cible: dessous, x, point };
}

const mesurerCarte = () => ({ width: agrandir(260), height: agrandir(64) });
// Carte qui suit le curseur, aussi hors des fenêtres de Portulan. Elle ne passe jamais sous le curseur : elle recevrait la fin du geste.
function creerCarte() {
  const carte = new BrowserWindow({
    ...mesurerCarte(), show: false, frame: false, focusable: false, resizable: false, skipTaskbar: true, alwaysOnTop: true,
    ...(mac && { type: "panel" }), // au-dessus d'une fenêtre en plein écran
    backgroundColor: lireCouleurs().color, webPreferences: lirePreferencesBarre(),
  });
  carte.setIgnoreMouseEvents(true);
  return carte;
}
// Voile sur la moitié de droite. Il est dans la fenêtre, donc la barre reçoit encore la souris.
function creerVoile() {
  const voile = new WebContentsView({ webPreferences: lirePreferencesBarre() });
  voile.setBackgroundColor("#00000000");
  return voile;
}
function commencerGlissement(id) {
  finirGlissement();
  glisse = { id, carte: creerCarte(), voile: creerVoile() };
  const titre = etats.get(id).titres.get(id) ?? NOUVEL_ONGLET;
  for (const [page, legende, forme] of [[glisse.carte.webContents, etats.get(id).vues.size === 1 ? t("Déplacer la fenêtre") : PLACES.fenetre, "carte"], [glisse.voile.webContents, PLACES.droite, "voile"]]) {
    page.loadFile(APERCU);
    page.on("did-finish-load", () => page.send("apercu", { titre, legende, forme }));
  }
}
function retirerVoile({ voile, voilee }) {
  if (voilee && !voilee.isDestroyed()) voilee.contentView.removeChildView(voile);
}
function montrerDestination() {
  const { id, carte, voile, survolee, voilee } = glisse;
  const { zone, cible, x, point } = lireDestination(id);
  const { fenetre, vues } = etats.get(id);

  glisse.survolee = zone === "barre" ? cible.fenetre : undefined;
  if (survolee && survolee !== glisse.survolee && !survolee.isDestroyed()) survolee.webContents.send("survol", null);
  glisse.survolee?.webContents.send("survol", x);

  glisse.voilee = zone === "droite" ? cible.fenetre : undefined;
  if (voilee !== glisse.voilee) {
    retirerVoile({ voile, voilee });
    glisse.voilee?.contentView.addChildView(voile);
  }
  if (glisse.voilee) {
    const { moities: { length }, partage } = cible.disposition;
    voile.setBounds(placer({ moities: Array(2), partage: length === 2 ? partage : undefined }, cible.fenetre.getContentBounds())[1]);
  }

  if (zone !== "fenetre" || (vues.size === 1 && fenetre.isFullScreen())) return carte.hide();
  carte.setBounds({ x: point.x + 12, y: point.y + 16, ...mesurerCarte() });
  if (!carte.isVisible()) carte.showInactive();
}
function finirGlissement() {
  if (!glisse) return;
  const { id, carte, voile, survolee } = glisse;
  retirerVoile(glisse);
  glisse = undefined;
  carte.destroy();
  voile.webContents.close();
  if (survolee && !survolee.isDestroyed()) survolee.webContents.send("survol", null);
  const fenetre = etats.get(id)?.fenetre;
  if (fenetre?.isFocused()) lirePage(fenetre).focus(); // le clavier revient à la note
}
function lacher(id) {
  if (glisse?.id !== id || !etats.has(id)) return finirGlissement();
  const { zone, cible, x, point } = lireDestination(id);
  finirGlissement();
  if (zone === "barre") cible.fenetre.webContents.send("deposer", id, x); // la barre connaît la place de ses onglets : elle répond par « barre-deposer »
  else if (zone === "droite") placerOnglet(id, cible, { moitie: 1 });
  else detacher(id, point);
}

// Largeur des deux moitiés. gauche : largeur voulue pour celle de gauche, en pixels.
function changerPartage(etat, gauche) {
  etat.disposition = partager(etat.disposition, gauche, etat.fenetre.getContentBounds());
  actualiser(etat);
}
// Les mêmes changements sans glisser, pour le menu du clic droit sur le filet : { titre, inactif, executer }.
export function listerPartages(fenetre) {
  const etat = trouver(fenetre);
  const cadre = fenetre.getContentBounds();
  const [{ width }] = placer(etat.disposition, cadre);
  const creerChoix = (titre, gauche) => ({
    titre,
    inactif: placer(partager(etat.disposition, gauche, cadre), cadre)[0].width === width,
    executer: () => fenetre.isDestroyed() || changerPartage(etat, gauche),
  });
  return [
    creerChoix(t("Élargir la moitié gauche"), width + cadre.width / 10),
    creerChoix(t("Élargir la moitié droite"), width - cadre.width / 10),
    creerChoix(t("Moitiés égales"), (cadre.width - mesures.filet) / 2),
  ];
}

// Places où déplacer un onglet sans glisser, pour le menu du clic droit : { titre, inactif, executer }. null : un séparateur.
export function listerPlaces(id) {
  const etat = etats.get(id);
  const { disposition, vues, personne } = etat;
  const rang = trouverMoitie(disposition, id);
  const { onglets } = disposition.moities[rang];
  const place = onglets.indexOf(id);
  const deplacer = (options) => () => etats.get(id) === etat && placerOnglet(id, etat, options);
  const autres = [...fenetres.values()].filter((autre) => autre !== etat && autre.personne === personne);
  return [
    { titre: t("Vers la gauche"), inactif: place === 0, executer: deplacer({ moitie: rang, place: place - 1 }) },
    { titre: t("Vers la droite"), inactif: place === onglets.length - 1, executer: deplacer({ moitie: rang, place: place + 2 }) },
    null,
    { titre: rang === 0 ? t("Moitié droite") : t("Moitié gauche"), inactif: vues.size === 1 || (rang === 0 && disposition.moities.length === 1 && onglets.length === 1), executer: deplacer({ moitie: 1 - rang }) },
    { titre: t("Dans une nouvelle fenêtre"), inactif: vues.size === 1, executer: () => etats.has(id) && detacher(id) },
    ...autres.map((autre) => ({ titre: t`Dans la fenêtre « ${autre.titres.get(lireAffiche(autre.disposition)) ?? TITRE_ATTENTE} »`, executer: () => etats.has(id) && !autre.fenetre.isDestroyed() && placerOnglet(id, autre) })),
  ];
}
export const lireTitre = (id) => etats.get(id).titres.get(id) ?? NOUVEL_ONGLET;
// Ferme un onglet. Le dernier ferme aussi sa fenêtre.
export function fermer(id) {
  const etat = etats.get(id);
  if (etat && !(etat.vues.size === 1 && etat.retenir(etat.fenetre))) fermerPage(etat.vues.get(id));
}

// Demandes de la barre. surNouveau(fenetre) : « + » d'une moitié. surMenu(fenetre, position) : menu de l'application, que Windows ne montre pas sans barre de titre. surMenuOnglet(page de la barre, id, position) : clic droit sur un onglet. surMenuFilet(page de la barre, position) : clic droit sur le filet.
export function suivreBarres({ surNouveau, surMenu, surMenuOnglet, surMenuFilet }) {
  const relier = (canal, action) => ipcMain.on(canal, ({ sender }, ...details) => {
    const etat = fenetres.get(sender.id);
    if (etat) action(etat, ...details);
  });
  relier("barre-afficher", (etat, id) => { changer(etat, afficher(etat.disposition, id)); lirePage(etat.fenetre)?.focus(); });
  relier("barre-fermer", ({ vues }, id) => vues.has(id) && fermer(id));
  relier("barre-nouveau", (etat, rang) => {
    if (etat.disposition.moities[rang]) etat.disposition = { ...etat.disposition, active: rang };
    surNouveau(etat.fenetre);
  });
  relier("barre-menu", ({ fenetre }, x, y) => surMenu(fenetre, { x, y }));
  relier("barre-menu-onglet", ({ fenetre, vues }, id, x, y) => vues.has(id) && surMenuOnglet(fenetre.webContents, id, { x, y }));
  relier("barre-partager", changerPartage);
  relier("barre-menu-filet", ({ fenetre }, x, y) => surMenuFilet(fenetre.webContents, { x, y }));
  relier("barre-glisser", ({ vues }, id) => {
    if (!vues.has(id)) return;
    if (glisse?.id !== id) commencerGlissement(id);
    montrerDestination();
  });
  relier("barre-lacher", (_, id) => lacher(id));
  relier("barre-annuler", finirGlissement);
  relier("barre-deposer", (etat, id, place) => etats.get(id)?.personne === etat.personne && placerOnglet(id, etat, place));
  nativeTheme.on("updated", colorer);
}
