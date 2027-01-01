// Vérifie les clés des membres : une personne invitée est vérifiée par tous, et un serveur malveillant ne peut ni lire, ni remplacer, ni ajouter une clé.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { chiffrer, creerSecret, dechiffrer, desceller, lirePubliqueInvitation, lirePubliques, sceller, signer, signerInvitation, verifier } from "../src/main/chiffrement.js";
import { lireArrivee, ouvrirClesMembres } from "../src/main/cles-membres.js";
import { ouvrirGroupesAppareil } from "../src/main/groupes-appareil.js";
import { decrireCles, noterAttestations, noterRole, publierFiche } from "../src/server/cles-membres.js";
import { creerCodeCreation } from "../src/server/invitations.js";
import { creerCle } from "../src/server/recuperation.js";
import * as demandes from "../src/shared/projets.js";

const SERVEUR = "wss://groupe.exemple.org";
const inverser = (texte) => [...texte].reverse().join("");
const CHIFFREMENT = { estOffert: () => true, chiffrer: inverser, dechiffrer: inverser };

// Groupe fictif : un serveur, et des appareils. mentir(cles) : ce que transmet un serveur malveillant.
function creerGroupe(t) {
  const dossier = mkdtempSync(join(tmpdir(), "cles-membres-"));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  const roles = {};
  const groupe = { dossier, roles, mentir: (cles) => cles, envois: [] };
  groupe.brancher = (id, nom = id, arrivee = undefined) => {
    const chemin = join(dossier, `${nom}.json`);
    const appareil = ouvrirGroupesAppareil(chemin, CHIFFREMENT);
    const personne = { dossier: "personne", serveur: SERVEUR };
    const cles = ouvrirClesMembres(appareil, async (_, demande) => {
      if (groupe.panne) return "Hors ligne";
      groupe.envois.push(JSON.stringify(demande));
      try {
        const fait = demande.action === "publier" ? publierFiche(dossier, id, demande.fiche) : noterAttestations(dossier, demande.attestations, Object.keys(roles));
        return fait ? undefined : "Demande incomplète";
      } catch (erreur) {
        return erreur.message;
      }
    });
    if (arrivee) cles.accueillir(personne, arrivee);
    const lire = () => appareil.lireIdentite(personne.dossier, SERVEUR);
    return {
      id, chemin, appareil, cles, personne, lire,
      suivre: () => cles.suivre(personne, { id, role: roles[id], membres: Object.entries(roles).map(([membre, role]) => ({ id: membre, role })), cles: groupe.mentir(decrireCles(dossier, id, Object.keys(roles))) }),
      voir: (autre) => { const vue = lire()?.vues?.[autre]; return vue && [vue.estVerifiee, vue.role]; },
      inviter: (options) => cles.inviter(personne, id, options),
    };
  };
  groupe.fonder = async () => {
    roles.alice = "proprietaire";
    const alice = groupe.brancher("alice");
    await alice.suivre();
    return alice;
  };
  groupe.ajouter = async (inviteur, id, role = "membre") => {
    const { secret, chiffre } = inviteur.inviter({ role });
    roles[id] = role;
    const membre = groupe.brancher(id, id, lireArrivee(secret, chiffre));
    await membre.suivre();
    return membre;
  };
  return groupe;
}
const suivreTous = async (...appareils) => { for (const appareil of appareils) await appareil.suivre(); };
const taire = (t) => t.mock.method(console, "error", () => {});

test("une signature, une enveloppe et un contenu chiffré sont refusés s'ils sont modifiés, ou employés ailleurs", () => {
  const [graine, autre] = [creerSecret(), creerSecret()];
  const { chiffrement, signature } = lirePubliques(graine);
  const signe = signer(graine, "membre", ["alice", 1]);
  assert.ok(verifier(signature, signe, "membre", ["alice", 1]));
  for (const essai of [[signature, signe, "membre", ["alice", 2]], [signature, signe, "attestation", ["alice", 1]], [lirePubliques(autre).signature, signe, "membre", ["alice", 1]], [undefined, signe, "membre", []], [signature, 12, "membre", []]]) assert.equal(verifier(...essai), false);
  assert.equal(desceller(graine, sceller(chiffrement, "clé")), "clé");
  for (const texte of [undefined, "", "abc", {}]) assert.equal(desceller(graine, texte), null);
  assert.equal(desceller(autre, sceller(chiffrement, "clé")), null);
  const contenu = chiffrer(graine, "transmission", ["alice"], { a: 1 });
  assert.deepEqual(dechiffrer(graine, "transmission", ["alice"], contenu), { a: 1 });
  const abime = `${contenu.slice(0, 50)}${contenu[50] === "A" ? "B" : "A"}${contenu.slice(51)}`;
  for (const essai of [[autre, "transmission", ["alice"], contenu], [graine, "transmission", ["benoit"], contenu], [graine, "coffre", ["alice"], contenu], [graine, "transmission", ["alice"], abime]]) assert.equal(dechiffrer(...essai), null);
});

test("les membres invités se vérifient entre eux, sans que les autres soient en ligne", async (t) => {
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const benoit = await groupe.ajouter(alice, "benoit");
  const chloe = await groupe.ajouter(alice, "chloe");
  assert.deepEqual(chloe.voir("benoit"), [true, "membre"], "par son invitation : Alice n'a rien attesté");
  assert.deepEqual(chloe.voir("alice"), [true, "proprietaire"]);
  assert.equal(chloe.lire().invitation, undefined, "le secret du lien n'est plus conservé");
  await suivreTous(alice, benoit);
  assert.deepEqual(benoit.voir("chloe"), [true, "membre"]);
  const { attestations } = decrireCles(groupe.dossier, "alice", Object.keys(groupe.roles));
  assert.deepEqual(Object.keys(attestations).sort(), ["benoit", "chloe"]);
  const nombre = groupe.envois.length;
  await suivreTous(alice, benoit, chloe);
  assert.equal(groupe.envois.length, nombre, "rien n'est envoyé de nouveau");
});

test("le serveur ne reçoit aucun secret, et l'appareil le conserve chiffré", async (t) => {
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const { secret, chiffre } = alice.inviter();
  const lien = alice.cles.ajouterAppareil(alice.personne);
  const { graine, cle } = alice.lire();
  const recus = [...groupe.envois, chiffre, lien.chiffre].join();
  for (const texte of [graine, cle, secret, lien.secret]) assert.ok(texte.length > 30 && !recus.includes(texte));
  assert.ok(!readFileSync(alice.chemin, "utf8").includes(graine));
  assert.equal(decrireCles(groupe.dossier, "benoit", ["alice"]).fiches.alice.coffre, undefined, "le coffre est donné à sa propriétaire seulement");
});

test("un serveur qui remplace la clé d'un membre ou en invente un ne trompe personne", async (t) => {
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const benoit = await groupe.ajouter(alice, "benoit");
  const chloe = await groupe.ajouter(alice, "chloe");
  await suivreTous(alice, benoit, chloe);
  const connue = chloe.lire().vues.benoit;
  // Fiche bien formée, avec des clés que le serveur a créées. preuve : celle d'un vrai lien, détournée.
  const forger = (id, numero, preuve) => {
    const graine = creerSecret();
    const fiche = { numero, ...lirePubliques(graine) };
    const valeurs = [id, numero, fiche.chiffrement, fiche.signature];
    return { ...fiche, sceau: signer(graine, "membre", valeurs), coffre: "x", ...(preuve && { preuve: preuve(valeurs) }) };
  };
  const { secret, chiffre } = alice.inviter(); // un vrai lien, que le serveur a obtenu
  const detourner = (valeurs) => ({ certificat: JSON.parse(chiffre).certificat, signe: signerInvitation(secret, "adhesion", valeurs) });
  const faux = creerSecret();
  const auteur = creerSecret();
  const inventer = (valeurs) => {
    const certificat = { publique: lirePubliqueInvitation(faux), par: "alice", role: "administrateur", fin: Date.now() + 1e6 };
    return { certificat: { ...certificat, signe: signer(auteur, "invitation", [certificat.publique, certificat.role, "", certificat.fin]) }, signe: signerInvitation(faux, "adhesion", valeurs) };
  };
  const refaire = (change) => { groupe.mentir = (cles) => ({ ...cles, ...change(cles) }); };
  for (const fiche of [forger("benoit", 1), forger("benoit", 2), forger("benoit", 2, detourner), forger("benoit", 2, inventer), { ...connue, sceau: "abc" }, null, {}]) {
    refaire(({ fiches }) => ({ fiches: { ...fiches, benoit: fiche } }));
    await chloe.suivre();
    assert.deepEqual(chloe.lire().vues.benoit, connue);
  }
  refaire(({ fiches, attestations }) => ({ fiches: { ...fiches, david: forger("david", 1), emma: forger("emma", 1, inventer) }, attestations: { ...attestations, david: attestations.benoit } }));
  await suivreTous(chloe, alice);
  assert.deepEqual([chloe.voir("david"), chloe.voir("emma")], [[false, "membre"], [false, "membre"]]);
  assert.equal(decrireCles(groupe.dossier, "alice", ["alice", "david"]).attestations.david, undefined, "Alice n'atteste pas une clé inconnue");
  // La clé de la propriétaire ne change pas non plus, et le serveur ne nomme personne.
  refaire(({ fiches }) => ({ fiches: { ...fiches, alice: forger("alice", 9) }, successions: [{ vers: lirePubliques(auteur).signature, rang: 1, signe: signer(auteur, "succession", [lirePubliques(auteur).signature, 1]) }] }));
  groupe.roles.chloe = "proprietaire";
  const { racine } = chloe.lire();
  await chloe.suivre();
  assert.equal(chloe.lire().racine, racine);
  assert.deepEqual(chloe.voir("alice"), [true, "proprietaire"]);
});

test("le serveur ne peut pas donner à un administrateur un lien dont il connaît le secret", async (t) => {
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const { secret, chiffre } = alice.inviter();
  assert.equal(alice.cles.relire(alice.personne, "alice", chiffre), secret);
  const connu = creerSecret();
  const contenu = JSON.parse(chiffre);
  const secrets = { alice: sceller(lirePubliques(alice.lire().graine).chiffrement, connu) };
  assert.equal(alice.cles.relire(alice.personne, "alice", JSON.stringify({ ...contenu, secrets })), undefined);
  assert.equal(alice.cles.relire(alice.personne, "alice", JSON.stringify({ secrets, certificat: { ...contenu.certificat, publique: lirePubliqueInvitation(connu) } })), undefined);
  for (const texte of [undefined, "", "null", "{}", "abc"]) {
    assert.equal(alice.cles.relire(alice.personne, "alice", texte), undefined);
    assert.equal(lireArrivee(connu, texte), undefined);
  }
  assert.equal(lireArrivee(connu, chiffre), undefined, "un autre secret n'ouvre pas l'invitation");
  assert.equal(lireArrivee(undefined, chiffre), undefined, "un lien sans secret");
});

test("un administrateur invite des membres, le propriétaire seul nomme un administrateur, et une ancienne décision est ignorée", async (t) => {
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const benoit = await groupe.ajouter(alice, "benoit", "administrateur");
  const chloe = await groupe.ajouter(benoit, "chloe", "administrateur");
  await suivreTous(alice, benoit, chloe);
  assert.deepEqual(chloe.voir("benoit"), [true, "administrateur"]);
  assert.deepEqual(alice.voir("chloe"), [true, "membre"], "Benoît ne nomme pas un administrateur");
  const { chiffre, secret } = chloe.inviter();
  groupe.roles.david = "membre";
  const david = groupe.brancher("david", "david", lireArrivee(secret, chiffre));
  await david.suivre();
  await suivreTous(alice, benoit);
  assert.deepEqual(benoit.voir("david"), [false, "membre"], "une invitation d'un simple membre ne prouve rien");

  const ancien = decrireCles(groupe.dossier, "alice", Object.keys(groupe.roles)).attestations;
  noterRole(groupe.dossier, "benoit", alice.cles.signerRole(alice.personne, "benoit", "membre"));
  await chloe.suivre();
  assert.deepEqual(chloe.voir("benoit"), [true, "membre"]);
  groupe.mentir = (cles) => ({ ...cles, attestations: ancien });
  await chloe.suivre();
  assert.deepEqual(chloe.voir("benoit"), [true, "membre"], "le serveur présente l'ancienne attestation");
  assert.deepEqual(chloe.cles.signerRole(chloe.personne, "benoit", "administrateur"), {}, "Chloé n'est pas propriétaire");
});

test("un nouveau propriétaire est reconnu par la signature du précédent", async (t) => {
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const benoit = await groupe.ajouter(alice, "benoit");
  const chloe = await groupe.ajouter(alice, "chloe");
  await suivreTous(alice, benoit, chloe);
  noterRole(groupe.dossier, "benoit", alice.cles.signerRole(alice.personne, "benoit", "proprietaire"));
  Object.assign(groupe.roles, { alice: "administrateur", benoit: "proprietaire" });
  await suivreTous(benoit, chloe, alice);
  for (const appareil of [alice, benoit, chloe]) assert.deepEqual([appareil.voir("benoit"), appareil.voir("alice"), appareil.voir("chloe")], [[true, "proprietaire"], [true, "administrateur"], [true, "membre"]], appareil.id);
  const david = await groupe.ajouter(alice, "david"); // Alice, maintenant administratrice
  assert.deepEqual(david.voir("chloe"), [true, "membre"]);
  // Retour à Alice : le serveur ne peut pas revenir à la décision précédente.
  noterRole(groupe.dossier, "alice", benoit.cles.signerRole(benoit.personne, "alice", "proprietaire"));
  Object.assign(groupe.roles, { alice: "proprietaire", benoit: "administrateur" });
  await suivreTous(alice, chloe);
  assert.equal(chloe.lire().racine, alice.lire().vues.alice.signature);
  groupe.mentir = (cles) => ({ ...cles, successions: cles.successions.slice(0, 1) });
  await chloe.suivre();
  assert.equal(chloe.lire().racine, alice.lire().vues.alice.signature);
});

test("un autre appareil reçoit les mêmes clés par son lien, et un appareil sans elles ne les remplace pas", async (t) => {
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const benoit = await groupe.ajouter(alice, "benoit");
  const { secret, chiffre } = benoit.cles.ajouterAppareil(benoit.personne);
  const deuxieme = groupe.brancher("benoit", "benoit-2", lireArrivee(secret, chiffre));
  await deuxieme.suivre();
  assert.equal(deuxieme.lire().graine, benoit.lire().graine);
  assert.deepEqual(deuxieme.voir("alice"), [true, "proprietaire"]);
  const envois = groupe.envois.length;
  const troisieme = groupe.brancher("benoit", "benoit-3"); // lien d'une version précédente
  await troisieme.suivre();
  assert.equal(troisieme.lire(), undefined);
  assert.deepEqual(troisieme.cles.ajouterAppareil(troisieme.personne), {});
  assert.deepEqual(troisieme.inviter(), {}, "le lien fonctionne sans secret");
  assert.equal(groupe.envois.length, envois);
});

test("l'appareil qu'un propriétaire ajoute à un membre peut remplacer ses clés, mais non celles d'un autre", async (t) => {
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const benoit = await groupe.ajouter(alice, "benoit");
  const chloe = await groupe.ajouter(alice, "chloe");
  await suivreTous(alice, benoit, chloe);
  const { secret, chiffre } = alice.inviter({ membre: "benoit" });
  const { certificat } = JSON.parse(chiffre);
  const refaire = (id, numero) => {
    const graine = creerSecret();
    const cles = lirePubliques(graine);
    const valeurs = [id, numero, cles.chiffrement, cles.signature];
    return { numero, ...cles, sceau: signer(graine, "membre", valeurs), coffre: "x", preuve: { certificat, signe: signerInvitation(secret, "adhesion", valeurs) } };
  };
  groupe.mentir = (cles) => ({ ...cles, fiches: { ...cles.fiches, alice: refaire("alice", 2) } });
  await chloe.suivre();
  assert.equal(chloe.lire().vues.alice.numero, 1);
  groupe.mentir = (cles) => cles;
  publierFiche(groupe.dossier, "benoit", refaire("benoit", 2));
  await chloe.suivre();
  assert.deepEqual([chloe.lire().vues.benoit.numero, chloe.voir("benoit")], [2, [true, "membre"]]);
});

test("les membres d'un groupe créé avant les clés sont vérifiés sans aucune action, et leur première clé ne change plus", async (t) => {
  taire(t);
  const groupe = creerGroupe(t);
  Object.assign(groupe.roles, { alice: "proprietaire", benoit: "administrateur", chloe: "membre", david: "membre" });
  const [alice, benoit, chloe, david] = ["alice", "benoit", "chloe", "david"].map((id) => groupe.brancher(id));
  await benoit.suivre(); // met à jour Portulan avant la propriétaire
  assert.equal(benoit.lire().racine, undefined);
  await suivreTous(alice, benoit, chloe, alice, chloe, benoit);
  assert.deepEqual([chloe.voir("alice"), chloe.voir("benoit"), benoit.voir("chloe")], [[true, "proprietaire"], [true, "administrateur"], [true, "membre"]]);
  assert.deepEqual(alice.lire().attendus, { david: "membre" });

  // Ensuite, le serveur ne peut plus rien remplacer, et une personne qui n'était pas dans le groupe n'est pas attendue.
  const forger = (id, numero) => {
    const graine = creerSecret();
    const fiche = { numero, ...lirePubliques(graine) };
    return { ...fiche, sceau: signer(graine, "membre", [id, numero, fiche.chiffrement, fiche.signature]), coffre: "x" };
  };
  const [cleChloe, racine] = [alice.lire().vues.chloe, chloe.lire().racine];
  groupe.roles.emma = "membre";
  groupe.mentir = (cles) => ({ ...cles, fiches: { ...cles.fiches, alice: forger("alice", 9), chloe: forger("chloe", 9), emma: forger("emma", 1) } });
  await suivreTous(benoit);
  assert.equal(benoit.lire().racine, racine);
  assert.equal(benoit.lire().vues.chloe.signature, cleChloe.signature);
  groupe.mentir = (cles) => ({ ...cles, fiches: { ...cles.fiches, chloe: forger("chloe", 9), emma: forger("emma", 1) } });
  await alice.suivre();
  assert.equal(alice.lire().vues.chloe.signature, cleChloe.signature);
  assert.deepEqual(alice.voir("emma"), [false, "membre"]);

  // Un rôle donné avant la première clé est conservé, et un membre retiré n'est plus attendu.
  groupe.mentir = (cles) => cles;
  assert.deepEqual(alice.cles.signerRole(alice.personne, "david", "administrateur"), {});
  await suivreTous(david, alice);
  assert.deepEqual([alice.voir("david"), alice.lire().attendus], [[true, "administrateur"], undefined]);
});

test("un membre retiré avant sa première clé n'est plus attendu", async (t) => {
  const groupe = creerGroupe(t);
  Object.assign(groupe.roles, { alice: "proprietaire", benoit: "membre" });
  const alice = groupe.brancher("alice");
  await alice.suivre();
  delete groupe.roles.benoit;
  await alice.suivre();
  groupe.roles.benoit = "membre";
  const benoit = groupe.brancher("benoit");
  await suivreTous(benoit, alice);
  assert.deepEqual(alice.voir("benoit"), [false, "membre"]);
});

test("la clé de récupération du groupe redonne au propriétaire ses clés sur un nouvel appareil", async (t) => {
  taire(t);
  const groupe = creerGroupe(t);
  const alice = await groupe.fonder();
  const benoit = await groupe.ajouter(alice, "benoit");
  const cle = creerCle();
  alice.appareil.noterCle(alice.personne.dossier, SERVEUR, cle); // le groupe reçoit une clé : le coffre est refait
  await suivreTous(alice, benoit);
  const nouvel = groupe.brancher("alice", "alice-2");
  nouvel.appareil.noterCle(nouvel.personne.dossier, SERVEUR, creerCle());
  await nouvel.suivre();
  assert.equal(nouvel.lire(), undefined, "une autre clé n'ouvre pas le coffre");
  nouvel.appareil.noterCle(nouvel.personne.dossier, SERVEUR, cle);
  await nouvel.suivre();
  assert.equal(nouvel.lire().graine, alice.lire().graine);
  assert.deepEqual(nouvel.voir("benoit"), [true, "membre"]);
});

test("un serveur plus ancien, une panne ou un trousseau refusé ne fait perdre aucune clé", async (t) => {
  taire(t);
  const groupe = creerGroupe(t);
  groupe.roles.alice = "proprietaire";
  const alice = groupe.brancher("alice");
  await alice.cles.suivre(alice.personne, { id: "alice", role: "proprietaire" });
  assert.equal(alice.lire(), undefined, "le serveur ne connaît pas les clés");
  groupe.panne = true;
  await alice.suivre();
  const { graine } = alice.lire();
  groupe.panne = false;
  await alice.suivre();
  assert.equal(alice.lire().graine, graine);
  assert.equal(decrireCles(groupe.dossier, "alice", ["alice"]).fiches.alice.signature, lirePubliques(graine).signature);

  const refuse = ouvrirGroupesAppareil(alice.chemin, { ...CHIFFREMENT, dechiffrer() { throw new Error("refusé"); } });
  assert.equal(refuse.lireIdentite("personne", SERVEUR), null);
  const avant = readFileSync(alice.chemin, "utf8");
  await ouvrirClesMembres(refuse, () => assert.fail("rien n'est envoyé")).suivre(alice.personne, { id: "alice", role: "proprietaire", cles: decrireCles(groupe.dossier, "alice", ["alice"]) });
  assert.equal(readFileSync(alice.chemin, "utf8"), avant);
  alice.appareil.retirer("personne", SERVEUR);
  assert.equal(alice.lire(), undefined, "un groupe quitté");
});

test("le serveur refuse une fiche ou une attestation mal formée, et une clé plus ancienne", async (t) => {
  const groupe = creerGroupe(t);
  await groupe.fonder();
  const { alice: fiche } = decrireCles(groupe.dossier, "alice", ["alice"]).fiches;
  for (const autre of [undefined, null, {}, { ...fiche, numero: 0 }, { ...fiche, numero: "2" }, { ...fiche, signature: "abc" }, { ...fiche, coffre: "x".repeat(5_000) }]) assert.equal(publierFiche(groupe.dossier, "alice", autre), false);
  assert.throws(() => publierFiche(groupe.dossier, "alice", { ...fiche, ...lirePubliques(creerSecret()) }), /plus récente/);
  for (const autre of [undefined, {}, { alice: { role: "proprietaire", rang: 1, signe: "x" } }, { inconnu: { role: "membre", rang: 1, signe: "x" } }]) assert.equal(noterAttestations(groupe.dossier, autre, ["alice"]), false);
});

test("par le vrai serveur : le lien transmet ce qu'il contient sans que le serveur en ait le secret, et chaque demande est vérifiée", { timeout: 15_000 }, async (t) => {
  const donnees = mkdtempSync(join(tmpdir(), "cles-serveur-"));
  const code = creerCodeCreation(donnees);
  const adresse = "ws://127.0.0.1:4397";
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT: 4397, DONNEES: donnees } });
  t.after(async () => { serveur.kill(); await once(serveur, "exit"); rmSync(donnees, { recursive: true, force: true }); });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  while (!journal.includes("Serveur prêt")) await attendre(20);

  const ouvrir = (nom, jeton, arrivee) => {
    const personne = { dossier: nom, serveur: adresse, jeton };
    const cles = ouvrirClesMembres(ouvrirGroupesAppareil(join(donnees, `appareil-${nom}.json`), CHIFFREMENT), ({ jeton: sien }, demande) => demandes.modifierCles(adresse, sien, demande));
    if (arrivee) cles.accueillir(personne, arrivee);
    return { jeton, cles, personne, async suivre() { const { equipe } = await demandes.demanderProjets(adresse, jeton); await cles.suivre(personne, equipe); return equipe; } };
  };
  assert.equal(await demandes.accepterInvitation(adresse, { code, nom: "Alice", jeton: "a".repeat(64) }), undefined);
  const alice = ouvrir("alice", "a".repeat(64));
  assert.deepEqual((await alice.suivre()).cles, { fiches: {}, attestations: {}, successions: [] });
  const joindre = async (lien, nom, jeton) => {
    const { chiffre } = await demandes.demanderInvitation(adresse, lien.code);
    assert.equal(await demandes.accepterInvitation(adresse, { code: lien.code, nom, jeton }), undefined);
    const membre = ouvrir(jeton, jeton, lireArrivee(lien.secret, chiffre));
    await membre.suivre();
    return membre;
  };
  // Une invitation, dont le rôle change après la création du lien.
  const { secret, chiffre } = alice.cles.inviter(alice.personne, "alice");
  const invitation = await demandes.changerInvitations(adresse, alice.jeton, { action: "ajouter", nom: "Benoît", courriel: "benoit@exemple.org", chiffre });
  const { id } = (await alice.suivre()).invitations[0];
  const lue = await demandes.changerInvitations(adresse, alice.jeton, { action: "lire", id });
  assert.equal(alice.cles.relire(alice.personne, "alice", lue.chiffre), secret);
  const nommee = alice.cles.inviter(alice.personne, "alice", { role: "administrateur", secret });
  assert.deepEqual(await demandes.changerInvitations(adresse, alice.jeton, { action: "attribuer", id, role: "administrateur", chiffre: nommee.chiffre }), {});
  const benoit = await joindre({ code: invitation.code, secret }, "Benoît", "b".repeat(64));
  await alice.suivre();
  const { cles } = await benoit.suivre();
  assert.deepEqual([cles.attestations.benoit.role, Boolean(cles.fiches.benoit.coffre), cles.fiches.alice.coffre], ["administrateur", true, undefined]);

  // Un deuxième appareil.
  const appareil = benoit.cles.ajouterAppareil(benoit.personne);
  const lien = await demandes.changerAppareils(adresse, benoit.jeton, { action: "ajouter", chiffre: appareil.chiffre });
  await joindre({ code: lien.code, secret: appareil.secret }, "Portable", "c".repeat(64));
  assert.deepEqual((await benoit.suivre()).cles.fiches.benoit, cles.fiches.benoit, "les mêmes clés");
  assert.ok(![secret, appareil.secret].some((texte) => journal.includes(texte) || readFileSync(join(donnees, "registres", "cles-membres.json"), "utf8").includes(texte)));

  assert.match(await demandes.modifierCles(adresse, benoit.jeton, { action: "attester", attestations: cles.attestations }), /propriétaire/);
  for (const demande of [{}, { action: "constructor" }, { action: "publier" }]) assert.equal(await demandes.modifierCles(adresse, benoit.jeton, demande), "Demande incomplète");
  assert.equal((await demandes.changerAppareils(adresse, benoit.jeton, { action: "ajouter", chiffre: 12 })).erreur, "Demande incomplète");
  const role = alice.cles.signerRole(alice.personne, "benoit", "membre");
  assert.equal(await demandes.modifierRole(adresse, alice.jeton, { id: "benoit", role: "membre", ...role }), undefined);
  assert.equal((await benoit.suivre()).cles.attestations.benoit.role, "membre");
});
