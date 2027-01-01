// Vérifie le serveur en arrière-plan : le choix de la personne est conservé, et l'icône offre les bonnes commandes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decrireMenu, ouvrirArrierePlan, reglerSessionLinux } from "../src/main/arriere-plan.js";

const DEPART = { actif: false, eveil: false, avisMontre: false };

function preparer(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const appliques = [];
  const ouvrir = () => ouvrirArrierePlan({ chemin: join(dossier, "arriere-plan.json"), appliquer: (...etats) => appliques.push(etats) });
  return { ouvrir, appliques };
}

test("l'arrière-plan est désactivé au départ, et le choix est conservé", (t) => {
  const { ouvrir, appliques } = preparer(t);
  const arrierePlan = ouvrir();
  assert.deepEqual(arrierePlan.lire(), DEPART);
  arrierePlan.choisir({ actif: true });
  arrierePlan.choisir({ eveil: true });
  arrierePlan.noterAvis();
  assert.deepEqual(ouvrir().lire(), { actif: true, eveil: true, avisMontre: true });
  assert.deepEqual(appliques[0], [{ ...DEPART, actif: true }, DEPART]);
});

test("sans arrière-plan, l'appareil n'est pas maintenu en éveil", (t) => {
  const arrierePlan = preparer(t).ouvrir();
  arrierePlan.choisir({ eveil: true });
  assert.deepEqual(arrierePlan.lire(), DEPART);
  arrierePlan.choisir({ actif: true, eveil: true });
  arrierePlan.choisir({ actif: false });
  assert.deepEqual(arrierePlan.lire(), DEPART);
});

test("l'arrière-plan est désactivé quand l'appareil n'a plus aucun serveur", (t) => {
  const { ouvrir, appliques } = preparer(t);
  const arrierePlan = ouvrir();
  arrierePlan.suivreServeurs(0);
  assert.equal(appliques.length, 0);
  arrierePlan.choisir({ actif: true });
  arrierePlan.suivreServeurs(1);
  assert.equal(arrierePlan.lire().actif, true);
  arrierePlan.suivreServeurs(0);
  assert.equal(arrierePlan.lire().actif, false);
});

test("sous Linux, l'ouverture avec la session est un fichier de la personne", (t) => {
  const reglages = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(reglages, { recursive: true }));
  const chemin = join(reglages, "autostart", "portulan.desktop");
  const executable = "/opt/Portulan/portulan";
  reglerSessionLinux(false, { reglages, executable }); // rien à retirer
  reglerSessionLinux(true, { reglages, executable });
  assert.match(readFileSync(chemin, "utf8"), /^TryExec=\/opt\/Portulan\/portulan\nExec="\/opt\/Portulan\/portulan" --session$/m);
  reglerSessionLinux(false, { reglages, executable });
  assert.equal(existsSync(chemin), false);
});

test("le menu offre chaque groupe, l'arrêt des serveurs et une version téléchargée", () => {
  const [atelier, boreal] = [{ cle: "a", nom: "Atelier" }, { cle: "b", nom: "Boréal" }];
  assert.deepEqual(decrireMenu({ groupes: [boreal, atelier] }), [
    { titre: "Serveurs actifs" }, { titre: "Atelier", action: "ouvrir", cle: "a" }, { titre: "Boréal", action: "ouvrir", cle: "b" }, {}, { titre: "Arrêter les serveurs", action: "quitter" },
  ]);
  assert.deepEqual(decrireMenu({ groupes: [atelier], version: "0.2.0" }).map(({ titre }) => titre), ["Serveur actif", "Atelier", undefined, "Redémarrer pour installer la version 0.2.0", "Arrêter le serveur"]);
});
