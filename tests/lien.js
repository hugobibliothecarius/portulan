// Vérifie la lecture des liens d'un texte court et la note que désigne un lien.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ecrireAdresse, lireTitres, partagerLiens, trouverChemin } from "../src/shared/lien.js";

const passages = [
  ["texte sans lien", "Réserver la salle", [{ titre: "Réserver la salle" }]],
  ["texte vide", "", []],
  ["lien Markdown", "[Budget](Budget.md) approuvé", [{ titre: "Budget", adresse: "Budget.md" }, { titre: " approuvé" }]],
  ["adresse avec des parenthèses", "Lire [Plan (1)](Plan%20(1).md)", [{ titre: "Lire " }, { titre: "Plan (1)", adresse: "Plan%20(1).md" }]],
  ["adresse entre chevrons", "[Plan](<Plan de salle.md>)", [{ titre: "Plan", adresse: "Plan de salle.md" }]],
  ["titre avec un crochet", "[Plan \\[1\\]](Plan.md)", [{ titre: "Plan [1]", adresse: "Plan.md" }]],
  ["nom entre crochets", "Avis sur [[budget]]", [{ titre: "Avis sur " }, { titre: "budget", adresse: "[[budget]]" }]],
  ["nom et titre", "[[Budget 2027|le budget]]", [{ titre: "le budget", adresse: "[[Budget 2027]]" }]],
  ["nom et section", "[[Budget#Salle]]", [{ titre: "Budget#Salle", adresse: "[[Budget]]" }]],
  ["deux liens", "[[a]], [b](b.md)", [{ titre: "a", adresse: "[[a]]" }, { titre: ", " }, { titre: "b", adresse: "b.md" }]],
  ["crochets sans nom", "[[#section]] et [[ ]]", [{ titre: "[[#section]] et [[ ]]" }]],
  ["crochets non fermés", "[[budget", [{ titre: "[[budget" }]],
];
for (const [nom, texte, attendu] of passages) test(`partage : ${nom}`, () => assert.deepEqual(partagerLiens(texte), attendu));

test("titres seuls", () => assert.equal(lireTitres("Avis de [[Fiche|Louis]] sur le [Plan](https://exemple.org)"), "Avis de Louis sur le Plan"));

const noms = ["Atelier", "Budget", "rencontres/Bilan", "rencontres/Budget", "rencontres/Suite", "archives/Suite"];
const chemins = [
  ["adresse relative", "Budget.md", "", "atelier/Budget"],
  ["adresse avec une section", "Budget.md#salle", "", "atelier/Budget"],
  ["note d'un autre projet", "../budget/Salles.md", "", "budget/Salles"],
  ["adresse Web", "https://exemple.org", "", null],
  ["nom, sans égard aux majuscules", "[[budget]]", "", "atelier/Budget"],
  ["nom dans le même dossier d'abord", "[[Budget]]", "rencontres/", "atelier/rencontres/Budget"],
  ["nom dans un autre dossier", "[[bilan]]", "", "atelier/rencontres/Bilan"],
  ["chemin dans le projet", "[[archives/Suite]]", "rencontres/", "atelier/archives/Suite"],
  ["nom avec son extension", "[[Budget.md]]", "", "atelier/Budget"],
  ["nom de deux notes", "[[Suite]]", "", undefined],
  ["nom inconnu", "[[Nouvelle]]", "rencontres/", "atelier/rencontres/Nouvelle"],
];
for (const [nom, adresse, dossier, attendu] of chemins) {
  test(`note désignée : ${nom}`, () => assert.equal(trouverChemin(adresse, { projet: "atelier", dossier, noms }), attendu));
}

const adresses = [
  ["même dossier", "atelier/", "atelier/Budget", "Budget.md"],
  ["nom avec une espace et des parenthèses", "atelier/", "atelier/Plan (salle)", "Plan%20%28salle%29.md"],
  ["sous-dossier", "atelier/", "atelier/rencontres/Bilan", "rencontres/Bilan.md"],
  ["dossier parent", "atelier/rencontres/", "atelier/Budget", "../Budget.md"],
  ["autre projet", "atelier/rencontres/", "budget/Budget 2027", "../../budget/Budget%202027.md"],
  ["note du nom de son dossier", "atelier/", "atelier/atelier", "atelier.md"],
];
for (const [nom, depart, chemin, attendu] of adresses) {
  test(`adresse écrite : ${nom}`, () => {
    assert.equal(ecrireAdresse(depart, chemin), attendu);
    const [projet, ...dossiers] = depart.split("/");
    assert.equal(trouverChemin(attendu, { projet, dossier: dossiers.join("/"), noms: [] }), chemin); // l'adresse mène à la note
  });
}
