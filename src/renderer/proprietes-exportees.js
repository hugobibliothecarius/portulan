// Propriétés d'une note, en texte, pour son exportation en PDF : les mêmes, dans le même ordre, que dans la page de la note.
import { t } from "../shared/langue.js";
import { LIBELLES, SOURCE } from "../shared/suivi.js";
import { lireGenre, listerProprietesContact } from "../shared/contacts-liste.js";
import { CONTACTS, estAjoute, IDEES, JOURNAL, MANDATS, RESSOURCES } from "../shared/espace.js";
import { lireEtatIdee } from "../shared/idees-liste.js";
import { estPresent, listerChampsNote, listerDisposition, nommerChamp, nommerValeurs, reunirChamps } from "../shared/listes-equipe.js";
import { lireEtat } from "../shared/mandats-liste.js";
import { ranger } from "./ordre-description.js";
import { lireOrigine } from "./origine-ressource.js";
import { nommerPriorite } from "./priorites.js";
import { PROJET } from "../shared/sections.js";
import { evaluer, nommerDateEcrite } from "../shared/tableau.js";
import { estDeType, EVENEMENT, nommerType } from "../shared/types.js";

const reunir = (textes) => textes?.join(", ");
// Texte d'un champ, une date selon le format choisi. textes : ceux de la note.
const ecrire = (champ, textes = []) => reunir(champ.type === "Date" || champ.cle === "consulte" ? textes.map(nommerDateEcrite) : nommerValeurs(champ, textes));
const listerChamps = (cible, champs = {}) => listerChampsNote(cible, champs).filter(({ cle }) => champs[cle]).map((champ) => [champ.nom, ecrire(champ, champs[champ.cle])]);

// suivi : voir lireSuivi. sorte : celle d'une note autonome, PROJET pour la note d'un projet, ou undefined pour une autre note d'un projet.
// responsable et participants : noms que le serveur donne. Sans eux, ceux que la note contient.
// Retourne [{ libelle, texte }], sans les propriétés vides. Les objectifs, l'avancement, les ressources et les emplacements n'en font pas partie : ce sont des sections de la page.
export function listerProprietes({ titre, fin = titre, suivi, sorte, responsable, participants, aujourdhui }) {
  const { description = {}, champs, contact = {}, projets = [], mandats = [] } = suivi;
  const creation = [t("Création"), suivi.creation && nommerDateEcrite(suivi.creation)];
  const nommer = (noms) => noms.map((nom) => [LIBELLES[nom], ecrire({ cle: nom }, description[nom])]);
  const relies = [[mandats.length > 1 ? t("Mandats") : t("Mandat"), reunir(mandats)], [projets.length > 1 ? t("Projets") : t("Projet"), reunir(projets)]];
  // Lignes de « Description » d'un espace fourni. fournis : [clé, texte] d'un champ que l'application emploie elle-même, ou [clé, libellé, texte] d'un lien. Un champ que le groupe a supprimé n'y est pas.
  function decrire(cible, fournis) {
    const champsGroupe = reunirChamps(cible).filter(({ cle }) => cle !== "categorie" || cible !== "journal" || estDeType(nommerType(fin, suivi.type), EVENEMENT));
    const sources = SOURCE.filter((nom) => !(cible === "ressources" && nom === "provenance"));
    return ranger(cible, [
      ...fournis.filter(({ length, 0: cle }) => length === 3 || estPresent(cible, cle)).map((ligne) => ({ nom: ligne[0], ligne: ligne.length === 3 ? ligne.slice(1) : [nommerChamp(cible, ligne[0]), ligne[1]] })),
      ...sources.map((nom) => ({ nom, ligne: [LIBELLES[nom], ecrire({ cle: nom }, description[nom])] })),
      ...champsGroupe.map((champ) => ({ nom: champ.cle, ligne: [champ.nom, ecrire(champ, champs?.[champ.cle] ?? description[champ.cle])] })),
    ]).map(({ ligne }) => ligne);
  }
  const propres = {
    [PROJET]: () => [
      ...listerDisposition("projets").map(({ cle, nom }) => [nom, { etat: () => evaluer({ suivi }, aujourdhui).etat, echeance: () => suivi.echeance && nommerDateEcrite(suivi.echeance), priorite: () => suivi.priorite && nommerPriorite(suivi.priorite) }[cle]?.()]),
      ...listerChamps("projets", champs),
    ],
    [MANDATS]: () => [[nommerChamp("mandats", "etat"), lireEtat(suivi)], creation, ...nommer(SOURCE), ...listerChamps("mandats", champs), relies[1]],
    [IDEES]: () => [[nommerChamp("idees", "etat"), lireEtatIdee(suivi)], creation, ...decrire("idees", [["categorie", suivi.categorie], ["mandat", ...relies[0]], ["projet", ...relies[1]]])],
    [CONTACTS]: () => [creation, ...decrire("contacts", listerProprietesContact(lireGenre(suivi)).map(({ cle }) => [cle, contact[cle]]))],
    [RESSOURCES]: () => [creation, ...decrire("ressources", [["origine", lireOrigine(suivi)]])],
    [JOURNAL]: () => [
      [nommerChamp("journal", "date"), suivi.date && nommerDateEcrite(suivi.date)],
      ...decrire("journal", [["type", nommerType(fin, suivi.type)], ["projet", ...relies[1]], ["formateur", reunir(suivi.formateurs)], ["organisateur", reunir(suivi.organisateurs)]]),
    ],
  }[sorte] ?? (estAjoute(sorte) ? () => [creation, ...nommer(SOURCE), ...listerChamps(sorte, champs), ...(champs?.commentaire ? [] : nommer(["commentaire"]))] : () => [
    [t("Date"), suivi.date && nommerDateEcrite(suivi.date)], [t("Type"), suivi.type && nommerType("", suivi.type)], ...nommer([...SOURCE, "commentaire"]),
  ]);
  return [
    ...propres(),
    [t("Mots-clés"), reunir(suivi.motsCles?.map((mot) => `#${mot}`))],
    [t("Responsable"), responsable ?? reunir(suivi.responsables)],
    [t("Participants"), reunir(participants ?? suivi.participants)],
  ].filter(([, texte]) => texte).map(([libelle, texte]) => ({ libelle, texte }));
}
