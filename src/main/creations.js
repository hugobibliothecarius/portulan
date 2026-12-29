// Notes créées sans serveur. Elles sont ouvertes et modifiables sur l'ordinateur, puis le serveur les crée à son retour.
// Forme de creations.json : { adresse du serveur: { identifiant: { projet, nom, description, date, proprietes } } }. Seule une note créée par une version précédente a une description.
// proprietes : celles que la liste affiche, comme le type d'une rencontre de l'équipe.
import { readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";
import { reunirAccessibles } from "../shared/espace.js";
import { situerRegistre } from "../server/fichiers-internes.js";
import { transformer } from "./liste.js";
import { verifierNouveauNom } from "../shared/notes.js";

// bases : dossier des fichiers internes de la personne (voir fichiers-internes.js).
export function ouvrirCreations(bases, serveur) {
  const chemin = situerRegistre(bases, "creations");
  const serveurs = lireFichier();
  const creations = serveurs[serveur] ??= {};

  function lireFichier() {
    try {
      return JSON.parse(readFileSync(chemin, "utf8")) ?? {};
    } catch {
      return {};
    }
  }
  const conserver = () => remplacerFichier(chemin, JSON.stringify(serveurs, null, 2));

  // Retourne un message si la note ne peut pas être créée. liste : dernière liste des projets, complétée.
  function ajouter(id, { projet, nom, proprietes }, liste) {
    const trouve = reunirAccessibles(liste).find((autre) => autre.id === projet);
    if (trouve?.droit !== "modification") return "Accès refusé";
    const noms = [trouve.nom, ...trouve.notes.map((note) => note.nom)];
    const demande = nom.normalize("NFC");
    const erreur = verifierNouveauNom(demande, noms);
    if (erreur) return erreur;
    creations[id] = { projet, nom: demande, date: new Date().toISOString(), ...(proprietes && { proprietes }) };
    conserver();
    return "";
  }

  function retirer(id) {
    delete creations[id];
    conserver();
  }

  const lire = (id) => creations[id];
  const lister = () => Object.entries(creations).map(([id, creation]) => ({ id, ...creation }));

  // Ajoute ces notes à la liste des projets, comme si le serveur les connaissait.
  const completer = (liste) => transformer(liste, (projet) => ({
    ...projet,
    notes: [...projet.notes, ...lister()
      .filter(({ id, projet: autre }) => autre === projet.id && !projet.notes.some((note) => note.id === id))
      .map(({ id, nom, description, date, proprietes }) => ({ id, nom, description, ...proprietes, nouveau: false, modification: { nom: liste.nom, date } }))],
  }));

  return { ajouter, retirer, lire, lister, completer };
}
