// Suppression définitive d'éléments de la corbeille, soit des notes, des projets ou des mandats : ce que la personne peut effacer, et les conséquences à lire avant de confirmer. Ce module est sans interface : les tests le lisent.
import { t } from "../shared/langue.js";
import { fort } from "./effets.js";
import { EFFACER, nommerFenetre } from "../shared/verbes.js";

// Mots qui désignent des éléments, avec leur accord. nature : « projet » ou « mandat », absente pour une note. Des natures différentes sont des « éléments ».
const ACCORDS = {
  note: { partage: t("Une note partagée"), nom: t("Note"), le: t("La note"), noms: "notes", e: "e" },
  projet: { partage: t("Un projet"), nom: t("Projet"), le: t("Le projet"), noms: "projets", e: "" },
  mandat: { partage: t("Un mandat"), nom: t("Mandat"), le: t("Le mandat"), noms: "mandats", e: "" },
  element: { partage: t("Un élément partagé"), noms: t("éléments"), e: "" },
};
export function accorder(elements, composer) {
  const natures = new Set(elements.map(({ nature }) => nature ?? "note"));
  return composer(ACCORDS[natures.size > 1 ? "element" : [...natures][0]]);
}

// Portée d'une note : sur l'ordinateur seulement, partagée avec des participants, dans un projet ou un mandat, ou dans l'équipe.
const PORTEES = {
  ordinateur: { une: t("La note non partagée"), plusieurs: t("Les notes non partagées") },
  partagee: { une: t("La note partagée"), plusieurs: t("Les notes partagées") },
  projet: { une: t("La note de projet"), plusieurs: t("Les notes de projet") },
  mandat: { une: t("La note de mandat"), plusieurs: t("Les notes de mandat") },
  equipe: { une: t("La note du groupe"), plusieurs: t("Les notes du groupe") },
};
// Qui peut effacer les notes d'un projet, ou celles de l'équipe : début d'une phrase, avec son verbe.
// Le responsable d'une note de l'équipe n'est pas connu si elle a été créée avec une version antérieure du serveur : seul le propriétaire peut alors l'effacer.
function nommerDroit([{ portee, responsable }, ...autres]) {
  if (portee !== "equipe") return responsable ? [t`Seul le responsable du ${portee}, `, fort(responsable), t(", peut")] : [t`Seul le responsable du ${portee} peut`];
  if (![responsable, ...autres.map((note) => note.responsable)].some(Boolean)) return [t("Seul le "), fort(t("propriétaire du groupe")), t(" peut")];
  const nom = autres.length === 0 ? [t("le responsable de la note, "), fort(responsable), ","] : [t("le responsable de chaque note")];
  return [t("Seuls "), ...nom, t(" et le "), fort(t("propriétaire du groupe")), t(" peuvent")];
}

// Aucun élément choisi n'est disponible hors ligne. verbe : « restauré » ou « supprimé ». suite : « définitivement ».
export const expliquerCoupure = (elements, verbe, suite = "") => accorder(elements, ({ partage, e }) => t`${partage} n'est pas ${verbe}${e}${suite} hors ligne`);

// Raison pour laquelle aucune note choisie ne peut être effacée, ou une chaîne vide. notes : voir reunirSupprimees. estHorsLigne(projet) : le serveur ne répond pas.
export function expliquerRefus(notes, estHorsLigne) {
  if (notes.length === 0 || notes.some((note) => estEffacable(note, estHorsLigne))) return "";
  if (notes.every(({ contenant }) => contenant)) return t("Seul le projet ou le mandat entier peut être supprimé définitivement");
  const note = notes.find(({ projet }) => !estHorsLigne(projet));
  if (!note) return expliquerCoupure(notes, t("supprimé"), t(" définitivement"));
  if (note.effacable === undefined) return t("Le serveur doit être mis à jour"); // il ne dit pas qui peut effacer la note
  const cible = t`supprimer définitivement ${notes.length > 1 ? t("ces notes") : t("cette note")}`;
  if (note.portee !== "equipe") return t`Seul le responsable du ${note.portee} peut ${cible}`;
  return note.responsable ? t`Seuls le responsable de la note et le propriétaire du groupe peuvent ${cible}` : t`Seul le propriétaire du groupe peut ${cible}`;
}
export const estEffacable = ({ projet, effacable }, estHorsLigne) => effacable === true && !estHorsLigne(projet);

export const nommerEffacement = (notes) => accorder(notes, ({ le, noms }) => (notes.length > 1 ? t`${EFFACER} les ${notes.length} ${noms}` : nommerFenetre(t`Supprimer définitivement ${le.toLowerCase()}`, notes[0].titre)));
export const avertirEffacement = (notes) => accorder(notes, ({ le, noms, e }) => (notes.length > 1 ? t`Les ${noms} ne pourront plus être restauré${e}s.` : t`${le} ne pourra plus être restauré${e}.`));

// Conséquences. effacees : notes que la personne peut effacer. autres : notes choisies qui demeurent dans la liste.
export function annoncerEffacement(effacees, autres, estHorsLigne) {
  const groupes = Object.groupBy(effacees, ({ portee, nature }) => (nature ? t`${nature} entier` : portee));
  const estMelange = Object.keys(groupes).length > 1;
  const lignes = Object.values(groupes).map((notes) => {
    const pluriel = notes.length > 1;
    const [{ portee, nature }] = notes;
    if (nature) return annoncerProjets(notes);
    const sujet = estMelange ? PORTEES[portee][pluriel ? "plusieurs" : "une"] : pluriel ? t("Les notes") : t("La note");
    const verbe = pluriel ? t("seront effacées") : t("sera effacée");
    if (portee === "ordinateur") return { texte: [t`${sujet} ${verbe} de `, fort(notes.some(({ synchronisee }) => synchronisee) ? t("tous vos appareils") : t("cet appareil")), "."] };
    const personnes = portee === "equipe" ? t("tous les membres du groupe") : new Set(notes.map(({ projet }) => projet)).size > 1 || portee === "partagee" ? t("tous les participants") : t`tous les participants du ${portee}`;
    return { texte: [t`${sujet} ${verbe} pour `, fort(personnes), "."] };
  });
  const suite = effacees.some(({ portee }) => portee !== "ordinateur") ? [{ texte: [t("L'historique et les commentaires seront aussi effacés.")] }] : [];
  return [...lignes, ...suite, ...annoncerAutres(autres, estHorsLigne)];
}

// Projets ou mandats entiers, avec toutes leurs notes.
function annoncerProjets(projets) {
  const [pluriel, nombre] = [projets.length > 1, projets.reduce((somme, projet) => somme + projet.nombre, 0)];
  const sujet = accorder(projets, ({ le, noms }) => (pluriel ? t`Les ${noms}` : le));
  const possessif = pluriel ? (nombre > 1 ? "leurs" : "leur") : nombre > 1 ? "ses" : "sa";
  const suite = nombre === 0 ? [] : [t` et ${possessif} `, fort(nombre > 1 ? t`${nombre} notes` : t("note"))];
  return { texte: [sujet, ...suite, pluriel || nombre > 0 ? t(" seront effacés pour ") : t(" sera effacé pour "), fort(t("tous les participants")), "."] };
}

// Notes qui demeurent dans la liste, une ligne par projet, avec la raison.
function annoncerAutres(autres, estHorsLigne) {
  // Une note supprimée avec un projet l'est définitivement avec lui.
  const contenues = autres.filter(({ contenant }) => contenant);
  const suite = contenues.length === 0 ? [] : [{ texte: contenues.length > 1 ? [fort(t`${contenues.length} notes`), t(" demeureront dans la liste, avec leur projet ou leur mandat.")] : [t("La note «\u00a0"), fort(contenues[0].titre), t`\u00a0» demeurera dans la liste, avec son ${contenues[0].portee}.`] }];
  const demeurer = (notes) => (notes.length > 1 ? [t("Les "), fort(t`${notes.length} notes`), notes[0].portee === "equipe" ? t(" du groupe") : t` de « ${notes[0].origine} »`, t(" demeureront dans la liste.")]
    : [accorder(notes, ({ le }) => t`${le} «\u00a0`), fort(notes[0].titre), t("\u00a0» demeurera dans la liste.")]);
  return [...Object.values(Object.groupBy(autres.filter(({ contenant }) => !contenant), ({ projet }) => projet)).map((notes) => {
    const pronom = notes.length > 1 ? t("les") : notes[0].nature ? t("le") : t("la");
    if (estHorsLigne(notes[0].projet)) return { texte: [...demeurer(notes), t(" Le serveur est nécessaire pour "), t`${pronom} supprimer définitivement.`] };
    if (notes[0].effacable === undefined) return { texte: [...demeurer(notes), t(" Le serveur doit être mis à jour.")] };
    return { texte: [...demeurer(notes), " ", ...nommerDroit(notes), t` ${pronom} supprimer définitivement.`] };
  }), ...suite];
}
