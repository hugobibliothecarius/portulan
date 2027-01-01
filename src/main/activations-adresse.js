// Activation de l'adresse que Tailscale donne au serveur d'un groupe. Ce fichier ne dépend pas d'Electron (voir principal.js).
// Une activation dure jusqu'à sa réussite ou son annulation : après un échec, la fenêtre est encore ouverte, et l'annulation rétablit l'accès que la personne avait au départ.
import { setTimeout as attendre } from "node:timers/promises";
import { t } from "../shared/langue.js";

const PATIENCE = 20_000; // le certificat est déjà obtenu
const PAUSE = 2_000;

// lire(port), donner(port, { estPublique, activer, signal }), retirer(port), certifier(adresse, signal) : voir lireAccesTailscale, donnerAdresse, retirerAdresseTailscale et attendreCertificat. repond(adresse) : vrai si le serveur y répond.
// activer(page) : ouvre la page où la personne accepte l'activation. expliquer(erreur) : retourne le message à afficher.
export function creerActivations({ lire, donner, retirer, certifier, repond, activer, expliquer, patience = PATIENCE, pause = PAUSE }) {
  const activations = new Map(); // page → { port, avant, arret, fin }, où avant est l'accès de départ
  const annulations = new Set(); // en cours : l'application qui se ferme les attend, même si leur page n'existe plus

  async function attendreReponse(adresse, signal) {
    const arretee = new Promise((resoudre) => { signal.addEventListener("abort", () => resoudre(false), { once: true }); });
    const fin = Date.now() + patience;
    while (!await Promise.race([repond(adresse), arretee])) {
      if (signal.aborted || Date.now() > fin) return false;
      await attendre(pause, undefined, { signal });
    }
    return true;
  }
  async function poursuivre(page, activation, estPublique, enregistrer) {
    const { port, arret: { signal } } = activation;
    try {
      activation.avant ??= await lire(port);
      signal.throwIfAborted();
      const adresse = await donner(port, { estPublique, activer, signal });
      await certifier(adresse, signal);
      const aRepondu = await attendreReponse(adresse, signal);
      signal.throwIfAborted();
      if (!aRepondu) return t("L'adresse est active, mais le serveur n'y répond pas encore. Réessayez dans quelques minutes.");
      const refus = await enregistrer(adresse);
      if (!refus && activations.get(page) === activation) activations.delete(page);
      return refus;
    } catch (erreur) {
      return signal.aborted ? undefined : expliquer(erreur); // annulée : la fenêtre est déjà fermée
    }
  }
  async function retablir(port, avant) {
    const actuel = await lire(port);
    if (actuel.adresse === avant.adresse && actuel.estPublique === avant.estPublique) return;
    if (!avant.adresse) await retirer(port);
    else await donner(port, { estPublique: avant.estPublique, activer() {}, signal: AbortSignal.timeout(15_000) });
  }

  async function arreter(activation) {
    activation.arret.abort();
    await activation.fin;
    return activation.avant && retablir(activation.port, activation.avant).catch(expliquer);
  }
  function annuler(page) {
    const activation = activations.get(page);
    if (!activation) return undefined;
    activations.delete(page);
    const annulation = arreter(activation).finally(() => annulations.delete(annulation));
    annulations.add(annulation);
    return annulation;
  }
  return {
    // Retourne un message si c'est impossible. Une adresse déjà reliée peut être demandée de nouveau. enregistrer(adresse) : la donne au groupe, et retourne un message si le serveur refuse.
    activer(page, port, estPublique, enregistrer) {
      const avant = activations.get(page)?.avant; // un nouvel essai dans la même fenêtre
      const activation = { port, avant, arret: new AbortController() };
      activations.set(page, activation);
      activation.fin = poursuivre(page, activation, estPublique, enregistrer);
      return activation.fin;
    },
    // Retourne un message si l'accès de départ n'est pas rétabli.
    annuler,
    annulerTout() {
      for (const page of [...activations.keys()]) annuler(page);
      return Promise.all(annulations);
    },
    estVide: () => activations.size === 0 && annulations.size === 0,
  };
}
