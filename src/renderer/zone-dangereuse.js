// Section « Supprimer », au bas de la page « Réglages » d'une note : le seul endroit où l'on supprime une note, un projet ou un mandat.
import { t } from "../shared/langue.js";
import { adresserProjet, EQUIPE, PROJETS } from "../shared/adresses.js";
import { annoncerDansPage } from "./banniere.js";
import { creerChoixNotes } from "./choix-notes.js";
import { creer, creerBoutonAction } from "./commun.js";
import { estEspaceEquipe, estLocale, estMandatEquipe, estNotePartagee, lireSorte, MANDATS, trouverPage } from "../shared/espace.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { informer } from "./information.js";
import { annoncerSuppression, compterMentions, decrireUsage, decrireZone, listerNotesProjet, proposerRetrait } from "./suppression.js";
import { offreChoixNotes, offreRestauration } from "../shared/suppressions-liste.js";
import { creerRangeeDangereuse } from "./rangee-dangereuse.js";
import { nommerFenetre, SUPPRIMER } from "../shared/verbes.js";

// Page qui remplace celle de la note supprimée : la liste où elle se trouvait, la page du groupe ou son projet.
function trouverSuite({ projet, nom, estProjet }) {
  if (estProjet) return estMandatEquipe(projet) ? trouverPage(MANDATS) : PROJETS;
  if (estLocale(projet.id) || estNotePartagee(projet)) return trouverPage(lireSorte(nom));
  return estEspaceEquipe(projet) ? EQUIPE : adresserProjet(projet.id);
}

// Demande une confirmation, puis supprime la note ou, pour une note de projet, le projet ou le mandat entier.
async function ouvrirSuppression(ancre, decrite) {
  const { projet, note, titre, estProjet } = decrite;
  const nature = estProjet ? projet.sorte ?? "projet" : undefined;
  const [{ mentions = [] }, liste] = await Promise.all([window.pont.mentions({ projet: projet.id, id: note }), window.pont.liste()]);
  const estRestaurable = estLocale(projet.id) || offreRestauration(liste);
  // Un serveur plus ancien supprime toutes les notes d'un projet : aucun choix n'est alors offert.
  const notes = estProjet && offreChoixNotes(liste) ? listerNotesProjet(projet) : [];
  const choix = notes.length > 0 ? creerChoixNotes(notes) : undefined;
  const lireSupprimees = () => (choix ? choix.lire() : undefined);
  const lireConservees = () => notes.map(({ id }) => id).filter((id) => !choix.lire().includes(id));
  const compter = () => compterMentions(decrite, mentions, liste?.projets ?? [], lireConservees());
  ouvrirFormulaire({
    ancre,
    titre: nommerFenetre(decrireZone(decrite).action, titre),
    champs: [...(choix ? [{ type: "element", element: choix.element }] : []), ...proposerRetrait(compter())],
    effets: () => annoncerSuppression(decrite, { estRestaurable, supprimees: lireSupprimees()?.length }),
    bouton: SUPPRIMER,
    danger: true,
    async enregistrer({ liens }) {
      const refus = await (nature ? window.pont.supprimerProjet(projet.id, Boolean(liens), lireSupprimees()) : window.pont.supprimer(projet.id, note, Boolean(liens)));
      if (refus) return refus;
      annoncerDansPage({ projet: projet.id, id: note, titre, nature, estRestaurable });
      window.location.replace(trouverSuite(decrite));
      return undefined;
    },
  });
  // Ces renseignements demandent une lecture par note : la fenêtre s'ouvre sans les attendre.
  for (const { id } of notes) {
    const reponse = await window.pont.mentions({ projet: projet.id, id });
    const usage = decrireUsage(reponse.mentions ?? [], projet.id);
    if (usage) choix.preciser(id, usage);
    if (!choix.element.isConnected) return; // la fenêtre est fermée
  }
}

// Le titre est seul sur sa ligne. Sous lui, un cadre rouge entoure la commande : c'est la zone, et non la ligne du titre, qui est dangereuse. Source : la « Danger Zone » des réglages d'un dépôt GitHub.
// decrite : voir decrireNote (menu-note.js). La page affiche cette section seulement au responsable de la note (voir estDirigee).
// offreProjet : faux si le serveur, plus ancien, ne supprime pas un projet. La commande est alors en gris, avec la raison.
export function creerZoneDangereuse(decrite, offreProjet) {
  const { action, description } = decrireZone(decrite);
  const section = creer("section", "");
  section.id = section.dataset.section = "zone-dangereuse";
  const entete = creer("header", "");
  const bouton = creerBoutonAction({ titre: SUPPRIMER, signe: "suppression", danger: true });
  bouton.ariaLabel = action;
  const motif = decrite.estProjet && !offreProjet ? t("Le serveur doit être mis à jour") : undefined;
  if (!motif) bouton.addEventListener("click", () => ouvrirSuppression(bouton, decrite));
  entete.append(informer(creer("h2", "", SUPPRIMER), description));
  section.append(entete, creerRangeeDangereuse(action, bouton, motif));
  return section;
}
