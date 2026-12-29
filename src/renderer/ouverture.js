// Ouverture d'une page de l'application dans l'onglet affiché ou à une autre place, avec les mêmes choix partout : au clic droit, avec Cmd ou Ctrl, avec Majuscule et avec le bouton du milieu.
import { PLACES } from "../shared/libelles.js";

// Les trois choix d'un menu. ouvrir(place) : ouvre la page à cette place.
export const creerOuvertures = (ouvrir) => Object.entries(PLACES).map(([nom, titre]) => ({ nom, titre, executer: () => ouvrir(nom) }));
const offreOuvertures = (menu) => menu?.commandes?.some((commande) => commande?.titre === PLACES.onglet);

// Place demandée par un clic ou par la touche Retour, comme dans un navigateur : Cmd, Ctrl ou bouton du milieu, un onglet; Majuscule, une fenêtre. undefined : l'onglet affiché.
export function lirePlace({ metaKey, ctrlKey, shiftKey, button }) {
  if (metaKey || ctrlKey || button === 1) return "onglet";
  return shiftKey ? "fenetre" : undefined;
}

// Menu de chaque élément qui en a un. creerMenu(element) : retourne { titre, commandes }, ou null. Voir ecouterMenus (contexte.js).
const menus = new WeakMap();
export const associerMenu = (element, creerMenu) => menus.set(element, creerMenu);

// Un lien vers une page de l'application a les trois choix, sans rien à ajouter. Dans une rangée qui a le menu d'une note, il a celui de la rangée,
// sauf s'il mène ailleurs, comme un mot-clé ou le nom d'un membre : distinguerPage l'annonce.
const PAGE = /^[a-z-]+\.html(\?|$)/;
const distincts = new WeakSet();
export const distinguerPage = (lien) => distincts.add(lien);
const nommerLien = (lien) => lien.ariaLabel || lien.textContent.trim() || lien.querySelector("img")?.alt;
const creerMenuPage = (lien) => ({ titre: nommerLien(lien), commandes: creerOuvertures((place) => window.pont.ouvrirPage(place, lien.getAttribute("href"))) });

export function trouverMenu(cible) {
  let porteur = cible;
  while (porteur && !menus.has(porteur)) porteur = porteur.parentElement;
  const menu = porteur ? menus.get(porteur)(porteur) : null;
  const lien = cible.closest("a[href]");
  if (!lien || !PAGE.test(lien.getAttribute("href")) || menu?.ouvrir || (menu && !porteur.contains(lien))) return menu;
  if (offreOuvertures(menu)) return distincts.has(lien) ? creerMenuPage(lien) : menu;
  const page = creerMenuPage(lien);
  return menu ? { titre: menu.titre, commandes: [...page.commandes, null, ...menu.commandes] } : page;
}

// Donne à un élément qui n'est pas un lien, comme un bouton ou une ligne d'un menu, le clic et les trois choix d'un lien. titre : celui du menu.
// lireAdresse() : adresse de la page, ou une promesse. avant() : à faire avant d'ouvrir, sauf si l'onglet s'ouvre à l'arrière-plan. estAffichee(adresse) : la page est déjà dans l'onglet affiché.
// Retourne la fonction qui ouvre la page : ouvrir(place, auFond).
export function rendreOuvrable(element, { titre, lireAdresse, avant = () => {}, estAffichee = () => false }) {
  async function ouvrir(place, auFond = false) {
    if (!auFond) avant();
    const adresse = await lireAdresse();
    if (place) window.pont.ouvrirPage(place, adresse, auFond);
    else if (!estAffichee(adresse)) window.location.href = adresse;
  }
  const suivreClic = (evenement) => {
    const place = lirePlace(evenement);
    ouvrir(place, place === "onglet");
  };
  element.addEventListener("click", suivreClic);
  element.addEventListener("auxclick", (evenement) => evenement.button === 1 && suivreClic(evenement));
  associerMenu(element, () => ({ titre, commandes: creerOuvertures(ouvrir) }));
  return ouvrir;
}
