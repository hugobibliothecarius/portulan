// Commandes du serveur, tapées après le nom de l'exécutable. Sans commande, le serveur démarre.
// Chaque commande a un nom français et un nom anglais. Ses messages sont dans la langue du nom tapé : « installer » répond en français, et « install », en anglais.
import { writeFileSync } from "node:fs";
import { getAsset, isSea } from "node:sea";
import { lireRegistre } from "./acces.js";
import { creerCodeAppareil } from "./appareils.js";
import { creerLien, lireLien } from "../shared/lien-invitation.js";
import { creerCodeCreation } from "./invitations.js";
import { suivreLangue, t } from "../shared/langue.js";
import { installerParFenetre } from "./fenetre.js";
import { demanderCle, desinstaller, installer, rendreRegistres } from "./installation.js";
import { inviter, lireMembres, listerResponsables, nommerEquipe, nommerResponsable } from "./invitation.js";
import { dechiffrerArchive, estChiffree } from "./sauvegarde-serveur.js";

function creerLienProprietaire(donnees, choisie) {
  const { equipe, personnes } = lireRegistre(donnees);
  if (!equipe.proprietaire) throw new Error(t("Le groupe n'a pas de propriétaire."));
  const adresse = choisie ?? equipe.adresse ?? "";
  if (!lireLien(creerLien({ serveur: adresse, code: "essai" }))) throw new Error(t("Commande attendue : lien --proprietaire wss://adresse-du-serveur"));
  const { code } = creerCodeAppareil(donnees, equipe.proprietaire, Date.now(), true);
  return t`Lien de ${personnes[equipe.proprietaire].nom}, propriétaire, valide pendant 15 minutes :\n${creerLien({ serveur: adresse, code })}\nL'appareil qui l'emploie dans « Rejoindre un groupe » remplace tous ses autres appareils.`;
}

const COMMANDES = {
  inviter(donnees, nomPersonne = "") {
    const { id, nom, jeton } = inviter(donnees, nomPersonne);
    return t`Membre ajouté : ${nom} (${id})\nJeton : ${jeton}\nCe jeton est affiché une seule fois. Le transmettre à ce membre seulement.`;
  },
  // Lien à coller dans « Créer un groupe ». adresse : celle que l'application emploiera pour joindre ce serveur.
  // « --proprietaire » : le propriétaire a perdu ses appareils et sa clé de récupération. Le lien est alors à coller dans « Rejoindre un groupe ».
  lien(donnees, ...options) {
    if (["--proprietaire", "--owner"].includes(options[0])) return creerLienProprietaire(donnees, options[1]);
    const [adresse = ""] = options;
    if (!lireLien(creerLien({ serveur: adresse, code: "essai" }))) throw new Error(t("Commande attendue : lien wss://adresse-du-serveur"));
    return t`Lien du serveur, valide pendant 7 jours :\n${creerLien({ serveur: adresse, code: creerCodeCreation(donnees) })}\nLa personne qui l'emploie dans « Créer un groupe » est propriétaire du groupe.`;
  },
  // Sans option, affiche l'équipe. nom : nouveau nom de l'équipe. personne : son nouveau propriétaire, facultatif.
  equipe(donnees, nom, personne) {
    if (nom !== undefined) nommerEquipe(donnees, nom, personne);
    const equipe = lireMembres(donnees);
    const aucun = t("aucun");
    return [
      t`Groupe : ${equipe.nom}`, t`Propriétaire : ${equipe.proprietaire ?? aucun}`,
      t`Administrateurs : ${equipe.administrateurs.join(", ") || aucun}`, t`Membres : ${equipe.membres.join(", ") || aucun}`,
    ].join("\n");
  },
  // Sans option, affiche le responsable de chaque projet.
  responsable(donnees, projet, personne) {
    if (projet === undefined) {
      return listerResponsables(donnees).map(({ id, nom, responsable }) => t`${nom} (${id}) : ${responsable ?? t("aucun responsable")}`).join("\n") || t("Aucun projet");
    }
    if (personne === undefined) throw new Error(t("Commande attendue : responsable \"Titre du projet\" \"Prénom Nom\""));
    const choisi = nommerResponsable(donnees, projet, personne);
    return t`Responsable de « ${choisi.projet} » : ${choisi.nom}`;
  },
  // Crée une archive lisible à côté d'une sauvegarde chiffrée.
  async dechiffrer(_, archive) {
    if (!archive) throw new Error(t("Commande attendue : dechiffrer \"/chemin/de/la/sauvegarde.zip\""));
    if (!estChiffree(archive)) return t("Cette sauvegarde n'est pas chiffrée.");
    const lisible = archive.replace(/(\.zip)?$/i, ` (${t("lisible")}).zip`);
    writeFileSync(lisible, dechiffrerArchive(archive, await demanderCle()), { mode: 0o600, flag: "wx" });
    return t`Sauvegarde lisible : ${lisible}\nElle contient toutes les notes partagées du groupe. La supprimer après son utilisation.`;
  },
  installer,
  desinstaller,
  // Textes des licences, placés dans l'exécutable par executables.js.
  licences() {
    if (!isSea()) throw new Error(t("Cette commande est offerte par l'exécutable du serveur seulement."));
    return getAsset("licences", "utf8");
  },
};

const ANGLAISES = { invite: "inviter", link: "lien", group: "equipe", lead: "responsable", decrypt: "dechiffrer", install: "installer", uninstall: "desinstaller", licenses: "licences" };

// Lance une commande, affiche son résultat, puis arrête le programme.
export async function lancerCommande([commande, ...options], donnees) {
  const nom = Object.hasOwn(ANGLAISES, commande) ? ANGLAISES[commande] : commande;
  const langue = nom === commande ? "fr" : "en";
  suivreLangue(() => langue);
  try {
    if (commande === "fenetre") { // lancée par la fenêtre d'installation, non par une personne : absente de la liste des commandes
      await installerParFenetre();
      process.exit(0);
    }
    if (!Object.hasOwn(COMMANDES, nom)) {
      throw new Error(`Commande inconnue : ${commande}. Commandes acceptées : ${Object.keys(COMMANDES).join(", ")}\nIn English: ${Object.keys(ANGLAISES).join(", ")}`);
    }
    const resultat = await COMMANDES[nom](donnees, ...options);
    if (["lien", "equipe", "responsable", "inviter"].includes(nom)) rendreRegistres(donnees);
    await new Promise((fin) => process.stdout.write(`${resultat}\n`, fin)); // un long texte serait coupé par la fin du programme
    process.exit(0);
  } catch (erreur) {
    console.error(erreur.stderr || erreur.message); // stderr : message du programme du système qui a échoué
    process.exit(1);
  }
}
