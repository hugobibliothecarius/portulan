// Historique des notes : le texte de chaque séance de travail, avec les personnes qui ont écrit.
// Une version est un fichier : historique/<identifiant de la note>/<début de la séance>.json.
// Forme : { debut, fin, personnes, texte }. Une version sans personne vient du serveur, qui a corrigé des liens.
// depart : vrai pour le texte qui existait avant la première version. Son auteur n'est pas connu.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { remplacerFichier } from "./conservation.js";

const PAUSE = 10 * 60_000; // sans modification pendant dix minutes, la séance est terminée
const DUREE = 60 * 60_000; // une séance dure une heure au plus
const MOIS = 12; // durée de conservation d'une version
const VERSION = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/;

// Windows refuse les deux-points dans un nom de fichier.
const nommerVersion = (date) => date.toISOString().replace(/[:.]/g, "-");

// Noms des versions d'une note, de la plus ancienne à la plus récente.
export function listerVersions(dossier, note) {
  const chemin = join(dossier, note);
  if (!existsSync(chemin)) return [];
  return readdirSync(chemin).map((nom) => nom.replace(/\.json$/, "")).filter((nom) => VERSION.test(nom)).sort();
}

const cheminVersion = (dossier, note, version) => join(dossier, note, `${version}.json`);
export const lireVersion = (dossier, note, version) => JSON.parse(readFileSync(cheminVersion(dossier, note, version), "utf8"));

// Anciens noms des notes : [{ date, projet, note, ancien, nouveau }]. Ils permettent de corriger les liens d'une version rétablie.
const cheminNoms = (dossier) => join(dossier, "noms.json");
export const lireNoms = (dossier) => (existsSync(cheminNoms(dossier)) ? JSON.parse(readFileSync(cheminNoms(dossier), "utf8")) : []);
const conserverNoms = (dossier, noms) => remplacerFichier(cheminNoms(dossier), JSON.stringify(noms, null, 2));

export const effacerVersions = (dossier, note) => rmSync(join(dossier, note), { recursive: true, force: true });

// Efface les versions plus anciennes que la durée de conservation, sauf la plus récente de chaque note.
// Efface toutes les versions d'une note chiffrée : le serveur ne conserve pas son texte sous une forme lisible.
export function nettoyer(dossier, estChiffree = () => false, maintenant = new Date()) {
  if (!existsSync(dossier)) return;
  const limite = new Date(maintenant);
  limite.setMonth(limite.getMonth() - MOIS);
  for (const { name: note } of readdirSync(dossier, { withFileTypes: true }).filter((entree) => entree.isDirectory())) {
    if (estChiffree(note)) effacerVersions(dossier, note);
    for (const version of listerVersions(dossier, note).slice(0, -1)) {
      try {
        if (new Date(lireVersion(dossier, note, version).fin) < limite) rmSync(cheminVersion(dossier, note, version));
      } catch (erreur) {
        console.error(`Version non nettoyée, ${note}/${version} :`, erreur); // les autres versions sont vérifiées
      }
    }
  }
  const noms = lireNoms(dossier);
  const recents = noms.filter(({ date }) => new Date(date) >= limite);
  if (recents.length < noms.length) conserverNoms(dossier, recents);
}

// Suit les séances en cours. estChiffree(note) : vrai si le serveur ne doit conserver aucune version.
// lireAvant(note) : { texte, date } du dernier enregistrement de la note, ou null. horloge : date et heure actuelles.
export function suivreSeances(dossier, { estChiffree = () => false, lireAvant, horloge = () => new Date() }) {
  const seances = new Map(); // note : { nom, debut, fin, personnes, avant }

  // Deux versions ne reçoivent jamais le même nom, même créées dans la même milliseconde.
  function choisirNom(note, date) {
    let moment = date;
    while (existsSync(cheminVersion(dossier, note, nommerVersion(moment)))) moment = new Date(moment.getTime() + 1);
    return nommerVersion(moment);
  }
  const ecrire = (note, nom, version) => remplacerFichier(cheminVersion(dossier, note, nom), JSON.stringify(version, null, 2));

  // Texte de la note avant une modification. Une note qui n'a aucune version conserve d'abord le texte qu'elle avait.
  function preparer(note) {
    const derniere = listerVersions(dossier, note).at(-1);
    if (derniere) return lireVersion(dossier, note, derniere).texte;
    const { texte, date } = lireAvant(note) ?? { texte: "" };
    if (texte !== "") ecrire(note, choisirNom(note, new Date(date)), { debut: date, fin: date, personnes: [], depart: true, texte });
    return texte;
  }

  // Une personne modifie la note : commence une séance, ou continue celle qui est en cours. Le texte est écrit par enregistrer().
  function noter(note, personne) {
    if (estChiffree(note)) {
      seances.delete(note);
      return effacerVersions(dossier, note);
    }
    const maintenant = horloge();
    let seance = seances.get(note);
    if (!seance || maintenant - seance.fin > PAUSE) {
      const avant = preparer(note);
      seance = { nom: choisirNom(note, maintenant), debut: maintenant, personnes: [], avant };
      seances.set(note, seance);
    }
    seance.fin = maintenant;
    if (!seance.personnes.includes(personne)) seance.personnes.push(personne);
  }

  // Écrit le texte actuel dans la version de la séance. Une séance qui revient au texte de départ ne laisse aucune version.
  // La séance se termine ici après une heure : le texte contient alors ce que chaque personne a écrit.
  function enregistrer(note, texte) {
    const seance = seances.get(note);
    if (!seance || estChiffree(note)) return;
    const { nom, debut, fin, personnes, avant } = seance;
    if (texte === avant) rmSync(cheminVersion(dossier, note, nom), { force: true });
    else ecrire(note, nom, { debut, fin, personnes, texte });
    if (horloge() - debut > DUREE) seances.delete(note);
  }

  // Termine la séance en cours, dont actuel est le dernier texte.
  function terminer(note, actuel) {
    enregistrer(note, actuel);
    seances.delete(note);
  }

  // Le serveur modifie la note lui-même : cette modification forme une version à part. personnes : vide si personne ne l'a demandée.
  function ajouter(note, personnes, actuel, nouveau) {
    if (estChiffree(note) || nouveau === actuel) return;
    terminer(note, actuel);
    preparer(note);
    const date = horloge();
    ecrire(note, choisirNom(note, date), { debut: date, fin: date, personnes, texte: nouveau });
  }

  // Une note est retirée par une fusion : ses versions vont dans un autre dossier. texte : son dernier texte.
  function retirer(note, texte, destination) {
    terminer(note, texte);
    if (!existsSync(join(dossier, note))) return;
    mkdirSync(destination, { recursive: true });
    renameSync(join(dossier, note), join(destination, note));
  }

  // Une note est restaurée : ses versions reviennent de cet autre dossier.
  function remettre(note, origine) {
    if (!existsSync(join(origine, note)) || existsSync(join(dossier, note))) return;
    mkdirSync(dossier, { recursive: true });
    renameSync(join(origine, note), join(dossier, note));
  }

  // Le nom qui désigne une note change : elle est renommée ou fusionnée. changement : { projet, ancien, nouveau }.
  const noterNom = (note, changement) => conserverNoms(dossier, [...lireNoms(dossier), { date: horloge(), note, ...changement }]);

  // Une erreur de l'historique, par exemple un disque plein, est signalée. Elle ne bloque jamais la note.
  const proteger = (action) => (note, ...valeurs) => {
    try {
      action(note, ...valeurs);
    } catch (erreur) {
      console.error(`Historique non conservé, ${note} :`, erreur);
    }
  };
  return {
    noter: proteger(noter), enregistrer: proteger(enregistrer), ajouter: proteger(ajouter), retirer: proteger(retirer), remettre: proteger(remettre), noterNom: proteger(noterNom),
  };
}
