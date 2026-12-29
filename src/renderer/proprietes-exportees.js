// Propriétés d'une note, en texte, pour son exportation en PDF : les mêmes, dans le même ordre, que dans la page de la note.
import { LIBELLES, LIBELLES_CONTACT, SOURCE } from "../shared/suivi.js";
import { lireGenre, PROPRIETES_CONTACT } from "../shared/contacts-liste.js";
import { CONTACTS, IDEES, JOURNAL, MANDATS, RESSOURCES } from "../shared/espace.js";
import { lireEtatIdee } from "../shared/idees-liste.js";
import { estSelection, listerChampsNote, listerDisposition, nommerChamp, nommerValeur } from "../shared/listes-equipe.js";
import { lireEtat } from "../shared/mandats-liste.js";
import { lireOrigine, nommerEvaluation } from "./origine-ressource.js";
import { nommerPriorite } from "./priorites.js";
import { PROJET } from "../shared/sections.js";
import { evaluer, nommerDateEcrite } from "../shared/tableau.js";
import { EVENEMENT, nommerType } from "../shared/types.js";

const reunir = (textes) => textes?.join(", ");

function lireChamp(champ, textes) {
  if (champ.type === "Case à cocher") return { true: "Oui", false: "Non" }[textes[0]] ?? textes[0];
  return reunir(estSelection(champ) ? textes.map((texte) => nommerValeur(champ, texte)) : textes);
}
const listerChamps = (cible, champs = {}) => listerChampsNote(cible, champs).filter(({ cle }) => champs[cle]).map((champ) => [champ.nom, lireChamp(champ, champs[champ.cle])]);

// suivi : voir lireSuivi. sorte : celle d'une note autonome, PROJET pour la note d'un projet, ou undefined pour une autre note d'un projet.
// responsable et participants : noms que le serveur donne. Sans eux, ceux que la note contient.
// Retourne [{ libelle, texte }], sans les propriétés vides. Les objectifs, l'avancement, les ressources et les emplacements n'en font pas partie : ce sont des sections de la page.
export function listerProprietes({ titre, fin = titre, suivi, sorte, responsable, participants, aujourdhui }) {
  const { description = {}, champs, contact = {}, projets = [], mandats = [] } = suivi;
  const creation = ["Création", suivi.creation && nommerDateEcrite(suivi.creation)];
  const nommer = (noms) => noms.map((nom) => [LIBELLES[nom], reunir(description[nom])]);
  const relies = [[mandats.length > 1 ? "Mandats" : "Mandat", reunir(mandats)], [projets.length > 1 ? "Projets" : "Projet", reunir(projets)]];
  const propres = {
    [PROJET]: () => [
      ...listerDisposition("projets").map(({ cle, nom }) => [nom, { etat: () => evaluer({ suivi }, aujourdhui).etat, echeance: () => suivi.echeance && nommerDateEcrite(suivi.echeance), priorite: () => suivi.priorite && nommerPriorite(suivi.priorite) }[cle]?.()]),
      ...listerChamps("projets", champs),
    ],
    [MANDATS]: () => [[nommerChamp("mandats", "etat"), lireEtat(suivi)], creation, ...nommer(SOURCE), ...listerChamps("mandats", champs), relies[1]],
    [IDEES]: () => [["État", lireEtatIdee(suivi)], creation, ["Type", suivi.categorie], ...relies, ...nommer([...SOURCE, "commentaire"])],
    [CONTACTS]: () => [creation, ...PROPRIETES_CONTACT[lireGenre(suivi)].map((nom) => [LIBELLES_CONTACT[nom], contact[nom]])],
    [RESSOURCES]: () => [creation, ["Origine", lireOrigine(suivi)], ["Provenance", reunir(description.provenance)], ["Évaluation", nommerEvaluation(reunir(description.evaluation))], ...nommer(["consulte", "commentaire"])],
    [JOURNAL]: () => [
      ["Date", suivi.date && nommerDateEcrite(suivi.date)], ["Type", nommerType(fin, suivi.type)], relies[1], ["Catégorie", nommerType(fin, suivi.type) === EVENEMENT && suivi.categorie], ["Formateur", reunir(suivi.formateurs)], ["Organisateur", reunir(suivi.organisateurs)],
      ...nommer([...SOURCE, "commentaire"]),
    ],
  }[sorte] ?? (() => [
    ["Date", suivi.date && nommerDateEcrite(suivi.date)], ["Type", suivi.type && suivi.type.charAt(0).toUpperCase() + suivi.type.slice(1)], ...nommer([...SOURCE, "commentaire"]),
  ]);
  return [
    ...propres(),
    ["Mots-clés", reunir(suivi.motsCles?.map((mot) => `#${mot}`))],
    ["Responsable", responsable ?? reunir(suivi.responsables)],
    ["Participants", reunir(participants ?? suivi.participants)],
  ].filter(([, texte]) => texte).map(([libelle, texte]) => ({ libelle, texte }));
}
