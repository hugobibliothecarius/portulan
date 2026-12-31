// Champ qui nomme des personnes ou des organisations, le même partout : il cherche dans les contacts, puis parmi les membres du groupe.
// Un nom absent peut être ajouté comme personne ou comme organisation. Il reçoit alors sa fiche dans « Contacts » à l'enregistrement du formulaire, comme dans Portulan.
import { lireLangue, t } from "../shared/langue.js";
import { trouverMembres } from "./acces-note.js";
import { creerPastilleMuette, lireDate } from "./commun.js";
import { lireGenre, ORGANISATION, PERSONNE, separerNom } from "../shared/contacts-liste.js";
import { CONTACTS, listerFiches, reunirLisibles } from "../shared/espace.js";
import { simplifier } from "../shared/notes.js";
import { creerSigne } from "./pictogrammes.js";

const comparer = (a, b) => a.localeCompare(b, lireLangue());
const estParmi = (noms, nom) => noms.some((autre) => simplifier(autre) === simplifier(nom));

// Noms à offrir : { personnes, organisations, fiches }, où fiches sont ceux qui ont déjà une fiche. fiches : [{ titre, genre }].
function reunirNoms(fiches, membres) {
  const [personnes, organisations] = [PERSONNE, ORGANISATION].map((voulu) => fiches.filter(({ genre }) => genre === voulu).map(({ titre }) => titre));
  return { personnes: [...personnes, ...membres.filter((nom) => !estParmi(personnes, nom))].sort(comparer), organisations: organisations.sort(comparer), fiches: fiches.map(({ titre }) => titre) };
}
export async function lireFiches() {
  const [espace, liste] = await Promise.all([window.pont.lireEspace(), window.pont.liste()]);
  return listerFiches([espace, ...reunirLisibles(liste ?? {})]);
}
export async function lireNoms() {
  const notes = await lireFiches();
  return reunirNoms(notes.map((note) => ({ titre: note.nom.slice(CONTACTS.length + 1), genre: lireGenre(note) })), trouverMembres().map(({ nom }) => nom));
}

// noms : voir lireNoms. inscrits : noms que la note contient déjà. avecOrganisations : faux pour un champ qui ne nomme que des personnes. autres : reste du champ (voir creerChamp).
export function creerChampNoms({ personnes, organisations }, inscrits, { avecOrganisations = true, ...autres }) {
  const offerts = [...personnes, ...(avecOrganisations ? organisations : [])];
  const nouvelles = new Set(); // organisations ajoutées dans ce champ
  const estOrganisation = (nom) => nouvelles.has(nom) || organisations.includes(nom);
  return {
    ...autres,
    type: "liens",
    valeur: inscrits,
    options: [...inscrits, ...offerts.filter((nom) => !estParmi(inscrits, nom))].map((nom) => ({ valeur: nom, titre: nom })),
    vide: t("Aucun contact trouvé"),
    libre: avecOrganisations ? [{ genre: PERSONNE, precision: t("comme personne") }, { genre: ORGANISATION, precision: t("comme organisation") }] : [{ genre: PERSONNE }],
    surAjout: (nom, { genre }) => (genre === ORGANISATION ? nouvelles.add(nom) : nouvelles.delete(nom)),
    image: (nom) => (estOrganisation(nom) ? creerSigne("organisation") : creerPastilleMuette(nom)),
    estOrganisation,
  };
}

// Crée la fiche de chaque nom ajouté. champ : voir creerChampNoms. choisis : noms retenus. Un membre du groupe et un nom déjà inscrit dans la note n'en reçoivent pas.
// Un nom qui ne peut pas être celui d'un fichier reste écrit, sans fiche. Retourne les noms qui ont maintenant une fiche.
export async function ajouterFiches({ personnes, organisations }, champ, choisis) {
  const crees = champ.crees ??= []; // une demande refusée, puis envoyée de nouveau, ne crée pas la fiche deux fois
  for (const nom of choisis.filter((choisi) => !estParmi([...champ.valeur, ...crees, ...personnes, ...organisations], choisi))) {
    const genre = champ.estOrganisation(nom) ? ORGANISATION : PERSONNE;
    const { erreur } = await window.pont.creerContact({ genre, ...(genre === PERSONNE ? separerNom(nom) : { nom }), date: lireDate() });
    if (erreur === undefined) crees.push(nom);
  }
  return crees;
}
