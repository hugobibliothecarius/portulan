// Métadonnées d'un projet ou d'un mandat du coffre que Portulan ne connaît pas, et champ du groupe qui reçoit chacune.
// Une correspondance est { propriété du coffre: clé du champ }. Une clé vide est le choix « Aucun » : la propriété demeure dans la note, sans être affichée.
import { MANDATS } from "./espace.js";
import { completer, estSelection, nommerAncien, nommerAttribution, reunirChamps, trouverAttribution, trouverNomme } from "./listes-equipe.js";
import { lireProprietes, modifierPropriete } from "./modification.js";
import { PROJETS } from "./noms-dossiers.js";
import { simplifier } from "./notes.js";
import { lireNom, RESERVEES } from "./suivi.js";

// Propriétés d'Obsidian et de l'ancien tableau de suivi, sans valeur à afficher.
const IGNOREES = [...RESERVEES, "visibilite", "cssclasses", "publish", "metadonnees_partagees", "mois", "source", "dossier", "lien", "maj", "attentes_recues"];
const COCHE = "Case à cocher";
const BOOLEENS = { true: true, oui: true, false: false, non: false };
const lireBooleen = (texte) => BOOLEENS[simplifier(texte)];
const lireCible = ({ domaine }) => ({ [PROJETS]: "projets", [MANDATS]: "mandats" }[domaine]);

// Champs que le groupe affiche dans une note du coffre. reglages : ceux du groupe (voir listes-equipe.js).
const listerChamps = (note, reglages) => (lireCible(note) ? reunirChamps(lireCible(note), completer(reglages)) : []);
// Champs qui peuvent recevoir une propriété : une case à cocher reçoit seulement un oui ou un non.
export const listerAcceptables = (champs, valeurs) => champs.filter(({ type }) => type !== COCHE || valeurs.every((valeur) => lireBooleen(valeur) !== undefined));
// Valeurs que la liste du champ ne contient pas. Elles sont importées et affichées telles quelles.
export const listerHorsListe = (champ, valeurs) => (champ && estSelection(champ) ? valeurs.filter((valeur) => !trouverNomme(champ.valeurs, valeur)) : []);

const reunirValeurs = (notes) => [...new Set(notes.flatMap(({ valeurs }) => valeurs))];

// Champ proposé : même nom, puis début du nom, puis au moins la moitié des valeurs.
function proposer(propriete, valeurs, champs) {
  const offerts = listerAcceptables(champs, valeurs);
  const noms = [propriete.replaceAll("_", " "), nommerAncien(propriete) ?? ""].map(simplifier);
  return offerts.find(({ nom }) => noms.includes(simplifier(nom))) ?? offerts.find(({ cle }) => propriete.startsWith(`${cle}_`))
    ?? offerts.find((champ) => estSelection(champ) && listerHorsListe(champ, valeurs).length * 2 <= valeurs.length);
}

// Retourne { proprietes: [{ nom, notes, valeurs, choisi }], champs }, où notes : [{ chemin, titre, valeurs }] contient celles qui ont cette propriété, et choisi, la clé de son champ, ou une chaîne vide.
// Les propriétés que Portulan emploie et les propriétés vides n'y sont pas. choix : correspondances que la personne a choisies.
export function analyserMetadonnees(notes, reglages, choix = {}) {
  const champs = new Map();
  const proprietes = new Map();
  for (const note of notes) {
    if (note.raison || !lireCible(note)) continue;
    for (const champ of listerChamps(note, reglages)) champs.set(champ.cle, champ);
    for (const [nom, textes] of Object.entries(lireProprietes(note.texte))) {
      if (IGNOREES.includes(nom) || textes.length === 0) continue;
      proprietes.set(nom, [...proprietes.get(nom) ?? [], { chemin: note.chemin, titre: note.titre, valeurs: textes.map(lireNom) }]);
    }
  }
  const libres = new Map([...champs].filter(([cle]) => !proprietes.has(cle)));
  const lues = [...proprietes].map(([nom, avec]) => ({ nom, notes: avec, valeurs: reunirValeurs(avec) })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  for (const propriete of lues) {
    const choisie = choix[propriete.nom];
    if (champs.has(propriete.nom)) propriete.choisi = propriete.nom;
    else if (choisie === "" || champs.has(choisie)) propriete.choisi = choisie;
    if (propriete.choisi) libres.delete(propriete.choisi);
  }
  for (const propriete of lues) {
    if (propriete.choisi !== undefined) continue;
    propriete.choisi = proposer(propriete.nom, propriete.valeurs, [...libres.values()])?.cle ?? "";
    libres.delete(propriete.choisi);
  }
  return { proprietes: lues, champs: [...champs.values()] };
}
// Mêmes propriétés, pour certaines notes seulement. Les champs proposés sont ceux du coffre entier : ils ne changent pas d'une importation à l'autre.
export const restreindre = ({ proprietes, champs }, chemins) => ({ champs, proprietes: proprietes.map((propriete) => {
  const notes = propriete.notes.filter(({ chemin }) => chemins.includes(chemin));
  return { ...propriete, notes, valeurs: reunirValeurs(notes) };
}).filter(({ notes }) => notes.length > 0) });
// Texte d'une valeur du coffre : un oui ou un non, comme dans une case à cocher.
export const nommerValeurLue = (valeur) => ({ true: "Oui", false: "Non" }[valeur] ?? valeur);
// Propriétés à montrer à la personne : celles qui n'ont pas le nom d'un champ, et celles dont une valeur n'est pas dans la liste du champ.
export const listerAVerifier = ({ proprietes, champs }) => proprietes.filter(({ nom, valeurs }) => {
  const champ = champs.find(({ cle }) => cle === nom);
  return !champ || listerHorsListe(champ, valeurs).length > 0;
});

// Correspondance qui s'applique à une note : { champs, absentes }. champs : { propriété: clé }. absentes : propriétés qu'aucun champ de la note n'affiche.
export function choisirChamps(note, reglages, proprietes) {
  const offerts = listerChamps(note, reglages).map(({ cle }) => cle);
  const [champs, absentes] = [{}, []];
  if (offerts.length === 0 && !lireCible(note)) return { champs, absentes };
  const presentes = Object.entries(lireProprietes(note.texte)).filter(([nom, textes]) => textes.length > 0 && !IGNOREES.includes(nom)).map(([nom]) => nom);
  for (const nom of presentes) {
    if (offerts.includes(nom)) continue;
    const choisi = proprietes.find((propriete) => propriete.nom === nom)?.choisi;
    if (choisi && offerts.includes(choisi) && !presentes.includes(choisi) && !Object.values(champs).includes(choisi)) champs[nom] = choisi;
    else absentes.push(nom);
  }
  return { champs, absentes };
}

// Le serveur exige une valeur de la liste pour le champ attribué aux membres : sinon, il écrit celle du responsable (voir completerAttribution, serveur.js).
// Retourne ce que la note aura, ou undefined si sa valeur convient : { nom, valeur, perdues }, où valeur est celle de la personne, absente si elle n'en a pas, et perdues les valeurs de la note qui sont remplacées. membre : la personne, avec son profil.
export function prevoirAttribution(note, reglages, champs, membre) {
  const listes = completer(reglages);
  const champ = lireCible(note) && trouverAttribution(listes, lireCible(note));
  if (!champ) return undefined;
  const source = Object.keys(champs).find((nom) => champs[nom] === champ.cle) ?? champ.cle;
  const ecrites = (lireProprietes(note.texte)[source] ?? []).map(lireNom);
  return trouverNomme(champ.valeurs, ecrites[0]) ? undefined : { nom: champ.nom, valeur: nommerAttribution(membre, listes), perdues: ecrites };
}

// Déplace des valeurs d'une propriété à une autre. avant et apres : correspondances de la note. liste : champs du groupe, qui donnent la forme de la valeur.
// Un champ que la personne a déjà rempli dans Portulan n'est pas remplacé.
export function deplacerValeurs(texte, avant, apres, liste) {
  return [...new Set([...Object.keys(avant), ...Object.keys(apres)])].reduce((actuel, nom) => {
    const [de, vers] = [avant, apres].map((champs) => champs[nom] ?? nom);
    const proprietes = lireProprietes(actuel);
    const textes = proprietes[de] ?? [];
    if (de === vers || textes.length === 0 || proprietes[vers]?.length > 0) return actuel;
    const { type } = liste.find(({ cle }) => cle === vers) ?? {};
    const valeur = type === COCHE ? lireBooleen(textes[0]) : textes.length > 1 || type === "Personne" ? textes : textes[0];
    return modifierPropriete(modifierPropriete(actuel, vers, valeur), de, null);
  }, texte);
}
