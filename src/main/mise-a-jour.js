// Mise à jour de l'application : cherche une version publiée, puis la télécharge et l'installe à la demande de la personne.
import { A_JOUR, DISPONIBLE, ECHEC, EN_COURS, PRETE } from "../shared/nouvelle-version.js";

const DELAI = 4 * 60 * 60_000; // entre deux vérifications

// outil : autoUpdater d'electron-updater, ou undefined si l'application n'a aucune source de versions, comme pendant le développement. Rien n'est alors demandé ni affiché.
// surChangement(etat) : l'étape a changé. etat : { etape, version }. Il est vide avant la première réponse.
export function ouvrirMiseAJour({ outil, surChangement, delai = DELAI }) {
  let etat = {};
  let aEchoue = false; // la dernière vérification n'a pas réussi, par exemple hors ligne

  function changer(etape, version) {
    if (etape === etat.etape && version === etat.version) return;
    etat = { etape, version };
    surChangement(etat);
  }

  async function verifier() {
    if (!outil || [EN_COURS, PRETE].includes(etat.etape)) return;
    try {
      const { isUpdateAvailable, updateInfo: { version } } = await outil.checkForUpdates();
      aEchoue = false;
      if ([EN_COURS, PRETE].includes(etat.etape)) return; // un téléchargement a commencé pendant la vérification
      if (!isUpdateAvailable) changer(A_JOUR);
      else if (etat.etape !== ECHEC || etat.version !== version) changer(DISPONIBLE, version);
    } catch {
      aEchoue = true; // l'erreur est notée par « error »
    }
  }

  async function telecharger() {
    const { etape, version } = etat;
    if (![DISPONIBLE, ECHEC].includes(etape)) return;
    changer(EN_COURS, version);
    try {
      await outil.downloadUpdate();
      changer(PRETE, version);
    } catch {
      changer(ECHEC, version); // la version installée demeure en place
    }
  }

  if (outil) {
    outil.autoDownload = false;
    outil.autoInstallOnAppQuit = true; // sans clic sur « Redémarrer », la version est installée à la fermeture
    outil.logger = null;
    outil.on("error", (erreur) => console.error("Mise à jour :", erreur));
    setInterval(verifier, delai).unref?.();
    verifier();
  }

  return {
    lire: () => etat,
    verifier,
    reprendre: () => aEchoue && verifier(), // la connexion est de retour
    telecharger,
    reporter() { if (outil) outil.autoInstallOnAppQuit = false; }, // l'arrêt de Windows interromprait l'installation : la version est offerte de nouveau au prochain lancement
    // Sans fenêtre d'installation. relancer : l'outil ouvre ensuite l'application. Retourne faux si l'installation a échoué aussitôt.
    redemarrer({ relancer }) {
      if (etat.etape !== PRETE) return false;
      let aReussi = true;
      const noter = () => { aReussi = false; };
      outil.once("error", noter);
      outil.quitAndInstall(true, relancer);
      outil.off("error", noter);
      return aReussi;
    },
  };
}
