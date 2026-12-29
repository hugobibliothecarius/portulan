// Dernière liste des projets reçue du serveur, conservée sur l'ordinateur pour l'afficher sans serveur.
// Forme de liste.json : { adresse du serveur: { nom, equipe, projets, autres, mandats, autresMandats, espaceEquipe, notesPartagees, espacesVisibles, envoyees, synchronisation, notifications } }, comme la réponse du serveur.
// recueLe : date de la réponse du serveur, ajoutée par cet appareil.
// Après un refus : { ancien: { nom, estProprietaire } }, le dernier nom connu du groupe, et vrai si la personne en était propriétaire.
// visite d'un projet : date de sa dernière ouverture, selon le serveur ou selon cet ordinateur, la plus récente des deux.
import { readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";
import { lireProprietes } from "../shared/chercher.js";
import { lireSuivi } from "../shared/suivi.js";
import { lireDroitNote, reunirLisibles } from "../shared/espace.js";
import { situerRegistre } from "../server/fichiers-internes.js";
import { estCheminValide, simplifier } from "../shared/notes.js";

// Applique une transformation aux projets, aux mandats que la personne peut ouvrir, à l'espace de l'équipe, aux notes personnelles partagées et aux espaces des notes visibles des autres membres, et retourne la liste complétée.
export const transformer = (liste, action) => ({ ...liste, projets: liste.projets?.map(action), ...(liste.mandats && { mandats: liste.mandats.map(action) }), ...(liste.espaceEquipe && { espaceEquipe: action(liste.espaceEquipe) }), ...(liste.notesPartagees && { notesPartagees: liste.notesPartagees.map(action) }), ...(liste.espacesVisibles && { espacesVisibles: liste.espacesVisibles.map(action) }) });

// Une liste absente ou abîmée est vide : le serveur la redonne.
function lireConservees(chemin) {
  try {
    return JSON.parse(readFileSync(chemin, "utf8")) ?? {};
  } catch {
    return {};
  }
}
// Liste conservée, telle que le serveur l'a donnée, ou undefined.
export function lireListe(bases, serveur) {
  const { [serveur]: liste } = lireConservees(situerRegistre(bases, "liste"));
  return liste?.ancien ? undefined : liste;
}

// dossiers : fichiers .md de la personne (voir dossiers.js). bases : dossier des fichiers internes de la personne (voir fichiers-internes.js).
export function ouvrirListe(dossiers, bases, serveur) {
  const chemin = situerRegistre(bases, "liste");

  const lireFichier = () => lireConservees(chemin);

  function conserver(liste) {
    try {
      remplacerFichier(chemin, JSON.stringify({ ...lireFichier(), [serveur]: liste }, null, 2));
    } catch (erreur) {
      console.error("Liste des projets non conservée :", erreur.message); // la liste reçue s'affiche quand même
    }
  }

  // Le fichier .md de la note de projet peut avoir changé depuis, par exemple sans serveur ou dans Zed.
  function actualiserSuivi(projet) {
    const note = `${projet.id}/${projet.nom}`;
    if (!estCheminValide(note)) return projet;
    try {
      const texte = dossiers.lire(note);
      return texte === null ? projet : { ...projet, suivi: lireSuivi(texte) };
    } catch {
      return projet; // illisible
    }
  }

  // Type et mots-clés d'une note, d'après son fichier .md. Sans fichier, les derniers connus restent.
  function actualiserNote(projet, note) {
    const chemin = `${projet}/${note.nom}`;
    if (!estCheminValide(chemin)) return note;
    try {
      const texte = dossiers.lire(chemin);
      return texte === null ? note : { ...note, ...lireProprietes(texte) };
    } catch {
      return note;
    }
  }
  const actualiserProjet = (projet) => ({ ...actualiserSuivi(projet), notes: projet.notes.map((note) => actualiserNote(projet.id, note)) });

  // Un serveur plus ancien n'envoie ni le type ni les mots-clés des notes : les copies les donnent.
  const completer = (projet) => (projet.notes.every(({ motsCles }) => motsCles) ? projet : actualiserProjet(projet));

  // Liste conservée, telle que le serveur l'a donnée : pour le groupe, la personne et le nom des projets. Le suivi, le type et les mots-clés des notes peuvent dater (voir lire).
  function lireConservee() {
    const { recueLe: _, ancien: __, ...liste } = lireFichier()[serveur] ?? {};
    return liste;
  }
  // Retourne { nom, equipe, projets }, ou un objet vide si aucune liste n'est conservée. Tous les fichiers .md du groupe sont lus : un appel par opération, jamais un par note.
  function lire() {
    const liste = lireConservee();
    return lireReception() || Object.keys(liste).length > 0 ? transformer(liste, actualiserProjet) : {};
  }
  // Date de la dernière liste reçue, ou undefined.
  const lireReception = () => lireFichier()[serveur]?.recueLe;

  // Ce qu'un refus laisse connaître du groupe : { nom, estProprietaire }, ou undefined.
  const lireAncien = () => lireFichier()[serveur]?.ancien;

  const lireAccessibles = () => reunirLisibles(lireFichier()[serveur]);

  // Dernier droit connu dans un projet, ou sur une de ses notes. Sans droit connu, la note s'ouvre en lecture jusqu'à la réponse du serveur.
  function trouverDroit(id, note) {
    const projet = lireAccessibles().find((autre) => autre.id === id);
    return projet ? lireDroitNote(projet, note) : "lecture";
  }

  // Vrai si le chemin « projet/note » est celui de la note d'un projet connu.
  const estNoteProjet = (chemin) => lireAccessibles().some(({ id, nom }) => simplifier(`${id}/${nom}`) === simplifier(chemin));

  // Date la plus récente, ou undefined.
  const choisirRecente = (...dates) => dates.filter(Boolean).sort().at(-1);

  // La personne ouvre un projet : tout le texte connu à ce moment n'est plus signalé dans la liste, sans attendre le serveur.
  // La date est celle de la dernière modification connue : l'heure de cet ordinateur peut différer de celle du serveur.
  function noterVisite(id) {
    const liste = lireFichier()[serveur];
    const projet = reunirLisibles(liste).find((candidat) => candidat.id === id);
    const visite = projet && choisirRecente(projet.visite, ...projet.notes.flatMap(({ modification, commentaires }) => [modification?.date, commentaires?.dernier?.date]));
    if (!visite || visite === projet.visite) return;
    projet.visite = visite;
    conserver(liste);
  }

  // Le serveur peut ne pas avoir encore noté la dernière ouverture.
  function completerVisites(liste) {
    const connues = new Map(lireAccessibles().map(({ id, visite }) => [id, visite]));
    return transformer(liste, (projet) => {
      const visite = choisirRecente(projet.visite, connues.get(projet.id));
      return visite ? { ...projet, visite } : projet;
    });
  }

  // Conserve la liste reçue. Sans réponse utile, la complète avec la dernière liste conservée.
  // Après un refus, la liste conservée est effacée. Les notes copiées restent sur l'ordinateur.
  function suivre(reponse) {
    if (reponse.refus) {
      const { equipe, ancien = equipe && { nom: equipe.nom, estProprietaire: equipe.role === "proprietaire" } } = lireFichier()[serveur] ?? {};
      conserver(ancien && { ancien });
      return { ...reponse, projets: [], ...(ancien?.estProprietaire && { etaitProprietaire: true }) }; // il a pu supprimer le groupe à partir d'un autre appareil
    }
    if (reponse.erreur) return { ...lire(), ...reponse };
    const recue = completerVisites(reponse);
    conserver({ ...recue, recueLe: new Date().toISOString() });
    return transformer(recue, completer);
  }

  // Notifications reçues entre deux listes. Retourne vrai si elles ont changé.
  function noterNotifications(notifications) {
    const liste = lireFichier()[serveur];
    if (!liste || liste.ancien || JSON.stringify(liste.notifications) === JSON.stringify(notifications)) return false;
    conserver({ ...liste, notifications });
    return true;
  }

  return { lire, lireConservee, lireAncien, lireReception, suivre, noterVisite, noterNotifications, trouverDroit, estNoteProjet };
}
