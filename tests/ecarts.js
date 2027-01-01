// Vérifie les écarts entre deux versions d'une note.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { comparerVersions } from "../src/renderer/ecarts.js";

test("les propriétés modifiées sont séparées du texte, avec leur libellé", () => {
  const ancien = "---\necheance: 2027-01-29\ntags: [a, b]\nclient: Équipe\n---\n\nTexte.\n";
  const nouveau = "---\necheance: 2027-02-08\ntags: [a, b]\nzotero: adresse\nresponsable: \"[[Fiche|Alice]]\"\n---\n\nTexte.\n";
  assert.deepEqual(comparerVersions(ancien, nouveau), {
    proprietes: [
      { libelle: "Échéance", retire: "2027-01-29", ajoute: "2027-02-08" }, { libelle: "Zotero", retire: "", ajoute: "adresse" },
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

// Propriétés que Portulan écrit lui-même, avec le nom et la valeur que la page de la note affiche.
const INTERNES = "visibilite: Lecture\ncreation: 2027-01-29\narchive: true\nstats_rcs: false\ntype: idée\netat: À explorer\npriorite: 1\ndossiers_en_ligne: a\nteams: b\ntaches: c\nzotero: d\ncode: e\nrepertoires_github: f\nprenom: Alice";
const lister = ({ proprietes }) => proprietes.map(({ libelle, ajoute }) => `${libelle}\u00a0: ${ajoute}`);

test("une version montre le nom et la valeur affichés d'une propriété interne", () => {
  assert.deepEqual(lister(comparerVersions("", `---\n${INTERNES}\n---\n`)), [
    "Accès : Lecture", "Création : 2027-01-29", "Archivé : Oui", "Statistiques : Non", "Type : Idée", "État : À explorer", "Priorité : 1 Client",
    "Infonuagique : a", "Infonuagique : b", "Things : c", "Zotero : d", "Code : e", "GitHub : f", "Prénom : Alice",
  ].map((ligne) => ligne.replace(" : ", "\u00a0: ")));
  assert.deepEqual(comparerVersions("---\nvisibilite: Lecture\n---\n", "Texte").proprietes, [{ libelle: "Accès", retire: "Lecture", ajoute: "" }]);
});

test("en anglais, une version montre les mêmes propriétés, dans un groupe français ou anglais", () => {
  const lire = (langueGroupe, entete) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    globalThis.window = { pont: { langue: "en", langueGroupe: "${langueGroupe}" } };
    const { comparerVersions } = await import(${JSON.stringify(new URL("../src/renderer/ecarts.js", import.meta.url).href)});
    console.log(JSON.stringify(comparerVersions("", ${JSON.stringify(`---\n${entete}\n---\n`)}).proprietes.map(({ libelle, ajoute }) => [libelle, ajoute])));
  `], { encoding: "utf8" }));
  const attendues = [["Access", "View"], ["Created", "2027-01-29"], ["Archived", "Yes"], ["Statistics", "No"], ["Type", "Idea"], ["Status", "To explore"], ["Priority", "1 Client"]];
  assert.deepEqual(lire("fr", INTERNES).slice(0, 7), attendues);
  assert.deepEqual(lire("fr", INTERNES).slice(7), [["Cloud", "a"], ["Cloud", "b"], ["Things", "c"], ["Zotero", "d"], ["Code", "e"], ["GitHub", "f"], ["First name", "Alice"]]);
  assert.deepEqual(lire("en", "visibility: View\ncreated: 2027-01-29\narchived: true\nstats_rcs: false\ntype: idea\nstatus: To explore\npriority: 1"), attendues);
});
