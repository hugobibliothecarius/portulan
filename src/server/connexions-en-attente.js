// Connexions ouvertes dont la personne n'est pas encore connue. Une application envoie son jeton dès l'ouverture : une connexion qui tarde, ou qui envoie beaucoup sans jeton valide, est fermée.
// Sans ces limites, une personne sans accès au groupe remplirait la mémoire du serveur.
import { randomUUID } from "node:crypto";

const DELAI = 15_000;
const OCTETS = 1_000_000;
const PAR_ADRESSE = 50;
const TOTAL = 200;

// Au-delà d'un nombre, la plus ancienne est fermée au lieu de refuser la nouvelle : celle d'un membre n'attend qu'un instant.
export function suivreAttente({ delai = DELAI, octets = OCTETS, parAdresse = PAR_ADRESSE, total = TOTAL } = {}) {
  const attente = new Map(); // de la plus ancienne à la plus récente
  const fermer = (id) => {
    attente.get(id).prise.destroy();
    attente.delete(id);
  };
  return {
    // prise : celle du réseau (socket). Retourne l'identifiant de la connexion.
    ajouter(prise, adresse, date = Date.now()) {
      const semblables = [...attente].filter(([, autre]) => autre.adresse === adresse);
      if (semblables.length >= parAdresse) fermer(semblables[0][0]);
      else if (attente.size >= total) fermer(attente.keys().next().value);
      const id = randomUUID();
      attente.set(id, { prise, adresse, fin: date + delai, debut: prise.bytesRead });
      prise.once("close", () => attente.delete(id));
      return id;
    },
    accepter: (id) => attente.delete(id),
    verifier(date = Date.now()) {
      for (const [id, { prise, fin, debut }] of attente) if (date >= fin || prise.bytesRead - debut > octets) fermer(id);
    },
  };
}
