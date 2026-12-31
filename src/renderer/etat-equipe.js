// Ce que les pages « Groupe » et « Réglages » de l'équipe ont en commun : l'ordre des membres, et le message qui remplace une équipe indisponible.
import { lireLangue, t } from "../shared/langue.js";
import { trouver } from "./commun.js";
import { ACCES_EXPIRE, ROLES_EQUIPE } from "../shared/libelles.js";
import { creerSigne } from "./pictogrammes.js";

// L'appareil n'a plus accès au groupe.
export const RETRAITS = {
  retire: [t("Vous n'êtes plus membre de ce groupe"), t("Les notes du groupe sont supprimées de cet appareil, mais demeurent sur le serveur. Vos autres notes demeurent sur cet appareil.")],
  appareil: [t("Cet appareil n'est plus lié à votre profil"), t("Les notes du groupe sont supprimées de cet appareil, mais demeurent sur le serveur. Vos autres notes demeurent sur cet appareil.")],
  groupe: [t("Ce groupe a été supprimé"), t("Son propriétaire l'a supprimé. Ses notes sont supprimées de cet appareil. Vos autres notes demeurent sur cet appareil.")],
  groupeSien: [t("Ce groupe a été supprimé"), t("Vous l'avez supprimé. Ses notes sont supprimées de cet appareil. Vos autres notes demeurent sur cet appareil.")],
  expire: ACCES_EXPIRE,
};
const ABSENCES = {
  ...RETRAITS,
  refus: [t("Accès refusé"), t("Le serveur ne reconnaît pas le jeton de cet appareil.")],
  ancien: [t("Groupe indisponible"), t("Le serveur doit être mis à jour.")],
  horsLigne: [t("Le groupe n'est pas disponible hors ligne"), t("Les membres apparaîtront dès que le serveur sera disponible.")],
};
// Pourquoi le serveur ne donne plus la liste du groupe : une clé de RETRAITS, « refus » ou undefined.
export function trouverRefus({ retire, etaitProprietaire, expire, refus }) {
  if (retire === "groupe" && etaitProprietaire) return "groupeSien";
  if (retire) return typeof retire === "string" ? retire : "retire";
  return expire ? "expire" : refus ? "refus" : undefined;
}
// Raison pour laquelle une liste n'a pas d'équipe, ou undefined. liste : null si l'ordinateur n'en a encore reçu aucune.
export const trouverAbsence = (liste) => (!liste ? "horsLigne" : liste.equipe ? undefined : trouverRefus(liste) ?? "ancien");

// Affiche la raison à la place de l'équipe, dont contenu est l'élément. Sans raison, l'équipe est affichée.
export function afficherAbsence(raison, contenu) {
  const [titre, texte] = ABSENCES[raison] ?? [];
  const zone = trouver("absence");
  if (!zone.querySelector(".pictogramme")) zone.prepend(creerSigne("partage"));
  zone.hidden = !raison;
  zone.querySelector("h2").textContent = titre ?? "";
  zone.querySelector("p").textContent = texte ?? "";
  contenu.hidden = Boolean(raison);
}

// Le propriétaire est en premier, puis les administrateurs et les autres membres, dans l'ordre alphabétique.
const RANGS = Object.keys(ROLES_EQUIPE);
export const trierMembres = (membres) => membres.toSorted((a, b) => RANGS.indexOf(a.role) - RANGS.indexOf(b.role) || a.nom.localeCompare(b.nom, lireLangue()));
