// Icône de Portulan dans la barre des menus de macOS ou la barre d'état système de Windows et de Linux, et veille de l'appareil (voir arriere-plan.js).
import { join } from "node:path";
import { Menu, nativeImage, powerMonitor, powerSaveBlocker, Tray } from "electron";

const mac = process.platform === "darwin";
// macOS choisit la couleur d'une image dont le nom finit par « Template ». Les autres systèmes affichent l'icône de l'application.
const IMAGE = join(import.meta.dirname, "icones", mac ? "barreTemplate.png" : "application.png");

let icone; // sans cette référence, l'icône disparaît
let affichees; // le menu ouvert se fermerait à chaque remplacement

// lignes : voir decrireMenu, ou une liste vide pour retirer l'icône. actions : { ouvrir(cle), quitter(), redemarrer() }.
export function afficherIcone(lignes, actions) {
  const suivantes = JSON.stringify(lignes);
  if (suivantes === affichees) return;
  affichees = suivantes;
  if (lignes.length === 0) {
    icone?.destroy();
    icone = undefined;
    return;
  }
  if (!icone) {
    icone = new Tray(nativeImage.createFromPath(IMAGE));
    icone.setToolTip("Portulan");
    if (process.platform === "win32") icone.on("click", () => icone.popUpContextMenu()); // Windows ouvre seulement le menu avec un clic droit
  }
  icone.setContextMenu(Menu.buildFromTemplate(lignes.map(({ titre, action, cle }) => (titre ? { label: titre, enabled: Boolean(action), click: () => actions[action](cle) } : { type: "separator" }))));
}

// Sur batterie, la veille demeure celle du système.
let eveil = false;
let blocage;
function reglerBlocage() {
  const estRetenu = eveil && !powerMonitor.isOnBatteryPower();
  if (estRetenu === (blocage !== undefined)) return;
  if (estRetenu) blocage = powerSaveBlocker.start("prevent-app-suspension");
  else {
    powerSaveBlocker.stop(blocage);
    blocage = undefined;
  }
}
export function reglerEveil(actif) {
  eveil = actif;
  reglerBlocage();
}
export function suivreAlimentation() {
  powerMonitor.on("on-ac", reglerBlocage);
  powerMonitor.on("on-battery", reglerBlocage);
}
