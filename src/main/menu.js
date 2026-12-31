// Menus de l'application et du clic droit, en français. Electron écrit ses propres menus en anglais.
import { dans, t } from "../shared/langue.js";
import { app, BrowserWindow, Menu, systemPreferences } from "electron";
import { INSERER, MENUS_TEXTE, METTRE_EN_FORME, PARAGRAPHE } from "../shared/commandes-texte.js";
import { mesures } from "./disposition-onglets.js";
import { changerOnglet, fermer, fermerOnglet, lirePage, lireTitre, listerPartages, listerPlaces, situer } from "./fenetres-onglets.js";
import { lireIcone, trouverSigne } from "./icones.js";
import { PLACES } from "../shared/libelles.js";
import { lireFrappe, listerRaccourcis, normaliser, RECHERCHER_PARTOUT as TITRE_RECHERCHE, refuserRaccourci } from "../shared/raccourcis.js";
import { ARCHIVER, DESARCHIVER, EXPORTER } from "../shared/verbes.js";

const SEPARATEUR = { type: "separator" };

// L'historique du navigateur ne contient pas toutes les modifications de l'éditeur : la page exécute la commande.
const envoyer = (action) => (_, fenetre) => lirePage(fenetre)?.send("menu", action);

const mac = process.platform === "darwin";

// Plein écran. Sur macOS, AppKit ajoute une copie (🌐F) de toute ligne dont le raccourci est ⌃⌘F, et Electron 45 affiche cette copie, qui devait rester masquée :
// https://github.com/electron/electron/pull/53137. Le raccourci est donc sur une deuxième ligne, masquée comme sa copie : il fonctionne, mais le menu ne l'affiche pas.
// Aucune des deux n'a le rôle « togglefullscreen », car Electron retire du menu une ligne masquée qui a ce rôle.
// À retirer quand Electron sera corrigé : la ligne avec le rôle suffira alors sur tous les systèmes.
const basculerPleinEcran = (_, fenetre) => fenetre?.setFullScreen(!fenetre.isFullScreen());
const PLEIN_ECRAN = mac ? [
  { label: t("Plein écran"), click: basculerPleinEcran },
  { label: t("Plein écran"), accelerator: "Ctrl+Cmd+F", visible: false, systeme: true, click: basculerPleinEcran },
] : [{ label: t("Plein écran"), role: "togglefullscreen" }];
// Sans une ligne qui a ce rôle, macOS ajouterait la sienne. Ce réglage l'en empêche. Il vaut seulement pendant que Portulan est ouvert : rien n'est écrit dans les préférences de macOS.
if (mac) systemPreferences.registerDefaults({ NSFullScreenMenuItemEverywhere: false });

// Commandes d'un texte, dans le menu Édition et au clic droit.
const ANNULATION = [
  { label: dans("menu", "Annuler"), accelerator: "CmdOrCtrl+Z", click: envoyer("undo") },
  { label: dans("menu", "Rétablir"), accelerator: mac ? "Shift+Cmd+Z" : "Ctrl+Y", click: envoyer("redo") },
];
const COUPER = { label: t("Couper"), role: "cut", signe: "couper" };
const COPIER = { label: t("Copier"), role: "copy", signe: "copier" };
const COLLER = { label: t("Coller"), role: "paste", signe: "coller" };
const SELECTIONNER = { label: t("Tout sélectionner"), role: "selectAll" };

// Les commandes d'une note sont désactivées dans une fenêtre sans note, et selon le droit de la personne (voir montrerMenu).
const creerLien = (actif) => ({ id: "lien", cle: "lien", label: t("Insérer un lien"), signe: "lien", accelerator: "CmdOrCtrl+K", enabled: actif, click: envoyer("lien") });
// Au clic droit sur un lien, à la place d'« Insérer un lien ». La page change la destination du lien où se trouve le curseur.
const creerLienVise = ({ estRetirable }) => [{ ...creerLien(true), label: t("Modifier le lien") }, ...(estRetirable ? [{ label: t("Retirer le lien"), signe: "retrait", click: envoyer("retirer-lien") }] : [])];
const COMMENTER = { label: t("Commenter"), signe: "commentaire", click: envoyer("commenter-ici") }; // au clic droit : le passage sélectionné, ou la ligne
// Sous-menu du texte d'une note (voir commandes-texte.js), au clic droit et dans le menu Édition. forme : celle du paragraphe, qui a une coche.
const creerSousMenu = ({ titre, signe, choix, commandes }, actif, forme) => ({
  label: titre, signe, id: titre, enabled: actif,
  submenu: commandes.map((commande) => (commande === null ? SEPARATEUR : {
    id: commande.cle, cle: `texte-${commande.cle}`, nom: commande.nom, label: commande.titre, signe: commande.signe, accelerator: commande.raccourci, enabled: actif,
    ...(choix && forme && { type: "checkbox", checked: commande.cle === forme }),
    click: envoyer(`texte-${commande.cle}`),
  })),
});
const COMMANDES_TEXTE = MENUS_TEXTE.flatMap(({ titre, commandes }) => [titre, ...commandes.filter(Boolean).map(({ cle }) => cle)]); // identifiants dans le menu Édition
const NOUVELLE = { cle: "note", label: t("Ajouter une note"), accelerator: "CmdOrCtrl+N", click: envoyer("nouvelle") };

const REGLAGES = { cle: "reglages", label: t("Réglages"), accelerator: "CmdOrCtrl+,", click: envoyer("reglages") }; // dans le menu de l'application sur macOS, et dans « Fichier » ailleurs
const A_PROPOS = { label: t("À propos de Portulan"), click: envoyer("a-propos") }; // au même endroit que « Réglages »
const NOUVEAU_PROJET = { cle: "projet", label: t("Ajouter un projet"), accelerator: "Shift+CmdOrCtrl+N", click: envoyer("projet") };
const NOUVEAU_MANDAT = { cle: "mandat", label: t("Ajouter un mandat"), click: envoyer("mandat") };
const NOUVELLE_PERSONNE = { cle: "personne", label: t("Ajouter une personne"), click: envoyer("personne") };
const NOUVELLE_ORGANISATION = { cle: "organisation", label: t("Ajouter une organisation"), click: envoyer("organisation") };
const NOUVELLE_IDEE = { cle: "idee", label: t("Ajouter une idée"), click: envoyer("idee") };
const NOUVELLE_RESSOURCE = { cle: "ressource", label: t("Ajouter une ressource"), click: envoyer("ressource") };

// Menu « Note » : les commandes de la note affichée, comme dans son menu du clic droit.
const COMMANDES_NOTE = [
  ...Object.entries(PLACES).map(([place, label]) => ({ id: place, cle: place, label, enabled: false, click: envoyer(place) })),
  SEPARATEUR,
  { id: "fusionner", cle: "fusionner", nom: t("Fusionner la note"), label: t("Fusionner"), enabled: false, click: envoyer("fusionner") },
  { id: "exporter", cle: "exporter", nom: t("Exporter la note"), label: EXPORTER, enabled: false, click: envoyer("exporter") },
  SEPARATEUR,
  { id: "archiver", cle: "archiver", nom: t("Archiver la note"), label: ARCHIVER, enabled: false, click: envoyer("archiver") },
  { id: "desarchiver", cle: "desarchiver", nom: t("Désarchiver la note"), label: DESARCHIVER, visible: false, click: envoyer("desarchiver") }, // remplace « Archiver » pour une note archivée
];
const RECHERCHER = { id: "rechercher", cle: "rechercher", label: t("Rechercher dans la note"), accelerator: "CmdOrCtrl+F", enabled: false, click: envoyer("rechercher") };

const RECHERCHER_PARTOUT = { cle: "rechercher-partout", label: TITRE_RECHERCHE, accelerator: "Shift+CmdOrCtrl+F", click: envoyer("recherche") };

// Mode source d'une fenêtre. actif est indéfini dans une fenêtre sans note : la commande y est désactivée.
const creerSource = (actif, basculer) => ({
  id: "source",
  cle: "source",
  label: t("Mode source"),
  type: "checkbox",
  accelerator: mac ? "Alt+Cmd+U" : "Ctrl+U", // « Code source de la page » dans Chrome
  enabled: actif !== undefined,
  checked: actif === true,
  click: (_, fenetre) => basculer(lirePage(fenetre)),
});
// Barre de mise en forme des notes. La page conserve le choix (voir barre-affichee.js) et annonce « barre-affichee » avec ses commandes.
const BARRE = {
  id: "barre-mise-en-forme",
  cle: "barre-mise-en-forme",
  label: t("Barre de mise en forme"),
  type: "checkbox",
  accelerator: mac ? "Alt+Cmd+T" : "Ctrl+F1", // barre d'outils dans les applications d'Apple, ruban dans Word
  enabled: false,
  click: envoyer("barre-mise-en-forme"),
};

// Colonne de droite des notes. Le choix est conservé de la même façon (voir colonne-affichee.js).
const COLONNE = {
  id: "colonne",
  cle: "colonne",
  label: t("Colonne de droite"),
  type: "checkbox",
  accelerator: mac ? "Alt+Cmd+B" : "Ctrl+Shift+B", // ⌥⌘B : barre latérale de droite dans Visual Studio Code
  enabled: false,
  click: envoyer("colonne"),
};

// Le menu de l'application est commun à toutes les fenêtres : il montre l'état de celle qui est active.
// source : voir creerSource. commandes : celles que la page offre maintenant, par exemple « fusionner ».
export function montrerMenu({ source, commandes = [] }) {
  const trouver = (id) => Menu.getApplicationMenu().getMenuItemById(id);
  if (!trouver("source")) return; // menu de la première ouverture, pendant que d'autres fenêtres demeurent ouvertes
  trouver("source").enabled = source !== undefined;
  trouver("source").checked = source === true;
  trouver(BARRE.id).enabled = commandes.includes("mise-en-forme");
  trouver(BARRE.id).checked = commandes.includes("barre-affichee");
  trouver(COLONNE.id).enabled = commandes.includes("colonne");
  trouver(COLONNE.id).checked = commandes.includes("colonne-affichee");
  for (const id of ["lien", "commenter", "rechercher", ...Object.keys(PLACES), "fusionner", "exporter", "archiver", "desarchiver"]) trouver(id).enabled = commandes.includes(id);
  trouver("desarchiver").visible = commandes.includes("desarchiver");
  trouver("archiver").visible = !commandes.includes("desarchiver");
  for (const id of COMMANDES_TEXTE) trouver(id).enabled = commandes.includes("mise-en-forme");
}

// Raccourcis changés dans « Réglages » (voir raccourcis-choisis.js). Une commande modifiable a une clé, « cle ».
let choisis = { lire: (_, depart) => depart };
const appliquer = (elements) => elements.map((element) => ({
  ...element,
  ...(element.cle && { depart: element.accelerator, accelerator: choisis.lire(element.cle, element.accelerator) }),
  ...(Array.isArray(element.submenu) && { submenu: appliquer(element.submenu) }),
}));

const listerElements = (elements = Menu.getApplicationMenu().items) => elements.flatMap((element) => [element, ...listerElements(element.submenu?.items ?? [])]);
export const lireRaccourcis = () => listerRaccourcis(Menu.getApplicationMenu().items, mac);

// Change le raccourci d'une commande : null le retire, et undefined rétablit celui de départ. Retourne la raison d'un refus. Le menu est ensuite à installer de nouveau, car Electron ne change pas un raccourci en place.
export function choisirRaccourci({ cle, raccourci }) {
  const element = listerElements().find((autre) => autre.cle === cle);
  if (!element) return t("Cette commande n'existe pas.");
  const estDepart = raccourci === undefined;
  const voulu = estDepart ? element.depart : raccourci;
  const refus = voulu === null || (estDepart && !voulu) ? undefined : refuserRaccourci({ cle, raccourci: voulu, estDepart }, lireRaccourcis(), mac);
  if (!refus) choisis.choisir(cle, voulu === element.depart ? undefined : raccourci);
  return refus;
}

// Une page reçoit une touche avant le menu, et l'éditeur en emploie plusieurs : un raccourci changé est donc traité avant la page.
// Un raccourci de départ remplacé est arrêté aussi : sinon, l'éditeur ouvrirait encore sa recherche avec Cmd+F, par exemple.
export function traiterTouche(evenement, { type, key, code, control, alt, shift, meta, isAutoRepeat, isComposing }, fenetre) {
  if (type !== "keyDown" || isComposing) return;
  const frappe = lireFrappe({ key, code, ctrl: control, option: alt, majuscule: shift, commande: meta });
  if (!frappe) return;
  const touches = normaliser(frappe, mac);
  const estPareil = (raccourci) => Boolean(raccourci) && normaliser(raccourci, mac) === touches;
  const elements = listerElements();
  const element = elements.find(({ accelerator }) => estPareil(accelerator));
  if (element ? !element.cle || element.accelerator === element.depart : !elements.some(({ cle, depart }) => cle && estPareil(depart))) return;
  evenement.preventDefault();
  if (element?.enabled && !isAutoRepeat) element.click({}, fenetre, fenetre.webContents);
}

const MENU_MAC = [
  { label: t("Masquer Portulan"), role: "hide" },
  { label: t("Masquer les autres"), role: "hideOthers" },
  { label: t("Tout afficher"), role: "unhide" },
  SEPARATEUR,
  { label: t("Quitter Portulan"), role: "quit" },
];

// Sur macOS, le rôle « help » ajoute au menu le champ de recherche du système.
const creerAide = (ouvrirErreurs) => ({ label: t("Aide"), role: "help", submenu: [{ label: t("Ouvrir le dossier des journaux d'erreurs"), click: () => ouvrirErreurs() }] });

// parcourir(page, sens) : affiche la page précédente ou suivante de la fenêtre. raccourcis : ceux que la personne a changés.
// ouvrirVide(fenetre) : ajoute un onglet sans note. ouvrirErreurs() : ouvre le dossier des journaux d'erreurs.
export function installerMenu({ basculerSource, parcourir, ouvrirVide, ouvrirErreurs }, raccourcis) {
  choisis = raccourcis;
  const creerParcours = (label, sens, fleche) => ({
    cle: sens, label, accelerator: `${mac ? "Ctrl+Cmd" : "Alt"}+${fleche}`, click: (_, fenetre) => parcourir(lirePage(fenetre), sens),
  });
  const creerVoisin = (label, pas, accelerator) => ({ label, accelerator, click: (_, fenetre) => changerOnglet(fenetre, pas) });
  const menus = [
    {
      label: t("Fichier"),
      submenu: [{ cle: "nouvel-onglet", label: t("Nouvel onglet"), accelerator: "CmdOrCtrl+T", click: (_, fenetre) => ouvrirVide(fenetre) }, SEPARATEUR, NOUVELLE, NOUVEAU_PROJET, NOUVEAU_MANDAT, NOUVELLE_RESSOURCE, NOUVELLE_IDEE, NOUVELLE_PERSONNE, NOUVELLE_ORGANISATION, SEPARATEUR, ...(mac ? [] : [REGLAGES, A_PROPOS, SEPARATEUR]), { label: t("Fermer l'onglet"), accelerator: "CmdOrCtrl+W", click: (_, fenetre) => fenetre && fermerOnglet(lirePage(fenetre)) }, { label: t("Fermer la fenêtre"), accelerator: "Shift+CmdOrCtrl+W", role: "close" }, ...(mac ? [] : [{ label: dans("menu", "Quitter"), role: "quit" }])],
    },
    {
      label: t("Édition"),
      submenu: [...ANNULATION, SEPARATEUR, COUPER, COPIER, COLLER, SELECTIONNER, SEPARATEUR, RECHERCHER, RECHERCHER_PARTOUT, SEPARATEUR, creerLien(false), ...MENUS_TEXTE.map((menu) => creerSousMenu(menu, false)), SEPARATEUR,
        { id: "commenter", cle: "commenter", label: t("Commenter"), accelerator: "Alt+CmdOrCtrl+M", enabled: false, click: envoyer("commenter") }],
    },
    { label: t("Note"), submenu: COMMANDES_NOTE },
    {
      label: t("Affichage"),
      submenu: [
        creerSource(undefined, basculerSource),
        BARRE,
        COLONNE,
        SEPARATEUR,
        { label: t("Taille réelle"), accelerator: "CmdOrCtrl+0", systeme: true, click: (_, fenetre) => lirePage(fenetre)?.setZoomFactor(mesures.agrandissement) },
        { label: t("Agrandir"), role: "zoomIn" },
        { label: t("Réduire"), role: "zoomOut" },
        SEPARATEUR,
        ...PLEIN_ECRAN,
        { label: t("Outils de développement"), role: "toggleDevTools" },
      ],
    },
    {
      label: t("Aller"),
      submenu: [creerParcours(t("Précédent"), "precedent", "Left"), creerParcours(t("Suivant"), "suivant", "Right"), SEPARATEUR, creerVoisin(t("Onglet suivant"), 1, "Ctrl+Tab"), creerVoisin(t("Onglet précédent"), -1, "Ctrl+Shift+Tab")],
    },
    { label: t("Fenêtre"), role: "windowMenu", submenu: [{ label: mac ? t("Placer dans le Dock") : t("Réduire la fenêtre"), role: "minimize" }] },
    creerAide(ouvrirErreurs),
  ];
  if (mac) menus.unshift({ label: app.name, submenu: [A_PROPOS, SEPARATEUR, REGLAGES, SEPARATEUR, ...MENU_MAC] });
  Menu.setApplicationMenu(Menu.buildFromTemplate(appliquer(menus)));
}
// Sans groupe, seulement ce qui sert à remplir une fenêtre et à quitter : sur macOS, « Coller » exige ce menu.
export function installerMenuPremiere(ouvrirErreurs) {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: app.name, submenu: MENU_MAC }] : [{ label: t("Fichier"), submenu: [{ label: dans("menu", "Quitter"), role: "quit" }] }]),
    { label: t("Édition"), submenu: [COUPER, COPIER, COLLER, SELECTIONNER] },
    creerAide(ouvrirErreurs),
  ]));
}

// Ajouts à partir du texte sélectionné dans une note. La page lit la sélection, et la note reste affichée.
const AJOUTS = {
  label: t("Ajouter"), signe: "ajout", submenu: [
    { label: t("Idée"), signe: "idee", click: envoyer("idee-texte") },
    { label: t("Personne"), signe: "personne", click: envoyer("personne-texte") },
    { label: t("Organisation"), signe: "organisation", click: envoyer("organisation-texte") },
  ],
};

// Groupes de commandes, séparés par un filet. Un groupe vide n'a pas de filet.
const separer = (groupes) => groupes.filter((groupe) => groupe.length > 0).flatMap((groupe, rang) => (rang === 0 ? groupe : [SEPARATEUR, ...groupe]));

// Commandes d'un texte, selon l'endroit : seules celles qui ont un effet sont affichées. Annuler, Rétablir, Tout sélectionner et le mode source sont dans les menus Édition et Affichage.
// selection : du texte est sélectionné. estNote : le texte est celui d'une note, et non d'un champ. forme : celle du paragraphe. lien : { estRetirable }, si le curseur est dans un lien. estVisuel : la note est affichée dans Milkdown, qui exécute les commandes de commandes-texte.js.
function creerMenuTexte({ modifiable, selection, estNote, peutCommenter, forme, lien, estVisuel }) {
  const copie = !modifiable ? [{ ...COPIER, enabled: selection }] : selection ? [COUPER, COPIER, COLLER] : [COLLER];
  if (!estNote) return copie;
  const estTableau = forme === "tableau"; // une cellule reste sur une seule ligne
  const ecriture = !estVisuel || forme === "bloc-code" ? [] : [...(selection ? [creerSousMenu(METTRE_EN_FORME, true)] : []), ...(estTableau ? [] : [creerSousMenu(PARAGRAPHE, true, forme)])];
  if (forme !== "bloc-code") ecriture.push(...(estVisuel && lien ? creerLienVise(lien) : [creerLien(true)]));
  if (estVisuel && !selection && !estTableau) ecriture.push(creerSousMenu(INSERER, true));
  return separer([peutCommenter ? [COMMENTER] : [], modifiable ? ecriture : [], selection ? [AJOUTS] : [], copie]);
}

const creerTitre = (titre) => (titre ? [{ label: titre, enabled: false }] : []);

// Clic droit dans un texte modifiable ou sur un passage sélectionné. Sur un mot mal écrit, le menu commence par les corrections.
// forme : celle du paragraphe. lien : voir creerMenuTexte. endroit : menu du lien ou de l'élément cliqué. La page les annonce juste avant (voir visuel.js et contexte.js).
export function afficherMenuTexte(page, { isEditable: estModifiable, selectionText, dictionarySuggestions, formControlType, x, y }, { commandes = [], forme, lien, endroit }) {
  const isEditable = estModifiable || endroit !== undefined; // Electron dit le contraire pour un lien « [[note]] » ou une image, que Milkdown dessine
  const selection = selectionText.trim() !== "";
  if (!isEditable && !selection) return;
  const corrections = dictionarySuggestions.map((mot) => ({ label: mot, click: () => page.replaceMisspelling(mot) }));
  const estNote = isEditable && formControlType === "none"; // et non un champ de la page
  const commun = creerMenuTexte({ modifiable: isEditable, selection, estNote, peutCommenter: commandes.includes("commenter"), forme, lien, estVisuel: commandes.includes("mise-en-forme") });
  const lieu = estNote && endroit ? endroit : { commandes: [] };
  afficher(page, [...corrections, ...creerTitre(lieu.titre)], separer([creerElements(lieu.commandes), commun]), { x, y });
}

// Clic droit sur un élément de la page, ou dans un texte en lecture seule, annoncé par la page.
// commandes : { titre, inactif, coche, sansSigne }, où null place un séparateur, et { titre, commandes } un sous-menu. chemin : rang de la commande dans chaque menu. x et y ne tiennent pas compte de l'agrandissement.
const creerElements = (commandes, chemin = []) => commandes.map((commande, rang) => {
  if (commande === null) return SEPARATEUR;
  const { titre, inactif, coche, sansSigne, commandes: suite } = commande;
  const place = [...chemin, rang];
  return suite ? { label: titre, signe: trouverSigne(titre), submenu: creerElements(suite, place) } : { label: titre, signe: sansSigne ? undefined : trouverSigne(titre), enabled: !inactif, ...(coche !== undefined && { type: "checkbox", checked: coche }), click: envoyer(place) };
});
export function afficherMenuPage(page, { titre, commandes, texte, x, y }, { commandes: offertes = [] }, surFermeture) {
  const duTexte = texte ? creerMenuTexte({ ...texte, estNote: true, peutCommenter: offertes.includes("commenter") }) : [];
  if (texte) duTexte.push({ label: SELECTIONNER.label, signe: "selection", click: envoyer("selectionner") });
  const zoom = page.getZoomFactor();
  afficher(page, creerTitre(titre), separer([creerElements(commandes), duTexte]), { x: Math.round(x * zoom), y: Math.round(y * zoom) }, surFermeture);
}

// Clic droit sur un onglet : les déplacements que permet la souris, sans glisser. page : celle de la barre.
export function afficherMenuOnglet(page, id, position) {
  const places = listerPlaces(id).map((place) => (place === null ? SEPARATEUR : { label: place.titre, enabled: !place.inactif, click: place.executer }));
  afficher(page, creerTitre(lireTitre(id)), [
    { label: t("Déplacer"), signe: "deplacer", submenu: places },
    SEPARATEUR,
    { label: t("Fermer l'onglet"), signe: "retrait", click: () => fermer(id) },
  ], position);
}

// Menu du clic droit sur le filet entre les deux moitiés.
export function afficherMenuFilet(page, position) {
  afficher(page, [], listerPartages(BrowserWindow.fromWebContents(page)).map(({ titre, inactif, executer }) => ({ label: titre, enabled: !inactif, click: executer })), position);
}

// Toutes les lignes d'un menu ont une icône, ou aucune (Primer, « ActionMenu »).
function illustrer(elements) {
  const lignes = elements.filter(({ type }) => type !== "separator");
  const illustre = lignes.every(({ signe }) => signe);
  return elements.map(({ signe, ...element }) => ({ ...element, ...(illustre && signe && { icon: lireIcone(signe) }), ...(element.submenu && { submenu: illustrer(element.submenu) }) }));
}

// tete : lignes placées au-dessus des commandes, sans icône : le titre de l'élément, ou les corrections d'un mot.
const afficher = (page, tete, elements, position, callback = () => {}) =>
  Menu.buildFromTemplate(appliquer(separer([tete, illustrer(elements)]))).popup({ window: BrowserWindow.fromWebContents(page), ...situer(page, position), callback });
