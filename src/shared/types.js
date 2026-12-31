// Types d'une note de Journal. La note du jour n'a pas de propriété « type » : son nom est une date, comme dans Portulan. Son type affiché est « Carnet de bord », comme son titre.
import { lireRegion, t } from "./langue.js";
import { lireDossier } from "./renommage.js";
import { estDate } from "./suivi.js";
import { JOURNAL, lireSorte } from "./espace.js";
import { estPresent } from "./listes-equipe.js";
import { ecrireDate } from "./tableau.js";

export const NOTE = t("Note");
export const NOTE_DU_JOUR = t("Carnet de bord");
export const RENCONTRE = t("Rencontre");
export const EVENEMENT = t("Évènement");
// Types qui se choisissent, avec la valeur de la propriété « type ». null : une note simple n'a pas cette propriété.
export const TYPES = { [NOTE]: null, [RENCONTRE]: "rencontre", [EVENEMENT]: "évènement" };
// Singulier et pluriel de chaque type, pour les totaux de la page « Journal ».
export const NOMS_TYPES = {
  [NOTE]: ["note", "notes"],
  [RENCONTRE]: ["rencontre", "rencontres"],
  [EVENEMENT]: [t("évènement"), t("évènements")],
  [NOTE_DU_JOUR]: [t("carnet de bord"), t("carnets de bord")],
};

// Propriétés d'une note de Journal qui nomment des contacts, selon son type, comme dans Portulan. cle : leur nom dans le suivi (voir lireSuivi).
export const NOMS = {
  [RENCONTRE]: [{ propriete: "participants", cle: "participants", libelle: t("Participants"), autre: t("Ajouter un autre participant"), avecOrganisations: false }],
  [EVENEMENT]: [
    { propriete: "formateur", cle: "formateurs", libelle: t("Formateur"), autre: t("Ajouter un autre formateur"), avecOrganisations: false },
    { propriete: "organisateur", cle: "organisateurs", libelle: t("Organisateur"), autre: t("Ajouter un autre organisateur"), avecOrganisations: true },
  ],
};
// Vrai si les champs d'un type s'offrent dans une note. type : celui de la note, affiché. Un groupe qui a supprimé le champ « Type » les offre dans toutes les notes de Journal.
export const estDeType = (type, voulu) => !estPresent("journal", "type") || type === voulu;

const reduire = (texte) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// nom : nom de la note, sans son dossier. type : valeur de la propriété. Un autre type est affiché tel qu'il est écrit.
export function nommerType(nom, type) {
  if (!type) return estDate(nom) ? NOTE_DU_JOUR : NOTE;
  if (["note", "note simple"].includes(reduire(type))) return NOTE; // écrit par un autre logiciel, ou ancien nom affiché
  if (["journal", "carnet de bord"].includes(reduire(type))) return NOTE_DU_JOUR; // écrit par un autre logiciel, ou ancien nom affiché
  return Object.keys(TYPES).find((titre) => reduire(TYPES[titre] ?? "") === reduire(type)) ?? type.charAt(0).toUpperCase() + type.slice(1);
}

const JOUR = { get langue() { return lireRegion(); }, options: { day: "numeric", month: "short" } }; // le titre est le même pour toutes les personnes, quel que soit leur format de date
// Titre affiché d'une note : la fin de son nom, ou « Carnet de bord — 27 déc. » pour une note du jour. Le fichier, les liens et les identifiants conservent la date.
// note : { nom, type }, où nom contient le dossier. type : absent si l'appelant ne le connaît pas.
// Retourne { titre, fin, precision, cherche }. fin : nom sans son dossier. precision : année d'une note du jour, à montrer où aucune date n'accompagne le titre. cherche : texte où la recherche trouve le titre et la date écrite.
export function decrireTitre({ nom, type }) {
  const fin = nom.slice(lireDossier(nom).length);
  if (lireSorte(nom) !== JOURNAL || !estDate(fin) || nommerType(fin, type) !== NOTE_DU_JOUR) return { titre: fin, fin, cherche: fin };
  const [annee] = fin.split("-");
  const titre = `${NOTE_DU_JOUR} — ${ecrireDate(new Date(`${fin}T12:00`), JOUR)}`;
  return { titre, fin, precision: annee, cherche: `${titre}\n${fin}` };
}
export const nommerTitre = (note) => decrireTitre(note).titre;
// Le même titre dans un texte sans mise en forme : « Carnet de bord — 27 déc. (2026) ».
export function nommerTitreComplet(note) {
  const { titre, precision } = decrireTitre(note);
  return precision ? `${titre} (${precision})` : titre;
}
