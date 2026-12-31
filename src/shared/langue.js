// Langue de l'écran, choisie par chaque personne : « fr » ou « en ». Le code contient les textes français, et anglais.js leur traduction.
// Une valeur écrite dans un fichier ou dans un registre n'est jamais traduite : seul son affichage l'est.
import { ANGLAIS } from "./anglais.js";

export const LANGUES = [{ cle: "fr", nom: "Français" }, { cle: "en", nom: "English" }];
export const estLangue = (cle) => LANGUES.some((langue) => langue.cle === cle);
// D'après les langues préférées du système, dans l'ordre : la première que Portulan offre, sinon l'anglais.
export const choisirLangue = (preferees = []) => preferees.map((langue) => langue.slice(0, 2).toLowerCase()).find(estLangue) ?? "en";

// Une page reçoit la langue de son pont, avant de charger ses textes. La page exportée en PDF n'a pas de pont : elle la reçoit dans son adresse. L'application la règle au lancement, et le serveur la lit pour chaque demande.
const depart = globalThis.window?.pont?.langue ?? new URLSearchParams(globalThis.location?.search ?? "").get("langue") ?? "fr";
let lire = () => depart;
export const suivreLangue = (lecture) => { lire = lecture; };
export const lireLangue = () => lire();
export const estAnglais = () => lire() === "en";
// Langue des dates, des nombres et de l'ordre alphabétique.
export const lireRegion = () => (estAnglais() ? "en-US" : "fr-CA");

// Traduit un texte : t("Fermer"), ou t`${nombre} notes`, dont la clé est « {} notes ». Un texte absent d'anglais.js est retourné tel quel.
// Dans la traduction, « {} » reçoit les valeurs dans l'ordre, et « {1} », la deuxième. Une fonction les reçoit toutes, pour un pluriel par exemple.
export function t(texte, ...valeurs) {
  const morceaux = Array.isArray(texte) ? texte : undefined;
  if (!estAnglais()) return morceaux ? String.raw({ raw: morceaux }, ...valeurs) : texte;
  const cle = morceaux ? morceaux.join("{}") : texte;
  const traduit = Object.hasOwn(ANGLAIS, cle) ? ANGLAIS[cle] : undefined;
  if (traduit === undefined) return morceaux ? String.raw({ raw: morceaux }, ...valeurs) : texte;
  if (typeof traduit === "function") return traduit(...valeurs);
  let rang = 0;
  return valeurs.length === 0 ? traduit : traduit.replace(/\{(\d*)\}/g, (_, place) => valeurs[place === "" ? rang++ : Number(place)]);
}

// Un même mot français a parfois deux traductions, selon l'endroit : dans("menu", "Annuler") donne « Undo », et t("Annuler"), « Cancel ». La clé d'anglais.js est « menu : Annuler ».
export function dans(contexte, texte) {
  const cle = `${contexte} : ${texte}`;
  return estAnglais() && Object.hasOwn(ANGLAIS, cle) ? ANGLAIS[cle] : texte;
}
// Exécute une action dans une langue donnée, sans attente : ce qu'un fichier du groupe contient ne dépend pas de la langue de la personne.
export function parler(langue, action) {
  const avant = lire;
  lire = () => langue;
  try { return action(); } finally { lire = avant; }
}
