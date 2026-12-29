// Relie un éditeur Milkdown à une note partagée. Le texte Markdown demeure la seule source : le serveur, l'historique et le fichier .md le lisent sans connaître Milkdown.
import { documentSerializerCtx, markdownSourceKey, serializerCtx, sourceParserCtx } from "@milkdown/kit/core";
import { computeDocDiff } from "@milkdown/kit/prose";
import { Slice } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey } from "@milkdown/kit/prose/state";
import { StepMap } from "@milkdown/kit/prose/transform";
import { $prose } from "@milkdown/kit/utils";
import * as Y from "yjs";
import { VISUEL } from "./annulation.js";
import { comparerLettres } from "../shared/fusion.js";

const LOCAL = "local"; // origine d'une modification faite dans l'éditeur
export const RECU = "texte-recu"; // annonce une modification qui vient du texte partagé : « autre », ou « annulation » si la personne annule ou rétablit la sienne
const ESSAIS = 20; // protections retirées au plus à chaque modification

// --- Texte ---

// Retire ce que le Markdown ne conserve pas : une espace en fin de ligne, qui attend le mot suivant, et un paragraphe vide, dans une citation aussi. Un bloc de code ne change pas.
export function epurer(markdown) {
  const lignes = [];
  let cloture;
  let suitVide = true; // la ligne précédente est vide, ou n'a que les signes d'une citation. Rien ne précède la première ligne
  let rangees = 0; // rangées d'un tableau déjà lues
  for (const ligne of markdown.replaceAll("&#x20;", " ").split("\n")) {
    const marque = /^[\s>]*(?:(?:[-*+]|\d+[.)]) )*(`{3,}|~{3,})/.exec(ligne)?.[1];
    if (cloture || marque) {
      if (!cloture) cloture = marque;
      else if (marque?.startsWith(cloture)) cloture = undefined;
      lignes.push(ligne);
      suitVide = false;
      continue;
    }
    // La deuxième rangée d'un tableau sépare les titres : trois tirets au moins, comme dans Obsidian.
    rangees = /^[\s>]*\|/.test(ligne) ? rangees + 1 : 0;
    const estSeparation = rangees === 2 && /^[\s>]*\|( :?-+:? \|)+$/.test(ligne);
    const reste = estSeparation ? ligne.replace(/-+/g, (tirets) => tirets.padEnd(3, "-")) : ligne.trimEnd();
    const estVide = /^[\s>]*$/.test(reste);
    if (!estVide || !suitVide) lignes.push(reste);
    else if (reste.length < (lignes.at(-1)?.length ?? 0)) lignes[lignes.length - 1] = reste; // fin de la citation
    suitVide = estVide;
  }
  return lignes.join("\n");
}

// Retourne placer(position, apres) : place, dans le texte b, d'une position du texte a. apres : une position à la limite d'un écart se place après lui.
export function situer(a, b) {
  const ecarts = comparerLettres(a, b);
  return (position, apres) => {
    let decalage = 0;
    for (const ecart of ecarts) {
      if (ecart.position > position || (ecart.position === position && !apres)) break;
      if (ecart.position + ecart.retire.length > position) return ecart.position + decalage + (apres ? ecart.ajoute.length : 0);
      decalage += ecart.ajoute.length - ecart.retire.length;
    }
    return position + decalage;
  };
}

// Milkdown écrit un même contenu à sa façon (forme normale). Reporte dans le texte d'origine les seuls changements qui mènent de la forme normale à la suivante : le reste garde son écriture.
export function reporter(origine, normale, suivante) {
  const placer = situer(normale, origine);
  return comparerLettres(normale, suivante).reduceRight((texte, { position, retire, ajoute }) => {
    const debut = placer(position, retire !== "");
    const fin = retire ? Math.max(debut, placer(position + retire.length, false)) : debut;
    return texte.slice(0, debut) + ajoute + texte.slice(fin);
  }, origine);
}

// Milkdown protège par une barre oblique des signes qui n'en ont pas toujours besoin (« \[!NOTE] »). Retire chaque barre ajoutée sans laquelle le texte se lit de la même façon.
function alleger(ancien, nouveau, seLitPareil) {
  const places = new Set();
  let decalage = 0;
  for (const { position, retire, ajoute } of comparerLettres(ancien, nouveau)) {
    for (const { index } of ajoute.matchAll(/\\(?=[^\w\s])/g)) places.add(position + decalage + index);
    decalage += ajoute.length - retire.length;
  }
  // Un « # » seul est un titre : sa barre devient inutile à la lettre suivante.
  for (const { index } of nouveau.matchAll(/^\\#(?=[^\s#])/gm)) places.add(index);
  return [...places].sort((a, b) => b - a).slice(0, ESSAIS).reduce((texte, place) => {
    const essai = texte.slice(0, place) + texte.slice(place + 1);
    return seLitPareil(essai) ? essai : texte;
  }, nouveau);
}

// Un bloc se lit sans le reste de la note s'il est entouré de lignes vides, et s'il ne contient ni référence, ni HTML, ni bloc de code.
const estIsolable = (bloc, avant, apres) => /(^|\n[ \t]*\n)$/.test(avant) && /^([ \t]*\n[ \t]*(\n|$)|$)/.test(apres)
  && !/^\s*(```|~~~|---)|</m.test(bloc) && !/(^|[^\][])\[(?![ xX]\]|\[)[^\]]*\](?!\()/.test(bloc);

// --- Document ---

// Milkdown donne à chaque titre un identifiant qui n'est pas du contenu.
export const comparer = (a, b) => computeDocDiff(a, b, { ignoreAttrs: { heading: ["id"] } });
const estPareil = (a, b) => a.eq(b) || comparer(a, b).length === 0;
const estVide = (bloc) => bloc.type.name === "paragraph" && bloc.childCount === 0;
const isoler = (bloc) => bloc.type.schema.topNodeType.create(null, [bloc]);
const ontMemesBlocs = (a, b) => a.childCount === b.childCount && a.children.every((bloc, i) => bloc.eq(b.child(i)) || estPareil(isoler(bloc), isoler(b.child(i))));

// Place de chaque bloc d'un document dans son texte, ou undefined si une place est inconnue.
function situerBlocs({ doc, source }) {
  const places = source?.blocks;
  return places?.length === doc.childCount && places.every(Boolean) ? places.map(({ from, to }) => ({ from, to })) : undefined;
}

// Reporte dans tr, à partir de la position debut, les changements qui mènent de a à b. suivre(position, cote) : place actuelle d'une position de a.
function remplacer(tr, a, b, debut = 0, suivre = (position) => position) {
  for (const { fromA, toA, fromB, toB } of comparer(a, b).toReversed()) {
    tr.replace(debut + suivre(fromA, fromA === toA ? -1 : 1), debut + suivre(toA, -1), b.slice(fromB, toB));
  }
  tr.doc.check();
}

// --- Lien ---

// ctx : contexte de Milkdown. vue : son affichage. partage : document Yjs de la note.
// surTexte(texte, places) : le texte a changé. places : celle de chaque bloc affiché dans ce texte, { from, to }, ou undefined pour un bloc sans place connue.
// Retourne { envoyer, recevoirAttente, detruire }. envoyer est à appeler après chaque changement du document affiché.
export function relierTexte({ ctx, vue, partage, surTexte = () => {} }) {
  const lire = ctx.get(sourceParserCtx);
  const ecrire = (doc) => epurer(ctx.get(serializerCtx)(doc));
  const lireBloc = (markdown) => {
    const { doc } = lire(markdown);
    return doc.childCount === 1 ? doc.child(0) : undefined;
  };

  // Copie de la note propre à l'éditeur. Pendant la saisie d'une lettre accentuée, le texte reçu attend, et Yjs garde la place de la frappe.
  const copie = new Y.Doc();
  Y.applyUpdate(copie, Y.encodeStateAsUpdate(partage));
  const texte = copie.getText("contenu");
  const attente = [];

  let markdown; // texte de la copie
  let doc; // ce texte, lu par Milkdown
  let blocs; // place de chaque bloc de doc dans markdown
  let normale; // forme normale de doc, ou undefined : à calculer
  let affiche; // document affiché, s'il a les mêmes blocs que doc
  let recoit = false; // une modification reçue change le document affiché
  let cause; // voir RECU

  function retenir(nouveau, lu) {
    markdown = nouveau;
    doc = lu.doc;
    blocs = situerBlocs(lu);
    normale = undefined;
  }
  const lireNormale = () => (normale ??= ecrire(doc));
  const noterAffiche = () => { affiche = blocs && ontMemesBlocs(doc, vue.state.doc) ? vue.state.doc : undefined; };
  retenir(texte.toString(), lire(texte.toString()));
  noterAffiche();

  // Milkdown ne situe pas les blocs d'une note qui n'a que ses métadonnées, car il y ajoute un paragraphe vide. Ce bloc seul occupe tout le texte.
  const situerSeul = () => (doc.children.filter((bloc) => !estVide(bloc)).length === 1 ? [{ from: 0, to: markdown.trimEnd().length }] : []);

  // Un paragraphe vide affiché n'est pas dans le texte : les autres blocs ont le même ordre des deux côtés.
  function annoncer() {
    const affiches = vue.state.doc.children;
    const places = blocs?.filter((_, rang) => !estVide(doc.child(rang))) ?? situerSeul();
    const estConnu = places.length === affiches.filter((bloc) => !estVide(bloc)).length;
    surTexte(markdown, affiches.map((bloc) => (estConnu && !estVide(bloc) ? places.shift() : undefined)));
  }

  // Remplace un seul bloc de l'état retenu.
  function retenirBloc(rang, nouveau, bloc) {
    const decalage = nouveau.length - markdown.length;
    markdown = nouveau;
    doc = doc.copy(doc.content.replaceChild(rang, bloc));
    blocs = blocs.map(({ from, to }, i) => ({ from: i > rang ? from + decalage : from, to: i >= rang ? to + decalage : to }));
    normale = undefined;
  }
  const couper = ({ from, to }) => [markdown.slice(0, from), markdown.slice(from, to), markdown.slice(to)];

  function modifierCopie(nouveau) {
    copie.transact(() => {
      for (const { position, retire, ajoute } of comparerLettres(markdown, nouveau).toReversed()) {
        texte.delete(position, retire.length);
        texte.insert(position, ajoute);
      }
    }, LOCAL);
  }

  // Écrit la modification d'un seul bloc, sans relire le reste de la note. Retourne false si c'est impossible.
  function envoyerBloc() {
    const actuel = vue.state.doc;
    if (!affiche || actuel.childCount !== affiche.childCount) return false;
    const changes = actuel.children.flatMap((bloc, i) => (bloc === affiche.child(i) ? [] : [i]));
    if (changes.length === 0) return true;
    if (changes.length > 1) return false;
    const [rang] = changes;
    const [avant, ancien, apres] = couper(blocs[rang]);
    if (!estIsolable(ancien, avant, apres)) return false;
    const voulu = isoler(actuel.child(rang));
    let bloc = reporter(ancien, ecrire(isoler(doc.child(rang))).trimEnd(), ecrire(voulu).trimEnd());
    const lu = estIsolable(bloc, avant, apres) && lireBloc(bloc);
    if (!lu || !estPareil(isoler(lu), voulu)) return false;
    bloc = alleger(ancien, bloc, (essai) => estIsolable(essai, avant, apres) && lireBloc(essai)?.eq(lu));
    modifierCopie(avant + bloc + apres);
    retenirBloc(rang, avant + bloc + apres, lu);
    affiche = actuel;
    return true;
  }

  function envoyer() {
    if (recoit) return;
    if (!envoyerBloc()) envoyerNote();
    annoncer();
  }

  function envoyerNote() {
    const suivante = ecrire(vue.state.doc);
    if (suivante !== lireNormale()) {
      const voulu = lire(suivante).doc;
      let nouveau = reporter(markdown, lireNormale(), suivante);
      // En cas d'échec, Milkdown réécrit chaque bloc modifié.
      if (!lire(nouveau).doc.eq(voulu)) nouveau = epurer(ctx.get(documentSerializerCtx)(vue.state.doc, markdownSourceKey.getState(vue.state)));
      const lu = lire(nouveau);
      nouveau = alleger(markdown, nouveau, (essai) => lire(essai).doc.eq(lu.doc));
      modifierCopie(nouveau);
      retenir(nouveau, lire(nouveau));
    }
    noterAffiche();
  }

  function afficher(tr) {
    recoit = true;
    try {
      vue.dispatch(tr.setMeta("addToHistory", false).setMeta(RECU, cause)); // lu aussi par Milkdown, qui ne corrige pas les numéros d'une liste reçue
    } finally {
      recoit = false;
    }
  }

  // Affiche un texte reçu qui change un seul bloc. Retourne false si c'est impossible.
  function recevoirBloc(nouveau) {
    if (!affiche || affiche !== vue.state.doc) return false;
    const passages = comparerLettres(markdown, nouveau);
    const [debut, fin] = [passages[0].position, passages.at(-1).position + passages.at(-1).retire.length];
    const rang = blocs.findIndex(({ from, to }) => debut >= from && fin <= to);
    if (rang === -1) return false;
    const [avant, ancien, apres] = couper(blocs[rang]);
    const bloc = nouveau.slice(avant.length, nouveau.length - apres.length);
    if (!estIsolable(ancien, avant, apres) || !estIsolable(bloc, avant, apres)) return false;
    const [ancienLu, lu] = [lireBloc(ancien), lireBloc(bloc)];
    if (!lu || !ancienLu?.eq(doc.child(rang))) return false;
    const { tr } = vue.state;
    try {
      remplacer(tr, isoler(ancienLu), isoler(lu), affiche.children.slice(0, rang).reduce((somme, { nodeSize }) => somme + nodeSize, 0));
    } catch {
      return false;
    }
    if (tr.doc.childCount !== affiche.childCount || !estPareil(isoler(tr.doc.child(rang)), isoler(lu))) return false;
    afficher(tr);
    retenirBloc(rang, nouveau, lu);
    noterAffiche();
    return true;
  }

  // Retourne la modification préparée, ou undefined si elle échoue ou ne donne pas le document voulu.
  function essayer(voulu, preparer) {
    const { tr } = vue.state;
    try {
      preparer(tr);
    } catch {
      return undefined;
    }
    return ecrire(tr.doc) === ecrire(voulu) ? tr : undefined;
  }

  function recevoir(modifications) {
    copie.transact(() => modifications.forEach((modification) => Y.applyUpdate(copie, modification)));
    const nouveau = texte.toString();
    if (nouveau === markdown) return;
    if (!recevoirBloc(nouveau)) recevoirNote(nouveau);
    annoncer();
  }

  function recevoirNote(nouveau) {
    const lu = lire(nouveau);
    // Le document affiché peut contenir un paragraphe vide, que le texte n'a pas : seuls les changements reçus y sont reportés.
    // Si le résultat diffère du texte partagé, le document affiché est comparé au nouveau, puis remplacé en entier.
    const carte = new StepMap(comparer(doc, vue.state.doc).flatMap(({ fromA, toA, fromB, toB }) => [fromA, toA - fromA, toB - fromB]));
    const tr = essayer(lu.doc, (essai) => remplacer(essai, doc, lu.doc, 0, (position, cote) => carte.map(position, cote)))
      ?? essayer(lu.doc, (essai) => remplacer(essai, essai.doc, lu.doc))
      ?? vue.state.tr.replace(0, vue.state.doc.content.size, new Slice(lu.doc.content, 0, 0));
    retenir(nouveau, lu);
    afficher(tr.setMeta(markdownSourceKey, { source: lu.source }));
    noterAffiche();
  }

  function surPartage(modification, origine) {
    if (origine === VISUEL) return;
    cause = origine instanceof Y.UndoManager ? "annulation" : "autre";
    if (vue.composing) attente.push(modification);
    else recevoir([...attente.splice(0), modification]);
  }
  const surCopie = (modification, origine) => { if (origine === LOCAL) Y.applyUpdate(partage, modification, VISUEL); };
  partage.on("update", surPartage);
  copie.on("update", surCopie);
  annoncer();

  const lien = {
    envoyer,
    // Affiche le texte reçu pendant la saisie d'une lettre accentuée. À appeler quand elle est terminée.
    recevoirAttente() {
      if (!vue.composing && attente.length > 0) recevoir(attente.splice(0));
    },
    detruire() {
      partage.off("update", surPartage);
      copie.destroy();
    },
  };
  return lien;
}

// Délai avant de lire une lettre accentuée : ProseMirror, sur lequel repose Milkdown, l'ajoute au document 20 ms après la fin de sa saisie.
const DELAI_SAISIE = 60;

// Module à ajouter à Milkdown : relie l'éditeur au document partagé dès qu'il est affiché. surTexte : voir relierTexte. surEchec(erreur) : le lien n'a pas pu être créé.
export const creerLien = (partage, surTexte, surEchec) => $prose((ctx) => new Plugin({
  key: new PluginKey("lien-texte"),
  view(vue) {
    let lien;
    // La vue n'est pas complète pendant la création de ses modules.
    const minuterie = setTimeout(() => {
      try {
        lien = relierTexte({ ctx, vue, partage, surTexte: (texte, places) => surTexte(vue, texte, places) });
      } catch (erreur) {
        surEchec(erreur);
      }
    });
    const terminerSaisie = () => setTimeout(() => lien?.recevoirAttente(), DELAI_SAISIE);
    vue.dom.addEventListener("compositionend", terminerSaisie);
    return {
      update(_, precedent) {
        if (vue.state.doc !== precedent.doc) lien?.envoyer();
      },
      destroy() {
        clearTimeout(minuterie);
        vue.dom.removeEventListener("compositionend", terminerSaisie);
        lien?.detruire();
      },
    };
  },
}));
