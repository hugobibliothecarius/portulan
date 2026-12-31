// Page « Journal » : notes du jour, rencontres, évènements et notes sans projet, réunies par mois. Les rencontres de l'équipe y apparaissent aussi, et les notes que les autres membres ont rendues visibles.
import { t } from "../shared/langue.js";
import { JOURNAL } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creerPastille, lireListe, suivreServeur } from "./commun.js";
import { JOURNAL as SORTE, offreVisibles, reunirNotes } from "../shared/espace.js";
import { decrire, decrireVisible, listerRencontresEquipe, PORTEES_JOURNAL } from "./journal-liste.js";
import { ouvrirNouvelleNoteJournal } from "./nouvelle-note.js";
import { installerPageNotes } from "./page-notes.js";

const page = installerPageNotes({
  cle: "journal",
  adresse: JOURNAL,
  signe: "journal",
  async lire() {
    const [liste, espace] = await Promise.all([lireListe(), window.pont.lireEspace()]);
    const { espaceEquipe, notesPartagees = [], espacesVisibles = [] } = liste ?? {};
    return {
      notes: [...reunirNotes(SORTE, espace, liste).map((note) => (note.projet ? decrireVisible(note) : decrire(note))), ...listerRencontresEquipe(liste ?? undefined)],
      espaces: [espace, ...(espaceEquipe ? [espaceEquipe] : []), ...notesPartagees, ...espacesVisibles],
      portees: offreVisibles(liste, "journal") ? PORTEES_JOURNAL : undefined,
    };
  },
  colonnes: { type: ({ type }) => type, responsable: ({ responsables }) => responsables.map((nom) => creerPastille(nom)) },
  proprietes: ["types", "projets", "motsCles"],
  vides: {
    liste: [t("Vos notes apparaîtront ici"), t("Ajoutez une note, une rencontre ou un évènement.")],
    miennes: [t("Aucune note dans « Mes notes »"), t("Pour voir les notes des autres membres, choisissez « Toutes ».")],
  },
  ajouter: ouvrirNouvelleNoteJournal,
});
await page.demarrer();
await suivreServeur(page.actualiser); // les rencontres de l'équipe et les notes des autres membres
