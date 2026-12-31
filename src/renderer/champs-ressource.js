// Champs communs aux formulaires d'une ressource : une note, trouvée par son nom, ou une adresse URL. Personne n'écrit l'adresse d'une note.
import { t } from "../shared/langue.js";
import { estPermise } from "../shared/liens.js";
import { creer, creerPrecision } from "./commun.js";
import { ecrireAdresse, trouverChemin } from "../shared/lien.js";
import { simplifier } from "../shared/notes.js";

export const [NOTE, ADRESSE] = ["note", "adresse"];

// notes : voir listerNotesReliables (ressources-liste.js). ressource : celle à modifier, ou undefined pour un ajout. depuis : note qui contient le lien, { projet, dossier, noms }.
// sorte : NOTE ou ADRESSE pour un ajout, choisie dans le menu « + ». Pour une modification, un seul champ accepte les deux.
// Retourne { champs, lire }. lire(valeurs) : { titre, adresse, note }, où adresse est une adresse URL, et note, la note choisie.
export function creerChampsRessource(notes, ressource, depuis, sorte) {
  const chemin = ressource ? trouverChemin(ressource.adresse, depuis) : null;
  const actuelle = chemin && notes.find((note) => simplifier(note.chemin) === simplifier(chemin));
  // Une note retirée, ou que la personne ne peut pas ouvrir, reste choisie sous son titre.
  const inconnue = ressource && chemin !== null && !actuelle ? [{ valeur: ressource.adresse, titre: ressource.titre }] : [];
  const trouver = (valeur) => notes.find((note) => note.chemin === valeur);
  const estNote = sorte === NOTE;
  return {
    champs: [
      sorte === ADRESSE ? { nom: "ressource", libelle: "URL", requis: true } : {
        nom: "ressource", libelle: estNote ? t("Note") : t("Note ou URL"), type: "liens", unique: true, requis: true,
        vide: estNote ? t("Aucune note trouvée") : t("Aucune note trouvée. Utilisez une URL commençant par « https:// »"),
        valeur: actuelle ? [actuelle.chemin] : inconnue.map(({ valeur }) => valeur),
        texte: chemin === null ? ressource?.adresse : "",
        options: [...notes.map(({ chemin: valeur, titre, origine, precision }) => ({ valeur, titre, precision, etiquettes: [...creerPrecision(precision), creer("span", "etiquette", origine)] })), ...inconnue],
        accepter: (texte) => !estNote && (estPermise(texte) || texte === ressource?.adresse),
      },
      // Une note a déjà un titre.
      ...(estNote ? [] : [{ nom: "titre", libelle: t("Titre"), valeur: ressource?.titre, requis: true, visible: (valeurs) => Boolean(ressource) || !trouver(valeurs.ressource) }]),
    ],
    lire({ ressource: valeur, titre }) {
      const note = trouver(valeur);
      return { titre: titre || note?.titre, adresse: note ? undefined : valeur, note, estInchangee: Boolean(note) && note === actuelle };
    },
  };
}

// Adresse à écrire dans une note. depart : dossier de cette note, par exemple « Hors projets/Journal/ ».
export const ecrireRessource = ({ adresse, note }, depart) => (note ? ecrireAdresse(depart, note.chemin) : adresse);
