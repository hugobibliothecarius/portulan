// Copie les données du groupe d'un serveur à l'autre, puis ferme le premier. Ce fichier ne dépend pas d'Electron (voir principal.js).
import { demanderDeplacement, envoyerReception, reconnait } from "../shared/projets.js";

const TAILLE = 1_000_000; // octets lus à la fois par le serveur (voir deplacement.js du serveur)
const ESSAIS = 3;

// Une réponse perdue ne fait pas échouer la copie : chaque demande peut être répétée. Retourne le contenu de la réponse, ou lance une erreur, dont le message est affiché.
async function repeter(action) {
  let reponse;
  for (let essai = 0; essai < ESSAIS; essai += 1) {
    reponse = await action();
    if (!reponse.estCoupee) break;
  }
  if (reponse.erreur) throw new Error(reponse.erreur);
  return reponse;
}

// ancien : { serveur, jeton }, du propriétaire. nouveau : { serveur, code }, où code est celui du lien de création.
// Retourne { refus } si le déplacement est impossible : l'ancien serveur reprend alors. estIncertain : il n'a pas confirmé sa reprise (voir reprendreDeplacement).
export async function deplacerGroupe({ ancien, nouveau }) {
  const demander = (demande) => repeter(() => demanderDeplacement(ancien.serveur, ancien.jeton, demande));
  const ecrire = (demande) => repeter(() => envoyerReception(nouveau.serveur, { code: nouveau.code, ...demande }));
  try {
    await ecrire({ action: "commencer" });
    const { fichiers } = await demander({ action: "commencer" });
    for (const { chemin, taille } of fichiers) {
      for (let debut = 0; debut === 0 || debut < taille; debut += TAILLE) {
        const { contenu } = await demander({ action: "lire", chemin, debut });
        await ecrire({ action: "ecrire", chemin, debut, contenu });
      }
    }
    await ecrire({ action: "verifier", fichiers });
    await demander({ action: "fermer" });
    try {
      await ecrire({ action: "accepter" });
    } catch (erreur) {
      if (!await reconnait(nouveau.serveur, ancien.jeton)) throw erreur; // la réponse seule a pu se perdre
    }
    return {};
  } catch (erreur) {
    const reponse = await demanderDeplacement(ancien.serveur, ancien.jeton, { action: "annuler" });
    return { refus: erreur.message, estIncertain: reponse.erreur !== undefined };
  }
}

// Déplacement qu'un arrêt de l'application a interrompu. Retourne vrai s'il était terminé, faux s'il est annulé, ou undefined si l'ancien serveur ne répond pas.
// Sans réponse du nouveau serveur, l'ancien reprend : aucun membre n'a encore employé l'autre.
export async function reprendreDeplacement({ ancien, nouveau }) {
  if (await reconnait(nouveau.serveur, ancien.jeton)) return true;
  const { erreur } = await demanderDeplacement(ancien.serveur, ancien.jeton, { action: "annuler" });
  return erreur ? undefined : false;
}
