// Accès d'une note, nommé à côté de son titre : une autre personne en voit au moins le titre, parce qu'elle y participe ou par la politique de partage de l'équipe. Une note personnelle n'est pas nommée : c'est le cas le plus courant.
// Ce module est sans interface : les tests le lisent.
import { t } from "../shared/langue.js";
import { estLisible, TITRE } from "../shared/visibilite.js";
import { estEspaceVisible, estLocale, estNotePartagee, lireSorte, trouverType } from "../shared/espace.js";
import { lireNiveauApplique } from "../shared/niveaux.js";
import { estPartage } from "../shared/tableau.js";

const PARTAGE = t("Partagé");
const nommer = (niveau) => (estLisible(niveau) ? PARTAGE : niveau === TITRE ? t`${PARTAGE}, métadonnées seulement` : "");

// Équipe de la dernière liste. Sans équipe, ou si la personne y est seule, la politique de partage ne montre rien à personne.
let equipe;
export const employerEquipe = (recue) => { equipe = recue; };
// La personne qui emploie l'application, comme membre de l'équipe, ou undefined.
export const trouverMembres = () => equipe?.membres ?? [];
export const trouverSoi = () => equipe?.membres?.find(({ id }) => id === equipe.id);
const aDesMembres = () => equipe?.membres.length > 1;

// espace : le projet, le mandat ou l'espace qui contient la note, dans la forme d'un projet. id : identifiant de la note, ou undefined pour celle qui décrit le projet. Retourne un texte vide pour une note personnelle.
export function nommerAcces(espace, id) {
  if (!espace) return "";
  const note = id === undefined ? undefined : espace.notes?.find((autre) => autre.id === id);
  const type = note && trouverType(lireSorte(note.nom));
  if (estLocale(espace.id)) return type && aDesMembres() ? nommer(lireNiveauApplique(type, note.visibilite, equipe.visibilite)) : "";
  if (estEspaceVisible(espace)) return nommer(note?.niveau);
  if (estPartage(espace.membres)) return PARTAGE;
  if (estNotePartagee(espace)) return aDesMembres() ? nommer(espace.visibilite) : ""; // plus personne n'y participe
  const estPrincipale = id === undefined || note?.nom === espace.nom; // les autres notes d'un projet sont à ses participants seulement
  return estPrincipale && aDesMembres() ? nommer(espace.visibilite) : "";
}
