// Conseil pour le disque qui contient les notes du serveur, selon son système. Portulan ne le chiffre pas à la place de la personne et fonctionne sans ce chiffrement.
import { t } from "./langue.js";

const CONSEILS = {
  darwin: t("Vous pouvez activer FileVault, sous «\u00a0Confidentialité et sécurité\u00a0»."),
  win32: t("Vous pouvez activer «\u00a0Chiffrement de l'appareil\u00a0» ou BitLocker."), // le nom et la présence du réglage dépendent de l'édition de Windows et de l'appareil
  linux: t("Sous Linux, vous choisissez le chiffrement à l'installation du système."),
};
const OUTILS = { darwin: "FileVault", win32: "BitLocker" };

// estLocal : le serveur est sur cet appareil. Les réglages d'un autre appareil ne s'ouvrent pas d'ici, et Linux n'en a aucun pour un système déjà installé.
export function conseillerChiffrement({ estChiffre, estEnAttente, systeme }, estLocal) {
  const appareil = estLocal ? t("cet appareil") : t("l'ordinateur du serveur");
  const conseil = estLocal || systeme === "linux" ? CONSEILS[systeme] : undefined;
  const risque = t`Les notes du groupe sont lisibles si ${appareil} est volé.`;
  return {
    texte: estEnAttente ? `${risque} ${t("Windows n'a pas terminé le chiffrement et peut demander un compte Microsoft.")}`
      : estChiffre === false ? `${risque} ${conseil ?? t`Vous pouvez activer ${OUTILS[systeme] ?? t("le chiffrement du système")} sur ${appareil}.`}`
      : t("Portulan n'a pas pu confirmer l'état du chiffrement."),
    information: t`Le chiffrement du disque est conseillé, mais pas obligatoire. Si une organisation gère ${appareil}, elle gère aussi ce réglage.`, // la personne n'a pas toujours le droit de le changer
    aReglages: estLocal && ["darwin", "win32"].includes(systeme),
  };
}

// Le même conseil en une phrase, pour l'installation du serveur sur un disque non chiffré.
export const rediger = () => t("Il est recommandé de chiffrer le disque où est installé le serveur.");
