// Vérifie la langue des mots écrits dans les notes d'un groupe. Un groupe français ne change pas. Un groupe anglais lit les deux langues, et écrit en anglais.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte } from "../src/server/acces.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { ouvrirDossiers } from "../src/server/dossiers.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";
import { lireOptions } from "../src/server/installation.js";
import { VALEURS } from "../src/shared/anglais.js";
import { completer, employerListes, LIVREES, listerEtats, trouverEtat } from "../src/shared/listes-equipe.js";
import { parler } from "../src/shared/langue.js";
import { ecrireCle, ecrireCopie, ecrireDossier, ecrireTitre, ecrireValeur, estCopie, lireCle, lireDossierEcrit, lireTitre, lireValeur, parlerGroupe } from "../src/shared/langue-groupe.js";
import { ajouterElement, lireTextes, modifierElement, modifierListe, modifierPropriete } from "../src/shared/modification.js";
import { trouverSection } from "../src/shared/note.js";
import { creerNote, demanderProjets, modifierEquipe } from "../src/shared/projets.js";
import { LIBELLES_CONTACT, lireSuivi, RESERVEES } from "../src/shared/suivi.js";
import { agirEnFrancais, donnerAuGroupe } from "../src/shared/traduction-groupe.js";
import { restituerNom, restituerReglages, traduireListes } from "../src/shared/valeurs.js";

const enAnglais = (action) => parlerGroupe("en", action);
afterEach(() => employerListes());

const FRANCAISE = "---\ntype: projet\netat: En attente\necheance: 2027-01-15 # à confirmer\npriorite: 2\nstatus: brouillon\nresponsable: Alice\n---\nTexte.\n\n## Jalons\n\n- [ ] 2027-01-10 Rapport (attente\u00a0: un avis)\n";
const ANGLAISE = "---\ntype: project\nstatus: On hold\ndue: 2027-01-15 # à confirmer\npriority: 2\nlead: Alice\n---\nTexte.\n\n## Milestones\n\n- [ ] 2027-01-10 Rapport (blocked by: un avis)\n";
const resumer = ({ type, etat, echeance, priorite, responsable, responsables }) => ({ type, etat, echeance, priorite, responsable: responsable ?? responsables });

test("chaque mot traduit redonne son mot français", () => enAnglais(() => {
  const cles = [...RESERVEES, ...Object.keys(LIBELLES_CONTACT)];
  for (const cle of cles) assert.equal(lireCle(ecrireCle(cle)), cle);
  assert.equal(new Set(cles.map(ecrireCle)).size, new Set(cles).size, "deux propriétés n'ont jamais le même nom");
  for (const [cle, noms] of [["etat", VALEURS.etats], ...["categorie", "provenance", "origine", "evaluation"].map((propriete) => [propriete, VALEURS.valeurs])]) {
    for (const nom of Object.keys(noms)) assert.equal(lireValeur(cle, ecrireValeur(cle, nom)), nom);
  }
  for (const nom of ["projet", "mandat", "contact", "organisation", "ressource", "idée", "rencontre", "évènement", "note"]) assert.equal(lireValeur("type", ecrireValeur("type", nom)), nom);
  for (const nom of ["Journal", "Projets", "Mandats", "Ressources", "Idées", "Contacts", "Archives", "Importation", "Sans accès", "Aucun"]) assert.equal(lireDossierEcrit(ecrireDossier(nom)), nom);
  for (const nom of ["Objectifs", "Jalons", "Ressources"]) assert.equal(lireTitre(ecrireTitre(nom)), nom);
}));

test("une note d'un groupe français ne change pas, et ses mots anglais demeurent ceux du groupe", () => {
  const suivi = lireSuivi(FRANCAISE, ["status"]);
  assert.deepEqual([suivi.etat, suivi.echeance], ["En attente", "2027-01-15"]);
  assert.deepEqual(suivi.champs.status, ["brouillon"]);
  assert.equal(donnerAuGroupe(FRANCAISE), FRANCAISE);
  assert.equal(modifierPropriete(FRANCAISE, "etat", "En cours"), FRANCAISE.replace("En attente", "En cours"));
  assert.equal(modifierPropriete(FRANCAISE, "status", "final"), FRANCAISE.replace("brouillon", "final"));
  assert.equal(lireSuivi(ANGLAISE).etat, undefined, "un groupe français n'interprète pas l'anglais");
  assert.equal(trouverSection(ANGLAISE, "Jalons"), undefined);
  assert.equal(ecrireCopie("2026-12-31"), " (copie 2026-12-31)");
  assert.equal(estCopie("Bilan (copy 2)"), false);
});

test("un groupe anglais lit les deux langues, et écrit en anglais", () => enAnglais(() => {
  const sansChamp = FRANCAISE.replace("status: brouillon\n", "");
  assert.deepEqual(resumer(lireSuivi(ANGLAISE)), resumer(lireSuivi(sansChamp)));
  assert.equal(lireSuivi(ANGLAISE).etat, "En attente");
  assert.equal(modifierPropriete(ANGLAISE, "etat", "En cours"), ANGLAISE.replace("On hold", "In progress"));
  assert.equal(modifierPropriete(sansChamp, "etat", "En cours"), sansChamp.replace("En attente", "In progress"), "une propriété déjà écrite conserve son nom");
  assert.equal(modifierPropriete("", "echeance", "2027-01-15"), "---\ndue: 2027-01-15\n---\n");
  assert.equal(modifierPropriete(ANGLAISE, "echeance", null), ANGLAISE.replace(/due: .*\n/, ""));
  assert.match(modifierListe("", "evaluation", ["Vérifié"]), /^review:\s+(- )?Verified$/m);
  assert.deepEqual(lireTextes("---\nstatus: Dropped\n---\n", "etat"), ["Abandonnée"]);
  for (const texte of [ANGLAISE, sansChamp]) {
    const [jalon] = trouverSection(texte, "Jalons").elements;
    assert.deepEqual([jalon.date, jalon.attentes], ["2027-01-10", ["un avis"]]);
  }
  const ajoute = ajouterElement("Texte.\n", "Jalons", { texte: "Rapport", date: "2027-02-01", attentes: ["un avis"] });
  assert.match(ajoute, /^## Milestones\n\n- \[ \] 2027-02-01 Rapport \(blocked by: un avis\)$/m);
  const [jalon] = trouverSection(ajoute, "Jalons").elements;
  assert.match(modifierElement(ajoute, "Jalons", jalon, { ...jalon, attentes: ["Alice"] }), /\(blocked by: Alice\)/);
  const avecRessource = ajouterElement("Texte.\n", "Ressources", { titre: "Affiche", adresse: "https://exemple.org/a", description: "version finale" });
  assert.match(avecRessource, /^## Resources\n\n- \[Affiche\]\(https:\/\/exemple\.org\/a\): version finale$/m);
  assert.equal(trouverSection(avecRessource, "Ressources").elements[0].description, "version finale");
  assert.equal(estCopie("Bilan (copy 2)") && estCopie("Bilan (copie 2)"), true);
}));

test("une note importée prend les mots du groupe, sauf ceux de la personne", () => {
  const texte = "---\ntype: projet\netat: En attente # à revoir\nbudget: En attente\necheance: 2027-01-15\n---\netat: En attente\n\n## Jalons\n\n- [ ] 2027-01-10 Rapport (attente : un avis)\n\n## Notes\n\nEn attente\n";
  const attendu = "---\ntype: project\nstatus: On hold # à revoir\nbudget: En attente\ndue: 2027-01-15\n---\netat: En attente\n\n## Milestones\n\n- [ ] 2027-01-10 Rapport (blocked by: un avis)\n\n## Notes\n\nEn attente\n";
  assert.equal(enAnglais(() => donnerAuGroupe(texte)), attendu);
  assert.equal(enAnglais(() => donnerAuGroupe(attendu)), attendu);
  assert.equal(enAnglais(() => agirEnFrancais(attendu, (lu) => { assert.match(lu, /^etat: En attente/m); return lu; })), attendu);
  assert.match(enAnglais(() => agirEnFrancais(attendu, (lu) => lu.replace("etat: En attente #", "etat: Terminé #"))), /^status: Completed # à revoir$/m);
});

const LISTE = { nom: "Alice", equipe: { nom: "Oral history", langue: "en" }, projets: [{ id: "guide", nom: "Guide", notes: [] }], mandats: [{ id: "orale", nom: "Oral history", notes: [], sorte: "mandat" }], notesPartagees: [], espacesVisibles: [] };
function preparerDossiers(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true, force: true }));
  const [textes, bases] = [join(racine, "Portulan", "Oral history"), join(racine, "bases")];
  mkdirSync(textes, { recursive: true });
  mkdirSync(bases);
  return { textes, ouvrir: (liste) => ouvrirDossiers({ textes, bases, liste }) };
}
const NOTES = { "guide/Protocol": "Projects/Guide/Protocol", "orale/Oral history": "Areas/Oral history/Oral history", "Hors projets/Idées/Map": "Ideas/Map/Map", "Hors projets/Ressources/Style": "Resources/Style", "Hors projets/Ressources": "Resources/Resources", "Hors projets/Importation/Idées/Page": "Import/Ideas/Page" };

test("les dossiers d'un groupe anglais ont un nom anglais", (t) => enAnglais(() => {
  const { textes, ouvrir } = preparerDossiers(t);
  const dossiers = ouvrir(LISTE);
  for (const [note, attendu] of Object.entries(NOTES)) assert.equal(dossiers.nommer(note), attendu);
  dossiers.ecrire("Hors projets/Idées/Map", "---\nstatus: Dropped\n---\n[Style](../Ressources/Style.md)\n");
  dossiers.suivre(LISTE);
  assert.ok(existsSync(join(textes, "Ideas", "Archive", "Map", "Map.md")), "une valeur anglaise archive la note");
  assert.equal(existsSync(join(textes, "Idées")), false);
}));

test("la langue du groupe, reçue après la création des dossiers, renomme ceux-ci", (t) => {
  const { textes, ouvrir } = preparerDossiers(t);
  const premiers = ouvrir();
  premiers.ecrire("Hors projets/Idées/Map", "Texte\n");
  premiers.ecrire("Hors projets/Ressources", "# Ressources\n");
  assert.ok(existsSync(join(textes, "Idées", "Map", "Map.md")));
  enAnglais(() => {
    premiers.suivre(LISTE);
    for (const dossiers of [premiers, ouvrir(LISTE)]) for (const [note, attendu] of Object.entries(NOTES)) assert.equal(dossiers.nommer(note), attendu);
  });
  assert.equal(readFileSync(join(textes, "Ideas", "Map", "Map.md"), "utf8"), "Texte\n");
  assert.equal(readFileSync(join(textes, "Resources", "Resources.md"), "utf8"), "# Ressources\n");
  assert.equal(existsSync(join(textes, "Idées")), false);
});

test("un nom anglais choisi par le groupe n'est pas remplacé par un nom français", () => parler("en", () => {
  const avant = { projets: { etats: [{ nom: "To do", effet: "nouveau" }, { nom: "In progress", effet: "en cours" }, { nom: "Terminé", effet: "archive", anciens: ["Completed"] }] }, mandats: { etats: LIVREES.mandats.etats } };
  employerListes(avant);
  assert.deepEqual(listerEtats("projets").map(({ nom }) => nom), ["To do", "In progress", "Completed"]);
  const affiches = traduireListes(completer(avant));
  const { projets, mandats } = restituerReglages({ projets: { etats: affiches.projets.etats }, mandats: { etats: affiches.mandats.etats } }, avant);
  assert.deepEqual(projets, avant.projets);
  assert.deepEqual(mandats, avant.mandats);
  assert.equal(restituerNom("etats", "In progress", "projets"), "In progress");
  assert.equal(restituerNom("etats", "On hold", "mandats"), "En attente");
  assert.equal(trouverEtat("projets", "In progress").effet, "en cours");
}));

test("dans un groupe anglais, un nom fourni est reconnu dans les deux langues", () => enAnglais(() => {
  assert.equal(restituerNom("etats", "In progress", "projets"), "En cours", "pour une personne en français");
  assert.equal(parler("en", () => restituerNom("etats", "In progress", "projets")), "En cours");
  assert.deepEqual(restituerReglages({ projets: { etats: [{ nom: "In progress", effet: "en cours" }] } }, {}), { projets: { etats: [{ nom: "En cours", effet: "en cours" }] } });
}));

// --- Serveur ---

const SERVEUR = join(import.meta.dirname, "..", "src", "server", "serveur.js");
const PORT = 4378;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const PERSONNES = Object.fromEntries([["alice", "Alice Martin"], ["benoit", "Benoît Roy"]].map(([id, nom]) => [id, { nom, empreinte: calculerEmpreinte(`jeton-${id}`) }]));
function creerDonnees(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true, force: true }));
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: PERSONNES, projets: {} }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: [] }));
  return donnees;
}

test("la langue du groupe est choisie une seule fois, avant sa première note", { timeout: 30_000 }, async (t) => {
  for (const aNote of [false, true]) {
    const donnees = creerDonnees(t);
    const serveur = spawn(process.execPath, [SERVEUR], { env: { ...process.env, PORT, DONNEES: donnees } });
    try {
      let journal = "";
      serveur.stdout.on("data", (texte) => { journal += texte; });
      while (!journal.includes("Serveur prêt")) await attendre(20);
      const { equipe, espaceEquipe } = await demanderProjets(ADRESSE, "jeton-alice");
      assert.equal(equipe.langue ?? "fr", "fr", "un groupe existant est en français");
      if (aNote) await creerNote(ADRESSE, "jeton-alice", { projet: espaceEquipe.id, id: randomUUID(), nom: "Bilan" });
      if (!aNote) {
        assert.ok(await modifierEquipe(ADRESSE, "jeton-benoit", { langue: "en" }));
        assert.ok(await modifierEquipe(ADRESSE, "jeton-alice", { langue: "de" }));
        assert.equal(await modifierEquipe(ADRESSE, "jeton-alice", { langue: "en" }), undefined);
        assert.equal((await demanderProjets(ADRESSE, "jeton-benoit")).equipe.langue, "en");
        assert.equal(await modifierEquipe(ADRESSE, "jeton-alice", { nom: "Oral history" }), undefined);
      }
      assert.match(await modifierEquipe(ADRESSE, "jeton-alice", { langue: aNote ? "en" : "fr" }), /choisie à sa création/);
      assert.equal(JSON.parse(readFileSync(situerRegistre(donnees, "equipe"), "utf8")).langue, aNote ? undefined : "en");
    } finally {
      serveur.kill();
      await once(serveur, "exit");
    }
  }
});

// --- Commandes ---

const lancer = (donnees, ...options) => spawnSync(process.execPath, [SERVEUR, ...options], { env: { ...process.env, DONNEES: donnees }, encoding: "utf8" });

test("chaque commande du serveur a un nom français et un nom anglais, et répond dans cette langue", (t) => {
  const donnees = creerDonnees(t);
  const attendus = [
    [["equipe"], 0, /^Groupe : Archives orales\nPropriétaire : Alice Martin\nAdministrateurs : aucun\nMembres : Alice Martin, Benoît Roy\n$/],
    [["group"], 0, /^Group: Archives orales\nOwner: Alice Martin\nAdmins: none\nMembers: Alice Martin, Benoît Roy\n$/],
    [["lien", "--proprietaire", "wss://serveur.exemple.ts.net"], 0, /^Lien de Alice Martin, propriétaire/],
    [["link", "--owner", "wss://serveur.exemple.ts.net"], 0, /^Link for Alice Martin, owner/],
    [["responsable"], 0, /^Aucun projet\n$/],
    [["lead"], 0, /^No projects?\n$/],
    [["inviter", "Zoé Côté"], 0, /^Membre ajouté : Zoé Côté \(zoe-cote\)\nJeton : \w+\n/],
    [["invite", "Louis Roy"], 0, /^Member added: Louis Roy \(louis-roy\)\nToken: \w+\n/],
    [["dechiffrer"], 1, /^Commande attendue : dechiffrer/],
    [["decrypt"], 1, /^Expected command: decrypt/],
    [["licences"], 1, /exécutable du serveur seulement/],
    [["licenses"], 1, /only available in the server executable/],
    [["installer", "--port", "1"], 1, /^Options acceptées : --groupe nom-court, --reprendre \/chemin\/des\/donnees, --sauvegarde \/chemin\/du\/dossier\n$/],
    [["install", "--port", "1"], 1, /^Accepted options: --group short-name, --restore \/path\/to\/data, --backup \/path\/to\/folder\n$/],
    [["desinstaller", "--groupe", "Été"], 1, /^Le nom court du groupe/],
    [["uninstall", "--group", "Été"], 1, /^The group's short name/],
  ];
  for (const [options, statut, attendu] of attendus) {
    const { status, stdout, stderr } = lancer(donnees, ...options);
    assert.match(stdout + stderr, attendu);
    assert.equal(status, statut, options.join(" "));
  }
});

test("les options anglaises de l'installation équivalent aux options françaises", () => {
  const acceptees = { groupe: "nom-court", reprendre: "/chemin/des/donnees", sauvegarde: "/chemin/du/dossier" };
  const attendu = { groupe: "recherche", reprendre: "/a", sauvegarde: "/b" };
  assert.deepEqual(lireOptions(["--groupe", "recherche", "--reprendre", "/a", "--sauvegarde", "/b"], acceptees), attendu);
  assert.deepEqual(lireOptions(["--group", "recherche", "--restore", "/a", "--backup", "/b"], acceptees), attendu);
  assert.throws(() => lireOptions(["--group", "a", "--groupe", "b"], acceptees), /Options acceptées/);
});
