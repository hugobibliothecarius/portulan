// Textes de la page Web d'une invitation, dans les deux langues de Portulan, selon ce que le serveur du groupe a répondu. Ne dépend d'aucune page : les tests l'emploient.
const TEXTES = {
  fr: {
    installer: "1. Installer Portulan", macos: "Télécharger pour macOS", windows: "Télécharger pour Windows", ouvrir: "Ouvrir Portulan", copier: "Copier le lien", copie: "Copié",
    joindre: "2. Rejoindre le groupe",
    sansLien: "Pour rejoindre un groupe, ouvrez le lien d'invitation au complet.",
    sansReponse: ["Rejoindre un groupe", "Le serveur du groupe ne répond pas. Portulan peut quand même être installé."],
    invalide: "Lien invalide",
    expire: "Lien expiré",
    ajouterEncore: "Ajoutez de nouveau l'appareil.",
    renouveler: (auteur) => (auteur ? `${auteur} peut renouveler l'invitation.` : "Demandez un nouveau lien."),
    creation: ["Créer un groupe", "Ce lien est celui d'un nouveau serveur.", "2. Coller le lien dans « Créer un groupe »"],
    appareil: (fin) => `Ce lien ajoute un appareil à votre profil.${fin ? ` Il est valide jusqu'à ${fin}.` : ""}`,
    ajouter: "2. Ajouter l'appareil",
    invitation: (auteur, fin) => `${auteur ? `${auteur} vous invite à rejoindre ce groupe.` : "Ce lien permet de rejoindre ce groupe."}${fin ? ` L'invitation est valide jusqu'au ${fin}.` : ""}`,
    dater: (date) => date.toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" }).replace(/^1 /, "1er "),
    donnerHeure: (date) => `${date.getHours()} h ${String(date.getMinutes()).padStart(2, "0")}`,
  },
  en: {
    installer: "1. Install Portulan", macos: "Download for macOS", windows: "Download for Windows", ouvrir: "Open Portulan", copier: "Copy link", copie: "Copied",
    joindre: "2. Join the group",
    sansLien: "To join a group, open the full invite link.",
    sansReponse: ["Join group", "The group server isn't responding. You can still install Portulan."],
    invalide: "Invalid link",
    expire: "Link expired",
    ajouterEncore: "Add the device again.",
    renouveler: (auteur) => (auteur ? `${auteur} can renew the invite.` : "Ask for a new link."),
    creation: ["Create group", "This link is for a new server.", "2. Paste the link in “Create group”"],
    appareil: (fin) => `This link adds a device to your profile.${fin ? ` It's valid until ${fin}.` : ""}`,
    ajouter: "2. Add the device",
    invitation: (auteur, fin) => `${auteur ? `${auteur} invited you to join this group.` : "This link lets you join this group."}${fin ? ` The invite is valid until ${fin}.` : ""}`,
    dater: (date) => date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }),
    donnerHeure: (date) => date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
  },
};
export const lireTextes = (langue) => TEXTES[langue];

// reponse : { statut, contenu } du serveur (voir montrerInvitation, serveur.js), undefined s'il ne répond pas, ou null si l'adresse de la page n'a aucun lien. langue : « fr » ou « en ».
// Retourne { titre, message, etape, estOuvrable }. Sans etape, la page n'offre rien. Une etape vide offre l'installation seule.
export function decrireLien(reponse, langue) {
  const textes = TEXTES[langue];
  if (reponse === null) return { titre: "Portulan", message: textes.sansLien, etape: "" };
  if (reponse === undefined || ![200, 404].includes(reponse.statut)) return { titre: textes.sansReponse[0], message: textes.sansReponse[1], etape: textes.joindre, estOuvrable: true };
  const { erreur, groupe, auteur, expire, estExpiree, estAppareil, estCreation } = reponse.contenu;
  if (reponse.statut === 404) return { titre: textes.invalide, message: erreur };
  if (estExpiree) return { titre: textes.expire, message: estAppareil ? textes.ajouterEncore : textes.renouveler(auteur) };
  if (estCreation) return { titre: textes.creation[0], message: textes.creation[1], etape: textes.creation[2] };
  if (estAppareil) return { titre: groupe, message: textes.appareil(expire && textes.donnerHeure(new Date(expire))), etape: textes.ajouter, estOuvrable: true };
  return { titre: groupe, message: textes.invitation(auteur, expire && textes.dater(new Date(expire))), etape: textes.joindre, estOuvrable: true };
}
