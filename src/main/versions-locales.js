// Versions des notes hors projet, sur l'appareil. Leur forme est celle du serveur (voir src/server/historique.js).
// Une note partagée ensuite y laisse les versions antérieures au partage : seul son auteur les voit.
// serveur.json, dans le dossier d'une note synchronisée : { numero, presentes: { annexe: fin }, conversations }, ce que le serveur a déjà. Une annexe est une version, ou les commentaires (voir commentaires-locaux.js). numero : celui de leur dernier changement. conversations : dernière liste commune (voir synchronisation.js).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { remplacerFichier } from "../server/conservation.js";
import { situerAnnexes } from "../server/fichiers-internes.js";
import { ecrireVersion, effacerVersions, estVersion, lireExclusions, lireExclusionsVersion, lireNoms, lireVersion, listerNotesSuivies, listerVersions, nettoyer, retenirConservees, suivreSeances } from "../server/historique.js";
import { lireRegistre } from "./registres.js";

const AUTEUR = "auteur"; // une note hors projet a un seul auteur : son nom est ajouté à l'affichage

export function ouvrirVersions(bases) {
  const dossier = situerAnnexes(bases);
  const fins = new Map(); // note : { version: fin }, pour ne pas relire tous les fichiers à chaque synchronisation
  const connues = new Map(); // contenu de serveur.json, pour la même raison
  let precedent = null; // texte de la note avant l'écriture en cours
  const seances = suivreSeances(dossier, { lireAvant: () => precedent });
  const lister = (note) => listerVersions(dossier, note);
  const lire = (note, version) => lireVersion(dossier, note, version);
  const lireDernier = (note) => {
    const derniere = lister(note).at(-1);
    return derniere && lire(note, derniere).texte;
  };

  function suivre(note, avant, action) {
    precedent = avant;
    fins.delete(note);
    action();
    precedent = null;
  }
  // avant : { texte, date }, le texte que l'écriture remplace.
  // exclusions : pour une version restaurée (voir historique.js).
  const ajouter = (note, avant, texte, { estAutomatique = false, exclusions } = {}) => suivre(note, avant, () => seances.ajouter(note, estAutomatique ? [] : [AUTEUR], avant.texte, texte, { exclusions }));
  function saisir(note, avant, texte) {
    if (texte === avant.texte) return relever(note, texte);
    suivre(note, avant, () => {
      seances.noter(note, AUTEUR);
      seances.enregistrer(note, texte);
    });
  }
  // Un texte écrit par un autre logiciel depuis la dernière version forme une version à part.
  function relever(note, texte) {
    const dernier = lireDernier(note);
    if (dernier !== undefined && dernier !== texte) ajouter(note, { texte: dernier }, texte);
  }
  // Un autre appareil a modifié la note. Ses versions sont reçues avant le texte, si le serveur les conserve. avant : null pour une nouvelle note.
  function constater(note, avant, texte) {
    if (!avant) return relever(note, texte);
    suivre(note, avant, () => seances.terminer(note, avant.texte)); // la suite de la séance ne serait plus dans l'ordre des versions
    if (lireDernier(note) !== texte) ajouter(note, avant, texte);
  }

  function effacer(note) {
    fins.delete(note);
    connues.delete(note);
    effacerVersions(dossier, note);
  }
  // Une note reçoit l'identifiant d'une autre : leurs versions sont réunies.
  function adopter(ancien, note) {
    for (const version of lister(ancien)) if (!existsSync(join(dossier, note, `${version}.json`))) recevoir(note, version, lire(ancien, version));
    effacer(ancien);
  }
  const noterNoms = (changement, note) => seances.noterNom(note, changement);

  // --- Synchronisation ---

  function resumer(note) {
    if (!fins.has(note)) fins.set(note, Object.fromEntries(lister(note).flatMap((version) => {
      try {
        return [[version, lire(note, version).fin]];
      } catch (erreur) {
        console.error(`Version illisible, ${note}/${version} :`, erreur.message);
        return []; // les autres versions sont synchronisées
      }
    })));
    return fins.get(note);
  }
  function recevoir(note, version, contenu) {
    if (!estVersion(version) || typeof contenu?.texte !== "string" || Number.isNaN(Date.parse(contenu.fin)) || !Array.isArray(contenu.personnes)) throw new Error(`Version refusée : ${version}`);
    ecrireVersion(dossier, note, version, contenu);
    fins.delete(note);
  }
  const cheminServeur = (note) => join(dossier, note, "serveur.json");
  function lireServeur(note) {
    if (!connues.has(note)) connues.set(note, { numero: 0, presentes: {}, ...lireRegistre(cheminServeur(note)) });
    return connues.get(note);
  }
  function noterServeur(note, etat) {
    connues.set(note, etat);
    remplacerFichier(cheminServeur(note), JSON.stringify(etat));
  }

  // commentaires : voir commentaires-locaux.js. Ceux qu'une restauration a retirés d'une note sont effacés avec leur version.
  function nettoyerAnciennes(commentaires) {
    fins.clear();
    nettoyer(dossier);
    for (const note of listerNotesSuivies(dossier)) {
      const { conversations } = commentaires.lire(note);
      const retenues = retenirConservees(dossier, note, conversations);
      if (retenues.length < conversations.length) commentaires.conserver(note, retenues);
    }
  }

  // Une erreur de l'historique, par exemple un disque plein, est signalée. Elle ne bloque jamais la note.
  const proteger = (action) => (...valeurs) => {
    try {
      action(...valeurs);
    } catch (erreur) {
      console.error("Historique non conservé :", erreur);
    }
  };
  return {
    ajouter: proteger(ajouter), saisir: proteger(saisir), relever: proteger(relever), constater: proteger(constater), effacer: proteger(effacer), adopter: proteger(adopter), nettoyer: proteger(nettoyerAnciennes),
    lireExclusions: (note) => lireExclusions(dossier, note), lireExclusionsVersion: (note, version, suivante) => lireExclusionsVersion(dossier, note, version, suivante),
    noterNoms, lireNoms: () => lireNoms(dossier), lister, lire, resumer, recevoir, lireServeur, noterServeur,
  };
}
