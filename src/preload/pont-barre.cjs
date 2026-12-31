// Pont entre la barre des onglets et le processus principal : les seules actions offertes à cette barre, et à l'aperçu d'un onglet qui glisse.
const { contextBridge, ipcRenderer, webFrame } = require("electron");

// La barre est agrandie comme les pages (reglerTaille, dans disposition-onglets.js). Le processus principal compte en pixels de l'écran, et la barre, en pixels de ses styles.
const versEcran = (pixels) => Math.round(pixels * webFrame.getZoomFactor());
const versBarre = (pixels) => (pixels === null ? null : pixels / webFrame.getZoomFactor());

contextBridge.exposeInMainWorld("pont", {
  langue: ipcRenderer.sendSync("langue"),
  estMac: process.platform === "darwin",
  lireCouleurs: () => ipcRenderer.sendSync("couleurs"),
  surCouleurs: (action) => ipcRenderer.on("couleurs", (_, apparence) => action(apparence)),
  surOnglets: (action) => ipcRenderer.on("onglets", (_, { hauteur, filet, moities, ...etat }) => action({ ...etat, hauteur: versBarre(hauteur), filet: versBarre(filet), moities: moities.map(({ largeur, ...moitie }) => ({ ...moitie, largeur: versBarre(largeur) })) })),
  afficher: (id) => ipcRenderer.send("barre-afficher", id),
  fermer: (id) => ipcRenderer.send("barre-fermer", id),
  nouveau: (moitie) => ipcRenderer.send("barre-nouveau", moitie),
  glisser: (id) => ipcRenderer.send("barre-glisser", id),
  lacher: (id) => ipcRenderer.send("barre-lacher", id),
  annuler: () => ipcRenderer.send("barre-annuler"),
  surSurvol: (action) => ipcRenderer.on("survol", (_, x) => action(versBarre(x))),
  surDepot: (action) => ipcRenderer.on("deposer", (_, id, x) => ipcRenderer.send("barre-deposer", id, action(versBarre(x)))),
  surApercu: (action) => ipcRenderer.on("apercu", (_, details) => action(details)),
  ouvrirMenuOnglet: (id, x, y) => ipcRenderer.send("barre-menu-onglet", id, versEcran(x), versEcran(y)),
  partager: (gauche) => ipcRenderer.send("barre-partager", versEcran(gauche)),
  ouvrirMenuFilet: (x, y) => ipcRenderer.send("barre-menu-filet", versEcran(x), versEcran(y)),
  ouvrirMenu: (x, y) => ipcRenderer.send("barre-menu", versEcran(x), versEcran(y)),
});
