// Versions de l'application et du serveur : étapes d'une mise à jour, et textes de leurs avis. Ce module est sans interface : les pages, le processus principal et les tests le lisent.
import { t } from "./langue.js";
export const [A_JOUR, DISPONIBLE, EN_COURS, PRETE, ECHEC] = ["a-jour", "disponible", "en-cours", "prete", "echec"];

// Texte de l'avis, ou une chaîne vide si l'application est à jour ou si aucune vérification n'a réussi.
const TEXTES = {
  [DISPONIBLE]: (version) => t`La version ${version} de Portulan est disponible.`,
  [EN_COURS]: (version) => t`Téléchargement de la version ${version} de Portulan en cours.`,
  [PRETE]: (version) => t`La version ${version} de Portulan est prête. Quittez l'application pour terminer l'installation.`,
  [ECHEC]: (version) => t`Le téléchargement de la version ${version} s'est arrêté. Vous pouvez continuer à utiliser l'application ou réessayer plus tard.`,
};
export const decrireMiseAJour = ({ etape, version } = {}) => TEXTES[etape]?.(version) ?? "";

// Vrai si la version a, comme « 0.2.0 », précède la version b.
export function precede(a, b) {
  const [premiers, seconds] = [a, b].map((version) => version.split(".").map(Number));
  const rang = premiers.findIndex((nombre, position) => nombre !== seconds[position]);
  return rang !== -1 && premiers[rang] < seconds[rang];
}

// Avis d'un serveur plus ancien que l'application, pour les personnes qui dirigent le groupe. serveur : sa version, null s'il ne la donne pas encore, ou undefined s'il n'a pas répondu.
export function decrireServeur(serveur, application, role) {
  if (serveur === undefined || !["proprietaire", "administrateur"].includes(role)) return "";
  if (serveur !== null && !precede(serveur, application)) return "";
  return t`Serveur à mettre à jour : la version du serveur${serveur ? ` (${serveur})` : ""} est antérieure à celle de l'application (${application}).`;
}
