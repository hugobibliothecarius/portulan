// Vérifie les champs du journal, des ressources, des idées et des contacts : ceux de Portulan se renomment, se déplacent et se suppriment, et le groupe en ajoute d'autres.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { estArchive } from "../src/shared/archives.js";
import { chercherNotes } from "../src/shared/chercher.js";
import { analyserMetadonnees, decrireMetadonnees } from "../src/shared/coffre-champs.js";
import { listerProprietesContact, ORGANISATION, PERSONNE } from "../src/shared/contacts-liste.js";
import { CONTACTS, employerEspaces, IDEES, JOURNAL, RESSOURCES } from "../src/shared/espace.js";
import { estIdeeClose, lireEtatIdee, trouverRetenue } from "../src/shared/idees-liste.js";
import {
  completer, composerDisposition, conserverEspaces, corrigerReglages, creerCle, employerListes, estPresent, LIVREES, listerChampsCherches, listerCles, listerCrees, listerDisposition, listerPredefinis, nommerChamp, reunirChamps, verifierConservation, verifierReglages,
} from "../src/shared/listes-equipe.js";
import { preparerTexte } from "../src/shared/onenote-pages.js";
import { lireSuivi } from "../src/shared/suivi.js";
import { estDeType, EVENEMENT, NOTE } from "../src/shared/types.js";
import { ranger } from "../src/renderer/ordre-description.js";
import { estAutreSource, PERSONNELLE, trouverPremiereEvaluation } from "../src/renderer/origine-ressource.js";
import { comparerProfil, composerProfil, lireProfil } from "../src/renderer/profil-equipe.js";
import { listerProprietes } from "../src/renderer/proprietes-exportees.js";

const RECENTS = ["journal", "ressources", "idees", "contacts"];
const nommer = (cible) => listerDisposition(cible).map(({ nom }) => nom);
const listerSans = (cible, ...retires) => ({ disposition: composerDisposition(cible, listerDisposition(cible, completer()).filter(({ cle }) => !retires.includes(cle))) });
const decrire = (texte, sorte) => listerProprietes({ titre: "Note", suivi: lireSuivi(texte, listerCles()), sorte }).map(({ libelle, texte: valeur }) => `${libelle} : ${valeur}`);
const FONDS = { cle: "fonds", nom: "Fonds", type: "Texte" };

afterEach(() => { employerListes(); employerEspaces(); });

test("un groupe qui n'a rien changé conserve tous les champs de Portulan, dans leur ordre", () => {
  assert.deepEqual(Object.fromEntries(RECENTS.map((cible) => [cible, nommer(cible)])), {
    journal: ["Type", "Date", "Catégorie", "Formateur", "Organisateur", "Commentaire"],
    ressources: ["Origine", "Provenance", "Évaluation", "Commentaire"],
    idees: ["État", "Type", "Commentaire"],
    contacts: ["Fonction", "Unité", "Organisation", "Courriel", "Adresse", "Responsables"],
  });
  assert.deepEqual(RECENTS.flatMap(listerCrees), []);
  assert.deepEqual(RECENTS.flatMap((cible) => listerPredefinis(cible)), []);
});

test("un champ de Portulan se renomme et se supprime, et les notes ne changent pas", () => {
  const reglages = { contacts: { disposition: [{ cle: "courriel", nom: "Adresse courriel" }, { cle: "poste" }] } };
  assert.equal(verifierReglages(corrigerReglages(reglages)), "");
  employerListes(reglages);
  assert.deepEqual(listerProprietesContact(PERSONNE).map(({ nom }) => nom), ["Adresse courriel", "Fonction"]);
  assert.deepEqual(listerProprietesContact(ORGANISATION), []);
  assert.deepEqual(decrire("---\ntype: contact\nposte: Analyste\ncourriel: a@exemple.org\nunite: Accueil\n---\n", CONTACTS), ["Adresse courriel : a@exemple.org", "Fonction : Analyste"]);
  assert.deepEqual(listerPredefinis("contacts").map(({ nom }) => nom), ["Adresse", "Organisation", "Responsables", "Unité"]);
});

test("la date d'une note de journal ne se supprime pas", () => {
  assert.equal(verifierReglages(corrigerReglages({ journal: listerSans("journal", "date") })), "Le champ « Date » ne peut pas être supprimé.");
  assert.equal(verifierReglages(corrigerReglages({ journal: listerSans("journal", "type") })), "");
});

test("sans le champ « Type », les champs des rencontres et des évènements sont offerts dans toutes les notes", () => {
  assert.equal(estDeType(NOTE, EVENEMENT), false);
  employerListes({ journal: listerSans("journal", "type") });
  assert.equal(estDeType(NOTE, EVENEMENT), true);
  assert.deepEqual(decrire("---\ndate: 2026-12-30\ncategorie: Atelier\n---\n", JOURNAL), ["Date : 30 déc. 2026", "Catégorie : Atelier"]);
});

test("sans le champ « Origine », la provenance et l'évaluation sont offertes pour toutes les ressources", () => {
  assert.equal(estAutreSource(PERSONNELLE), false);
  assert.equal(trouverPremiereEvaluation(), "À évaluer");
  employerListes({ ressources: { ...listerSans("ressources", "origine", "evaluation"), champs: LIVREES.ressources.champs.filter(({ cle }) => cle !== "evaluation") } });
  assert.equal(estAutreSource(undefined), true);
  assert.equal(trouverPremiereEvaluation(), "");
});

test("les états d'une idée se modifient, avec leur effet", () => {
  assert.equal(trouverRetenue(), "Retenue");
  const reglages = { idees: { etats: [{ nom: "Nouvelle", effet: "nouveau", anciens: ["À explorer"] }, { nom: "Acceptée", effet: "archive", anciens: ["Retenue"] }, { nom: "Abandonnée", effet: "archive", retire: true }] } };
  assert.equal(verifierReglages(corrigerReglages(reglages)), "");
  employerListes(reglages);
  assert.deepEqual(["À explorer", "Retenue", undefined].map((etat) => lireEtatIdee({ etat })), ["Nouvelle", "Acceptée", "Nouvelle"]);
  assert.equal(trouverRetenue(), "Acceptée");
  assert.deepEqual(["Retenue", "Abandonnée", "À explorer"].map((etat) => estIdeeClose({ etat })), [true, true, false]);
  assert.match(preparerTexte("Texte\n", IDEES, { date: "2026-12-30", reglages }), /etat: Nouvelle/);
});

test("sans le champ « État », la commande Archiver archive une idée", () => {
  employerListes({ idees: listerSans("idees", "etat") });
  assert.deepEqual([{}, { archive: true }, { etat: "Retenue" }, { etat: "Retenue", archive: false }].map(estIdeeClose), [false, true, true, false]);
  assert.equal(estArchive(IDEES, { etat: "Retenue", archive: false }, completer({ idees: listerSans("idees", "etat") })), false);
  assert.doesNotMatch(preparerTexte("Texte\n", IDEES, { date: "2026-12-30", reglages: { idees: listerSans("idees", "etat") } }), /etat/);
});

test("un champ ajouté s'affiche, se cherche et ne prend pas la propriété d'un champ de Portulan", () => {
  employerListes({ idees: { champs: [FONDS, ...LIVREES.idees.champs] } });
  assert.deepEqual([reunirChamps("idees"), listerCrees("idees")].map((champs) => champs.map(({ nom }) => nom)), [["Fonds", "Commentaire"], ["Fonds"]]);
  assert.deepEqual(decrire("---\ntype: idée\netat: À explorer\ncategorie: Atelier\nfonds: Dons\n---\n", IDEES), ["État : À explorer", "Type : Atelier", "Fonds : Dons"]);
  const notes = { a: "---\nfonds: Dons\n---\nTexte", b: "---\netat: Dons\n---\nTexte" };
  assert.deepEqual(chercherNotes([{ id: "p", nom: "", notes: Object.keys(notes).map((id) => ({ id, nom: `Idées/${id}` })) }], "Dons", (id) => notes[id], (cible) => listerChampsCherches(cible)).map(({ id }) => id), ["a"]);
  assert.notEqual(creerCle("Nom", [], "contacts"), "nom");
  assert.equal(creerCle("Nom", [], "idees"), "nom");
});

test("les liens suivent le type, et la source précède le commentaire", () => {
  const ordonner = (cible, noms) => ranger(cible, noms.map((nom) => ({ nom }))).map(({ nom }) => nom);
  assert.deepEqual(ordonner("journal", ["commentaire", "consulte", "formateur", "projet", "categorie", "type"]), ["type", "projet", "categorie", "formateur", "consulte", "commentaire"]);
  assert.deepEqual(ordonner("idees", ["commentaire", "projet", "mandat", "type"].toSorted()), ["type", "mandat", "projet", "commentaire"]);
});

test("un serveur ou un ordinateur plus ancien ne fait pas perdre ces champs", () => {
  const avant = { idees: listerSans("idees", "etat"), projets: { champs: [] } };
  assert.deepEqual(conserverEspaces({ projets: { champs: [] } }, avant).idees, avant.idees);
  assert.equal(verifierConservation(avant, { equipe: { reglages: { projets: { champs: [] } } } }), "Les métadonnées ne sont pas modifiées : le serveur est à mettre à jour.");
  assert.equal(verifierConservation(avant, { equipe: { reglages: avant } }), "");
});

test("un profil contient ces champs, et un ancien profil n'y change rien", () => {
  const reglages = { idees: { champs: [FONDS], disposition: [{ cle: "categorie", nom: "Sorte" }, { cle: "fonds" }] } };
  const texte = composerProfil({ nom: "Accueil", reglages });
  employerListes();
  const resultat = comparerProfil(lireProfil(texte).profil, { role: "proprietaire" });
  assert.equal(resultat.erreur, undefined);
  employerListes(resultat.reglages);
  assert.equal(nommerChamp("idees", "categorie"), "Sorte");
  assert.ok(estPresent("idees", "fonds"));
  assert.ok(estPresent("idees", "etat"), "ce qui est absent du fichier est conservé");
  employerListes();
  const { profil } = lireProfil("profil: 1\nequipe: Accueil\nprojets:\n  champs: []\n");
  const ancien = comparerProfil(profil, { role: "proprietaire" });
  assert.deepEqual(RECENTS.filter((cible) => Object.keys(ancien.reglages[cible] ?? {}).length > 0), []);
});

test("une propriété d'un coffre va dans un champ que le groupe a ajouté", () => {
  const note = { domaine: RESSOURCES, chemin: "a.md", titre: "a", rattachees: { projet: [], dossier: [] }, texte: "---\nfonds_dons: Dons\ncommentaire: Bon\n---\n" };
  assert.deepEqual(analyserMetadonnees([note], {}), { proprietes: [], champs: [] });
  const reglages = { ressources: { champs: [FONDS, ...LIVREES.ressources.champs.map((champ) => (champ.cle === "commentaire" ? { ...champ, nom: "Avis" } : champ))] } };
  const { proprietes, champs } = analyserMetadonnees([note], reglages);
  assert.deepEqual([proprietes.map(({ nom, choisi }) => [nom, choisi]), champs.map(({ cle }) => cle)], [[["fonds_dons", "fonds"]], ["fonds"]]);
  assert.deepEqual(decrireMetadonnees(note, reglages, proprietes, { champs: { fonds_dons: "fonds" } }).map(({ metadonnee }) => metadonnee), ["Fonds", "Avis"]);
});
