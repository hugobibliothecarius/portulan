// Vérifie le moment où une note est écrite sur l'appareil.
import { test } from "node:test";
import assert from "node:assert/strict";
import { differerEcriture } from "../src/renderer/ecriture-differee.js";

// Une frappe tous les dixièmes de seconde. Retourne le nombre de frappes qui ne sont pas encore écrites après chacune.
function taper(t, ecriture, frappes, attente) {
  return Array.from({ length: frappes }, () => {
    attente.nombre += 1;
    ecriture.planifier();
    t.mock.timers.tick(100);
    return attente.nombre;
  });
}
function preparer(t) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const attente = { nombre: 0, ecritures: 0 };
  const ecriture = differerEcriture(() => {
    attente.nombre = 0;
    attente.ecritures += 1;
  });
  return { attente, ecriture };
}

test("une pause d'une demi-seconde écrit la note une seule fois", (t) => {
  const { attente, ecriture } = preparer(t);
  taper(t, ecriture, 5, attente);
  assert.equal(attente.ecritures, 0);
  t.mock.timers.tick(400);
  assert.equal(attente.ecritures, 1);
  t.mock.timers.tick(10_000);
  assert.equal(attente.ecritures, 1);
});

test("une frappe continue est écrite au plus tard après deux secondes", (t) => {
  const { attente, ecriture } = preparer(t);
  const enAttente = taper(t, ecriture, 100, attente);
  assert.ok(Math.max(...enAttente) <= 20, `${Math.max(...enAttente)} frappes non écrites`);
  assert.equal(attente.ecritures, 5);
});

test("une nouvelle frappe après une pause attend de nouveau la fin de la frappe", (t) => {
  const { attente, ecriture } = preparer(t);
  taper(t, ecriture, 5, attente);
  t.mock.timers.tick(60_000);
  taper(t, ecriture, 5, attente);
  assert.equal(attente.ecritures, 1);
});

test("la fermeture de la page écrit seulement une modification en attente", (t) => {
  const { attente, ecriture } = preparer(t);
  ecriture.terminer();
  assert.equal(attente.ecritures, 0);
  taper(t, ecriture, 1, attente);
  ecriture.terminer();
  ecriture.terminer();
  assert.equal(attente.ecritures, 1);
  taper(t, ecriture, 1, attente);
  ecriture.annuler();
  t.mock.timers.tick(10_000);
  assert.equal(attente.ecritures, 1);
});
