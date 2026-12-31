// Lecture d'une note : texte libre, objectifs, ressources et jalons. La note n'est jamais modifiée ici : voir modification.js.
import { lireLangue } from "./langue.js";
import { estGroupeAnglais, lireTitre } from "./langue-groupe.js";
import { lireSuivi } from "./suivi.js";
import { listerCles } from "./listes-equipe.js";
import { encoder } from "./notes.js";
import { decrireTitre } from "./types.js";

// « - [Titre](adresse) : description ». La description est facultative.
const RESSOURCE = /^- \[((?:[^[\]\\]|\\.)+)\]\((<[^<>]+>|(?:[^()\s]|\([^()\s]*\))+)\)(?: ?: (.+))?$/;
// « - [ ] 2027-01-08 Texte ». La date est facultative, et « x » indique un jalon terminé.
// Deux personnes qui terminent un jalon au même moment écrivent « [x][x] ».
const JALON = /^- ((?:\[ \])+|(?:\[[xX]\])+) (?:(\d{4}-\d{2}-\d{2}) )?(\S.*)$/;
// « - [ ] Texte ». Un objectif n'a pas de date : une date écrite au début fait partie du texte.
const OBJECTIF = /^- ((?:\[ \])+|(?:\[[xX]\])+) (\S.*)$/;
// Forme de Portulan pour Obsidian : « ✓ 2026-12-20 Texte », dans un bloc de code « portulan ».
const JALON_PORTULAN = /^(?:- )?(✓ )?(?:(\d{4}-\d{2}-\d{2}) )?(\S.*)$/;
// « [Titre](adresse) — description », dans le même bloc.
const RESSOURCE_PORTULAN = /^(?:[-*] )?\[((?:[^[\]\\]|\\.)+)\]\((<[^<>]+>|(?:[^()\s]|\([^()\s]*\))+)\)(?:\s+(?:[—–-]\s+)?(\S.*))?$/;
const BLOC_PORTULAN = /^\s*```portulan\n(?:documents|avancement)\n([\s\S]*?)^```\s*$/md;

function lireRessource(ligne, forme) {
  const [, titre, adresse, description = ""] = ligne.match(forme) ?? [];
  return titre && { titre: titre.replace(/\\(.)/g, "$1"), adresse: adresse.replace(/^<(.*)>$/, "$1"), description };
}

// « Texte du jalon (attente : une chose, une autre) », comme dans Portulan. Deux personnes qui inscrivent la même attente
// au même moment écrivent deux parenthèses : elles sont lues ensemble, sans doublon.
// « \, » est une virgule du texte d'une attente, et non une séparation.
// Une attente peut contenir une paire de parenthèses, par exemple celles d'un lien.
const ATTENTES = /\s*\(attente\s?: *((?:[^()]|\([^()]*\))*)\)/g;
const ATTENTES_ANGLAISES = /\s*\((?:attente\s?|blocked by): *((?:[^()]|\([^()]*\))*)\)/g; // dans un groupe anglais, qui lit aussi le français
const lireForme = () => (estGroupeAnglais() ? ATTENTES_ANGLAISES : ATTENTES);
const lireAttentes = (texte) => [...new Set([...texte.matchAll(lireForme())]
  .flatMap(([, liste]) => liste.split(/(?<!\\),\s+/)).map((attente) => attente.replaceAll("\\,", ",").trim()).filter(Boolean))];

function lireJalon(ligne, forme) {
  const [, coche, date = "", texte] = ligne.match(forme) ?? [];
  return texte && { texte: texte.replace(lireForme(), ""), date, termine: /[x✓]/i.test(coche ?? ""), attentes: lireAttentes(texte) };
}

function lireObjectif(ligne) {
  const [, coche, texte] = ligne.match(OBJECTIF) ?? [];
  return texte && { texte, termine: /x/i.test(coche) };
}

// Limites du bloc, sans les lignes vides qui l'entourent.
function limiterBloc(corps, { 0: bloc, index }, debut) {
  const from = debut + index + bloc.search(/\S/);
  const fin = debut + index + bloc.trimEnd().length;
  return { from, to: Math.min(fin + 1, debut + corps.length) };
}

// Deux modifications faites en même temps, par exemple un déplacement et une case cochée, laissent parfois « [x] » seul,
// ou devant la ligne suivante. Ce reste ne désigne rien.
const RESTE = /^(?:\[[ xX]\])+(?=- |$)/;

// Retourne les éléments d'une section et leurs lignes, ou null si une ligne suit une autre forme.
// debut : position du corps dans la note. portulan : la liste est dans un bloc de code « portulan ».
// superflus : restes et doublons, absents des éléments. Le même élément déplacé par deux personnes en même temps est écrit deux fois.
// zone : limites du bloc, si du texte l'accompagne dans la section.
function lireSection(nom, corps, debut) {
  const bloc = corps.match(BLOC_PORTULAN);
  const depart = debut + (bloc?.indices[1][0] ?? 0);
  const superflus = [];
  const ecrites = [...(bloc ? bloc[1] : corps).matchAll(/^.*\S/gm)].flatMap(({ 0: brute, index }) => {
    const reste = bloc ? "" : brute.match(RESTE)?.[0] ?? "";
    const [from, to] = [depart + index + reste.length, depart + index + brute.length];
    if (reste) superflus.push({ from: from - reste.length, to: from === to && corps.slice(index + brute.length).trim() ? to + 1 : from }); // seul dans la liste : avec sa fin de ligne
    return from === to ? [] : [{ from, to, ligne: brute.slice(reste.length) }];
  });
  const lus = ecrites.map(({ ligne }) => nom === "Objectifs" ? lireObjectif(ligne) : nom === "Ressources"
    ? lireRessource(ligne, bloc ? RESSOURCE_PORTULAN : RESSOURCE) : lireJalon(ligne, bloc ? JALON_PORTULAN : JALON));
  if (lus.length === 0 || !lus.every(Boolean)) return null;
  const empreintes = lus.map((element) => JSON.stringify(element));
  const estPremier = (_, rang) => empreintes.indexOf(empreintes[rang]) === rang;
  superflus.push(...ecrites.filter((ligne, rang) => !estPremier(ligne, rang)).map(({ from, to }) => ({ from, to: to + 1 })));
  const [elements, lignes] = [lus.filter(estPremier), ecrites.filter(estPremier)];
  const autre = bloc && corps.replace(bloc[0], () => "").trim() !== "";
  return { elements, lignes, superflus, portulan: Boolean(bloc), zone: autre ? limiterBloc(corps, bloc, debut) : {} };
}

// Sections que la page affiche dans sa colonne. Un ancien titre est lu comme le nouveau, et n'est pas corrigé dans la note.
// Une section rédigée autrement reste dans le texte.
export const SECTIONS = ["Objectifs", "Jalons", "Ressources"];
const ANCIENS_TITRES = { Avancement: "Jalons", Documents: "Ressources" };
const lireNomSection = (ligne) => {
  const titre = lireTitre(ligne.match(/^## (\S+)[ \t]*$/)?.[1]);
  return ANCIENS_TITRES[titre] ?? (SECTIONS.includes(titre) ? titre : undefined);
};
// from et to : partie que la page masque, et retire avec le dernier élément. Elle ne contient jamais d'autre texte.
function trouverSections(texte, debut) {
  const titres = [...texte.matchAll(/^##? .*$/gm)].filter(({ index }) => index >= debut);
  const sections = titres.flatMap((titre, rang) => {
    const nom = lireNomSection(titre[0]);
    const fin = titres[rang + 1]?.index ?? texte.length;
    const debutCorps = titre.index + titre[0].length;
    const section = nom && lireSection(nom, texte.slice(debutCorps, fin), debutCorps);
    return section ? [{ nom, from: titre.index, to: fin, ...section, ...section.zone }] : [];
  });
  // Une deuxième section du même nom reste dans le texte.
  return sections.filter(({ nom }, rang) => sections.findIndex((section) => section.nom === nom) === rang);
}

// Longueur de l'entête. Vaut 0 si l'entête est absente ou illisible : la personne doit pouvoir la corriger dans le texte.
const mesurerEntete = (texte, suivi) =>
  suivi.erreur ? 0 : texte.match(/^---\n(?:[\s\S]*?\n)??---[ \t]*(?:\n|$)/)?.[0].length ?? 0;

// Une des sections d'une note, ou undefined. nom : voir SECTIONS.
export const trouverSection = (texte, nom) =>
  trouverSections(texte, mesurerEntete(texte, lireSuivi(texte))).find((section) => section.nom === nom);

// Partage une note entre le texte et les parties que la page affiche ailleurs.
// libres : intervalles où l'on écrit, bornes comprises. masques : parties masquées dans l'éditeur.
// affichees : sections que la page de cette note affiche (voir sections.js). Les autres restent dans le texte.
export function partagerNote(texte, affichees = SECTIONS) {
  const suivi = lireSuivi(texte, listerCles());
  const entete = mesurerEntete(texte, suivi);
  const sections = affichees.length === 0 ? [] : trouverSections(texte, entete).filter(({ nom }) => affichees.includes(nom));

  // Le masque comprend la ligne vide qui suit une partie masquée, et celle qui la précède.
  const libres = [];
  const ajouterLibre = (debut, fin, estDernier) => {
    const contenu = texte.slice(debut, fin);
    if (contenu.trim() === "" && debut !== entete) return; // rien entre deux sections
    const sauts = contenu.match(/\n*$/)[0].length;
    const tete = debut > 0 && contenu.startsWith("\n") && (estDernier || contenu.length > 1) ? 1 : 0;
    const queue = estDernier ? 0 : Math.min(2, sauts, contenu.length - tete);
    if (estDernier || queue > 0) libres.push({ from: debut + tete, to: fin - queue });
  };
  let position = entete;
  for (const { from, to } of sections) {
    ajouterLibre(position, from, false);
    position = to;
  }
  ajouterLibre(position, texte.length, true);

  const masques = [];
  let debut = 0;
  for (const { from, to } of libres) {
    if (from > debut) masques.push({ from: debut, to: from - 1 });
    debut = to + 1;
  }
  if (debut < texte.length) masques.push({ from: debut, to: texte.length });

  const elementsDe = (nom) => sections.find((section) => section.nom === nom)?.elements ?? [];
  return { suivi, objectifs: rattacherObjectif(elementsDe("Objectifs"), suivi.objectif), ressources: elementsDe("Ressources"), jalons: elementsDe("Jalons"), libres, masques };
}

// Portulan inscrit un seul objectif, dans l'entête : il est affiché en tête de la liste, sauf s'il y est déjà.
const rattacherObjectif = (objectifs, objectif) =>
  (!objectif || objectifs.some(({ texte }) => texte === objectif) ? objectifs : [{ texte: objectif, termine: false }, ...objectifs]);

// Jalons à venir par date, puis ceux qui n'en ont pas. Les jalons terminés sont à part.
export function trierJalons(jalons) {
  const tries = jalons.toSorted((a, b) => (a.date === "") - (b.date === "") || a.date.localeCompare(b.date));
  return { aVenir: tries.filter(({ termine }) => !termine), termines: tries.filter(({ termine }) => termine) };
}

// Portulan inscrit les attentes du prochain jalon dans l'entête : elles sont affichées avec celles de sa ligne.
export function rattacherAttentes(jalons, attentes = []) {
  const prochain = trierJalons(jalons).aVenir[0];
  return jalons.map((jalon) => (jalon === prochain ? { ...jalon, attentes: [...new Set([...jalon.attentes, ...attentes])] } : jalon));
}

// Ressources d'un projet : ses notes qui ne sont pas écrites dans sa section, de la plus récente à la plus ancienne, puis celles de la section. Un ajout est ainsi en tête.
// notes : dans l'ordre de leur création.
// La note de projet n'y est pas : son contenu est la page elle-même.
export function ajouterNotes(ressources, notes, projet) {
  const connues = new Set(ressources.map(({ adresse }) => lireNomNote(adresse)));
  const autres = notes.filter(({ nom }) => nom !== projet && !connues.has(nom));
  const trouverNote = (adresse) => notes.find(({ nom }) => nom !== projet && nom === lireNomNote(adresse));
  return [
    // « inscrit » distingue les ressources écrites dans la note. « note » est l'identifiant d'une note du projet.
    // La description d'une note créée sans serveur n'est pas encore écrite dans la note de projet.
    ...autres.map(({ id, nom, description = "", nouveau, aRelire = false }) => ({ titre: nom, adresse: `${encoder(nom)}.md`, description, nouveau, aRelire, note: id, inscrit: false })).reverse(),
    ...ressources.map((ressource) => {
      const note = trouverNote(ressource.adresse);
      return { ...ressource, nouveau: note?.nouveau ?? false, ...(note?.commentaires?.nouveau && { nouveauCommentaire: true }), aRelire: note?.aRelire ?? false, note: note?.id };
    }),
  ];
}

// Notes à relier, par projet : { id, titre, notes: [{ nom, titre, fin, precision }] } (voir decrireTitre, types.js). Le projet affiché est le premier, et les autres suivent par ordre alphabétique.
// cherche : partie d'un nom, sans égard aux majuscules ni aux accents. Les noms qui commencent ainsi sont les premiers.
const reduire = (nom) => nom.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function classerNotes(projets, { projet, note, cherche }) {
  const debuteAinsi = ({ titre, fin }) => [titre, fin].some((texte) => reduire(texte).startsWith(reduire(cherche)));
  return projets
    .toSorted((a, b) => (b.id === projet) - (a.id === projet) || a.nom.localeCompare(b.nom, lireLangue()))
    .map(({ id, nom: titre, notes }) => ({
      id,
      titre,
      notes: notes.map(({ nom, type }) => ({ nom, ...decrireTitre({ nom, type }) }))
        .filter(({ nom, cherche: texte }) => reduire(`${nom}\n${texte}`).includes(reduire(cherche)) && !(id === projet && nom === note))
        .toSorted((a, b) => debuteAinsi(b) - debuteAinsi(a) || a.nom.localeCompare(b.nom, lireLangue())),
    }))
    .filter(({ notes: trouvees }) => trouvees.length > 0);
}

// Nom de la note que désigne une adresse relative, par exemple « R%C3%B4les.md ». null : autre adresse.
export function lireNomNote(adresse) {
  if (/^[a-z][a-z\d+.-]*:/i.test(adresse) || !/\.md$/i.test(adresse)) return null;
  try {
    return decodeURIComponent(adresse).replace(/^\.\//, "").slice(0, -3);
  } catch {
    return null; // signe « % » isolé
  }
}

// Chemin de la note que désigne une adresse, « projet/note ». depart : dossier de la note qui contient l'adresse, par exemple « atelier/rencontres/ ».
// « .. » remonte d'un dossier : « ../budget/2027.md » mène à une note d'un autre projet. null : autre adresse.
export function lireCheminNote(adresse, depart) {
  const nom = lireNomNote(adresse);
  if (nom === null) return null;
  const parties = depart.split("/").slice(0, -1);
  for (const partie of nom.split("/")) {
    if (partie !== "..") parties.push(partie);
    else if (parties.pop() === undefined) return null; // au-dessus du dossier des projets
  }
  return parties.length >= 2 ? parties.join("/") : null;
}
