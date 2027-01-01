// Invitations d'une équipe, dans le tableau des membres de sa page « Réglages ». La personne transmet elle-même le lien : le serveur n'envoie aucun courriel.
import { t } from "../shared/langue.js";
import { signalerCommande } from "./banniere.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { ecrireDate } from "../shared/tableau.js";

// demande : voir changerInvitations (serveur.js). Le lien reçu est copié, dans le texte que retourne rediger(lien). Retourne un message si le serveur refuse.
async function demander(demande, rediger = (lien) => lien) {
  const { erreur, lien } = await window.pont.changerInvitation(demande);
  if (lien) window.pont.copier(rediger(lien));
  return erreur;
}

// Dans un réseau privé virtuel, la personne a besoin de deux liens, dans cet ordre.
const redigerEtapes = (groupe, acces) => (lien) => [
  t`Pour rejoindre le groupe ${groupe}\u00a0:`,
  t("1. Installez Tailscale et connectez-vous à votre compte\u00a0: https://tailscale.com/download"),
  t`2. Acceptez l'accès au serveur\u00a0: ${acces}`,
  t`3. Ouvrez votre lien d'invitation à Portulan\u00a0: ${lien}`,
].join("\n");
const verifierAcces = (acces) => (acces && !/^https:\/\/login\.tailscale\.com\/\S+$/.test(acces) ? t("Ce lien ne vient pas de Tailscale. Il commence par https://login.tailscale.com/.") : undefined);

// terminer(refus) : affiche de nouveau la liste, puis retourne le refus. estLocal : le serveur n'a que l'adresse de cet appareil. estPrivee : son adresse est dans le réseau privé de Tailscale. groupe : son nom.
export const ouvrirInviter = (ancre, { terminer, estLocal, estPrivee, groupe }) => ouvrirFormulaire({
  ancre,
  titre: t("Inviter un membre"),
  bouton: t("Inviter"),
  champs: [
    { nom: "nom", libelle: t("Nom"), requis: true }, { nom: "courriel", libelle: t("Courriel"), requis: true },
    ...(estPrivee ? [{ nom: "acces", libelle: t("Lien généré par Tailscale (facultatif)"), indication: "https://login.tailscale.com/", preciser: () => [{ texte: [t("Ce lien donne accès au serveur. Créez-le dans la console de Tailscale, sauf si la personne a déjà cet accès.")] }] }] : []),
  ],
  effets: ({ acces }) => [
    { texte: [acces ? t("Les deux liens seront copiés dans le presse-papiers, avec les étapes à suivre.") : t("Le lien d'invitation sera copié dans le presse-papiers.")] },
    { texte: [acces ? t("Le lien d'invitation est à usage unique et valide pendant 7 jours.") : t("Il est à usage unique et valide pendant 7 jours.")] },
    ...(estLocal ? [{ signe: "avertissement", texte: [t("Le serveur n'a pas d'accès à distance. Le lien fonctionne seulement sur cet appareil.")] }] : []),
  ],
  async enregistrer({ nom, courriel, acces }) {
    return verifierAcces(acces) ?? terminer(await demander({ action: "ajouter", nom, courriel }, acces ? redigerEtapes(groupe, acces) : undefined));
  },
});

const ouvrirRetrait = ({ id, nom }, ancre, terminer) => ouvrirFormulaire({
  ancre,
  titre: t("Retirer l'invitation"),
  bouton: t("Retirer"),
  danger: true,
  champs: [],
  effets: () => [{ texte: [t("Le lien transmis à "), fort(nom), t(" ne sera plus valide.")] }],
  enregistrer: async () => terminer(await demander({ action: "retirer", id })),
});

export const attribuerRoleInvite = (id, role) => demander({ action: "attribuer", id, role });

export const decrireInvitation = ({ courriel, expire, estExpiree }) => `${courriel}, ${estExpiree ? t("invitation expirée") : t`invitation valide jusqu'au ${ecrireDate(new Date(expire))}`}`;

// Retourne { commandes, retrait } : voir creerTableauReglages.
export const creerCommandes = (invitation, { terminer, estInactif }) => ({
  commandes: () => [invitation.estExpiree
    ? { titre: t("Renouveler l'invitation"), inactif: estInactif(), executer: async () => signalerCommande(await terminer(await demander({ action: "renouveler", id: invitation.id }))) }
    : { titre: t("Copier le lien"), inactif: estInactif(), executer: async () => signalerCommande(await demander({ action: "lire", id: invitation.id })) }],
  retrait: (ancre) => ({ titre: t("Retirer l'invitation"), inactif: estInactif(), executer: () => ouvrirRetrait(invitation, ancre, terminer) }),
});
