// Page Web que le lien d'une invitation ouvre dans un navigateur. Le lien est après « # » : le navigateur ne le transmet pas au site.
// La page demande au serveur du groupe ce que contient l'invitation. Un serveur éteint n'empêche ni l'installation ni l'ouverture de Portulan.
import { creerLien, estLocale, LIEN_APPLICATION, lireLien } from "../src/shared/lien-invitation.js";
import { choisirLangue } from "../src/shared/langue.js";
import { decrireLien, lireTextes } from "./textes.js";

const VERSIONS = "https://api.github.com/repos/portulan-org/portulan/releases/latest";
const INSTALLATEURS = { macos: /^Portulan-.*\.dmg$/, windows: /^Portulan-.*\.exe$/ };
const DELAI = 8_000;
const LANGUE = choisirLangue(navigator.languages); // le navigateur l'envoie aussi au serveur du groupe, qui répond dans cette langue
const TEXTES = lireTextes(LANGUE);
const trouver = (id) => document.getElementById(id);

const demander = (adresse, options) => fetch(adresse, { ...options, referrerPolicy: "no-referrer", signal: AbortSignal.timeout(DELAI) });

// Retourne { statut, contenu }, ou undefined si le serveur ne répond pas. Un serveur sans adresse publique n'est pas demandé : il est sur un autre appareil.
async function lireInvitation({ serveur, code }) {
  if (estLocale(serveur)) return undefined;
  try {
    const reponse = await demander(new URL("/invitation", serveur.replace(/^ws/, "http")), { method: "POST", body: JSON.stringify({ code }) });
    return { statut: reponse.status, contenu: await reponse.json() };
  } catch {
    return undefined;
  }
}

function afficher({ titre, message, etape, estOuvrable }) {
  document.title = titre === "Portulan" ? titre : `${titre} – Portulan`;
  trouver("titre").textContent = titre;
  trouver("message").textContent = message;
  trouver("installer").hidden = etape === undefined;
  trouver("joindre").hidden = !etape;
  trouver("etape").textContent = etape ?? "";
  trouver("ouvrir").hidden = !estOuvrable;
}

// Sans installateur unique pour un système, le bouton mène à la page de la dernière version.
async function relierInstallateurs() {
  try {
    const { assets = [] } = await (await demander(VERSIONS)).json();
    for (const [id, forme] of Object.entries(INSTALLATEURS)) {
      const [fichier, ...autres] = assets.filter(({ name }) => forme.test(name));
      if (fichier && autres.length === 0) trouver(id).href = fichier.browser_download_url;
    }
  } catch { /* le lien de départ demeure */ }
}

async function charger() {
  const lien = lireLien(location.href);
  if (!lien) return afficher(decrireLien(null, LANGUE));
  trouver("ouvrir").href = `${LIEN_APPLICATION}${new URL(creerLien(lien)).hash}`;
  trouver("copie").textContent = "";
  afficher(decrireLien(await lireInvitation(lien), LANGUE));
}
trouver("copier").addEventListener("click", async () => {
  await navigator.clipboard.writeText(creerLien(lireLien(location.href)));
  trouver("copie").textContent = TEXTES.copie;
});
window.addEventListener("hashchange", charger); // un autre lien, collé dans le même onglet
document.documentElement.lang = LANGUE === "en" ? "en-US" : "fr-CA";
for (const element of document.querySelectorAll("[data-texte]")) element.textContent = TEXTES[element.dataset.texte];
charger();
relierInstallateurs();
