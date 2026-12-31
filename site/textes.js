// Textes de la page Web d'une invitation, selon ce que le serveur du groupe a répondu. Ne dépend d'aucune page : les tests l'emploient.
const JOINDRE = "2. Rejoindre le groupe";
const ecrireDate = (date) => new Date(date).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" }).replace(/^1 /, "1er ");
const ecrireHeure = (date) => `${new Date(date).getHours()} h ${String(new Date(date).getMinutes()).padStart(2, "0")}`;

// reponse : { statut, contenu } du serveur (voir montrerInvitation, serveur.js), undefined s'il ne répond pas, ou null si l'adresse de la page n'a aucun lien.
// Retourne { titre, message, etape, estOuvrable }. Sans etape, la page n'offre rien. Une etape vide offre l'installation seule.
export function decrireLien(reponse) {
  if (reponse === null) return { titre: "Portulan", message: "Pour rejoindre un groupe, ouvrez le lien d'invitation au complet.", etape: "" };
  if (reponse === undefined || ![200, 404].includes(reponse.statut)) return { titre: "Rejoindre un groupe", message: "Le serveur du groupe ne répond pas. Portulan peut quand même être installé.", etape: JOINDRE, estOuvrable: true };
  const { erreur, groupe, auteur, expire, estExpiree, estAppareil, estCreation } = reponse.contenu;
  if (reponse.statut === 404) return { titre: "Lien invalide", message: erreur };
  if (estExpiree) return { titre: "Lien expiré", message: estAppareil ? "Ajoutez de nouveau l'appareil." : auteur ? `${auteur} peut renouveler l'invitation.` : "Demandez un nouveau lien." };
  if (estCreation) return { titre: "Créer un groupe", message: "Ce lien est celui d'un nouveau serveur.", etape: "2. Coller le lien dans « Créer un groupe »" };
  if (estAppareil) return { titre: groupe, message: `Ce lien ajoute un appareil à votre profil.${expire ? ` Il est valide jusqu'à ${ecrireHeure(expire)}.` : ""}`, etape: "2. Ajouter l'appareil", estOuvrable: true };
  const debut = auteur ? `${auteur} vous invite à rejoindre ce groupe.` : "Ce lien permet de rejoindre ce groupe.";
  return { titre: groupe, message: `${debut}${expire ? ` L'invitation est valide jusqu'au ${ecrireDate(expire)}.` : ""}`, etape: JOINDRE, estOuvrable: true };
}
