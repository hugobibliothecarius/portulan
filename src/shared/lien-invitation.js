// Lien d'une invitation : l'adresse d'une page Web, puis, après « # », l'adresse du serveur et le code. Un navigateur ne transmet pas au site ce qui suit « # » : le code demeure sur l'appareil.
// Ce fichier est employé par l'application et ses tests : il ne contient rien qui dépend d'une page ni d'Electron.
import { t } from "./langue.js";
const PAGE_INVITATION = "https://portulan.org/invitation/";
export const LIEN_APPLICATION = "portulan://joindre/"; // ouvre l'application installée, avec les mêmes valeurs après « # »
export const ADRESSE_REFUSEE = t("Cette adresse n'est pas celle d'un serveur. Exemple : https://groupe.exemple.org");
const LOCALES = ["127.0.0.1", "localhost", "[::1]"];

// serveur : adresse « ws: » ou « wss: ».
export const creerLien = ({ serveur, code }) => `${PAGE_INVITATION}#${new URLSearchParams({ serveur, code })}`;

// Vrai pour une adresse que seul cet appareil peut joindre.
export const estLocale = (serveur) => LOCALES.includes(URL.parse(serveur)?.hostname);

// Adresse publique que la personne a écrite, avec ou sans « https:// ». Retourne l'adresse du serveur, « wss: », ou null si le texte n'en est pas une.
export function corrigerAdresse(texte) {
  const adresse = URL.parse(/^[a-z]+:\/\//i.test(texte) ? texte : `https://${texte}`);
  if (!adresse || !["https:", "wss:"].includes(adresse.protocol) || !adresse.hostname.includes(".") || adresse.username || adresse.pathname !== "/" || adresse.search || adresse.hash || estLocale(adresse.href)) return null;
  return `wss://${adresse.host}`;
}
// La même adresse, telle que la personne la lit dans la configuration de son serveur.
export const afficherAdresse = (serveur) => serveur.replace(/^wss:/, "https:");

// Vrai pour l'adresse d'un serveur que l'application peut employer. Hors de cet appareil, la connexion est toujours chiffrée.
export function estAdresseServeur(texte) {
  const adresse = typeof texte === "string" ? URL.parse(texte) : null;
  return Boolean(adresse) && !adresse.username && (adresse.protocol === "wss:" || (adresse.protocol === "ws:" && estLocale(adresse.href)));
}

// Retourne { serveur, code }, ou null si le texte n'est pas le lien d'une invitation.
export function lireLien(texte) {
  const { hash } = URL.parse(texte.trim()) ?? {};
  if (!hash) return null;
  const valeurs = new URLSearchParams(hash.slice(1));
  const code = valeurs.get("code");
  const serveur = valeurs.get("serveur");
  if (!code || !estAdresseServeur(serveur)) return null;
  return { serveur: new URL(serveur).href.replace(/[?#].*$/, "").replace(/\/$/, ""), code };
}
