// Vérifie les étapes d'une mise à jour avec un outil simulé : rien n'est téléchargé.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setImmediate as attendre } from "node:timers/promises";
import { ouvrirMiseAJour } from "../src/main/mise-a-jour.js";
import { A_JOUR, decrireMiseAJour, decrireServeur, DISPONIBLE, ECHEC, EN_COURS, precede, PRETE } from "../src/shared/nouvelle-version.js";

// reponses : version trouvée à chaque vérification. undefined : aucune nouvelle version. null : erreur, comme hors ligne.
function preparer(...reponses) {
  const etapes = [];
  const outil = Object.assign(new EventEmitter(), {
    verifications: 0, installations: [], telechargement: Promise.withResolvers(),
    async checkForUpdates() {
      const version = reponses[Math.min(outil.verifications++, reponses.length - 1)];
      if (version === null) throw new Error("hors ligne");
      return { isUpdateAvailable: version !== undefined, updateInfo: { version: version ?? "0.0.1" } };
    },
    downloadUpdate: () => outil.telechargement.promise,
    quitAndInstall: (...options) => outil.installations.push(options),
  });
  const miseAJour = ouvrirMiseAJour({ outil, surChangement: ({ etape, version }) => etapes.push([etape, version]) });
  return { outil, miseAJour, etapes };
}

test("une version est annoncée, puis téléchargée et installée à la demande seulement", async () => {
  const { outil, miseAJour, etapes } = preparer("0.1.0");
  await attendre();
  assert.deepEqual([outil.autoDownload, outil.autoInstallOnAppQuit], [false, true]);
  miseAJour.redemarrer({ relancer: true });
  assert.deepEqual(outil.installations, [], "rien n'est encore téléchargé");
  const fin = miseAJour.telecharger();
  miseAJour.telecharger();
  await miseAJour.verifier();
  assert.equal(outil.verifications, 1, "aucune vérification pendant le téléchargement");
  outil.telechargement.resolve();
  await fin;
  assert.equal(miseAJour.redemarrer({ relancer: true }), true);
  assert.deepEqual(outil.installations, [[true, true]]);
  assert.deepEqual(etapes, [[DISPONIBLE, "0.1.0"], [EN_COURS, "0.1.0"], [PRETE, "0.1.0"]]);
});

test("une installation refusée est signalée, par exemple sans le mot de passe demandé sous Linux", async (t) => {
  t.mock.method(console, "error", () => {});
  const { outil, miseAJour } = preparer("0.1.0");
  await attendre();
  outil.telechargement.resolve();
  await miseAJour.telecharger();
  outil.quitAndInstall = () => outil.emit("error", new Error("refus"));
  assert.equal(miseAJour.redemarrer({ relancer: false }), false);
});

test("un téléchargement interrompu est annoncé, et un nouvel essai est offert", async () => {
  const { outil, miseAJour, etapes } = preparer("0.1.0");
  await attendre();
  outil.telechargement.reject(new Error("coupure"));
  await miseAJour.telecharger();
  await miseAJour.verifier();
  assert.deepEqual(miseAJour.lire(), { etape: ECHEC, version: "0.1.0" }, "la vérification suivante conserve l'erreur");
  outil.telechargement = { promise: Promise.resolve() };
  await miseAJour.telecharger();
  assert.deepEqual(etapes.map(([etape]) => etape), [DISPONIBLE, EN_COURS, ECHEC, EN_COURS, PRETE]);
});

test("hors ligne, rien n'est annoncé, et la vérification reprend avec la connexion", async () => {
  const { outil, miseAJour, etapes } = preparer(null, undefined);
  await attendre();
  assert.deepEqual([miseAJour.lire(), etapes], [{}, []]);
  await miseAJour.reprendre();
  assert.equal(miseAJour.lire().etape, A_JOUR);
  await miseAJour.reprendre();
  assert.equal(outil.verifications, 2, "aucune vérification de plus quand la dernière a réussi");
});

test("sans source de versions, rien n'est demandé", async () => {
  const miseAJour = ouvrirMiseAJour({ outil: undefined, surChangement: () => assert.fail() });
  await miseAJour.telecharger();
  miseAJour.redemarrer({ relancer: true });
  assert.equal(decrireMiseAJour(miseAJour.lire()), "");
});

test("les versions sont comparées par nombre", () => {
  for (const [a, b, attendu] of [["0.9.0", "0.10.0", true], ["0.10.0", "0.9.0", false], ["1.0.0", "1.0.0", false], ["0.1.9", "1.0.0", true]]) assert.equal(precede(a, b), attendu, `${a}, ${b}`);
});

test("un serveur plus ancien est annoncé seulement au propriétaire et aux administrateurs", () => {
  assert.equal(decrireServeur("0.0.1", "0.1.0", "proprietaire"), "Serveur à mettre à jour : la version du serveur (0.0.1) est antérieure à celle de l'application (0.1.0).");
  assert.equal(decrireServeur(null, "0.1.0", "administrateur"), "Serveur à mettre à jour : la version du serveur est antérieure à celle de l'application (0.1.0).", "un serveur qui ne donne pas sa version");
  for (const [serveur, role] of [["0.0.1", "membre"], ["0.0.1", undefined], ["0.1.0", "proprietaire"], ["0.2.0", "proprietaire"], [undefined, "proprietaire"]]) assert.equal(decrireServeur(serveur, "0.1.0", role), "");
});

test("à l'arrêt de Windows, une version téléchargée n'est pas installée", async () => {
  const { outil, miseAJour } = preparer("0.1.0");
  await attendre();
  miseAJour.reporter();
  assert.equal(outil.autoInstallOnAppQuit, false);
});
