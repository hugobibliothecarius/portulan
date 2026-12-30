// État d'un groupe à annoncer dans toutes ses pages : la personne en est retirée, ou son serveur est inaccessible aux membres. Ce fichier ne dépend pas d'Electron.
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

// « 14 décembre », à l'heure locale. Le premier jour du mois s'écrit « 1er ».
const nommerDate = (date) => new Date(date).toLocaleDateString("fr-CA", { day: "numeric", month: "long" }).replace(/^1 /, "1er ");
const PHRASES = {
  retire: ({ nom }) => `Vous n'êtes plus membre du groupe «\u00a0${nom}\u00a0».`,
  appareil: ({ nom }) => `Cet appareil n'est plus lié à votre profil dans le groupe «\u00a0${nom}\u00a0».`,
  expire: ({ nom }) => `L'accès de cet appareil au groupe «\u00a0${nom}\u00a0» est expiré.`,
  groupe: ({ nom }) => `Le groupe «\u00a0${nom}\u00a0» est supprimé.`,
  sansAdresse: () => "Le serveur est sur cet appareil, sans adresse publique. Les autres membres n'ont plus accès au groupe.",
  deplace: ({ proprietaire }) => `Le serveur du groupe est déplacé. Le propriétaire${proprietaire ? `, ${proprietaire},` : ""} doit ajouter une adresse publique.`,
  inaccessible: ({ proprietaire, date }) => `Le serveur du groupe est inaccessible depuis le ${nommerDate(date)}. Vos modifications sont sauvegardées sur cet appareil.${proprietaire ? ` Communiquez avec le propriétaire, ${proprietaire}.` : ""}`,
};
// nom : celui du groupe.
export const decrireEtat = (etat, nom) => PHRASES[etat.etat]({ ...etat, nom });
