// Contenu de la page « Notifications » : une ligne par conversation, avec son dernier commentaire, et une ligne par changement d'accès ou par projet supprimé ou restauré.
import { contientTexte, lireRecherche, retenirProprietes } from "./chercher.js";
import { adresserNote, adresserProjet, adresserReglages } from "./adresses.js";
import { estEspaceEquipe, estNotePartagee, lireSorte, nommerProjet, nommerSorte, reunirAccessibles } from "./espace.js";
import { lireCitation } from "./lien.js";
import { nommerHeure, nommerJour } from "./tableau.js";
import { nommerTitre } from "./types.js";

// Genres d'une notification, comme le serveur les nomme : titre, singulier et pluriel des totaux, icône.
export const GENRES = {
  commentaire: { titre: "Commentaire", noms: ["commentaire", "commentaires"], signe: "commentaire" },
  reponse: { titre: "Réponse", noms: ["réponse", "réponses"], signe: "reponse" },
  adresse: { titre: "Adressé à vous", noms: ["adressé à vous", "adressés à vous"], signe: "adresse" },
  responsable: { titre: "Changement de responsable", noms: ["changement de responsable", "changements de responsable"], signe: "partage" },
  retrait: { titre: "Accès retiré", noms: ["accès retiré", "accès retirés"], signe: "cadenas" },
  suppression: { titre: "Suppression", noms: ["suppression", "suppressions"], signe: "suppression" },
  restauration: { titre: "Accès rétabli", noms: ["accès rétabli", "accès rétablis"], signe: "restauration" },
};

// La personne qui était responsable d'un projet ou d'un mandat a été remplacée, puis peut-être retirée. Elle ouvre la page des accès, sauf si elle n'y a plus accès : la ligne n'a alors pas de lien.
// Les participants d'un projet supprimé n'y ont plus accès non plus. Un projet restauré s'ouvre.
const EXTRAITS = {
  responsable: ({ sorte, responsable }) => `${responsable ?? "Un ancien membre"} est maintenant responsable du ${sorte}.`,
  retrait: ({ sorte, noms }) => `L'accès au ${sorte} a été retiré par ${noms[0] ?? "un ancien membre"}.`,
  suppression: ({ sorte, noms }) => `Le ${sorte} a été supprimé par ${noms[0] ?? "un ancien membre"}.`,
  restauration: ({ sorte, noms }) => `Le ${sorte} a été restauré par ${noms[0] ?? "un ancien membre"}.`,
};
const estAcces = ({ genre }) => Object.hasOwn(EXTRAITS, genre);
function decrireAcces(notification, projet) {
  const { genre } = notification;
  const nom = projet?.nom ?? notification.nom;
  return {
    ...notification, espace: projet, origine: nom, provenance: nom, type: GENRES[genre].titre,
    extrait: EXTRAITS[genre](notification),
    adresse: projet && (genre === "restauration" ? adresserProjet(projet.id) : adresserReglages(adresserProjet(projet.id))),
  };
}

export const PORTEES_NOTIFICATIONS = {
  toutes: { titre: "Toutes", nom: "Notifications", retenir: () => true },
  "non-lues": { titre: "Non lues", nom: "Notifications non lues", retenir: ({ lue }) => !lue },
  lues: { titre: "Lues", nom: "Notifications lues", retenir: ({ lue }) => lue },
};

// Un serveur plus ancien n'envoie pas de notifications.
export const compterNonLues = (notifications = []) => notifications.filter(PORTEES_NOTIFICATIONS["non-lues"].retenir).length;

// Ajoute à chaque notification sa provenance, « Projet / Note » ou le titre d'une note de l'équipe ou d'une note personnelle partagée, et l'adresse de sa conversation. Une note que la liste ne contient plus n'est pas affichée.
export function decrireNotifications(liste) {
  const projets = reunirAccessibles(liste ?? {});
  return (liste?.notifications ?? []).flatMap((notification) => {
    const projet = projets.find(({ id }) => id === notification.projet);
    if (estAcces(notification)) return [decrireAcces(notification, projet)];
    const note = projet?.notes.find(({ id }) => id === notification.note);
    if (!note) return [];
    const estPrincipale = note.nom === projet.nom;
    const titre = nommerTitre(note);
    const adresse = estPrincipale ? adresserProjet(projet.id) : adresserNote({ projet: projet.id, id: note.id });
    return [{
      ...notification, espace: projet, origine: estNotePartagee(projet) ? nommerSorte(lireSorte(note.nom)) : nommerProjet(projet), provenance: estPrincipale ? nommerProjet(projet) : estEspaceEquipe(projet) || estNotePartagee(projet) ? titre : `${projet.nom} / ${titre}`, type: GENRES[notification.genre]?.titre ?? "Commentaire",
      extrait: `${notification.citation ? `«\u00a0${lireCitation(notification.citation)}\u00a0»\u00a0: ` : ""}${notification.texte.replace(/\s+/g, " ")}`,
      adresse: `${adresse}&commentaire=${encodeURIComponent(notification.id)}`,
    }];
  });
}

export function retenirNotifications(notifications, { portee, filtre }) {
  const recherche = lireRecherche(filtre);
  return notifications.filter(PORTEES_NOTIFICATIONS[portee].retenir).filter(({ type, noms, origine, provenance, extrait }) =>
    retenirProprietes({ types: [type], personnes: noms.filter(Boolean), projets: [origine] }, recherche)
    && recherche.mots.every((mot) => contientTexte([provenance, extrait, ...noms].join("\n"), mot)));
}

// « 11 h 02 » aujourd'hui, puis « hier » ou « 18 déc. 2026 ».
export function nommerDate(date, maintenant) {
  const jour = nommerJour(date, maintenant);
  return jour === "aujourd'hui" ? nommerHeure(date) : jour;
}
