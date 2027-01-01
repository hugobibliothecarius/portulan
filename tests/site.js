// Vérifie la page Web d'une invitation : ses textes, son lien vers l'application, et ses cas particuliers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { creerLien, LIEN_APPLICATION, lireLien } from "../src/shared/lien-invitation.js";
import { decrireLien, lireTextes } from "../site/textes.js";

const INVITATION = { nom: "David Lavoie", groupe: "Archives orales", auteur: "Alice Martin", expire: "2027-01-04T17:00:00Z", estExpiree: false };
const decrire = (contenu, statut = 200) => decrireLien({ statut, contenu: { ...INVITATION, ...contenu } }, "fr");

test("la page nomme le groupe, la personne qui invite et la fin de la validité", () => {
  assert.deepEqual(decrire(), { titre: "Archives orales", message: "Alice Martin vous invite à rejoindre ce groupe. L'invitation est valide jusqu'au 4 janv. 2027.", etape: "2. Rejoindre le groupe", estOuvrable: true });
  assert.match(decrire({ estAppareil: true }).message, /^Ce lien ajoute un appareil à votre profil\. Il est valide jusqu'à \d+ h 00\.$/);
  assert.equal(decrire({ estCreation: true }).estOuvrable, undefined, "un lien de création se colle dans « Créer un groupe »");
});

test("l'installation demeure offerte si le serveur ne répond pas, mais non pour un lien qui n'est plus valide", () => {
  for (const reponse of [undefined, { statut: 500, contenu: {} }, { statut: 400, contenu: {} }]) assert.equal(decrireLien(reponse, "fr").estOuvrable, true);
  assert.equal(decrireLien(null, "fr").etape, "", "sans lien, l'installation seule");
  for (const absente of [decrire({ estExpiree: true }), decrire({ erreur: "Cette invitation n'est plus valide." }, 404)]) assert.equal(absente.etape, undefined);
  assert.equal(decrire({ estExpiree: true }).message, "Alice Martin peut renouveler l'invitation.");
});

test("la page a les mêmes textes en anglais", () => {
  assert.deepEqual(Object.keys(lireTextes("en")), Object.keys(lireTextes("fr")));
  assert.deepEqual(decrireLien({ statut: 200, contenu: INVITATION }, "en"), { titre: "Archives orales", message: "Alice Martin invited you to join this group. The invite is valid until Jan 4, 2027.", etape: "2. Join the group", estOuvrable: true });
  const page = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
  for (const [, cle, texte] of page.matchAll(/data-texte="([^"]+)"[^>]*>([^<]+)</g)) assert.equal(lireTextes("fr")[cle], texte);
});

test("le lien vers l'application contient le même serveur et le même code", () => {
  const adresse = { serveur: "wss://groupe.exemple.org", code: "k7QmR2vT9x" };
  assert.deepEqual(lireLien(`${LIEN_APPLICATION}${new URL(creerLien(adresse)).hash}`), adresse);
});

test("la page est publiée à l'adresse que contient le lien d'une invitation", () => {
  const { origin, pathname } = new URL(creerLien({ serveur: "wss://groupe.exemple.org", code: "k7QmR2vT9x" }));
  const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(origin, "https://portulan.org");
  assert.ok(`${scripts.site}/`.endsWith(`--outdir=site/publication${pathname}`));
});

// La page en anglais est à la racine, et celle en français dans « fr ».
test("l'accueil contient seulement des fichiers du site, et sa commande les publie tous", () => {
  const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  for (const [langue, dossier, retour] of [["en-US", "", ""], ["fr-CA", "fr/", "../"]]) {
    const page = readFileSync(new URL(`../site/accueil/${dossier}index.html`, import.meta.url), "utf8");
    assert.ok(page.includes(`<html lang="${langue}"`));
    assert.doesNotMatch(page, /<script/);
    const fichiers = [...page.matchAll(/(?:src|srcset)="([^"]+)"|<link rel="(?:icon|stylesheet)" href="([^"]+)"/g)].map(([, image, lien]) => image ?? lien);
    assert.ok(fichiers.length >= 10);
    for (const fichier of fichiers) {
      assert.ok(fichier.startsWith(retour), fichier);
      assert.ok(scripts["page-accueil"].includes(`/${fichier.slice(retour.length)} `), fichier);
    }
    assert.ok(scripts["page-accueil"].includes(`site/accueil/${dossier}index.html `));
  }
});

test("chaque guide visuel est publié dans les deux langues, sans script ni style en ligne, et mène à l'autre langue", () => {
  const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const lirePage = (chemin) => readFileSync(new URL(`../site/accueil/${chemin}`, import.meta.url), "utf8");
  for (const [anglaise, francaise] of [["access-virtual-private-network", "acces-reseau-prive-virtuel"], ["access-internet", "acces-internet"], ["access-custom-domain", "acces-domaine-personnalise"]]) {
    for (const [chemin, langue, autre, retour] of [[`${anglaise}.html`, "en-US", `fr/${francaise}.html`, ""], [`fr/${francaise}.html`, "fr-CA", `../${anglaise}.html`, "../"]]) {
      const page = lirePage(chemin);
      assert.ok(page.includes(`<html lang="${langue}"`), chemin);
      assert.doesNotMatch(page, /<script|<style|\sstyle=/, chemin); // la page refuse les scripts et les styles en ligne
      assert.ok(page.includes(`href="${autre}"`), chemin);
      assert.ok(page.includes(`href="${retour}accueil.css"`), chemin);
      assert.ok(scripts["page-accueil"].includes(`site/accueil/${chemin} `), chemin);
      assert.ok(lirePage(langue === "fr-CA" ? "fr/index.html" : "index.html").includes(`href="${chemin.replace("fr/", "")}"`), `${chemin} : la page d'accueil y mène`);
      const accueil = lirePage(langue === "fr-CA" ? "fr/index.html" : "index.html");
      for (const commun of [/<footer[^]*<\/footer>/, /<a [^>]*>Documentation<\/a>/]) assert.equal(page.match(commun)?.[0], accueil.match(commun)[0], `${chemin} : la navigation est celle de l'accueil`);
      assert.equal(page.match(/<nav class="types"[^]*?<\/nav>/)[0].match(/<a /g).length, 3, chemin);
      assert.ok(page.includes(`href="${chemin.replace("fr/", "")}" aria-current="page"`), chemin);
    }
  }
});
