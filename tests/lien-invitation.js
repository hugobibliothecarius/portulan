// Vérifie le lien d'une invitation : ce qu'il contient, et ce que l'application refuse.
import { test } from "node:test";
import assert from "node:assert/strict";
import { afficherAdresse, corrigerAdresse, creerLien, estLocale, lireLien } from "../src/shared/lien-invitation.js";

const INVITATION = { serveur: "wss://archives.exemple.ts.net", code: "k7Q-mR_2" };

test("le lien donne l'adresse du serveur et le code, que le site de la page ne reçoit pas", () => {
  const lien = creerLien(INVITATION);
  assert.deepEqual(lireLien(` ${lien}\n`), INVITATION);
  const { pathname, search } = new URL(lien);
  assert.ok(!`${pathname}${search}`.includes(INVITATION.code));
});

test("le lien conserve son secret, lui aussi après « # », et la page Web le transmet à l'application", () => {
  const avecSecret = { ...INVITATION, secret: "s_-9" };
  const { hash, pathname, search } = new URL(creerLien(avecSecret));
  assert.ok(hash.includes("secret=s_-9") && !`${pathname}${search}`.includes("s_-9"));
  assert.deepEqual(lireLien(creerLien(lireLien(creerLien(avecSecret)))), avecSecret);
});

test("un autre texte, ou un serveur sans connexion chiffrée, est refusé", () => {
  const avec = (serveur) => creerLien({ serveur, code: "abc" });
  for (const texte of ["", "abc", "https://exemple.org/", "https://exemple.org/#abc", avec(""), avec("ws://exemple.org"), avec("https://exemple.org"), avec("file:///etc"), avec("wss://alice@exemple.org"), creerLien({ serveur: INVITATION.serveur, code: "" })]) assert.equal(lireLien(texte), null, texte);
  assert.deepEqual(lireLien(avec("ws://127.0.0.1:4321")), { serveur: "ws://127.0.0.1:4321", code: "abc" }, "un serveur de cet appareil");
});

test("une adresse locale est reconnue", () => {
  assert.deepEqual(["ws://127.0.0.1:4321", "ws://localhost:1", "wss://archives.exemple.ts.net", ""].map(estLocale), [true, true, false, false]);
});

test("une adresse publique est corrigée, et une adresse qui ne mène pas à un serveur public est refusée", () => {
  for (const texte of ["archives.exemple.ts.net", "https://archives.exemple.ts.net/", "WSS://Archives.exemple.ts.net"]) assert.equal(corrigerAdresse(texte), "wss://archives.exemple.ts.net", texte);
  assert.equal(corrigerAdresse("https://exemple.org:8443"), "wss://exemple.org:8443");
  for (const texte of ["", "archives", "http://exemple.org", "https://127.0.0.1", "https://exemple.org/page", "https://alice@exemple.org", "https://exemple.org/#a", "deux mots"]) assert.equal(corrigerAdresse(texte), null, texte);
  assert.equal(afficherAdresse("wss://exemple.org"), "https://exemple.org");
});
