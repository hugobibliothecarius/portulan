// Commandes du serveur, tapées après le nom de l'exécutable. Sans commande, le serveur démarre.
import { writeFileSync } from "node:fs";
import { getAsset, isSea } from "node:sea";
import { lireRegistre } from "./acces.js";
import { creerCodeAppareil } from "./appareils.js";
import { creerLien, lireLien } from "../shared/lien-invitation.js";
import { creerCodeCreation } from "./invitations.js";
import { demanderCle, desinstaller, installer } from "./installation.js";
import { inviter, lireMembres, listerResponsables, nommerEquipe, nommerResponsable } from "./invitation.js";
import { dechiffrerArchive, estChiffree } from "./sauvegarde-serveur.js";

function creerLienProprietaire(donnees, choisie) {
  const { equipe, personnes } = lireRegistre(donnees);
  if (!equipe.proprietaire) throw new Error("Le groupe n'a pas de propriétaire.");
  const adresse = choisie ?? equipe.adresse ?? "";
  if (!lireLien(creerLien({ serveur: adresse, code: "essai" }))) throw new Error("Commande attendue : lien --proprietaire wss://adresse-du-serveur");
  const { code } = creerCodeAppareil(donnees, equipe.proprietaire, Date.now(), true);
  return `Lien de ${personnes[equipe.proprietaire].nom}, propriétaire, valide pendant 15 minutes :\n${creerLien({ serveur: adresse, code })}\nL'appareil qui l'emploie dans « Rejoindre un groupe » remplace tous ses autres appareils.`;
}

const COMMANDES = {
  inviter(donnees, nomPersonne = "") {
    const { id, nom, jeton } = inviter(donnees, nomPersonne);
    return `Membre ajouté : ${nom} (${id})\nJeton : ${jeton}\nCe jeton est affiché une seule fois. Le transmettre à ce membre seulement.`;
  },
  // Lien à coller dans « Créer un groupe ». adresse : celle que l'application emploiera pour joindre ce serveur.
  // « --proprietaire » : le propriétaire a perdu ses appareils et sa clé de récupération. Le lien est alors à coller dans « Rejoindre un groupe ».
  lien(donnees, ...options) {
    if (options[0] === "--proprietaire") return creerLienProprietaire(donnees, options[1]);
    const [adresse = ""] = options;
    if (!lireLien(creerLien({ serveur: adresse, code: "essai" }))) throw new Error("Commande attendue : lien wss://adresse-du-serveur");
    return `Lien du serveur, valide pendant 7 jours :\n${creerLien({ serveur: adresse, code: creerCodeCreation(donnees) })}\nLa personne qui l'emploie dans « Créer un groupe » est propriétaire du groupe.`;
  },
  // Sans option, affiche l'équipe. nom : nouveau nom de l'équipe. personne : son nouveau propriétaire, facultatif.
  equipe(donnees, nom, personne) {
    if (nom !== undefined) nommerEquipe(donnees, nom, personne);
    const equipe = lireMembres(donnees);
    return `Groupe : ${equipe.nom}\nPropriétaire : ${equipe.proprietaire ?? "aucun"}\nAdministrateurs : ${equipe.administrateurs.join(", ") || "aucun"}\nMembres : ${equipe.membres.join(", ") || "aucun"}`;
  },
  // Sans option, affiche le responsable de chaque projet.
  responsable(donnees, projet, personne) {
    if (projet === undefined) {
      return listerResponsables(donnees).map(({ id, nom, responsable }) => `${nom} (${id}) : ${responsable ?? "aucun responsable"}`).join("\n") || "Aucun projet";
    }
    if (personne === undefined) throw new Error("Commande attendue : responsable \"Titre du projet\" \"Prénom Nom\"");
    const choisi = nommerResponsable(donnees, projet, personne);
    return `Responsable de « ${choisi.projet} » : ${choisi.nom}`;
  },
  // Crée une archive lisible à côté d'une sauvegarde chiffrée.
  async dechiffrer(_, archive) {
    if (!archive) throw new Error("Commande attendue : dechiffrer \"/chemin/de/la/sauvegarde.zip\"");
    if (!estChiffree(archive)) return "Cette sauvegarde n'est pas chiffrée.";
    const lisible = archive.replace(/(\.zip)?$/i, " (lisible).zip");
    writeFileSync(lisible, dechiffrerArchive(archive, await demanderCle()), { mode: 0o600, flag: "wx" });
    return `Sauvegarde lisible : ${lisible}\nElle contient toutes les notes partagées du groupe. La supprimer après son utilisation.`;
  },
  installer,
  desinstaller,
  // Textes des licences, placés dans l'exécutable par executables.js.
  licences() {
    if (!isSea()) throw new Error("Cette commande est offerte par l'exécutable du serveur seulement.");
    return getAsset("licences", "utf8");
  },
};

// Lance une commande, affiche son résultat, puis arrête le programme.
export async function lancerCommande([commande, ...options], donnees) {
  try {
    if (!Object.hasOwn(COMMANDES, commande)) {
      throw new Error(`Commande inconnue : ${commande}. Commandes acceptées : ${Object.keys(COMMANDES).join(", ")}`);
    }
    const resultat = await COMMANDES[commande](donnees, ...options);
    await new Promise((fin) => process.stdout.write(`${resultat}\n`, fin)); // un long texte serait coupé par la fin du programme
    process.exit(0);
  } catch (erreur) {
    console.error(erreur.stderr || erreur.message); // stderr : message du programme du système qui a échoué
    process.exit(1);
  }
}
