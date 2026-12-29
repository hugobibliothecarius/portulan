// Vérifie que l'exécutable du serveur démarre et répond. Le test est ignoré tant que l'exécutable n'est pas créé.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 4397;
const NOM = process.platform === "win32" ? "portulan-serveur.exe" : "portulan-serveur";
const EXECUTABLE = join(import.meta.dirname, "..", "executables", NOM);

// D'autres messages, comme « Données créées », précèdent l'ouverture du port.
async function attendrePret(sortie) {
  let recu = "";
  for await (const texte of sortie.setEncoding("utf8").iterator({ destroyOnReturn: false })) {
    recu += texte;
    if (recu.includes("Serveur prêt")) return;
  }
  throw new Error("L'exécutable n'a pas annoncé qu'il est prêt");
}

test("l'exécutable contient les licences de Portulan, de Node.js et des bibliothèques", { skip: !existsSync(EXECUTABLE) }, () => {
  const textes = execFileSync(EXECUTABLE, ["licences"], { encoding: "utf8", maxBuffer: 10_000_000 });
  for (const nom of ["Portulan", "Node.js", "@hocuspocus/server", "yjs", "yaml", "fflate"]) assert.ok(textes.includes(`==== ${nom}`), nom);
});

test("l'exécutable démarre et répond", { skip: !existsSync(EXECUTABLE), timeout: 30_000 }, async () => {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  const env = { ...process.env, PORT, DONNEES: dossier };
  const serveur = spawn(EXECUTABLE, [], { env }); // premier lancement : le dossier est vide
  try {
    await Promise.race([
      attendrePret(serveur.stdout),
      once(serveur, "exit").then(() => { throw new Error("L'exécutable s'est arrêté"); }),
    ]);
    const reponse = await fetch(`http://127.0.0.1:${PORT}`);
    assert.match(await reponse.text(), /Hocuspocus/);
    const refus = await fetch(`http://127.0.0.1:${PORT}/projets`, { headers: { Authorization: "Bearer inconnu" } });
    assert.equal(refus.status, 401);
    const [, jeton] = execFileSync(EXECUTABLE, ["inviter", "Zoé Côté"], { env, encoding: "utf8" }).match(/Jeton : (\w+)/);
    const acces = await fetch(`http://127.0.0.1:${PORT}/projets`, { headers: { Authorization: `Bearer ${jeton}` } });
    const { nom, projets } = await acces.json();
    assert.deepEqual({ nom, projets }, { nom: "Zoé Côté", projets: [] });
  } finally {
    if (serveur.exitCode === null) {
      serveur.kill();
      await once(serveur, "exit");
    }
    rmSync(dossier, { recursive: true });
  }
});
