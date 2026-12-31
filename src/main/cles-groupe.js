// Clé de récupération d'un groupe, sur l'appareil de son propriétaire (voir recuperation.js). Ce fichier ne dépend pas d'Electron (voir principal.js).
// Le serveur chiffre les sauvegardes dès qu'il connaît une clé : une clé que personne n'a les rendrait illisibles. La clé est donc conservée sur l'appareil, montrée, puis inscrite au serveur quand la personne confirme. Celle d'un nouveau groupe est inscrite avant d'être montrée : elle est déjà conservée, et la fenêtre revient à chaque lancement jusqu'à la confirmation.
// Une clé proposée n'est pas encore celle du groupe, ou la réponse du serveur s'est perdue. Elle demeure sur l'appareil jusqu'à ce que le serveur la connaisse, et l'ancienne aussi.
import { t } from "../shared/langue.js";
import { creerCle, lirePubliques } from "../server/recuperation.js";

const signer = (connue) => connue && lirePubliques(connue.cle).signature;

// appareil : voir ouvrirGroupesAppareil. inscrire(personne, publiques) : la donne au serveur, et retourne un message s'il refuse ou ne répond pas.
// personne : { dossier, serveur }. signature : celle que le serveur a annoncée, null s'il n'a aucune clé, ou undefined si elle n'est pas connue, comme hors ligne.
export function ouvrirCles(appareil, inscrire) {
  // Clé conservée sur cet appareil, si elle est encore celle du groupe, ou null. Une autre l'a peut-être remplacée à partir d'un autre appareil.
  function lire({ dossier, serveur }, signature) {
    const proposee = appareil.lireProposee(dossier, serveur);
    // Le serveur la connaît, mais sa réponse s'est perdue : elle devient celle du groupe, et la personne la revoit.
    if (signature && signer(proposee) === signature) appareil.retenirCle(dossier, serveur, { estAConserver: true });
    const connue = appareil.lireCle(dossier, serveur);
    return connue && (signature === undefined || signer(connue) === signature) ? connue : null;
  }
  // Clé à montrer avant de l'inscrire. Une clé déjà proposée sert de nouveau : la personne l'a peut-être notée. Si le groupe en a reçu une autre entre-temps, elle est remplacée. Lance une erreur si l'appareil ne peut pas la conserver.
  function proposer({ dossier, serveur }, signature = null) {
    const proposee = appareil.lireProposee(dossier, serveur);
    if (proposee?.remplace === signature) return proposee.cle;
    const cle = creerCle();
    appareil.proposerCle(dossier, serveur, { cle, remplace: signature });
    if (appareil.lireProposee(dossier, serveur)?.cle !== cle) throw new Error(t("La clé de récupération conservée n'est pas lisible."));
    return cle;
  }
  async function inscrireProposee(personne, cle, estAConserver) {
    const refus = await inscrire(personne, lirePubliques(cle));
    if (!refus) appareil.retenirCle(personne.dossier, personne.serveur, { estAConserver });
    return refus;
  }
  return {
    lire,
    proposer,
    // Clé d'un groupe qui vient d'être créé : il n'a encore aucune note, et sa page montre la clé à son ouverture. Retourne un message si elle n'est pas inscrite.
    fonder: (personne) => inscrireProposee(personne, proposer(personne), true),
    // La personne a noté la clé que la fenêtre montrait. Retourne un message si le serveur ne l'a pas reçue : la fenêtre demeure alors ouverte.
    async confirmer(personne, cle) {
      const { dossier, serveur } = personne;
      if (appareil.lireProposee(dossier, serveur)?.cle === cle) {
        appareil.proposerCle(dossier, serveur, { ...appareil.lireProposee(dossier, serveur), estNotee: true }); // si le serveur ne répond pas, la fenêtre reviendra
        return inscrireProposee(personne, cle, false);
      }
      if (appareil.lireCle(dossier, serveur)?.cle !== cle) return t("Cette clé n'est plus celle du groupe.");
      appareil.confirmerCle(dossier, serveur);
      return undefined;
    },
    // Clé dont la fenêtre revient au lancement, ou undefined. Un remplacement annulé n'y est pas : l'ancienne clé demeure celle du groupe.
    lireAConserver(personne, signature) {
      const connue = lire(personne, signature);
      if (connue?.estAConserver) return connue.cle;
      const proposee = appareil.lireProposee(personne.dossier, personne.serveur);
      return proposee && proposee.remplace === signature && (signature === null || proposee.estNotee) ? proposee.cle : undefined;
    },
  };
}
