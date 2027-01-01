// Contenu de la page « Notifications » : une ligne par conversation, avec son dernier commentaire, et une ligne par changement d'accès ou par projet supprimé ou restauré.
import { t } from "./langue.js";
import { contientTexte, lireRecherche, retenirProprietes } from "./chercher.js";
import { adresserNote, adresserProjet, adresserReglages, adresserVersion } from "./adresses.js";
import { ESPACE, estEspaceEquipe, estEspacePersonnel, estLocale, lireSorte, nommerProjet, nommerSorte, reunirLisibles } from "./espace.js";
import { lireCitation } from "./lien.js";
import { nommerHeure, nommerJour } from "./tableau.js";
import { nommerTitre } from "./types.js";

// Genres d'une notification, comme le serveur les nomme : titre, singulier et pluriel des totaux, icône.
export const GENRES = {
  commentaire: { titre: t("Commentaire"), noms: ["commentaire", "commentaires"], signe: "commentaire" },
  reponse: { titre: t("Réponse"), noms: [t("réponse"), t("réponses")], signe: "reponse" },
  adresse: { titre: t("Pour vous"), noms: [t("pour vous"), t("pour vous")], signe: "adresse" },
  responsable: { titre: t("Changement de responsable"), noms: [t("changement de responsable"), t("changements de responsable")], signe: "partage" },
  retrait: { titre: t("Accès retiré"), noms: [t("accès retiré"), t("accès retirés")], signe: "cadenas" },
  suppression: { titre: t("Suppression"), noms: ["suppression", "suppressions"], signe: "suppression" },
  restauration: { titre: t("Accès rétabli"), noms: [t("accès rétabli"), t("accès rétablis")], signe: "restauration" },
};

// La personne qui était responsable d'un projet ou d'un mandat a été remplacée, puis peut-être retirée. Elle ouvre la page des accès, sauf si elle n'y a plus accès : la ligne n'a alors pas de lien.
// Les participants d'un projet supprimé n'y ont plus accès non plus. Un projet restauré s'ouvre.
const EXTRAITS = {
  responsable: ({ sorte, responsable }) => t`${responsable ?? t("Un ancien membre")} est maintenant responsable du ${sorte}.`,
  retrait: ({ sorte, noms }) => t`L'accès au ${sorte} a été retiré par ${noms[0] ?? t("un ancien membre")}.`,
  suppression: ({ sorte, noms }) => t`Le ${sorte} a été supprimé par ${noms[0] ?? t("un ancien membre")}.`,
  restauration: ({ sorte, noms }) => t`Le ${sorte} a été restauré par ${noms[0] ?? t("un ancien membre")}.`,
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
  toutes: { titre: t("Toutes"), nom: t("Notifications"), retenir: () => true },
  "non-lues": { titre: t("Non lues"), nom: t("Notifications non lues"), retenir: ({ lue }) => !lue },
  lues: { titre: t("Lues"), nom: t("Notifications lues"), retenir: ({ lue }) => lue },
};

// Un serveur plus ancien n'envoie pas de notifications.
export const compterNonLues = (notifications = []) => notifications.filter(PORTEES_NOTIFICATIONS["non-lues"].retenir).length;

// Ajoute à chaque notification sa provenance, « Projet / Note » ou le titre d'une note de l'équipe ou d'une note personnelle, et l'adresse de sa conversation. Une note que la liste ne contient plus n'est pas affichée.
export function decrireNotifications(liste) {
  const projets = reunirLisibles(liste ?? {});
  return (liste?.notifications ?? []).flatMap((notification) => {
    const projet = estLocale(notification.projet) ? { id: ESPACE, nom: ESPACE, notes: [{ id: notification.note, nom: notification.nomNote }] } : projets.find(({ id }) => id === notification.projet); // une note de l'appareil : le serveur en donne le nom
    if (estAcces(notification)) return [decrireAcces(notification, projet)];
    const note = projet?.notes.find(({ id }) => id === notification.note);
    if (!note) return [];
    const estPrincipale = note.nom === projet.nom;
    const titre = nommerTitre(note);
    const estSeule = estLocale(projet.id) || estEspacePersonnel(projet);
    const adresse = estPrincipale ? adresserProjet(projet.id) : adresserNote({ projet: projet.id, id: note.id });
    return [{
      ...notification, espace: projet, origine: estSeule ? nommerSorte(lireSorte(note.nom)) : nommerProjet(projet), provenance: estPrincipale ? nommerProjet(projet) : estEspaceEquipe(projet) || estSeule ? titre : `${projet.nom} / ${titre}`, type: GENRES[notification.genre]?.titre ?? t("Commentaire"),
      extrait: `${notification.citation ? t`«\u00a0${lireCitation(notification.citation)}\u00a0»\u00a0: ` : ""}${notification.texte.replace(/\s+/g, " ")}`,
      adresse: `${notification.version ? adresserVersion(adresse, notification.version) : adresse}&commentaire=${encodeURIComponent(notification.id)}`,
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
  return jour === t("aujourd'hui") ? nommerHeure(date) : jour;
}
