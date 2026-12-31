// Formulaires de la page « Ressources ». Une ressource est une note ou une adresse URL. « Ajouter » et « Modifier » ont les mêmes champs.
// Une note est dans un projet, ou dans le dossier « Hors projets/Ressources » de la personne.
// Une adresse URL est un lien écrit dans la section « Ressources » de chaque note choisie ou, sans association, dans « Hors projets/Ressources.md ». Le serveur n'est pas nécessaire.
// Une note existante se relie dans la section « Ressources » d'une autre note, et non ici : elle est déjà dans Portulan. Seule exception : une note simple de l'équipe devient une de ses ressources.
import { t } from "../shared/langue.js";
import { estPermise } from "../shared/liens.js";
import { adresserListe, adresserNote, RESSOURCES } from "../shared/adresses.js";
import { signalerAjout } from "./banniere.js";
import { preparerChampsAjout } from "./champs-equipe.js";
import { lireNoms } from "./champs-noms.js";
import { creerChampsOrigine, ecrireOrigine } from "./champs-origine.js";
import { creer, creerPrecision, lireDate } from "./commun.js";
import { ESPACE, estFermee, MANDATS, NOM_EQUIPE, nommerNature, reunirAccessibles, trouverSigne } from "../shared/espace.js";
import { fort } from "./effets.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { listerCrees } from "../shared/listes-equipe.js";
import { listerNotesEquipe } from "./journal-liste.js";
import { decrireAccesGroupe } from "../shared/niveaux.js";
import { creerSigne } from "./pictogrammes.js";
import { ADRESSE_REFUSEE, listerAssociations, listerAssociationsNote, reunirRessources } from "../shared/ressources-liste.js";
import { offreChoixNotes } from "../shared/suppressions-liste.js";
import { NOTE } from "../shared/types.js";
import { AJOUTER, nommerFenetre, SUPPRIMER } from "../shared/verbes.js";

// Notes offertes au champ « Association », d'après leur valeur.
const indexer = (associations) => new Map(associations.map((note) => [`${note.projet}/${note.note}`, note]));
const lireValeurs = (association) => association.split("\n").filter(Boolean);
// Icône de l'onglet de chaque note offerte.
const creerImage = (notes) => (valeur) => creerSigne(notes.get(valeur).sorte === NOM_EQUIPE ? "equipe" : trouverSigne(notes.get(valeur).sorte) ?? "projets");
const AUTRE = t("Ajouter une autre note");
// Vrai pour l'espace de l'équipe, et faux pour une seule de ses notes.
const estEquipe = ({ sorte, estProjet }) => sorte === NOM_EQUIPE && estProjet;
// L'espace de l'équipe a déjà ce nom : l'étiquette le répéterait.
const nommerEtiquette = (nom, sorte) => nommerNature(sorte) !== nom && nommerNature(sorte);
const creerEtiquettes = (textes) => textes.map((texte) => creer("span", "etiquette", texte));

// Adresse URL. ressource : celle à modifier, ou undefined pour un ajout. pourEquipe : voir ouvrirNouvelleRessource.
async function ouvrirChamps(ancre, ressource, pourEquipe) {
  const [liste, espace] = await Promise.all([window.pont.liste(), window.pont.lireEspace()]);
  const notes = indexer(listerAssociations(reunirAccessibles(liste ?? {}), espace.notes, ressource?.associations));
  // Un projet est désigné par son identifiant seulement, et une autre note, par le sien.
  const estActuel = ({ projet, note, estProjet }) => ressource?.associations.some((actuel) => actuel.projet === projet && (actuel.estProjet ? estProjet : actuel.note === note)) ?? false;
  const actuels = [...notes].filter(([, note]) => (pourEquipe ? estEquipe(note) : estActuel(note)));
  const fixes = actuels.filter(([, { fixe }]) => fixe).map(([, { nom }]) => t`« ${nom} »`);
  const lecture = fixes.length > 0; // l'adresse et le titre changent dans toutes les notes, ou dans aucune
  const ancienne = ressource && { titre: ressource.titre, adresse: ressource.adresse };
  ouvrirFormulaire({
    ancre,
    titre: ressource ? nommerFenetre(t("Modifier la ressource"), ressource.titre) : t("Ajouter une URL"),
    bouton: ressource ? undefined : AJOUTER,
    champs: [
      { nom: "adresse", libelle: "URL", valeur: ressource?.adresse, requis: true, lecture },
      { nom: "titre", libelle: t("Titre"), valeur: ressource?.titre, requis: true, lecture },
      {
        nom: "association", libelle: t("Association"), type: "liens", valeur: actuels.map(([valeur]) => valeur), vide: t("Aucune note trouvée"),
        autre: AUTRE, image: creerImage(notes),
        options: [...notes].map(([valeur, { nom, sorte, precision, fixe }]) => ({ valeur, titre: nom, precision, fixe, etiquettes: [...creerPrecision(precision), ...creerEtiquettes([nommerEtiquette(nom, sorte), fixe && t("Lecture seule")].filter(Boolean))] })),
        preciser: lecture ? () => [{ signe: "cadenas", texte: [fort(fixes.join(", ")), t` ${fixes.length > 1 ? "sont" : "est"} en lecture seule.`] }] : undefined,
      },
    ],
    async enregistrer({ titre, adresse, association }) {
      if (!estPermise(adresse)) return ADRESSE_REFUSEE;
      const associations = lireValeurs(association).map((valeur) => ({ projet: notes.get(valeur).projet, note: notes.get(valeur).note }));
      const refus = await window.pont.enregistrerRessource(ancienne, { titre, adresse, associations });
      if (refus) return refus;
      if (!ressource && !pourEquipe && !location.pathname.endsWith(`/${RESSOURCES}`)) signalerAjout("Ressources", titre, adresserListe(titre, { page: RESSOURCES })); // la page « Ressources » la montre déjà, et la page « Groupe » aussi
      return undefined;
    },
  });
}

const PLUSIEURS_PROJETS = t("Une note fait partie d'un seul projet ou mandat.");
const nommerContenant = ({ sorte }) => (sorte === MANDATS ? "mandat" : "projet");
const PROJET_ET_EQUIPE = t("Une note fait partie d'un projet ou du groupe, et non des deux.");
const nommerExces = (choisis) => (choisis.length < 2 ? undefined : choisis.some(estEquipe) ? PROJET_ET_EQUIPE : PLUSIEURS_PROJETS);
// Note. note : { id, titre } d'une ressource personnelle à modifier, ou undefined pour un ajout. La nouvelle note s'ouvre après l'ajout.
// Une ressource partagée, conservée après la suppression de son projet par exemple, est offerte aux projets et aux mandats de son responsable.
// associationSeule : la fenêtre vient de la page de la note, où le titre se modifie déjà. Une note déjà dans un projet, un mandat ou l'équipe y demeure : seuls ses liens changent.
// surChangement(enregistree) : { projet, id } de la note, qui a pu changer de place.
async function ouvrirNote(ancre, note, surChangement, pourEquipe, associationSeule = false) {
  const [liste, espace, liens] = await Promise.all([window.pont.liste(), window.pont.lireEspace(), window.pont.lireRessources()]);
  const accessibles = reunirAccessibles(liste ?? {});
  const actuels = note ? reunirRessources(accessibles, espace.notes, liens).find((ressource) => ressource.note?.id === note.id)?.associations ?? [] : [];
  const estPlacee = note !== undefined && !espace.notes.some(({ id }) => id === note.id);
  const contenants = actuels.filter(({ projet }) => projet !== ESPACE).map((actuel) => ({ ...actuel, sorte: actuel.estMandat ? MANDATS : actuel.estEquipe ? NOM_EQUIPE : t("Projet"), fixe: true }));
  // Une ressource partagée, seule dans son espace, peut encore être placée dans un projet ou un mandat par son responsable.
  const estAssociable = offreChoixNotes(liste) && (liste.notesPartagees ?? []).some(({ type, estResponsable, notes: siennes }) => type === "ressources" && estResponsable && siennes.some(({ id }) => id === note?.id));
  const offertes = listerAssociationsNote(accessibles, espace.notes, actuels).filter((offerte) => !estPlacee || offerte.projet === ESPACE || (estAssociable && !estEquipe(offerte)));
  const notes = indexer([...(estPlacee ? contenants.filter(({ projet }) => !offertes.some((offerte) => offerte.projet === projet)) : []), ...offertes]);
  const noms = await lireNoms();
  const { organisations } = noms;
  const groupe = preparerChampsAjout(note ? [] : listerCrees("ressources"), noms);
  const estDeProjet = (valeur) => notes.get(valeur).projet !== ESPACE;
  const trouverProjets = (association) => lireValeurs(association).map((valeur) => notes.get(valeur)).filter(({ projet, fixe }) => projet !== ESPACE && !fixe);
  ouvrirFormulaire({
    ancre,
    titre: associationSeule ? nommerFenetre(t("Associer la note"), note.titre) : note ? nommerFenetre(t("Modifier la note"), note.titre) : t("Ajouter une note"),
    bouton: note ? undefined : AJOUTER,
    champs: [
      ...(associationSeule ? [] : [{ nom: "titre", libelle: t("Titre"), valeur: note?.titre, requis: true }]),
      {
        nom: "association", libelle: t("Association"), type: "liens", vide: t("Aucune note trouvée"),
        valeur: [...notes].filter(([valeur, choix]) => choix.fixe || (pourEquipe && estEquipe(choix)) || actuels.some((actuel) => actuel.projet === ESPACE && valeur === `${ESPACE}/${actuel.note}`)).map(([valeur]) => valeur),
        autre: AUTRE, image: creerImage(notes),
        options: [...notes].map(([valeur, { nom, sorte, precision, fixe }]) => ({ valeur, titre: nom, precision, fixe, etiquettes: [...creerPrecision(precision), ...creerEtiquettes([nommerEtiquette(nom, sorte)].filter(Boolean))] })),
        exclure: (valeur, reliees) => (estDeProjet(valeur) ? nommerExces([valeur, ...reliees.filter(estDeProjet)].map((choisie) => notes.get(choisie)).filter(({ fixe }) => !(estAssociable && fixe))) : undefined),
        preciser({ association }) {
          // Rien à dire si la personne est seule.
          return trouverProjets(association).flatMap((choisi) => (estEquipe(choisi) ? [{ texte: [decrireAccesGroupe(liste?.equipe?.visibilite?.groupe)] }]
            : (liste?.projets.find(({ id }) => id === choisi.projet)?.membres.length ?? 0) > 1 ? [{ texte: [fort(t`Les participants du ${nommerContenant(choisi)}`), t` «\u00a0${choisi.nom}\u00a0» y auront accès.`] }] : []));
        },
      },
      ...(note ? [] : creerChampsOrigine(organisations)), ...groupe.champs, // ceux d'une note existante sont dans sa section « Description »
    ],
    async enregistrer({ titre = note.titre, association, ...saisie }) {
      const projets = trouverProjets(association);
      const refus = nommerExces(projets) || groupe.verifier(saisie);
      if (refus) return refus;
      const choisies = lireValeurs(association).map((valeur) => notes.get(valeur)).filter(({ projet }) => projet === ESPACE).map((choisie) => choisie.note);
      const { erreur, ...enregistree } = await window.pont.enregistrerNoteRessource({ id: note?.id, titre, seulsLiens: estPlacee, projet: projets[0]?.projet, notes: choisies, ...(!note && { entete: groupe.ecrire(ecrireOrigine("", saisie, organisations, undefined, lireDate()), saisie) }) });
      if (erreur !== undefined) return erreur;
      await groupe.ajouter(saisie);
      if (note) await surChangement(enregistree);
      else window.location.href = adresserNote(enregistree);
      return undefined;
    },
  });
}

// Note simple de l'équipe, qui quitte la liste de ses notes pour ses ressources. Une rencontre ou un évènement conserve son type, et n'est pas offert.
async function ouvrirNoteExistante(ancre) {
  const notes = listerNotesEquipe(await window.pont.liste() ?? {}).filter((note) => note.type === NOTE && note.droit !== "lecture" && !estFermee(note));
  ouvrirFormulaire({
    ancre,
    titre: t("Ajouter une note existante"),
    bouton: AJOUTER,
    champs: [{ nom: "note", libelle: t("Note"), type: "liens", unique: true, requis: true, vide: t("Aucune note trouvée"), options: notes.map(({ id, titre }) => ({ valeur: id, titre })) }],
    enregistrer: ({ note }) => window.pont.classerNoteEquipe({ id: note, estRessource: true }),
  });
}

// pourEquipe : l'équipe est déjà choisie dans « Association ». avecAdresse : faux si la personne ne modifie pas la liste des adresses URL du groupe.
export const ouvrirNouvelleRessource = (ancre, { pourEquipe = false, avecAdresse = true } = {}) => ouvrirChoix(ancre, AJOUTER, [
  { contenu: [t("Note")], choisir: () => ouvrirNote(ancre, undefined, undefined, pourEquipe) },
  ...(pourEquipe ? [{ contenu: [t("Note existante")], choisir: () => ouvrirNoteExistante(ancre) }] : []),
  ...(avecAdresse ? [{ contenu: ["URL"], choisir: () => ouvrirChamps(ancre, undefined, pourEquipe) }] : []),
]);
export const ouvrirModificationNote = ouvrirNote;
export const ouvrirAssociation = (ancre, note, surChangement) => ouvrirNote(ancre, note, surChangement, false, true);
export const ouvrirModification = (ancre, ressource) => ouvrirChamps(ancre, ressource);

// Une ressource non associée seulement.
export const ouvrirSuppression = (ancre, { titre, adresse }) => ouvrirFormulaire({
  ancre, titre: nommerFenetre(t("Supprimer la ressource"), titre), bouton: SUPPRIMER, danger: true, champs: [],
  effets: () => [
    { texte: [t("Seul le lien sera supprimé, et non le fichier ou la page qu'il ouvre.")] },
  ],
  enregistrer: () => window.pont.enregistrerRessource({ titre, adresse }),
});
