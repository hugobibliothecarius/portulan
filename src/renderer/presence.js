// Présence : montre qui écrit dans la note affichée, et à quel endroit. Une personne qui lit seulement n'est jamais signalée :
// son ordinateur n'envoie rien, même si son curseur est dans le texte.
import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { ySyncAnnotation } from "y-codemirror.next";
import { listerAuteurs, nommerAuteurs } from "../shared/presence.js";
import { creer, creerPastilleMuette, trouver } from "./commun.js";
import { decoderPosition, encoderPosition } from "./passages.js";
import { autorisee } from "./zones.js";

const PAUSE = 10_000; // après ce délai sans frappe, la personne n'écrit plus
const CADENCE = 300; // au plus trois envois par seconde

export function creerCurseur(nom) {
  const curseur = creer("span", "curseur-auteur");
  curseur.ariaHidden = "true"; // l'entête le dit déjà
  curseur.append(creer("span", "", nom));
  return curseur;
}
class Curseur extends WidgetType {
  constructor(nom) {
    super();
    this.nom = nom;
  }
  eq({ nom }) {
    return nom === this.nom;
  }
  toDOM() {
    return creerCurseur(this.nom);
  }
}
export const montrerCurseurs = StateEffect.define(); // [{ nom, position }]
const curseurs = StateField.define({
  create: () => Decoration.none,
  update(valeur, tr) {
    const recus = tr.effects.findLast((effet) => effet.is(montrerCurseurs))?.value;
    if (!recus) return valeur.map(tr.changes);
    return Decoration.set(recus.map(({ nom, position }) => Decoration.widget({ widget: new Curseur(nom), side: 1 }).range(position)), true);
  },
  provide: (champ) => EditorView.decorations.from(champ),
});

// lireMoi() : identifiant de la personne.
// Retourne { creerReglages, relier, suivre }. suivre(connexion) est à appeler à chaque nouvelle connexion de la note affichée.
export function creerPresence({ lireMoi }) {
  const zone = trouver("presence");
  let connexion;
  let surface; // éditeur de la note (voir surface.js)
  let texte;
  let envoi;
  let pause;

  const annoncer = (ecriture) => connexion?.setAwarenessField("ecriture", ecriture);
  function arreter() {
    clearTimeout(envoi);
    clearTimeout(pause);
    envoi = undefined;
    annoncer(null);
  }
  // Seulement ce que la personne écrit dans le texte : ni le texte des autres, ni un formulaire de la page.
  const suivreFrappe = EditorView.updateListener.of(({ transactions }) => {
    if (transactions.some((tr) => tr.docChanged && !tr.annotation(ySyncAnnotation) && !tr.annotation(autorisee))) noterFrappe();
  });
  function noterFrappe() {
    clearTimeout(pause);
    pause = setTimeout(arreter, PAUSE);
    envoi ??= setTimeout(() => {
      envoi = undefined;
      annoncer(encoderPosition(texte, surface.lireCurseur() ?? 0));
    }, CADENCE);
  }

  function afficher(etats) {
    const auteurs = listerAuteurs(etats, lireMoi());
    const phrase = nommerAuteurs(auteurs.map(({ nom }) => nom));
    if (zone.dataset.phrase !== phrase) {
      zone.dataset.phrase = phrase;
      zone.replaceChildren(...auteurs.slice(0, 3).map(({ nom }) => creerPastilleMuette(nom)), creer("span", "", phrase));
      zone.hidden = phrase === "";
    }
    const places = auteurs.map(({ nom, ecriture }) => ({ nom, position: decoderPosition(texte, ecriture) })).filter(({ position }) => position !== undefined);
    surface?.montrerCurseurs(places);
  }

  return {
    creerReglages(recu) {
      texte = recu;
      return [curseurs, suivreFrappe];
    },
    relier(nouvelle) {
      surface = nouvelle;
      surface.suivreFrappe?.(noterFrappe);
    },
    suivre(nouvelle) {
      connexion = nouvelle;
      const { awareness } = connexion;
      awareness.on("change", () => texte && afficher([...awareness.getStates()].filter(([client]) => client !== awareness.clientID).map(([, etat]) => etat)));
    },
  };
}
