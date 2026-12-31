// Menu d'une note, le même partout où elle apparaît : page « Projets », titre, fil d'Ariane, « Ressources », lien du texte et « Mentions ».
import { lireLangue, t } from "../shared/langue.js";
import { lireDossier } from "../shared/renommage.js";
import { estLisible } from "../shared/visibilite.js";
import { estHorsLigne, signalerCommande } from "./banniere.js";
import { lireGenre, nomme, PERSONNE } from "../shared/contacts-liste.js";
import { CONTACTS, estArchivable, estEspaceEquipe, estLocale, estMandatEquipe, estNoteArchivee, estNotePartagee, IDEES, lireDroitNote, lireSorte, MANDATS, RESSOURCES, trouverType } from "../shared/espace.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { estArchiveSuivi, estFermeParEtat, estPresent } from "../shared/listes-equipe.js";
import { lireNiveauNote } from "../shared/niveaux.js";
import { simplifier } from "../shared/notes.js";
import { ouvrirModificationNote } from "./nouvelle-ressource.js";
import { creerOuvertures } from "./ouverture.js";
import { decrireTitre } from "../shared/types.js";
import { ARCHIVER, DESARCHIVER, EXPORTER, nommerFenetre } from "../shared/verbes.js";

// Le titre d'une note se modifie, et la note se supprime, par son responsable : la personne qui l'a créée, ou le responsable du projet. Le serveur le dit pour chaque note. note : absente pour la note de projet.
export const estDirigee = ({ projet, note }) => projet.droit === "modification" && (estLocale(projet.id) || projet.estResponsable || projet.notes.find(({ id }) => id === note)?.estResponsable === true);

// titre : celui qui est affiché. fin : celui du fichier, que la personne modifie.
const titrer = (note) => { const { titre, fin } = decrireTitre(note); return { titre, fin }; };

// projet : { id, nom, droit, estResponsable, notes }, comme dans la liste des projets. note : son identifiant, ou undefined pour la note de projet.
// Retourne { projet, note, nom, titre, fin, estProjet }, ou null si la note n'est pas dans la liste.
export function decrireNote(projet, note) {
  const trouvee = projet.notes.find(({ id, nom }) => (note === undefined ? nom === projet.nom : id === note));
  if (!trouvee && note !== undefined) return null;
  const nom = trouvee?.nom ?? projet.nom; // la note de projet n'est pas dans la liste avant son premier texte
  return { projet, note: trouvee?.id, nom, ...titrer({ ...trouvee, nom }), estProjet: nom === projet.nom };
}

// Formulaire du titre et infobulle du titre affiché : les mêmes mots pour toutes les notes, note de projet et mandat compris.
export const MODIFIER_NOTE = t("Modifier la note");

// Le serveur crée la note de projet à la première demande.
async function demanderId({ projet, note, nom }) {
  if (note) return { id: note };
  return window.pont.trouverNote(`${projet.id}/${nom}`);
}

// Modifie le titre d'une note, qui est le nom de son fichier .md. Le titre de la note de projet est le nom du projet.
// surChangement() : la page se met à jour.
export function ouvrirModification(ancre, decrite, surChangement) {
  if ((estLocale(decrite.projet.id) || estNotePartagee(decrite.projet)) && lireSorte(decrite.nom) === CONTACTS) return ouvrirNomContact(ancre, decrite, surChangement);
  const estEnAttente = decrite.projet.notes.find(({ id }) => id === decrite.note)?.estEnAttente; // une page de OneNote à préparer n'est encore associée à aucune note
  if (estLocale(decrite.projet.id) && lireSorte(decrite.nom) === RESSOURCES && !estEnAttente) return ouvrirModificationNote(ancre, { id: decrite.note, titre: decrite.titre }, surChangement);
  const { projet, titre, fin } = decrite;
  ouvrirFormulaire({
    ancre,
    titre: nommerFenetre(MODIFIER_NOTE, titre),
    champs: [{ nom: "titre", libelle: t("Titre"), valeur: fin, requis: true }],
    async enregistrer(saisie) {
      if (saisie.titre === fin) return undefined;
      const { id, erreur } = await demanderId(decrite);
      const refus = erreur ?? await window.pont.renommer(projet.id, id, saisie.titre);
      if (!refus) surChangement();
      return refus;
    },
  });
}

// Nom d'un contact. Une personne a un prénom et un nom, qui donnent le titre de sa fiche. Les projets nomment un contact d'après ce titre :
// le formulaire annonce combien ne seront plus reliés à la fiche.
async function ouvrirNomContact(ancre, { projet, note, titre }, surChangement) {
  const fiche = projet.notes.find(({ id }) => id === note);
  const estPersonne = lireGenre(fiche) === PERSONNE;
  const { prenom = "", nom = titre } = fiche.contact ?? {};
  const nombre = ((await window.pont.liste())?.projets ?? []).filter((autre) => nomme(autre, titre)).length;
  const reunir = (saisie) => (estPersonne ? `${saisie.prenom} ${saisie.nom}` : saisie.titre);
  ouvrirFormulaire({
    ancre,
    titre: nommerFenetre(MODIFIER_NOTE, titre),
    champs: estPersonne ? [{ nom: "prenom", libelle: t("Prénom"), valeur: prenom, requis: true }, { nom: "nom", libelle: t("Nom"), valeur: nom, requis: true }]
      : [{ nom: "titre", libelle: t("Nom"), valeur: titre, requis: true }],
    effets: (saisie) => (nombre === 0 || simplifier(reunir(saisie)) === simplifier(titre) ? []
      : [{ texte: [fort(nombre > 1 ? t`${nombre} projets` : t("1 projet")), nombre > 1 ? t(" ne seront plus reliés à cette note.") : t(" ne sera plus relié à cette note.")] }]),
    async enregistrer(saisie) {
      const refus = await (estPersonne ? window.pont.renommerPersonne({ projet: projet.id, id: note, ...saisie }) : window.pont.renommer(projet.id, note, saisie.titre));
      if (!refus) surChangement();
      return refus;
    },
  });
}

// Notes du même dossier dont la personne est responsable, car la fusion les retire, dans l'ordre alphabétique : { valeur, titre, fin, precision }. La note de projet n'y est pas : retirée, elle emporterait la page du projet.
function listerNotesAFusionner({ projet, note, nom: conserve }) {
  const dossier = lireDossier(conserve);
  return projet.notes.filter(({ id, nom }) => id !== note && nom !== projet.nom && lireDossier(nom) === dossier && estDirigee({ projet, note: id }))
    .map(({ id: valeur, nom, type }) => ({ valeur, ...decrireTitre({ nom, type }) }))
    .sort((a, b) => a.fin.localeCompare(b.fin, lireLangue()));
}

// Vrai si la note est personnelle et que les membres de l'équipe en lisent le texte.
function estLue({ id: projet, notes }, note) {
  const { nom, visibilite } = notes.find(({ id }) => id === note) ?? {};
  const type = estLocale(projet) && nom && trouverType(lireSorte(nom));
  return Boolean(type) && estLisible(lireNiveauNote(type, visibilite));
}

// Ajoute le texte d'une autre note à la fin de celle-ci, et retire l'autre. La note où la personne choisit « Fusionner »
// est toujours conservée, note de projet comprise. « Compte rendu 2 » est proposé pour « Compte rendu ».
function ouvrirFusion(ancre, decrite, options, surChangement) {
  const { projet, note, titre, fin } = decrite;
  ouvrirFormulaire({
    ancre,
    titre: nommerFenetre(t("Fusionner la note"), titre),
    champs: [{
      nom: "ajout", type: "choix", libelle: t("Note à ajouter"), requis: true,
      options: [{ valeur: "", titre: "" }, ...options], valeur: options.find((option) => option.fin.replace(/ \d+$/, "") === fin)?.valeur,
    }],
    effets({ ajout }) {
      const choisie = options.find(({ valeur }) => valeur === ajout);
      return choisie ? [
        { texte: [t("La note «\u00a0"), fort(choisie.titre), t("\u00a0» sera ajoutée à la fin de cette note, puis retirée de la liste.")] },
        ...(estLue(projet, note) && !estLue(projet, ajout) ? [{ texte: [t("Son texte sera visible par "), fort(t("les membres du groupe")), "."] }] : []),
      ] : [];
    },
    bouton: t("Fusionner"),
    async enregistrer({ ajout }) {
      const { id, erreur } = await demanderId(decrite);
      const refus = erreur ?? await window.pont.fusionner(projet.id, ajout, id);
      if (!refus) surChangement();
      return refus;
    },
  });
}

// Enregistre la note dans un fichier PDF, à l'endroit que la personne choisit ensuite dans la fenêtre du système. La note ne change pas.
function ouvrirExportation(ancre, { projet, note, titre }) {
  ouvrirFormulaire({
    ancre,
    titre: nommerFenetre(t("Exporter la note"), titre),
    champs: [{ nom: "proprietes", type: "case", libelle: t("Inclure les métadonnées") }],
    bouton: EXPORTER,
    enregistrer: ({ proprietes }) => window.pont.exporterNote({ projet: projet.id, note, proprietes: Boolean(proprietes) }),
  });
}

// Un contact ou une ressource archivé va dans « Archivés », et son dossier dans « Archives ». Son texte et ses liens ne changent pas, et la commande contraire le ramène : aucune confirmation.
// estFerme : vrai si l'état écrit dans un projet, un mandat ou une idée l'archive aussi. Le désarchiver est alors écrit dans la note.
async function changerArchive({ projet, note }, archive, surChangement, estFerme = false) {
  const refus = await window.pont.archiver({ projet: projet.id, note, archive, estFerme });
  if (refus) signalerCommande(refus);
  else surChangement();
}
// « projets » pour la note d'un projet, « mandats » pour celle d'un mandat, « idees » pour une idée, sinon undefined.
function trouverCible({ projet, nom, estProjet }) {
  if ((estLocale(projet.id) || estNotePartagee(projet)) && lireSorte(nom) === IDEES) return "idees";
  if (estLocale(projet.id)) return lireSorte(nom) === MANDATS ? "mandats" : undefined;
  if (!estProjet || estNotePartagee(projet) || estEspaceEquipe(projet)) return undefined;
  return estMandatEquipe(projet) ? "mandats" : "projets";
}
// L'état d'un projet, d'un mandat ou d'une idée l'archive. La commande le remplace dans un groupe qui a supprimé ce champ, et désarchive toujours ce qu'elle a archivé.
function creerArchivageFiche(cible, decrite, horsLigne, surChangement) {
  const { projet, note } = decrite;
  const suivi = estLocale(projet.id) || cible === "idees" ? projet.notes.find(({ id }) => id === note) : projet.suivi;
  if (!suivi || suivi.erreur || (estPresent(cible, "etat") && suivi.archive !== true)) return [];
  const estArchivee = estArchiveSuivi(cible, suivi);
  return [creerCommande(estArchivee ? "desarchiver" : "archiver", estArchivee ? DESARCHIVER : ARCHIVER, () => changerArchive(decrite, !estArchivee, surChangement, !estPresent(cible, "etat") && estFermeParEtat(cible, suivi)), horsLigne)];
}
// suitNotes : voir ressources.js. La commande ne changerait rien à la place de cette ressource.
function creerArchivage(decrite, suitNotes, horsLigne, surChangement) {
  const { projet, note, nom } = decrite;
  const cible = note && trouverCible(decrite);
  if (cible) return creerArchivageFiche(cible, decrite, horsLigne, surChangement);
  if (!note || !(estLocale(projet.id) || estNotePartagee(projet)) || !estArchivable(nom)) return [];
  const estArchivee = estNoteArchivee(projet.notes.find(({ id }) => id === note));
  return [creerCommande(estArchivee ? "desarchiver" : "archiver", estArchivee ? DESARCHIVER : ARCHIVER, () => changerArchive(decrite, !estArchivee, surChangement),
    horsLigne || (!estArchivee && suitNotes && t("toutes ses notes sont archivées")))];
}

// Une commande indisponible reste à sa place, en gris, avec la raison. nom : celui de la commande dans le menu de l'application.
const creerCommande = (nom, titre, executer, raison) => ({ nom, titre: raison ? `${titre} (${raison})` : titre, inactif: Boolean(raison), executer });

// ancre : élément qui reçoit le focus à la fermeture d'un formulaire. estAffichee : la page montre déjà cette note.
// Un clic sur le nom d'une note l'ouvre dans l'onglet affiché : le menu offre seulement les autres places.
// Le titre de la note affichée se modifie par un clic : « Modifier » apparaît seulement dans une liste, où un clic ouvre la note.
// La suppression n'est pas dans ce menu : elle est seulement au bas de la page « Réglages » de la note (voir zone-dangereuse.js).
// suite : commandes propres à l'endroit, par exemple « Monter » dans « Ressources ». Une commande que le droit de la personne exclut est absente.
export function creerMenuNote({ ancre, decrite, estAffichee = false, suite = [], suitNotes = false, surChangement }) {
  const { projet, note, titre, estProjet } = decrite;
  const ouverture = creerOuvertures((place) => window.pont.ouvrirAilleurs(place, projet.id, estProjet ? undefined : note));
  const exportation = creerCommande("exporter", EXPORTER, () => ouvrirExportation(ancre, decrite), !note && t("la note est vide")); // aussi en lecture seule et hors ligne
  if (lireDroitNote(projet, note) !== "modification") return { titre, commandes: [...ouverture, null, exportation] };
  const horsLigne = estHorsLigne(projet.id) && t("hors ligne");
  const options = listerNotesAFusionner(decrite);
  const archivage = estDirigee(decrite) ? creerArchivage(decrite, suitNotes, horsLigne, surChangement) : [];
  return { titre, commandes: [
    ...ouverture,
    null,
    ...(!estAffichee && estDirigee(decrite) ? [creerCommande("modifier", t("Modifier"), () => ouvrirModification(ancre, decrite, surChangement), horsLigne)] : []),
    creerCommande("fusionner", t("Fusionner"), () => ouvrirFusion(ancre, decrite, options, surChangement), horsLigne || (options.length === 0 && t("aucune note dont vous êtes responsable"))),
    exportation,
    ...(suite.length > 0 ? [null, ...suite] : []),
    ...(archivage.length > 0 ? [null, ...archivage] : []),
  ] };
}
