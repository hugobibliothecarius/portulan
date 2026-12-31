// Suppression définitive d'éléments de la corbeille, soit des notes, des projets ou des mandats : ce que la personne peut effacer, et les conséquences à lire avant de confirmer. Ce module est sans interface : les tests le lisent.
import { fort } from "./effets.js";
import { EFFACER, nommerFenetre } from "../shared/verbes.js";

// Mots qui désignent des éléments, avec leur accord. nature : « projet » ou « mandat », absente pour une note. Des natures différentes sont des « éléments ».
const ACCORDS = {
  note: { partage: "Une note partagée", nom: "Note", le: "La note", noms: "notes", e: "e" },
  projet: { partage: "Un projet", nom: "Projet", le: "Le projet", noms: "projets", e: "" },
  mandat: { partage: "Un mandat", nom: "Mandat", le: "Le mandat", noms: "mandats", e: "" },
  element: { partage: "Un élément partagé", noms: "éléments", e: "" },
};
export function accorder(elements, composer) {
  const natures = new Set(elements.map(({ nature }) => nature ?? "note"));
  return composer(ACCORDS[natures.size > 1 ? "element" : [...natures][0]]);
}

// Portée d'une note : sur l'ordinateur seulement, partagée avec des participants, dans un projet ou un mandat, ou dans l'équipe.
const PORTEES = {
  ordinateur: { une: "La note non partagée", plusieurs: "Les notes non partagées" },
  partagee: { une: "La note partagée", plusieurs: "Les notes partagées" },
  projet: { une: "La note de projet", plusieurs: "Les notes de projet" },
  mandat: { une: "La note de mandat", plusieurs: "Les notes de mandat" },
  equipe: { une: "La note du groupe", plusieurs: "Les notes du groupe" },
};
// Qui peut effacer les notes d'un projet, ou celles de l'équipe : début d'une phrase, avec son verbe.
// Le responsable d'une note de l'équipe n'est pas connu si elle a été créée avec une version antérieure du serveur : seul le propriétaire peut alors l'effacer.
function nommerDroit([{ portee, responsable }, ...autres]) {
  if (portee !== "equipe") return responsable ? [`Seul le responsable du ${portee}, `, fort(responsable), ", peut"] : [`Seul le responsable du ${portee} peut`];
  if (![responsable, ...autres.map((note) => note.responsable)].some(Boolean)) return ["Seul le ", fort("propriétaire du groupe"), " peut"];
  const nom = autres.length === 0 ? ["le responsable de la note, ", fort(responsable), ","] : ["le responsable de chaque note"];
  return ["Seuls ", ...nom, " et le ", fort("propriétaire du groupe"), " peuvent"];
}

// Aucun élément choisi n'est disponible hors ligne. verbe : « restauré » ou « supprimé ». suite : « définitivement ».
export const expliquerCoupure = (elements, verbe, suite = "") => accorder(elements, ({ partage, e }) => `${partage} n'est pas ${verbe}${e}${suite} hors ligne`);

// Raison pour laquelle aucune note choisie ne peut être effacée, ou une chaîne vide. notes : voir reunirSupprimees. estHorsLigne(projet) : le serveur ne répond pas.
export function expliquerRefus(notes, estHorsLigne) {
  if (notes.length === 0 || notes.some((note) => estEffacable(note, estHorsLigne))) return "";
  if (notes.every(({ contenant }) => contenant)) return "Seul le projet ou le mandat entier peut être supprimé définitivement";
  const note = notes.find(({ projet }) => !estHorsLigne(projet));
  if (!note) return expliquerCoupure(notes, "supprimé", " définitivement");
  if (note.effacable === undefined) return "Le serveur doit être mis à jour"; // il ne dit pas qui peut effacer la note
  const cible = `supprimer définitivement ${notes.length > 1 ? "ces notes" : "cette note"}`;
  if (note.portee !== "equipe") return `Seul le responsable du ${note.portee} peut ${cible}`;
  return note.responsable ? `Seuls le responsable de la note et le propriétaire du groupe peuvent ${cible}` : `Seul le propriétaire du groupe peut ${cible}`;
}
export const estEffacable = ({ projet, effacable }, estHorsLigne) => effacable === true && !estHorsLigne(projet);

export const nommerEffacement = (notes) => accorder(notes, ({ le, noms }) => (notes.length > 1 ? `${EFFACER} les ${notes.length} ${noms}` : nommerFenetre(`${EFFACER} ${le.toLowerCase()}`, notes[0].titre)));
export const avertirEffacement = (notes) => accorder(notes, ({ le, noms, e }) => (notes.length > 1 ? `Les ${noms} ne pourront plus être restauré${e}s.` : `${le} ne pourra plus être restauré${e}.`));

// Conséquences. effacees : notes que la personne peut effacer. autres : notes choisies qui demeurent dans la liste.
export function annoncerEffacement(effacees, autres, estHorsLigne) {
  const groupes = Object.groupBy(effacees, ({ portee, nature }) => (nature ? `${nature} entier` : portee));
  const estMelange = Object.keys(groupes).length > 1;
  const lignes = Object.values(groupes).map((notes) => {
    const pluriel = notes.length > 1;
    const [{ portee, nature }] = notes;
    if (nature) return annoncerProjets(notes);
    const sujet = estMelange ? PORTEES[portee][pluriel ? "plusieurs" : "une"] : pluriel ? "Les notes" : "La note";
    const verbe = pluriel ? "seront effacées" : "sera effacée";
    if (portee === "ordinateur") return { texte: [`${sujet} ${verbe} de `, fort(notes.some(({ synchronisee }) => synchronisee) ? "tous vos appareils" : "cet appareil"), "."] };
    const personnes = portee === "equipe" ? "tous les membres du groupe" : new Set(notes.map(({ projet }) => projet)).size > 1 || portee === "partagee" ? "tous les participants" : `tous les participants du ${portee}`;
    return { texte: [`${sujet} ${verbe} pour `, fort(personnes), "."] };
  });
  const suite = effacees.some(({ portee }) => portee !== "ordinateur") ? [{ texte: ["L'historique et les commentaires seront aussi effacés."] }] : [];
  return [...lignes, ...suite, ...annoncerAutres(autres, estHorsLigne)];
}

// Projets ou mandats entiers, avec toutes leurs notes.
function annoncerProjets(projets) {
  const [pluriel, nombre] = [projets.length > 1, projets.reduce((somme, projet) => somme + projet.nombre, 0)];
  const sujet = accorder(projets, ({ le, noms }) => (pluriel ? `Les ${noms}` : le));
  const possessif = pluriel ? (nombre > 1 ? "leurs" : "leur") : nombre > 1 ? "ses" : "sa";
  const suite = nombre === 0 ? [] : [` et ${possessif} `, fort(nombre > 1 ? `${nombre} notes` : "note")];
  return { texte: [sujet, ...suite, pluriel || nombre > 0 ? " seront effacés pour " : " sera effacé pour ", fort("tous les participants"), "."] };
}

// Notes qui demeurent dans la liste, une ligne par projet, avec la raison.
function annoncerAutres(autres, estHorsLigne) {
  // Une note supprimée avec un projet l'est définitivement avec lui.
  const contenues = autres.filter(({ contenant }) => contenant);
  const suite = contenues.length === 0 ? [] : [{ texte: contenues.length > 1 ? [fort(`${contenues.length} notes`), " demeureront dans la liste, avec leur projet ou leur mandat."] : ["La note «\u00a0", fort(contenues[0].titre), `\u00a0» demeurera dans la liste, avec son ${contenues[0].portee}.`] }];
  const demeurer = (notes) => (notes.length > 1 ? ["Les ", fort(`${notes.length} notes`), notes[0].portee === "equipe" ? " du groupe" : ` de « ${notes[0].origine} »`, " demeureront dans la liste."]
    : [accorder(notes, ({ le }) => `${le} «\u00a0`), fort(notes[0].titre), "\u00a0» demeurera dans la liste."]);
  return [...Object.values(Object.groupBy(autres.filter(({ contenant }) => !contenant), ({ projet }) => projet)).map((notes) => {
    const pronom = notes.length > 1 ? "les" : notes[0].nature ? "le" : "la";
    if (estHorsLigne(notes[0].projet)) return { texte: [...demeurer(notes), " Le serveur est nécessaire pour ", `${pronom} supprimer définitivement.`] };
    if (notes[0].effacable === undefined) return { texte: [...demeurer(notes), " Le serveur doit être mis à jour."] };
    return { texte: [...demeurer(notes), " ", ...nommerDroit(notes), ` ${pronom} supprimer définitivement.`] };
  }), ...suite];
}
