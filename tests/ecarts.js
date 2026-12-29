// Vérifie les écarts entre deux versions d'une note.
import { test } from "node:test";
import assert from "node:assert/strict";
import { comparerVersions } from "../src/renderer/ecarts.js";

test("les propriétés modifiées sont séparées du texte, avec leur libellé", () => {
  const ancien = "---\necheance: 2027-01-29\ntags: [a, b]\nclient: Équipe\n---\n\nTexte.\n";
  const nouveau = "---\necheance: 2027-02-08\ntags: [a, b]\nzotero: adresse\nresponsable: \"[[Fiche|Alice]]\"\n---\n\nTexte.\n";
  assert.deepEqual(comparerVersions(ancien, nouveau), {
    proprietes: [
      { libelle: "Échéance", retire: "2027-01-29", ajoute: "2027-02-08" }, { libelle: "zotero", retire: "", ajoute: "adresse" },
      { libelle: "Responsable", retire: "", ajoute: "Alice" }, { libelle: "Client", retire: "Équipe", ajoute: "" },
    ],
    precedent: "Texte.\n",
    corps: "Texte.\n",
    passages: [],
  });
});

test("la position d'un passage est celle du nouveau texte", () => {
  const { corps, passages } = comparerVersions("Un deux trois.\nQuatre.\nCinq.\n", "Un et deux trois.\nCinq et six.\n");
  for (const { position, ajoute } of passages) assert.equal(corps.slice(position, position + ajoute.length), ajoute);
  const ancien = passages.toReversed().reduce((texte, { position, retire, ajoute }) => texte.slice(0, position) + retire + texte.slice(position + ajoute.length), corps);
  assert.equal(ancien, "Un deux trois.\nQuatre.\nCinq.\n");
});

test("une entête illisible, vide ou seule ne bloque pas la comparaison", () => {
  assert.equal(comparerVersions("", "---\na: [\n---\nTexte").corps, "---\na: [\n---\nTexte");
  assert.equal(comparerVersions("---\n---\nTexte", "Texte").passages.length, 0);
  assert.deepEqual(comparerVersions("Texte", "---\netat: En cours\n---\n").proprietes, [{ libelle: "État", retire: "", ajoute: "En cours" }]);
  assert.deepEqual(comparerVersions("", ""), { proprietes: [], precedent: "", corps: "", passages: [] });
});
