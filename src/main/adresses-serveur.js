// Adresse actuelle de chaque serveur. Un groupe conserve sur l'appareil l'adresse qui l'a désigné la première fois : ses dossiers et ses registres n'en changent pas quand son serveur est déplacé.
// Forme de deplacements.json : { première adresse: { actuelle, estLocale, aPrevenir, enCours } }. Les trois dernières clés sont celles du propriétaire.
// estLocale : le serveur actuel est sur cet appareil. aPrevenir : anciens serveurs qui n'ont pas encore reçu la nouvelle adresse.
// enCours : { actuelle, precedente, estLocale }, présent pendant un déplacement, et après un arrêt qui l'a interrompu.
import { existsSync, readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";

// surChangement(serveur, actuelle) : l'adresse d'un serveur vient de changer.
export function ouvrirAdresses(chemin, surChangement = () => {}) {
  const connues = new Map(Object.entries(existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {}));
  const conserver = () => remplacerFichier(chemin, JSON.stringify(Object.fromEntries(connues), null, 2));
  const trouver = (serveur) => connues.get(serveur)?.actuelle ?? serveur;
  const lire = (serveur) => connues.get(serveur) ?? {};
  // Une valeur undefined retire la clé.
  function noter(serveur, valeurs) {
    const ancienne = trouver(serveur);
    connues.set(serveur, { ...lire(serveur), ...valeurs });
    conserver();
    if (trouver(serveur) !== ancienne) surChangement(serveur, trouver(serveur));
  }
  return {
    trouver,
    lire,
    lister: () => [...connues.keys()], // un nouveau serveur ne prend pas l'adresse d'un groupe déplacé
    noter,
    commencer: (serveur, enCours) => noter(serveur, { enCours }),
    annuler: (serveur) => noter(serveur, { enCours: undefined }),
    terminer(serveur) {
      const { enCours: { actuelle, precedente, estLocale }, aPrevenir = [] } = lire(serveur);
      noter(serveur, { actuelle, estLocale, aPrevenir: [...aPrevenir, precedente], enCours: undefined });
    },
    oublier(serveur) {
      connues.delete(serveur);
      conserver();
    },
  };
}
