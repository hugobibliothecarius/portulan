// Menus de menu.js : annonce le clic droit sur un élément de la page ou dans un texte en lecture seule, et exécute les commandes choisies.
// Pour un clic droit dans un texte modifiable, Electron prévient menu.js, avec les corrections de l'orthographe. La page annonce seulement les commandes de l'endroit.
import { t } from "../shared/langue.js";
import { creer } from "./commun.js";
import { creerSigne } from "./pictogrammes.js";

export { associerMenu, trouverMenu } from "./ouverture.js";

const TEXTES = ".cm-content, .ProseMirror"; // texte d'une note, dans CodeMirror et dans Milkdown

// Annule ou rétablit une modification, dans un champ ou dans une note.
function annuler(action, annulerNote) {
  const champ = document.activeElement.closest("input, textarea");
  if (champ) document.execCommand(action);
  else annulerNote(action);
}

// Partie d'une commande que menu.js affiche.
const decrire = (commande) => commande && { titre: commande.titre, inactif: Boolean(commande.inactif), coche: commande.coche, sansSigne: commande.sansSigne, commandes: commande.commandes?.map(decrire) };

// trouverMenu(element) : retourne { titre, commandes } si l'élément a un menu. Le titre est facultatif.
// { ouvrir } remplace le menu : l'élément ouvre alors sa propre fenêtre.
// commandes : liste de { titre, executer, inactif, coche }, où null place un séparateur. Une commande inactive est en gris. coche, vrai ou faux : choix parmi plusieurs.
// { titre, commandes } ouvre un sous-menu.
// annulerNote(action) : annule ou rétablit une modification d'une note, dans une page qui en a une.
// actions : commandes du menu de l'application, par exemple { nouvelle, modifier }, dans une page qui a une note.
export function ecouterMenus(trouverMenu, annulerNote = () => {}, actions = {}) {
  let presse; // menu de l'élément pressé : le texte peut se déplacer sous la souris avant l'ouverture du menu
  let menu;
  let texte;

  function afficher(element, x, y) {
    menu = trouverMenu(element) || presse;
    if (menu?.ouvrir) {
      menu.ouvrir();
      return true;
    }
    texte = element.closest(".bulle") ? null : element.closest(TEXTES); // une bulle est dans la page, et non dans le texte de la note
    if (texte?.isContentEditable) {
      window.pont.annoncerEndroit(menu ? { titre: menu.titre, commandes: menu.commandes.map(decrire) } : null);
      return false;
    }
    if (!menu && !texte) return false;
    const bouton = element.closest("button[aria-haspopup]"); // « ··· » garde l'apparence d'un bouton enfoncé jusqu'à la fermeture du menu
    if (bouton) bouton.ariaExpanded = "true";
    window.pont.afficherMenu({
      titre: menu?.titre,
      commandes: menu?.commandes.map(decrire) ?? [],
      texte: texte && { selection: !getSelection().isCollapsed },
      x, y,
    }).finally(() => { if (bouton) bouton.ariaExpanded = null; });
    return true;
  }

  document.addEventListener("pointerdown", ({ target }) => {
    presse = trouverMenu(target);
  }, true);
  document.addEventListener("contextmenu", (evenement) => {
    if (afficher(evenement.target, evenement.clientX, evenement.clientY)) evenement.preventDefault();
  });
  // Au clavier : Maj+F10, y compris sur macOS, qui n'ouvre pas lui-même ce menu.
  document.addEventListener("keydown", (evenement) => {
    if (evenement.key !== "ContextMenu" && !(evenement.key === "F10" && evenement.shiftKey)) return;
    const { target } = evenement;
    if (target.closest(`${TEXTES}, input, textarea`) && !target.closest(".bulle")) return;
    presse = null;
    const { left, bottom } = target.getBoundingClientRect();
    if (afficher(target, left, bottom)) evenement.preventDefault();
  });

  window.pont.surMenu((action) => {
    if (Array.isArray(action)) action.reduce(({ commandes }, rang) => commandes[rang], menu).executer();
    if (action === "selectionner") getSelection().selectAllChildren(texte); // en lecture seule
    actions[action]?.();
    if (action === "undo" || action === "redo") annuler(action, annulerNote);
  });
}

// Bouton « ··· » d'un commentaire ou d'une rangée de « Réglages » : il ouvre le même menu que le clic droit. Le titre d'une page et une ligne d'une liste n'en ont pas.
export function creerActions(titre) {
  const bouton = creer("button", "actions");
  bouton.type = "button";
  bouton.ariaHasPopup = "menu";
  bouton.ariaLabel = t`Actions pour « ${titre} »`;
  bouton.dataset.infobulle = t("Actions");
  bouton.append(creerSigne("menu"));
  bouton.addEventListener("click", () => {
    const { left, bottom } = bouton.getBoundingClientRect();
    bouton.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: left, clientY: bottom }));
  });
  return bouton;
}
