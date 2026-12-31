// Vérifie la demande de la liste après une modification de l'état, de l'échéance ou de l'archivage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { suivreEntetes } from "../src/main/suivre-entetes.js";

const composer = (entete, texte = "") => `---\n${entete}\n---\n\n${texte}`;

test("La liste est demandée quand l'état, l'échéance ou l'archivage change, et non pendant l'écriture du texte", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let demandes = 0;
  const { noter, arreter } = suivreEntetes(() => { demandes += 1; });
  const verifier = (texte, attendues) => {
    noter("guide", texte);
    t.mock.timers.tick(1000);
    assert.equal(demandes, attendues, texte);
  };
  verifier(composer("etat: En cours"), 1); // ses repères d'avant ne sont pas connus
  verifier(composer("etat: En cours", "Un texte"), 1);
  verifier(composer("etat: En cours\ntags: [reprise]", "etat: autre"), 1);
  verifier(composer("etat: En cours\necheance: 2027-01-22"), 2);
  verifier(composer("etat: Terminé\necheance: 2027-01-22"), 3);
  verifier(composer("etat: Terminé\necheance: 2027-01-22\narchive: false"), 4);
  verifier(composer("etat: Terminé\narchive: false"), 5); // échéance retirée

  noter("guide", composer("etat: En cours")); // deux modifications de suite : une seule demande
  noter("guide", composer("etat: En attente"));
  t.mock.timers.tick(1000);
  assert.equal(demandes, 6);
  noter("guide", composer("etat: Annulé"));
  arreter();
  t.mock.timers.tick(1000);
  assert.equal(demandes, 6);
});

test("la liste est aussi demandée dans un groupe anglais", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let demandes = 0;
  const { noter } = suivreEntetes(() => { demandes += 1; });
  for (const entete of ["status: In progress", "status: Completed", "status: Completed\ndue: 2027-01-22", "status: Completed\ndue: 2027-01-22\narchived: false"]) {
    noter("guide", composer(entete));
    t.mock.timers.tick(1000);
  }
  assert.equal(demandes, 4);
});
