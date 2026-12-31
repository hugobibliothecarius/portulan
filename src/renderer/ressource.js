// Une ressource d'une liste : son nom et son menu, les mêmes dans la page « Ressources » et dans la page « Groupe ».
import { t } from "../shared/langue.js";
import { adresserNote, adresserProjet } from "../shared/adresses.js";
import { signalerCommande } from "./banniere.js";
import { creer, creerSansLien, creerTitreNote } from "./commun.js";
import { TITRE } from "../shared/visibilite.js";
import { creerCommandeWeb } from "./lien-web.js";
import { ouvrirModification, ouvrirSuppression } from "./nouvelle-ressource.js";

export const adresser = ({ projet, note, estProjet }) => (estProjet ? adresserProjet(projet) : adresserNote({ projet, id: note }));
const ouvrirAdresse = async (adresse) => signalerCommande(await window.pont.ouvrirAdresse(adresse));

// Le nom d'une note retirée reste un texte. Celui d'une note d'un projet auquel la personne ne participe pas aussi, avec le responsable au survol.
// ressource : voir reunirRessources (ressources-liste.js). autres : projets et mandats de l'équipe auxquels la personne ne participe pas. contenu : ce que le lien affiche.
export function creerNomRessource({ titre, adresse, note, description, projetCible, responsables }, autres, classe = "nom", contenu = [titre]) {
  const sansAcces = autres.find(({ id }) => id === projetCible);
  if (sansAcces) return creerSansLien(sansAcces, classe, ...contenu);
  if (note?.estFermee) return creerTitreNote({ nom: "", niveau: TITRE, responsables }, titre);
  const lien = creer(note || adresse ? "a" : "span", classe);
  lien.append(...contenu);
  if (description) lien.dataset.infobulle = description;
  if (note) lien.href = adresser({ ...note, note: note.id });
  else if (adresse) {
    lien.href = "#"; // l'adresse réelle ne passe que par le processus principal, qui la vérifie
    lien.dataset.infobulle = [description, adresse].filter(Boolean).join(" — ");
    lien.addEventListener("click", (evenement) => {
      evenement.preventDefault();
      ouvrirAdresse(adresse);
    });
  }
  return lien;
}

// Menu d'une adresse URL. ancre : élément qui reçoit le focus à la fermeture d'un formulaire.
export const creerMenuAdresse = (ancre, ressource) => ({ titre: ressource.titre, commandes: [
  { titre: t("Ouvrir"), executer: () => ouvrirAdresse(ressource.adresse) },
  ...creerCommandeWeb(ressource.adresse),
  { titre: t("Copier le lien"), executer: () => window.pont.copier(ressource.adresse) },
  ...(ressource.estMienne ? [null, { titre: t("Modifier"), executer: () => ouvrirModification(ancre, ressource) }] : []), // elle est seulement dans les notes d'autres membres
  ...(ressource.associations.length > 0 ? [] : [null, { titre: t("Supprimer"), executer: () => ouvrirSuppression(ancre, ressource) }]), // une ressource associée est d'abord retirée de ses notes
] });
