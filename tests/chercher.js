// Vérifie la recherche dans les notes, commune au serveur et aux copies de l'ordinateur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { basculerValeur, chercherNotes, contientTexte, correspond, ecrireRecherche, lireProprietes, lireRecherche, lireReunion, partagerPassage, partagerRecherche, retenirProprietes, reunirMotsCles } from "../src/shared/chercher.js";
import { compterMotsCles, estMotCle, trierMotsCles } from "../src/shared/mots-cles.js";

const TEXTES = {
  guide: "---\ntype: projet\ntags: [transcription]\nvolet: Recherche\n---\n\nLe guide décrit les règles.",
  protocole: "---\ntags:\n  - Transcription\n  - entrevues\n---\n# Pauses\n\nInscrire une **pause** entre [crochets](Signes.md).",
  budget: "Coût de l'été : à prévoir.",
  abime: null, // lecture impossible
};
const PROJETS = [
  { id: "a", nom: "Guide de transcription", notes: [{ id: "guide", nom: "Guide de transcription" }, { id: "protocole", nom: "Protocole" }] },
  { id: "b", nom: "Atelier", notes: [{ id: "budget", nom: "Budget" }, { id: "abime", nom: "Pause" }] },
];
const chercher = (texte) => chercherNotes(PROJETS, texte, (id) => TEXTES[id]);
const ids = (texte) => chercher(texte).map(({ id }) => id);

test("une recherche se lit et s'écrit sans perte", () => {
  const texte = 'projet:"Guide de transcription" type:rencontre #entrevues pause';
  assert.deepEqual(lireRecherche(texte), {
    projets: [{ texte: "Guide de transcription", exact: true }], types: [{ texte: "rencontre", exact: false }], etats: [], priorites: [], responsables: [], personnes: [], unites: [], organisations: [], associations: [], origines: [], espaces: [], sections: [], dossiers: [], associees: [], motsCles: [["entrevues"]], mots: ["pause"],
  });
  assert.equal(ecrireRecherche(lireRecherche(texte)), texte);
  assert.equal(ecrireRecherche(lireRecherche('  projet:"Guide  # ')), 'projet:"Guide  # "', "guillemet non fermé");
});

test("un mot-clé s'ajoute à la recherche ou la quitte", () => {
  assert.equal(basculerValeur("pause", "motsCles", "entrevues"), "#entrevues pause");
  assert.equal(basculerValeur("#Entrevues #autre pause", "motsCles", "entrevues"), "#autre pause");
  assert.equal(basculerValeur("#entrevues pause", "motsCles", "autre"), "#entrevues,#autre pause", "l'un ou l'autre");
  assert.equal(basculerValeur("#entrevues,#autre pause", "motsCles", "Entrevues"), "#autre pause");
  assert.equal(basculerValeur("#a #b", "motsCles", "c"), "#a #b,#c", "le dernier groupe s'allonge");
});

test("une virgule entre deux mots-clés veut dire « ou », et une espace, « et »", () => {
  assert.deepEqual(lireRecherche("#a,#b,c #d, mot ##").motsCles, [["a", "b", "c"], ["d"]]);
  assert.equal(ecrireRecherche(lireRecherche("#a,#b #c")), "#a,#b #c");
  const retenir = (texte, motsCles) => correspond({ nom: "Note", motsCles }, lireRecherche(texte));
  assert.ok(retenir("#a,#b", ["B"]));
  assert.ok(!retenir("#a #b", ["b"]));
  assert.ok(retenir("#a,#b #c", ["b", "c"]));
  assert.ok(!retenir("#a,#b #c", ["a", "b"]));
});

test("les mots-clés d'une recherche sont réunis par « ou » ou par « et »", () => {
  const lire = (texte) => lireReunion(lireRecherche(texte));
  assert.deepEqual(["pause", "#a", "#a,#b", "#a #b", "#a,#b #c"].map(lire), [undefined, undefined, "un", "tous", "mixte"]);
  assert.equal(reunirMotsCles("état:Terminé #a,#b pause", true), reunirMotsCles("état:Terminé #a #b pause", true));
  assert.deepEqual([reunirMotsCles("#a,#b #c pause", true), reunirMotsCles("#a,#b #c pause", false)], ["#a #b #c pause", "#a,#b,#c pause"]);
  assert.equal(reunirMotsCles("pause", false), "pause");
  assert.equal(basculerValeur("#a", "motsCles", "b", true), "#a #b", "les deux sont requis");
  assert.equal(basculerValeur("#a #b", "motsCles", "a", true), "#b");
});

test("une valeur s'ajoute à une propriété ou la quitte", () => {
  const un = basculerValeur("pause", "etats", "En cours");
  assert.equal(un, 'état:"En cours" pause');
  const deux = basculerValeur(un, "etats", "Terminé");
  assert.equal(deux, 'état:"En cours",Terminé pause');
  assert.equal(basculerValeur(deux, "etats", "en cours"), "état:Terminé pause");
  assert.equal(basculerValeur("état:Terminé", "etats", "Terminé"), "");
  assert.equal(basculerValeur("", "projets", "Guide"), 'projet:"Guide"', "nom entier");
  const cite = basculerValeur("", "projets", 'Projet "Été"');
  assert.equal(cite, 'projet:"Projet Été"');
  assert.ok(retenirProprietes({ projets: ['Projet "Été"'] }, lireRecherche(cite)), "un guillemet dans un nom est ignoré");
  assert.equal(basculerValeur(cite, "projets", 'Projet "Été"'), "");
});

test("deux valeurs d'une propriété élargissent la recherche, deux propriétés la réduisent", () => {
  const retenir = (texte) => retenirProprietes({ etats: ["En cours"], priorites: [2], responsables: ["Alice Martin"] }, lireRecherche(texte));
  assert.ok(retenir('ETAT:"En attente","en cours"'), "sans accent ni majuscule");
  assert.ok(retenir("priorité:1,2 responsable:martin"));
  assert.ok(!retenir('état:"En cours" priorité:1'));
  assert.ok(!retenir("état:cours"), "valeur d'une liste fermée : en entier");
  assert.ok(!retenir("type:rencontre"), "propriété absente");
  assert.ok(retenir("état: priorité:,"), "saisie en cours");
  assert.ok(retenir(""));
});

test("les valeurs d'une recherche sont séparées de leur propriété, sans rien perdre", () => {
  const texte = ' état:"En cours",Terminé  pause #entrevues';
  assert.deepEqual(partagerRecherche(texte).filter(({ estValeur }) => estValeur).map((partie) => partie.texte), ['"En cours",Terminé', "#entrevues"]);
  for (const essai of [texte, "état:", "", "pause", 'projet:"Gui']) assert.equal(partagerRecherche(essai).map((partie) => partie.texte).join(""), essai);
});

test("la recherche exige tous les filtres et tous les mots, dans le nom ou dans le texte", (t) => {
  t.mock.method(console, "error", () => {}); // note illisible
  assert.deepEqual(ids(""), []);
  assert.deepEqual(ids("PAUSE"), ["protocole"]);
  assert.deepEqual(ids("protocole crochets"), ["protocole"]);
  assert.deepEqual(ids("protocole règles"), []);
  assert.deepEqual(ids("ete"), ["budget"], "accents ignorés");
  assert.ok(correspond({ nom: "Œuvres", texte: "L’entrevue de sœur Ève" }, lireRecherche("oeuvre SOEUR l'entrevue")), "« œ » et apostrophe");
  assert.ok(correspond({ nom: "Oeuvres d'art" }, lireRecherche("œuvres d’art")));
  assert.deepEqual(ids("#transcription"), ["guide", "protocole"]);
  assert.deepEqual(ids("#transcription #entrevues"), ["protocole"]);
  assert.deepEqual(ids("type:projet"), ["guide"]);
  assert.deepEqual(ids("projet:atel"), ["budget"]);
  assert.deepEqual(ids('projet:"atel"'), [], "nom entre guillemets : en entier");
  assert.deepEqual(ids("recherche"), ["guide"], "valeur d'une propriété");
  assert.deepEqual(ids("volet"), [], "le nom d'une propriété ne se cherche pas");
  assert.deepEqual(ids("projet"), [], "un type a son propre filtre");
});

test("un résultat contient le passage, sans les signes du Markdown", () => {
  assert.deepEqual(chercher("pause"), [{ projet: "a", id: "protocole", passage: { avant: "", titre: "Pause", apres: "s" } }]);
  assert.deepEqual(chercher("crochets")[0].passage, { avant: "Inscrire une pause entre ", titre: "crochets", apres: "." });
  assert.equal(chercher("#entrevues")[0].passage, undefined);
  assert.deepEqual(chercher("recherche")[0].passage, { avant: "Volet\u00a0: ", titre: "Recherche", apres: "" });
  assert.deepEqual(partagerPassage("L'été de\u0301but", ["debut"]), { avant: "L'été ", titre: "de\u0301but", apres: "" }, "accent en deux signes");
  assert.deepEqual(partagerPassage("Le cœur", ["coeur"]), { avant: "Le ", titre: "cœur", apres: "" });
  assert.deepEqual(partagerPassage("Le cœur", ["co"]), { avant: "Le ", titre: "cœ", apres: "ur" }, "« œ » est entier");
  assert.ok(contientTexte("Priorité élevée", "ELEVEE"));
});

test("les mots-clés suivent les règles d'Obsidian", () => {
  for (const motCle of ["été", "a/b", "2027-bilan", "à_faire"]) assert.ok(estMotCle(motCle), motCle);
  for (const motCle of ["", "2027", "deux mots", "a,b", "a#b"]) assert.ok(!estMotCle(motCle), motCle);
  assert.deepEqual(trierMotsCles(["#b", "B", "journal", "a"]), ["b", "a"]);
  assert.deepEqual(compterMotsCles([["été", "a"], ["Été"], []]), [{ motCle: "a", nombre: 1 }, { motCle: "été", nombre: 2 }]);
});

test("une liste reçoit le type et les mots-clés d'une note, et ses autres propriétés seulement si elles sont écrites", () => {
  assert.deepEqual(lireProprietes("Texte"), { type: "", motsCles: [] });
  assert.deepEqual(lireProprietes("---\ntype: rencontre\ndate: 2026-12-24\nresponsable: Alice Martin\nparticipants: [Jeanne Côté]\nclient: Musée\n---\n"),
    { type: "rencontre", motsCles: [], date: "2026-12-24", responsables: ["Alice Martin"], participants: ["Jeanne Côté"] });
});

test("une recherche écrite dans une langue trouve ce que la page affiche dans l'autre", () => {
  const note = { associees: ["no"], types: ["Logbook"] }; // affichés pour une personne en anglais
  assert.ok(retenirProprietes(note, lireRecherche('associée:non type:"Carnet de bord"')));
  assert.ok(!retenirProprietes(note, lireRecherche("associée:oui")));
  assert.ok(retenirProprietes({ associees: ["non"] }, lireRecherche("linked:no")));
});
