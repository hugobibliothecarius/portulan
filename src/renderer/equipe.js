// Page « Groupe » : les rencontres et les autres notes de l'équipe, ses membres et ses ressources. Elle montre seulement ce qui appartient à l'équipe.
// Tous les membres ajoutent des notes. Ce qu'ils font de celles des autres dépend de la ligne « Groupe » de la politique de partage. L'engrenage ouvre les réglages de l'équipe.
import { t } from "../shared/langue.js";
import { EQUIPE, REGLAGES_EQUIPE } from "../shared/adresses.js";
import { estSignale, signalerCommande, signalerMessage } from "./banniere.js";
import { afficherFil, situerOnglet } from "./barre.js"; // barre du haut
import { MARKDOWN } from "../shared/formats.js";
import { creer, creerIdentite, creerPastilleMuette, creerSuite, demanderListe, lireListe, retenirPlace, trouver } from "./commun.js";
import { associerMenu } from "./contexte.js";
import { estEspaceEquipe, lireDroitNote, reunirAccessibles, RESSOURCE } from "../shared/espace.js";
import { afficherAbsence, trierMembres, trouverAbsence } from "./etat-equipe.js";
import { nommer } from "./infobulle.js";
import { decrireAccesGroupe } from "../shared/niveaux.js";
import { listerNotesEquipe } from "./journal-liste.js";
import { nommerAttribution } from "../shared/listes-equipe.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { ouvrirNouvelleNoteEquipe } from "./nouvelle-note.js";
import { ouvrirNouvelleRessource } from "./nouvelle-ressource.js";
import { rendreOuvrable } from "./ouverture.js";
import { installerPageNotes } from "./page-notes.js";
import { creerPictogrammeDocument, creerSigne } from "./pictogrammes.js";
import { chargerOneDrive } from "./lien-web.js";
import { creerMenuAdresse, creerNomRessource } from "./ressource.js";
import { retenirRessourcesEquipe, reunirRessources } from "../shared/ressources-liste.js";

const RESSOURCES_VISIBLES = 5; // les autres s'affichent par un clic, comme dans la colonne d'une note
let ressourcesVisibles = RESSOURCES_VISIBLES;

// Remplace le contenu d'une section seulement si ses données ont changé : le focus du clavier est conservé.
const affichees = new Map();
function remplacer(section, donnees, creerContenu) {
  const empreinte = JSON.stringify(donnees);
  if (affichees.get(section) === empreinte) return;
  affichees.set(section, empreinte);
  const zone = trouver(section).lastElementChild;
  const retrouverPlace = zone.contains(document.activeElement) ? retenirPlace(zone, document.activeElement) : () => {};
  zone.replaceChildren(...creerContenu());
  retrouverPlace();
}
function creerListe(lignes) {
  const liste = creer("ul", "");
  liste.append(...lignes);
  return liste;
}

function afficherMembres(membres) {
  const tries = trierMembres(membres).map((membre) => ({ id: membre.id, nom: membre.nom, photo: membre.profil?.photo, attribution: nommerAttribution(membre) }));
  trouver("membres-equipe").querySelector(".compteur").textContent = tries.length;
  remplacer("membres-equipe", tries, () => [creerListe(tries.map(({ id, nom }) => {
    const ligne = creer("li", "");
    ligne.append(creerPastilleMuette(nom), creerIdentite(id, nom));
    return ligne;
  }))]);
}

// Une note retirée des ressources retourne dans la liste, comme note simple.
async function retirer(id) {
  signalerCommande(await window.pont.classerNoteEquipe({ id, estRessource: false }));
  await page.actualiser();
}
// Menu d'une ressource : celui de la note, ou celui d'une adresse URL.
function creerMenu(ancre, ressource, projets) {
  const { note, adresse } = ressource;
  if (!note) return adresse ? creerMenuAdresse(ancre, ressource) : null;
  const projet = projets.find(({ id }) => id === note.projet);
  const decrite = projet && decrireNote(projet, note.estProjet ? undefined : note.id);
  if (!decrite) return null;
  const estClassee = estEspaceEquipe(projet) && projet.notes.find(({ id }) => id === note.id)?.type === RESSOURCE && lireDroitNote(projet, note.id) === "modification";
  return creerMenuNote({ ancre, decrite, suite: estClassee ? [{ titre: t("Retirer"), executer: () => retirer(note.id) }] : [], surChangement: page.actualiser });
}
function afficherRessources(ressources, projets, autres) {
  const visibles = ressources.slice(0, ressourcesVisibles);
  remplacer("ressources-equipe", [visibles, ressources.length, autres], () => {
    if (ressources.length === 0) return [creer("p", "vide", t("Aucune"))];
    const liste = creerListe(visibles.map((ressource) => {
      const { titre, format } = ressource;
      const lien = creerNomRessource(ressource, autres, "", [creerPictogrammeDocument(format), creer("span", "titre-document", titre), creer("span", "lecteur-ecran", `, ${format.nom}`)]);
      if (format.pictogramme !== MARKDOWN.pictogramme) lien.dataset.infobulle = [format.nom, lien.dataset.infobulle].filter(Boolean).join(t("\u00a0: "));
      const ligne = creer("li", "");
      ligne.append(lien);
      associerMenu(ligne, () => creerMenu(lien, ressource, projets));
      return ligne;
    }));
    if (ressources.length === visibles.length) return [liste];
    const suite = creerSuite(t`Afficher les ${ressources.length}`, () => {
      ressourcesVisibles = Infinity;
      afficherRessources(ressources, projets, autres);
      trouver("ressources-equipe").querySelectorAll("li > *")[RESSOURCES_VISIBLES]?.focus(); // première ressource ajoutée
    });
    return [liste, suite];
  });
}

// Lit la liste des projets conservée sur l'ordinateur, et les liens de ses copies.
let avecAdresse = true; // vrai si la personne modifie la liste des adresses URL du groupe
let refusee; // dernière réponse, si la personne n'a plus accès au groupe : l'appareil n'en conserve pas la liste
async function lire() {
  const [conservee, espace, liens] = await Promise.all([lireListe(), window.pont.lireEspace(), window.pont.lireRessources()]);
  const liste = refusee ?? conservee;
  const absence = trouverAbsence(liste);
  afficherAbsence(absence, trouver("equipe"));
  if (absence) return { notes: [], espaces: [] };
  const { equipe, espaceEquipe, autres = [], autresMandats = [] } = liste;
  document.title = trouver("equipe").querySelector("h1").textContent = equipe.nom;
  afficherMembres(equipe.membres);
  trouver("ressources-equipe").hidden = !espaceEquipe;
  if (!espaceEquipe) return { notes: [], espaces: [], raison: "ancien" };
  vides.liste[1] = t`Ajoutez une rencontre, un évènement ou une note. ${decrireAccesGroupe(equipe.visibilite?.groupe)}`;
  const accessibles = reunirAccessibles(liste);
  // Une personne qui ne lit pas les notes des autres membres n'a que ses propres ressources.
  const principale = espaceEquipe.notes.find(({ nom }) => nom === espaceEquipe.nom);
  const ressources = retenirRessourcesEquipe(reunirRessources(accessibles, espace.notes, liens));
  trouver("ressources-equipe").hidden = !principale && ressources.length === 0;
  trouver("ajouter-ressource").hidden = !principale;
  avecAdresse = lireDroitNote(espaceEquipe, principale?.id) === "modification";
  afficherRessources(ressources, [...accessibles, espace], [...autres, ...autresMandats]);
  return { notes: listerNotesEquipe(liste), espaces: [espaceEquipe] };
}

const vides = {
  liste: [t("Les notes du groupe apparaîtront ici"), ""], // la suite dépend du niveau d'accès du groupe (voir lire)
  ancien: [t("Notes du groupe indisponibles"), t("Le serveur doit être mis à jour.")],
};
const page = installerPageNotes({
  cle: "equipe",
  adresse: EQUIPE,
  signe: "equipe",
  lire,
  colonnes: { type: ({ type }) => type, responsable: ({ responsables }) => responsables.join(", ") },
  proprietes: ["types", "motsCles"],
  vides,
  ajouter: ouvrirNouvelleNoteEquipe,
  avecAcces: false,
});

afficherFil([situerOnglet(EQUIPE)]); // aucun onglet n'est souligné : le fil dit où est la page
nommer(trouver("bouton-reglages"), t("Réglages"));
trouver("bouton-reglages").append(creerSigne("engrenage"));
rendreOuvrable(trouver("bouton-reglages"), { titre: t("Réglages"), lireAdresse: () => REGLAGES_EQUIPE });
nommer(trouver("ajouter-ressource"), t("Ajouter une ressource"));
trouver("ajouter-ressource").append(creerSigne("plus"));
trouver("ajouter-ressource").addEventListener("click", ({ currentTarget }) => ouvrirNouvelleRessource(currentTarget, { pourEquipe: true, avecAdresse }));

// Demande au serveur la liste, puis affiche celle que l'ordinateur a conservée.
async function demander() {
  const liste = await demanderListe(demander);
  refusee = liste?.refus ? liste : undefined;
  if (liste?.refus) signalerMessage("serveur", ""); // le message de la page l'annonce
  if (!liste && estSignale("serveur")) return; // une autre erreur est déjà affichée
  await page.actualiser();
}
await page.demarrer();
window.addEventListener("focus", demander); // au retour dans la fenêtre
await demander();
chargerOneDrive();
