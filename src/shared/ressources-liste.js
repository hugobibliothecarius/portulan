// Ressources de la page « Ressources » : les liens écrits dans la section « Ressources » des notes, et les notes des projets.
// La page réunit ces liens, et une même adresse n'a qu'une ligne. Une note du dossier « Hors projets/Ressources » y est toujours, même si aucune autre note ne la contient.
import { lireLangue, t } from "./langue.js";
import { correspond, lireRecherche, retenirProprietes } from "./chercher.js";
import { reduireAdresse } from "./liens.js";
import { lireDossier } from "./renommage.js";
import { estLisible } from "./visibilite.js";
import { ESPACE, estEspaceEquipe, estEspacePersonnel, estEspaceVisible, estFermee, estMandatEquipe, estNoteArchivee, estNotePartagee, IDEES, lireDroitNote, lireSorte, MANDATS, NOM_EQUIPE, nommerNature, nommerProjet, NON_ASSOCIEES, RESSOURCE, RESSOURCES, retirerPrincipale, retenirSorte } from "./espace.js";
import { lireFormat } from "./formats.js";
import { estIdeeClose } from "./idees-liste.js";
import { ecrireAdresse, trouverChemin } from "./lien.js";
import { estMandatClos } from "./mandats-liste.js";
import { ajouterNotes, trouverSection } from "./note.js";
import { simplifier } from "./notes.js";
import { listerTitres } from "./sections.js";
import { estClos, listerResponsables } from "./tableau.js";
import { decrireTitre, nommerTitre } from "./types.js";

const comparer = (a, b) => a.localeCompare(b, lireLangue(), { numeric: true });

// titre et nom : voir PORTEES (tableau.js). Une ressource est archivée par une commande si elle est une note du domaine « Ressources », ou quand toutes les notes auxquelles elle est associée le sont. Une ressource non associée est active.
// « Toutes » contient aussi les ressources des notes que les autres membres ont rendues visibles.
export const PORTEES_RESSOURCES = {
  miennes: { titre: t("Mes ressources"), nom: t("Mes ressources"), retenir: ({ archivee, estMienne }) => !archivee && estMienne },
  toutes: { titre: t("Toutes"), nom: t("Toutes les ressources"), retenir: ({ archivee }) => !archivee },
  archives: { titre: t("Archivées"), nom: t("Ressources archivées"), retenir: ({ archivee }) => archivee },
};

export const ADRESSE_REFUSEE = t("Utilisez une URL commençant par « https:// ».");

// --- Lecture des notes ---

export const aRessources = ({ nom }) => listerTitres(lireSorte(nom)).includes("Ressources");
const trouverNoteProjet = ({ nom, notes }) => notes.find((note) => note.nom === nom);

// Dans ce module, projets contient aussi les mandats de l'équipe que la personne peut ouvrir, l'espace des notes de l'équipe, les notes personnelles partagées et les espaces des notes visibles des autres membres : ils ont la même forme.
// Les ressources de l'équipe sont les liens de sa note principale et ses notes de type « ressource ». Chacune de ses autres notes a sa propre section « Ressources », comme une note de Journal.
const partagerEquipe = (espace) => Object.groupBy(retirerPrincipale(espace).notes, ({ type }) => (type === RESSOURCE ? "ressources" : "autres"));
// Un membre qui montre seulement le titre d'une note n'en montre pas les ressources.
const listerNotesSources = (projet) => (estEspaceEquipe(projet) ? partagerEquipe(projet).autres ?? []
  : estNotePartagee(projet) ? projet.notes.filter(aRessources) : estEspaceVisible(projet) ? projet.notes.filter((note) => estLisible(note.niveau) && aRessources(note)) : []);

// Liens écrits dans les notes de cet ordinateur et dans le fichier des ressources non associées : [{ projet, note, liens }], sans les notes qui n'en ont pas. note : identifiant.
// projets : ceux de la personne. notes : ses notes hors projet. lireCopie(id) et lireLocale(id) : texte d'une note. null : jamais copiée.
export function listerLiens(projets, notes, lireCopie, lireLocale) {
  const sources = [
    ...projets.flatMap((projet) => [trouverNoteProjet(projet), ...listerNotesSources(projet)].map((note) => ({ projet: projet.id, note: note?.id, lire: lireCopie }))),
    ...notes.filter(aRessources).map(({ id }) => ({ projet: ESPACE, note: id, lire: lireLocale })),
    { projet: ESPACE, note: NON_ASSOCIEES, lire: lireLocale },
  ];
  return sources.filter(({ note }) => note).flatMap(({ projet, note, lire }) => {
    try {
      const liens = trouverSection(lire(note) ?? "", "Ressources")?.elements ?? [];
      return liens.length > 0 ? [{ projet, note, liens }] : [];
    } catch (erreur) {
      console.error(`${projet}/${note} :`, erreur.message);
      return []; // les ressources des autres notes restent dans la liste
    }
  });
}

// --- Ressources ---

const estProjetClos = (projet) => (estMandatEquipe(projet) ? estMandatClos(projet.suivi) : estClos(projet));
const estArchivee = (note) => ({ [MANDATS]: estMandatClos, [IDEES]: estIdeeClose })[lireSorte(note.nom)]?.(note) ?? estNoteArchivee(note);

// Titre d'une note, et l'année d'une note du jour (voir decrireTitre, types.js).
function titrer(note) {
  const { titre: nom, precision } = decrireTitre(note);
  return { nom, ...(precision && { precision }) };
}

// Notes qui ont une section « Ressources » : { projet, note, nom, estProjet, archive, dossier, noms, liens }.
// Les autres notes d'un projet font partie de ses ressources, même si elles n'y sont pas écrites.
function listerSources(projets, notes, liens, personne) {
  const lireLiens = (projet, note) => liens.find((source) => source.projet === projet && source.note === note)?.liens ?? [];
  const [personnels, propres] = [projets.filter(estEspacePersonnel), projets.filter((projet) => !estEspacePersonnel(projet))];
  // Notes du dossier « Ressources » : elles sont dans la liste même si aucune autre note ne les contient.
  const listerDossier = (espace, contenu) => retenirSorte(contenu, RESSOURCES).map(({ nom }) => ({ titre: nom, adresse: ecrireAdresse(`${espace}/`, `${espace}/${nom}`), description: "" }));
  return [
    ...propres.map((projet) => ({
      responsables: estEspaceEquipe(projet) ? [] : listerResponsables(projet), estMienne: projet.participe !== false,
      projet: projet.id, note: undefined, nom: nommerProjet(projet), precision: projet.precision, estProjet: true, estMandat: estMandatEquipe(projet), estEquipe: estEspaceEquipe(projet), archive: estProjetClos(projet), dossier: "", noms: projet.notes.map(({ nom }) => nom),
      liens: ajouterNotes(lireLiens(projet.id, trouverNoteProjet(projet)?.id), estEspaceEquipe(projet) ? partagerEquipe(projet).ressources ?? [] : projet.notes, projet.nom),
    })),
    ...projets.flatMap((projet) => listerNotesSources(projet).map((note) => ({
      responsables: estEspacePersonnel(projet) ? listerResponsables(projet) : note.responsables ?? [], estMienne: !estEspaceVisible(projet),
      projet: projet.id, note: note.id, ...titrer(note), estProjet: false, estMandat: false, archive: estEspacePersonnel(projet) && estArchivee(note), dossier: lireDossier(note.nom), noms: projet.notes.map(({ nom }) => nom), liens: lireLiens(projet.id, note.id),
    }))),
    ...notes.filter(aRessources).map((note) => ({
      responsables: [personne], estMienne: true,
      projet: ESPACE, note: note.id, ...titrer(note), estProjet: false, archive: estArchivee(note), dossier: lireDossier(note.nom),
      estMandat: lireSorte(note.nom) === MANDATS, noms: notes.map(({ nom }) => nom), liens: lireLiens(ESPACE, note.id),
    })),
    ...personnels.map((espace) => ({ responsables: listerResponsables(espace), estMienne: !estEspaceVisible(espace), projet: espace.id, note: NON_ASSOCIEES, dossier: "", noms: [], liens: listerDossier(espace.id, espace.notes) })),
    { responsables: [personne], estMienne: true, projet: ESPACE, note: NON_ASSOCIEES, dossier: "", noms: [], liens: [...lireLiens(ESPACE, NON_ASSOCIEES), ...listerDossier(ESPACE, notes)] },
  ];
}

// Notes accessibles, d'après leur chemin « projet/note ».
function indexer(projets, notes) {
  const chemins = new Map(notes.map((note) => [simplifier(`${ESPACE}/${note.nom}`), { projet: ESPACE, note, estProjet: false }]));
  for (const projet of projets) {
    chemins.set(simplifier(`${projet.id}/${projet.nom}`), { projet: projet.id, note: { nom: projet.nom }, estProjet: true });
    for (const note of projet.notes) {
      const estProjet = note.nom === projet.nom;
      chemins.set(simplifier(`${projet.id}/${note.nom}`), { projet: projet.id, note: estProjet ? { ...note, motsCles: projet.suivi.motsCles } : note, estProjet });
    }
  }
  return chemins;
}

// Une adresse, ou une note : { cle, titre, note, format }. note : { projet, id, estProjet }, seulement si la personne y a accès.
function decrireCible({ titre, adresse }, { projet, dossier, noms }, chemins) {
  const chemin = trouverChemin(adresse, { projet, dossier, noms });
  const format = lireFormat(adresse);
  if (chemin === null) return { cle: reduireAdresse(adresse), titre, adresse, format };
  const trouvee = chemin && chemins.get(simplifier(chemin));
  // Note retirée, ou d'un projet auquel la personne n'a pas accès : son nom reste écrit, sans lien.
  if (!trouvee) return { cle: simplifier(chemin ?? `${projet}/${adresse}`), titre, format, projetCible: chemin?.split("/")[0] };
  const { note, estProjet } = trouvee;
  return {
    cle: simplifier(`${trouvee.projet}/${note.nom}`), titre: nommerTitre(note), format,
    ...(!estProjet && estNoteArchivee(note) && { estRangee: true }),
    note: { projet: trouvee.projet, id: note.id, estProjet, ...(estFermee(note) && { estFermee: true }) }, responsablesNote: note.responsables, motsCles: note.motsCles, modification: note.modification?.date,
  };
}

// Ressources de toutes les notes : { cle, titre, adresse, note, format, description, motsCles, modification, associations, archivee }.
// associations : [{ projet, note, nom, precision, estProjet, estMandat, estEquipe }], en ordre alphabétique. estProjet : note principale d'un projet, d'un mandat ou de l'espace de l'équipe. estEquipe : présent, et vrai, pour cet espace. modification : date, seulement pour une note.
// responsables : ceux des notes qui contiennent la ressource, sans doublon. estMienne : faux si seules des notes d'autres membres, que la personne peut lire, la contiennent. personne : son nom.
export function reunirRessources(projets, notes, liens, personne = "") {
  const chemins = indexer(projets, notes);
  const ressources = new Map();
  for (const source of listerSources(projets, notes, liens, personne)) {
    for (const lien of source.liens) {
      const cible = decrireCible(lien, source, chemins);
      if (!ressources.has(cible.cle)) ressources.set(cible.cle, { motsCles: [], modification: "", ...cible, description: lien.description, sources: new Set() });
      ressources.get(cible.cle).sources.add(source);
    }
  }
  return [...ressources.values()].map(({ sources, motsCles, modification, responsablesNote = [], estRangee = false, ...ressource }) => {
    const associees = [...sources].filter(({ note }) => note !== NON_ASSOCIEES);
    return {
      ...ressource,
      motsCles: motsCles ?? [], modification: modification ?? "",
      associations: associees.map(({ projet, note, nom, precision, estProjet, estMandat, estEquipe }) => ({ projet, note, nom, ...(precision && { precision }), estProjet, estMandat, ...(estEquipe && { estEquipe }) })).sort((a, b) => comparer(a.nom, b.nom)),
      responsables: [...new Set([...sources].flatMap(({ responsables }) => responsables).concat(responsablesNote))].sort(comparer),
      estMienne: [...sources].some(({ estMienne }) => estMienne),
      archivee: estRangee || (associees.length > 0 && associees.every(({ archive }) => archive)),
    };
  });
}

// --- Liste ---

// « oui » ou « non », comme dans une recherche.
export const estAssociee = ({ associations }) => (associations.length > 0 ? t("oui") : t("non"));
const lireProprietes = ({ format, associations, responsables }) => ({
  responsables,
  types: [format.nom], associees: [estAssociee({ associations })], associations: associations.map(({ nom }) => nom), projets: associations.filter(({ estProjet, estMandat, estEquipe }) => estProjet && !estMandat && !estEquipe).map(({ nom }) => nom),
});

// Ressources d'une portée qui correspondent au filtre. Forme du filtre : voir chercher.js. passages : { identifiant: passage } des notes dont le texte contient les mots cherchés.
export function retenirRessources(ressources, { portee, filtre, passages = {} }) {
  const recherche = lireRecherche(filtre);
  return ressources.filter((ressource) => PORTEES_RESSOURCES[portee].retenir(ressource)
    && retenirProprietes(lireProprietes(ressource), recherche)
    && correspond({ nom: ressource.titre, type: ressource.format.nom, motsCles: ressource.motsCles, texte: ressource.description },
      { ...recherche, ...(ressource.note && Object.hasOwn(passages, ressource.note.id) && { mots: [] }) }));
}

const LECTURES = {
  nom: ({ titre }) => titre,
  type: ({ format }) => format.nom,
  association: ({ associations }) => associations.map(({ nom }) => nom).join(", "),
  responsable: ({ responsables }) => responsables.join(", "),
  modification: ({ modification }) => modification,
};
// Une valeur absente est toujours à la fin.
export function trierRessources(ressources, { colonne, croissant }) {
  const lire = LECTURES[colonne];
  return ressources.toSorted((a, b) => Boolean(lire(b)) - Boolean(lire(a)) || (croissant ? 1 : -1) * comparer(lire(a), lire(b)) || comparer(a.titre, b.titre));
}

const recentes = (notes) => notes.toSorted((a, b) => b.date.localeCompare(a.date)); // la plus récente en premier

const situerContenant = (projet) => (estMandatEquipe(projet) ? MANDATS : estEspaceEquipe(projet) ? NOM_EQUIPE : t("Projet")); // la page traduit une sorte quand elle l'affiche : voir nommerNature
// Notes qui peuvent devenir une ressource : { projet, chemin, titre, origine, precision }. chemin : « projet/note ». origine : « Projet », nom du projet, titre du mandat et son responsable si deux mandats ont ce titre, ou sorte d'une note hors projet.
// projet et note : ceux de la note qui reçoit la ressource, et qui n'est pas proposée. Les autres notes de son projet en font déjà partie.
export const listerNotesReliables = ({ projets, projet, note }) => projets.map((source) => (estEspaceEquipe(source) ? retirerPrincipale(source) : source)).filter(({ id, sorte }) => id !== projet || id === ESPACE || estEspaceEquipe({ sorte })).flatMap(({ id, nom: titre, sorte, precision, notes }) => (id === ESPACE ? recentes(notes) : notes)
  .filter(({ nom }) => !(id === projet && nom === note))
  .map(({ nom, type }) => ({
    projet: id, chemin: `${id}/${nom}`, titre: nommerTitre({ nom, type }), precision: decrireTitre({ nom, type }).precision, origine: id === ESPACE || estNotePartagee({ sorte }) ? nommerNature(lireSorte(nom)) : nom === titre ? nommerNature(situerContenant({ sorte })) : [nommerProjet({ nom: titre, sorte }), precision].filter(Boolean).join(", "), ...(nom === titre && { precision }),
  })));

const lireDroitAssociation = (projet, pourNote) => (pourNote ? projet.droit : lireDroitNote(projet, trouverNoteProjet(projet).id));
// Notes qui peuvent recevoir une ressource : { projet, note, chemin, nom, sorte, fixe, estProjet }. sorte : « Projet », « Groupe », ou celle d'une note hors projet. estProjet : voir reunirRessources.
// Les projets offerts sont ceux où la personne participe et peut écrire. Le propriétaire de l'équipe peut écrire dans les autres, qui ne sont pas offerts.
// Une note archivée, ou en lecture seule, n'est pas offerte non plus, sauf si elle fait partie de actuels : les associations d'une ressource. fixe : la personne ne peut pas la modifier.
// Les notes hors projet les plus récentes viennent en premier.
// pourNote : la ressource est une note. Un membre en ajoute une au groupe même s'il ne modifie pas la liste de ses adresses URL, qui est écrite dans la note principale.
export const listerAssociations = (projets, notes, actuels = [], pourNote = false) => [
  ...projets.filter((projet) => trouverNoteProjet(projet) && ((lireDroitAssociation(projet, pourNote) === "modification" && projet.participe !== false && !estProjetClos(projet)) || actuels.some((actuel) => actuel.projet === projet.id)))
    .map((projet) => ({ projet: projet.id, note: trouverNoteProjet(projet).id, chemin: `${projet.id}/${projet.nom}`, nom: nommerProjet(projet), sorte: situerContenant(projet), precision: projet.precision, fixe: lireDroitAssociation(projet, pourNote) !== "modification", estProjet: true })).sort((a, b) => comparer(a.nom, b.nom)),
  ...projets.filter((projet) => !estNotePartagee(projet)).flatMap((projet) => listerNotesSources(projet).filter(({ id }) => lireDroitNote(projet, id) === "modification" || actuels.some(({ note }) => note === id)).map(({ id, nom }) => ({ projet: projet.id, note: id, chemin: `${projet.id}/${nom}`, nom, sorte: NOM_EQUIPE, fixe: lireDroitNote(projet, id) !== "modification", estProjet: false }))),
  ...projets.filter(estNotePartagee).flatMap((projet) => listerNotesSources(projet).filter((note) => (projet.droit === "modification" && !estArchivee(note)) || actuels.some((actuel) => actuel.note === note.id))
    .map(({ id, nom, type }) => ({ projet: projet.id, note: id, chemin: `${projet.id}/${nom}`, ...titrer({ nom, type }), sorte: lireSorte(nom), fixe: projet.droit !== "modification", estProjet: false }))),
  ...recentes(notes.filter((note) => aRessources(note) && (!estArchivee(note) || actuels.some((actuel) => actuel.note === note.id))))
    .map(({ id, nom, type }) => ({ projet: ESPACE, note: id, chemin: `${ESPACE}/${nom}`, ...titrer({ nom, type }), sorte: lireSorte(nom), fixe: false, estProjet: false })),
];

// Notes auxquelles une note peut être associée. Un projet, un mandat de l'équipe ou l'équipe la reçoit, et une note hors projet contient un lien vers elle.
export const listerAssociationsNote = (projets, notes, actuels = []) => listerAssociations(projets, notes, actuels.filter(({ projet }) => projet === ESPACE), true)
  .filter(({ projet, estProjet }) => estProjet || projet === ESPACE);

// Ressources de l'équipe, pour la page « Groupe ».
export const retenirRessourcesEquipe = (ressources) => ressources.filter(({ associations }) => associations.some(({ estEquipe }) => estEquipe));
