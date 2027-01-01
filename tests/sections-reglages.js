import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adresserActivite, adresserProjet, adresserReglages, adresserSection, REGLAGES, REGLAGES_EQUIPE } from "../src/shared/adresses.js";
import { adresserAutreSection, adresserEspaceRegle, adresserService, choisirSection, lireChamp, lireEspace, lireSection, lireService, suivreSurPlace } from "../src/renderer/section-affichee.js";

const lireRecherche = (adresse) => adresse.slice(adresse.indexOf("?"));
const listerCles = (page) => [...readFileSync(new URL(`../src/renderer/${page}`, import.meta.url), "utf8").matchAll(/<section[^>]* data-section="([^"]+)"/g)].map(([, cle]) => cle);

test("L'adresse donne la section, et un avis d'erreur mène à celle de l'activité", () => {
  assert.equal(lireSection(""), undefined);
  assert.equal(lireSection(lireRecherche(adresserSection(REGLAGES, "raccourcis"))), "raccourcis");
  for (const type of ["synchronisation", "sauvegarde"]) assert.ok(listerCles(REGLAGES).includes(lireSection(lireRecherche(adresserActivite(type)))), type);
  assert.equal(lireSection(lireRecherche(adresserReglages(adresserProjet("budget"), "historique"))), "historique");
});
test("Une autre section conserve la note affichée, mais non l'activité demandée", () => {
  assert.equal(adresserAutreSection("?id=budget&note=n1&reglages=oui", "acces"), "?id=budget&note=n1&reglages=oui&section=acces");
  assert.equal(adresserAutreSection("?section=sauvegarde&activite=sauvegarde", "apparence"), "?section=apparence");
});
test("Un espace a sa propre adresse, dans la section « Espaces », et le menu revient à la liste", () => {
  const adresse = adresserEspaceRegle("projets");
  assert.deepEqual([lireSection(adresse), lireEspace(adresse)], ["espaces", "projets"]);
  assert.ok(listerCles(REGLAGES_EQUIPE).includes("espaces"));
  assert.equal(lireEspace("?section=espaces"), undefined);
  assert.equal(adresserAutreSection(adresse, "espaces"), "?section=espaces");
});
test("Un champ a sa propre adresse, dans celle de son espace", () => {
  const adresse = adresserEspaceRegle("projets", "etat");
  assert.deepEqual([lireSection(adresse), lireEspace(adresse), lireChamp(adresse)], ["espaces", "projets", "etat"]);
  assert.equal(lireChamp(adresserEspaceRegle("projets")), undefined);
  assert.equal(adresserAutreSection(adresse, "membres"), "?section=membres");
});
test("Un service a sa propre adresse, et la page des réglages contient un lien vers chacun", () => {
  const page = readFileSync(new URL(`../src/renderer/${REGLAGES}`, import.meta.url), "utf8");
  for (const service of ["onedrive", "icloud", "things", "github"]) {
    const adresse = adresserService(service);
    assert.deepEqual([lireSection(adresse), lireService(adresse)], ["integrations", service]);
    assert.ok(page.includes(`href="${adresse.replace("&", "&amp;")}"`), service);
  }
  assert.equal(adresserAutreSection(adresserService("github"), "integrations"), "?section=integrations");
});
test("Un clic suit un lien sur place, sauf avec une touche qui l'ouvre ailleurs", () => {
  const lien = new EventTarget();
  let suivis = 0;
  suivreSurPlace(lien, () => { suivis += 1; });
  const cliquer = (touches) => lien.dispatchEvent(Object.assign(new Event("click", { cancelable: true }), touches)); // faux si le lien n'est pas suivi par le navigateur
  assert.equal(cliquer({}), false);
  assert.equal(cliquer({ metaKey: true }), true);
  assert.equal(suivis, 1);
});
test("Une section absente est remplacée par la première", () => {
  assert.equal(choisirSection(["acces", "historique"], "historique"), "historique");
  assert.equal(choisirSection(["acces", "historique"], "zone-dangereuse"), "acces");
  assert.equal(choisirSection(["acces", "historique"], undefined), "acces");
});
test("Chaque section des pages « Réglages » a une clé différente", () => {
  for (const page of [REGLAGES, REGLAGES_EQUIPE]) {
    const cles = listerCles(page);
    assert.equal(new Set(cles).size, cles.length);
    assert.equal(readFileSync(new URL(`../src/renderer/${page}`, import.meta.url), "utf8").match(/<section(?![^>]*id="absence")/g).length, cles.length, page);
  }
});

test("une ancienne adresse de la section « Serveur » mène à « Général », qui contient le serveur", () => {
  const cles = listerCles("reglages-equipe.html");
  assert.equal(choisirSection(cles, lireSection("?section=serveur")), "identification");
  assert.match(readFileSync(new URL("../src/renderer/reglages-equipe.html", import.meta.url), "utf8"), /data-section="identification">(?:(?!<\/section>)[^])*id="serveur"/);
});
