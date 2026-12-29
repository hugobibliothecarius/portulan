// Vérifie la configuration des installateurs : une même identité partout, et des fichiers présents.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { parse } from "yaml";
import { LIEN_APPLICATION } from "../src/shared/lien-invitation.js";

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");
const reglages = parse(lire("electron-builder.yml"));

test("Windows reçoit le même identifiant de l'installateur et de l'application", () => {
  assert.ok(lire("src/main/principal.js").includes(`app.setAppUserModelId("${reglages.appId}")`));
});

test("les liens de l'application sont ceux que l'installateur déclare", () => {
  assert.deepEqual(reglages.protocols.schemes, [new URL(LIEN_APPLICATION).protocol.slice(0, -1)]);
});

test("chaque icône est présente, version sombre comprise", () => {
  for (const { icon } of [reglages.mac, reglages.win]) assert.ok(existsSync(new URL(`../${icon}`, import.meta.url)), icon);
  const { groups } = JSON.parse(lire("installateur/icone.icon/icon.json"));
  const images = groups.flatMap(({ layers }) => layers).flatMap((couche) => couche["image-name-specializations"]).map(({ value }) => value);
  assert.deepEqual([...new Set(images)].sort(), readdirSync(new URL("../installateur/icone.icon/Assets", import.meta.url)).sort());
});
