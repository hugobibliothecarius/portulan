// Serveurs des groupes créés sur cet appareil. Chacun fonctionne dans son propre processus, tant que Portulan est ouvert. Ce fichier ne dépend pas d'Electron (voir principal.js).
import { t } from "../shared/langue.js";
import { createServer } from "node:net";
import { setTimeout as attendre } from "node:timers/promises";

const PORTS = { premier: 43_210, nombre: 1_000 }; // hors des ports que le système attribue de lui-même
const DELAI_DEPART = 10_000;
const DELAI_ARRET = 5_000;
const DELAI_REPRISE = 10_000;

export const nommerAdresse = (port) => `ws://127.0.0.1:${port}`;

const estLibre = (port) => new Promise((resoudre) => {
  const essai = createServer();
  essai.once("error", () => resoudre(false));
  essai.listen(port, "127.0.0.1", () => essai.close(() => resoudre(true)));
});
// Le port fait partie de l'adresse du groupe : il ne change plus ensuite. adresses : celles des autres groupes, même si leur serveur est arrêté.
export async function choisirPort(adresses) {
  for (let port = PORTS.premier; port < PORTS.premier + PORTS.nombre; port += 1) {
    if (!adresses.includes(nommerAdresse(port)) && await estLibre(port)) return port;
  }
  throw new Error(t("Aucun port libre sur cet appareil."));
}

// surPret(id) : le serveur répond, au premier départ et après une reprise.
// lancer({ id, port }) : retourne un processus, qui a on(), postMessage() et kill(). reprise : délai avant de relancer un serveur qui s'est arrêté seul.
export function ouvrirServeursLocaux({ lancer, surPret = () => {}, reprise = DELAI_REPRISE }) {
  const actifs = new Map(); // id → { processus, fin }
  let ferme = false;

  // Retourne vrai quand le serveur répond, ou faux s'il n'a pas pu démarrer.
  function demarrer({ id, port }) {
    const processus = lancer({ id, port });
    const fin = new Promise((resoudre) => { processus.on("exit", resoudre); });
    const actif = { processus, fin };
    actifs.set(id, actif);
    fin.then(async (code) => {
      if (actifs.get(id) !== actif || ferme) return;
      console.error(`Serveur du groupe arrêté, code ${code}, nouvel essai : ${id}`);
      await attendre(reprise);
      if (actifs.get(id) === actif && !ferme) demarrer({ id, port });
    });
    processus.on("message", (message) => message === "pret" && surPret(id));
    const pret = new Promise((resoudre) => { processus.on("message", (message) => message === "pret" && resoudre(true)); });
    return Promise.race([pret, fin.then(() => false), attendre(DELAI_DEPART, false, { ref: false })]);
  }

  // Le serveur écrit ses dernières modifications, puis s'arrête.
  async function arreter(id) {
    const { processus, fin } = actifs.get(id) ?? {};
    if (!processus) return;
    actifs.delete(id);
    processus.postMessage("arreter");
    const estArrete = await Promise.race([fin.then(() => true), attendre(DELAI_ARRET, false, { ref: false })]);
    if (!estArrete) processus.kill();
  }

  return {
    demarrer,
    arreter,
    transmettre: (id, message) => actifs.get(id)?.processus.postMessage(message), // sans effet si le serveur est arrêté
    ecrire() { for (const { processus } of actifs.values()) processus.postMessage("ecrire"); }, // les dernières modifications, sans arrêter les serveurs
    estVide: () => actifs.size === 0,
    async fermer() {
      ferme = true;
      await Promise.all([...actifs.keys()].map(arreter));
    },
  };
}
