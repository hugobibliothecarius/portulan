import assert from "node:assert/strict";
import test from "node:test";
import { afficher, agrandir, ajouter, creerDisposition, deposer, lireAffiche, lireLargeurMinimale, mesures, partager, placer, retirer, trouverMoitie, trouverVoisin, trouverZone } from "../src/main/disposition-onglets.js";

const lire = ({ moities }) => moities.map(({ onglets, affiche }) => onglets.map((id) => (id === affiche ? `*${id}` : id)).join(" "));
const ouvrir = (...ids) => ids.reduce((disposition, id) => ajouter(disposition, id), creerDisposition());

test("un nouvel onglet suit celui qui est affiché, et il est affiché", () => {
  const disposition = ajouter(afficher(ouvrir("a", "b"), "a"), "c");
  assert.deepEqual(lire(disposition), ["a *c b"]);
});

test("un onglet ouvert au fond ne change pas l'onglet affiché", () => {
  assert.deepEqual(lire(ajouter(ouvrir("a"), "b", { auFond: true })), ["*a b"]);
});

test("« Ouvrir vers la droite » crée la moitié de droite, puis y ajoute les onglets suivants", () => {
  const deux = ajouter(ouvrir("a"), "b", { aDroite: true });
  assert.deepEqual(lire(deux), ["*a", "*b"]);
  assert.equal(deux.active, 1);
  const depuisGauche = ajouter(afficher(deux, "a"), "c", { aDroite: true });
  assert.deepEqual(lire(depuisGauche), ["*a", "b *c"]);
  assert.deepEqual(lire(ajouter(deux, "c", { aDroite: true })), ["*a", "b *c"]); // la moitié de droite demeure la dernière
});

test("à la fermeture, le voisin de droite prend la place, sinon celui de gauche", () => {
  assert.deepEqual(lire(retirer(afficher(ouvrir("a", "b", "c"), "b"), "b")), ["a *c"]);
  assert.deepEqual(lire(retirer(ouvrir("a", "b"), "b")), ["*a"]);
  assert.deepEqual(lire(retirer(ouvrir("a", "b"), "a")), ["*b"]);
});

test("une moitié vide disparaît, à droite comme à gauche", () => {
  const deux = ajouter(ouvrir("a"), "b", { aDroite: true });
  assert.deepEqual(lire(retirer(deux, "b")), ["*a"]);
  const reste = retirer(deux, "a");
  assert.deepEqual(lire(reste), ["*b"]);
  assert.equal(lireAffiche(reste), "b");
});

test("le dernier onglet laisse une fenêtre vide, et un onglet inconnu ne change rien", () => {
  const un = ouvrir("a");
  assert.deepEqual(lire(retirer(un, "a")), [""]);
  assert.equal(retirer(un, "z"), un);
  assert.equal(afficher(un, "z"), un);
  assert.equal(trouverMoitie(un, "z"), -1);
});

test("l'onglet voisin fait le tour de sa moitié", () => {
  const disposition = ouvrir("a", "b", "c");
  assert.equal(trouverVoisin(disposition, 1), "a");
  assert.equal(trouverVoisin(disposition, -1), "b");
  assert.equal(trouverVoisin(afficher(disposition, "a"), -1), "c");
});

test("les moitiés occupent toute la largeur sous la barre", () => {
  const deux = ajouter(ouvrir("a"), "b", { aDroite: true });
  assert.deepEqual(placer(ouvrir("a"), { width: 900, height: 600 }), [{ x: 0, y: mesures.hauteur, width: 900, height: 600 - mesures.hauteur }]);
  const [gauche, droite] = placer(deux, { width: 900, height: 600 });
  assert.equal(droite.x, gauche.width + mesures.filet);
  assert.equal(droite.x + droite.width, 900);
  assert.equal(lireLargeurMinimale(deux), 2 * mesures.largeurMinimale + mesures.filet);
});

test("la largeur choisie suit la fenêtre, et chaque moitié conserve sa largeur minimale", () => {
  const deux = ajouter(ouvrir("a"), "b", { aDroite: true });
  const lireGauche = (disposition, width) => placer(disposition, { width, height: 600 })[0].width;
  const large = partager(deux, 750, { width: 1500 + mesures.filet, height: 600 });
  assert.equal(lireGauche(partager(deux, 500, { width: 1500 + mesures.filet, height: 600 }), 1500 + mesures.filet), 500);
  assert.equal(lireGauche(large, 1000 + mesures.filet), 500);
  assert.equal(lireGauche(partager(deux, 0, { width: 1500 + mesures.filet, height: 600 }), 1500 + mesures.filet), mesures.largeurMinimale);
  assert.equal(lireGauche(partager(deux, 9999, { width: 1500 + mesures.filet, height: 600 }), 1500 + mesures.filet), 1500 - mesures.largeurMinimale);
  assert.equal(partager(ouvrir("a"), 500, { width: 1500 + mesures.filet, height: 600 }).partage, undefined);
  const etroite = partager(deux, 500, { width: 1500 + mesures.filet, height: 600 });
  assert.equal(afficher(etroite, "a").partage, etroite.partage);
  assert.equal(ajouter(etroite, "c").partage, etroite.partage);
  assert.equal(retirer(etroite, "b").partage, undefined); // les prochaines moitiés sont égales
});

test("un onglet déposé change de rang dans sa moitié", () => {
  const trois = ouvrir("a", "b", "c");
  assert.deepEqual(lire(deposer(trois, "a", { place: 2 })), ["b *a c"]);
  assert.deepEqual(lire(deposer(trois, "a", { place: 3 })), ["b c *a"]);
  assert.deepEqual(lire(deposer(trois, "c", { place: 0 })), ["*c a b"]);
  assert.deepEqual(lire(deposer(trois, "b", { place: 1 })), ["a *b c"]);
  assert.deepEqual(lire(deposer(trois, "b", { place: 2 })), ["a *b c"]);
});

test("un onglet déposé dans l'autre moitié y est affiché, et une moitié vide disparaît", () => {
  const deux = ajouter(ouvrir("a", "b"), "c", { aDroite: true });
  const adroite = deposer(deux, "b", { moitie: 1, place: 0 });
  assert.deepEqual(lire(adroite), ["*a", "*b c"]);
  assert.equal(adroite.active, 1);
  const seule = deposer(adroite, "a", { moitie: 1 });
  assert.deepEqual(lire(seule), ["b c *a"]);
  assert.equal(seule.active, 0);
  assert.deepEqual(lire(deposer(deux, "c", { moitie: 0, place: 1 })), ["a *c b"]);
});

test("un onglet déposé à droite crée la moitié, sauf s'il est seul", () => {
  assert.deepEqual(lire(deposer(ouvrir("a", "b"), "b", { moitie: 1 })), ["*a", "*b"]);
  const seul = ouvrir("a");
  assert.equal(deposer(seul, "a", { moitie: 1 }), seul);
});

test("un onglet d'une autre fenêtre se dépose au rang choisi, aussi dans une fenêtre vide", () => {
  assert.deepEqual(lire(deposer(ouvrir("a", "b"), "x", { moitie: 0, place: 1 })), ["a *x b"]);
  assert.deepEqual(lire(deposer(ouvrir("a"), "x", { moitie: 1 })), ["*a", "*x"]);
  assert.deepEqual(lire(deposer(creerDisposition(), "x")), ["*x"]);
});

test("la place du curseur décide de ce que devient l'onglet", () => {
  const cadre = { width: 1200 };
  assert.equal(trouverZone({ x: 600, y: 20 }, cadre), "barre");
  assert.equal(trouverZone({ x: 600, y: 50 }, cadre), "barre");
  assert.equal(trouverZone({ x: 600, y: 300 }, cadre), "fenetre");
  assert.equal(trouverZone({ x: 1199 - agrandir(240), y: 300 }, cadre), "fenetre");
  assert.equal(trouverZone({ x: 1200 - agrandir(240), y: 300 }, cadre), "droite");
  assert.equal(trouverZone({ x: 420, y: 300 }, { width: 500 }), "droite");
});
