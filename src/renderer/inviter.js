// Invitations d'une équipe, dans le tableau des membres de sa page « Réglages ». La personne transmet elle-même le lien : le serveur n'envoie aucun courriel.
import { signalerCommande } from "./banniere.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { ecrireDate } from "../shared/tableau.js";

// demande : voir changerInvitations (serveur.js). Le lien reçu est copié. Retourne un message si le serveur refuse.
async function demander(demande) {
  const { erreur, lien } = await window.pont.changerInvitation(demande);
  if (lien) window.pont.copier(lien);
  return erreur;
}

// terminer(refus) : affiche de nouveau la liste, puis retourne le refus. estLocal : le serveur n'a que l'adresse de cet appareil.
export const ouvrirInviter = (ancre, { terminer, estLocal }) => ouvrirFormulaire({
  ancre,
  titre: "Inviter un membre",
  bouton: "Inviter",
  champs: [{ nom: "nom", libelle: "Nom", requis: true }, { nom: "courriel", libelle: "Courriel", requis: true }],
  effets: () => [
    { texte: ["Le lien d'invitation sera ", fort("copié dans le presse-papiers"), "."] },
    { texte: ["Il est à usage unique et ", fort("valide pendant 7 jours"), "."] },
    ...(estLocal ? [{ signe: "avertissement", texte: ["Le serveur n'a pas d'adresse publique. Le lien fonctionne seulement sur cet appareil."] }] : []),
  ],
  enregistrer: async ({ nom, courriel }) => terminer(await demander({ action: "ajouter", nom, courriel })),
});

const ouvrirRetrait = ({ id, nom }, ancre, terminer) => ouvrirFormulaire({
  ancre,
  titre: "Retirer l'invitation",
  bouton: "Retirer",
  danger: true,
  champs: [],
  effets: () => [{ texte: ["Le lien transmis à ", fort(nom), " ne sera ", fort("plus valide"), "."] }],
  enregistrer: async () => terminer(await demander({ action: "retirer", id })),
});

export const attribuerRoleInvite = (id, role) => demander({ action: "attribuer", id, role });

export const decrireInvitation = ({ courriel, expire, estExpiree }) => `${courriel}, ${estExpiree ? "invitation expirée" : `invitation valide jusqu'au ${ecrireDate(new Date(expire))}`}`;

// Retourne { commandes, retrait } : voir creerTableauReglages.
export const creerCommandes = (invitation, { terminer, estInactif }) => ({
  commandes: () => [invitation.estExpiree
    ? { titre: "Renouveler l'invitation", inactif: estInactif(), executer: async () => signalerCommande(await terminer(await demander({ action: "renouveler", id: invitation.id }))) }
    : { titre: "Copier le lien", inactif: estInactif(), executer: async () => signalerCommande(await demander({ action: "lire", id: invitation.id })) }],
  retrait: (ancre) => ({ titre: "Retirer l'invitation", inactif: estInactif(), executer: () => ouvrirRetrait(invitation, ancre, terminer) }),
});
