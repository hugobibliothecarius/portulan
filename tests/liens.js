// Vérifie le nom des liens d'un projet et les adresses qu'une note peut ouvrir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { estPermise, nommerAdresse, regrouperLiens } from "../src/shared/liens.js";

const onedrive = "https://exemple-my.sharepoint.com/personal/dossier";
const teams = "https://teams.microsoft.com/l/channel/1";

const cas = [
  ["aucune propriété", {}, []],
  ["OneDrive et Teams dans Infonuagique", { dossiers_en_ligne: ["https://exemple.org/dossier", teams, onedrive] },
    [["Infonuagique", "https://exemple.org/dossier", teams, onedrive]]],
  ["domaine qui imite un service", { dossiers_en_ligne: ["https://teams.microsoft.com.exemple.org/a"], code: ["https://fauxgithub.com/a"] },
    [["Infonuagique", "https://teams.microsoft.com.exemple.org/a"], ["Code", "https://fauxgithub.com/a"]]],
  ["propriété teams après dossiers_en_ligne, sans doublon", { teams: ["msteams:/l/1", teams], dossiers_en_ligne: [teams] }, [["Infonuagique", teams, "msteams:/l/1"]]],
  ["ordre fixe", { taches: ["things:///show?id=1"], zotero: ["zotero://select/1"], code: ["https://gitlab.com/a", "https://github.com/a/b"], teams: [teams] },
    [["Infonuagique", teams], ["GitHub", "https://github.com/a/b"], ["Code", "https://gitlab.com/a"], ["Zotero", "zotero://select/1"], ["Things", "things:///show?id=1"]]],
  ["Things et Zotero", { zotero: ["zotero://select/1"], taches: ["things:///show?id=1"] },
    [["Zotero", "zotero://select/1"], ["Things", "things:///show?id=1"]]],
  ["même répertoire GitHub écrit de trois façons",
    { code: ["https://github.com/Exemple/Outil"], repertoires_github: ["https://github.com/exemple/outil.git", "http://www.github.com/exemple/outil/", "https://github.com/exemple/site"] },
    [["GitHub", "https://github.com/Exemple/Outil", "https://github.com/exemple/site"]]],
  ["code hors de GitHub", { code: ["https://gitlab.com/exemple/outil"] }, [["Code", "https://gitlab.com/exemple/outil"]]],
];
for (const [nom, proprietes, attendu] of cas) test(nom, () =>
  assert.deepEqual(regrouperLiens(proprietes), attendu.map(([titre, ...adresses]) => ({ titre, adresses }))));

const permises = ["https://exemple.org", "http://exemple.org", "mailto:alice@exemple.org", "things:///show?id=1", "zotero://select/1", "msteams:/l/1"];
const refusees = ["file:///etc/passwd", "javascript:alert(1)", "data:text/html,a", "vbscript:a", "smb://exemple.org/a", "ms-msdt:/id", "exemple.org", ""];
for (const adresse of permises) test(`adresse ouverte : ${adresse}`, () => assert.equal(estPermise(adresse), true));
for (const adresse of refusees) test(`adresse refusée : ${adresse || "vide"}`, () => assert.equal(estPermise(adresse), false));

test("nom d'une adresse dans un menu", () => {
  assert.equal(nommerAdresse("https://github.com/exemple/outil/"), "outil");
  assert.equal(nommerAdresse("https://exemple.org/R%C3%A9union?web=1"), "Réunion");
  assert.equal(nommerAdresse("https://exemple.org/100%"), "100%");
});
