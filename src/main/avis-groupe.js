// État d'un groupe à annoncer dans toutes ses pages : la personne en est retirée, ou son serveur est inaccessible aux membres. Ce fichier ne dépend pas d'Electron.
import { t } from "../shared/langue.js";
import { ecrireDate } from "../shared/tableau.js";

const DELAI_ACCES = 7 * 24 * 60 * 60_000; // ensuite, une coupure n'est plus passagère

// refus : raison pour laquelle le serveur refuse l'accès, true pour un membre retiré, « appareil », « expire » ou « groupe » (voir demanderProjets). equipe : la dernière reçue. estHote : l'application démarre le serveur du groupe.
// estDeplace : l'ancien serveur ne connaît pas encore la nouvelle adresse. reception : date de la dernière liste reçue. Retourne { etat, proprietaire, date }, ou undefined s'il n'y a rien à annoncer.
export function trouverEtat({ refus, equipe, estHote, joignable, estDeplace, reception, maintenant }) {
  if (refus) return { etat: refus === true ? "retire" : refus };
  if (!equipe) return undefined;
  if (equipe.role === "proprietaire") return estHote && equipe.adresse === "" && equipe.membres.length > 1 ? { etat: "sansAdresse" } : undefined;
  if (joignable !== false) return undefined;
  const proprietaire = equipe.membres.find(({ role }) => role === "proprietaire")?.nom;
  if (estDeplace) return { etat: "deplace", proprietaire };
  return reception && maintenant - new Date(reception) > DELAI_ACCES ? { etat: "inaccessible", proprietaire, date: reception } : undefined;
}

const PHRASES = {
  retire: ({ nom }) => t`Vous n'êtes plus membre du groupe «\u00a0${nom}\u00a0».`,
  appareil: ({ nom }) => t`Cet appareil n'est plus lié à votre profil dans le groupe «\u00a0${nom}\u00a0».`,
  expire: ({ nom }) => t`L'accès de cet appareil au groupe «\u00a0${nom}\u00a0» a expiré.`,
  groupe: ({ nom }) => t`Le groupe «\u00a0${nom}\u00a0» a été supprimé.`,
  sansAdresse: () => t("Le serveur est sur cet appareil, sans adresse publique. Les autres membres n'ont plus accès au groupe."),
  deplace: ({ proprietaire }) => t`Le serveur du groupe a été déplacé. Le propriétaire${proprietaire ? `, ${proprietaire},` : ""} doit ajouter une adresse publique.`,
  inaccessible: ({ proprietaire, date }) => t`Le serveur du groupe est inaccessible depuis le ${ecrireDate(new Date(date))}. Vos modifications sont enregistrées sur cet appareil.${proprietaire ? t` Communiquez avec le propriétaire, ${proprietaire}.` : ""}`,
};
// nom : celui du groupe.
export const decrireEtat = (etat, nom) => PHRASES[etat.etat]({ ...etat, nom });
