// Choix d'une place où ouvrir une page, et menu d'un lien selon la rangée qui le contient.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PLACES } from "../src/shared/libelles.js";
import { associerMenu, creerOuvertures, distinguerPage, lirePlace, trouverMenu } from "../src/renderer/ouverture.js";

const TROIS = Object.values(PLACES);
const lireTitres = (menu) => menu.commandes.map((commande) => commande?.titre ?? null);
// Éléments réduits à ce que trouverMenu en lit.
const creerRangee = () => ({ parentElement: null, closest: () => null, contains: () => true });
function creerLien(adresse, parentElement = null) {
  const lien = { parentElement, textContent: " Mandats ", getAttribute: () => adresse, contains: (element) => element === lien, closest: () => lien, querySelector: () => null };
  return lien;
}
const RETIRER = { titre: "Retirer", executer() {} };

test("la place dépend de la touche ou du bouton de la souris", () => {
  assert.equal(lirePlace({ button: 0 }), undefined);
  assert.equal(lirePlace({ button: 0, metaKey: true }), "onglet");
  assert.equal(lirePlace({ button: 0, ctrlKey: true, shiftKey: true }), "onglet");
  assert.equal(lirePlace({ button: 1 }), "onglet");
  assert.equal(lirePlace({ key: "Enter", shiftKey: true }), "fenetre");
});

test("un lien vers une page a les trois choix, et un autre lien n'a aucun menu", () => {
  const menu = trouverMenu(creerLien("mandats.html?filtre=%23a"));
  assert.equal(menu.titre, "Mandats");
  assert.deepEqual(lireTitres(menu), TROIS);
  for (const adresse of ["#", "https://exemple.org/page.html", "mailto:a@exemple.org"]) assert.equal(trouverMenu(creerLien(adresse)), null);
});

test("dans la rangée d'une note, le lien a le menu de la note, sauf s'il mène ailleurs", () => {
  const rangee = creerRangee();
  associerMenu(rangee, () => ({ titre: "Note", commandes: [...creerOuvertures(() => {}), null, RETIRER] }));
  const [nom, motCle] = [creerLien("projet.html?id=a", rangee), creerLien("accueil.html?filtre=%23b", rangee)];
  distinguerPage(motCle);
  assert.equal(trouverMenu(nom).titre, "Note");
  assert.deepEqual(lireTitres(trouverMenu(motCle)), TROIS);
});

test("dans une rangée sans les trois choix, le lien les ajoute aux commandes de la rangée", () => {
  const rangee = creerRangee();
  associerMenu(rangee, () => ({ titre: "Benoît Roy", commandes: [RETIRER] }));
  assert.deepEqual(lireTitres(trouverMenu(creerLien("profil.html?id=b", rangee))), [...TROIS, null, "Retirer"]);
  assert.deepEqual(lireTitres(trouverMenu(rangee)), ["Retirer"]);
});
