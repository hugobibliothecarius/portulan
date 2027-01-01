// Notes hors projet : elles sont sur l'ordinateur, et n'ont pas de document partagé sur le serveur.
// Leur fichier est dans un dossier par sorte, par exemple « Journal/Rencontre du comité.md » (voir dossiers.js). Dans l'application, leur chemin commence par « Hors projets ».
// La personne peut les synchroniser entre ses ordinateurs : voir synchronisation.js.
// Forme de locales.json : { notes: { identifiant: "Journal/nom" }, fusions: { identifiant: identifiant de la note conservée },
// suppressions: { identifiant: { nom: "Journal/nom", date } }, partages: { identifiant: "projet" ou "projet/identifiant" } }.
// Une note supprimée est dans le dossier « corbeille » des fichiers internes pendant le délai de restauration, puis dans la corbeille de l'ordinateur.
// Une version antérieure l'y plaçait immédiatement, et conservait seulement son nom : "Journal/nom".
// Une note supprimée définitivement a la forme { nom, effacee: true }.
// partages : mandats envoyés à l'équipe, et ressources placées dans un projet, avec l'identifiant de leur note. Le serveur les conserve ensuite.
// Un identifiant à la fois dans notes et dans partages est celui d'un envoi interrompu : la note est sur le serveur, et son ancien fichier est encore à retirer (voir terminerPartages).
// Ce registre est distinct de noms.json : copies.js y retire de l'ordinateur toute note que le serveur ne connaît pas.
import { t } from "../shared/langue.js";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync } from "node:fs";
import { dirname, join } from "node:path";
import { remplacerFichier } from "../server/conservation.js";
import { reunir } from "../server/fusions.js";
import { retenirConversations } from "../server/historique.js";
import { corrigerLiens, lireDossier, retirerLiens } from "../shared/renommage.js";
import { DATE_INVALIDE, estDate, lireSuivi, TOUTES } from "../shared/suivi.js";
import { lireGenre, ORGANISATION, PERSONNE, PROPRIETES_CONTACT, separerNom, separerNoms, TYPES_CONTACT } from "../shared/contacts-liste.js";
import { CONTACTS, ESPACE, estAjoute, IDEES, IMPORTATION, JOURNAL, lireSorte, MANDATS, NON_ASSOCIEES, RESSOURCES, trouverType } from "../shared/espace.js";
import { situerCorbeille, situerRegistre, situerVersion } from "../server/fichiers-internes.js";
import { lireRegistre } from "./registres.js";
import { ouvrirCommentaires } from "./commentaires-locaux.js";
import { ouvrirVersions } from "./versions-locales.js";
import { trouverEtat } from "../shared/listes-equipe.js";
import { ecrireAdresse, trouverChemin } from "../shared/lien.js";
import { deplacerLiens } from "../shared/liens-deplaces.js";
import { ecrireNiveau } from "../shared/niveaux.js";
import { ajouterManquantes, composerMandat, composerNote, composerRessource, modifierListe, modifierPropriete, reporterRessource } from "../shared/modification.js";
import { trouverSection } from "../shared/note.js";
import { choisirTitre, estCheminValide, numeroter, simplifier, verifierNouveauNom } from "../shared/notes.js";
import { aRessources } from "../shared/ressources-liste.js";
import { estDansDelai, estPerimee } from "../shared/suppressions-liste.js";
import { decrireTitre, nommerTitreComplet, TYPES } from "../shared/types.js";

const finDe = (nom) => nom.slice(lireDossier(nom).length);
const lireJour = (date) => date.toLocaleDateString("sv-SE"); // AAAA-MM-JJ, à l'heure locale

// dossiers : fichiers .md de la personne (voir dossiers.js). bases : dossier des fichiers internes de la personne (voir fichiers-internes.js).
// jeter(chemin) : place un fichier dans la corbeille de l'ordinateur.
// lireVisibilite() : niveau des nouvelles notes de chaque type, choisi dans l'équipe. undefined si l'équipe n'est pas connue.
export function ouvrirLocales({ dossiers, bases, jeter, lireVisibilite = () => undefined }) {
  const chemin = situerRegistre(bases, "locales");
  const { notes, fusions, suppressions, partages, vierges } = lireLocales();
  const interrompus = Object.keys(partages).filter((id) => Object.hasOwn(notes, id)); // envois que la dernière fermeture de l'application a interrompus
  const [versions, commentaires] = [ouvrirVersions(bases), ouvrirCommentaires(bases)]; // un seul dossier par note : versions.effacer retire aussi les commentaires
  const lues = new Map(); // propriétés de chaque fichier, relues seulement quand il change

  // Avec un registre vide, les notes sont retrouvées d'après leurs fichiers.
  function lireLocales() {
    const { notes = {}, fusions = {}, suppressions = {}, partages = {}, vierges = {} } = lireRegistre(chemin);
    const dater = ([id, suppression]) => [id, typeof suppression === "string" ? { nom: suppression } : suppression]; // forme de la version antérieure
    return { notes, fusions, suppressions: Object.fromEntries(Object.entries(suppressions).map(dater)), partages, vierges };
  }
  const conserver = () => remplacerFichier(chemin, JSON.stringify({ notes, fusions, suppressions, partages, vierges }, null, 2));
  const cheminTexte = (nom) => dossiers.situer(`${ESPACE}/${nom}`);
  // Écrit le texte d'une note. Ses liens désignent les dossiers de l'ordinateur.
  const deposer = (nom, texte) => dossiers.ecrire(`${ESPACE}/${nom}`, texte);
  const cheminBase = (nom) => situerVersion(bases, `${ESPACE}/${nom}`);

  const listerNoms = (sorte) => dossiers.lister(sorte).filter((nom) => estCheminValide(`${ESPACE}/${nom}`));

  function lireNote(nom, fichier = cheminTexte(nom)) {
    const { mtimeMs, size, mtime } = statSync(fichier);
    const connue = lues.get(fichier);
    if (connue?.mtimeMs === mtimeMs && connue.size === size) return connue.proprietes;
    const { type = "", date, creation, etat = "", motsCles = [], projets = [], participants, formateurs, organisateurs, contact, categorie, mandats, visibilite, archive, champs } = lireSuivi(readFileSync(fichier, "utf8").replaceAll("\r\n", "\n"), estAjoute(lireSorte(nom)) ? TOUTES : []);
    const titre = finDe(nom);
    const debut = titre.slice(0, 10);
    const proprietes = {
      type, etat, motsCles, projets, ...(participants && { participants }), ...(formateurs && { formateurs }), ...(organisateurs && { organisateurs }), ...(contact && { contact }), ...(categorie && { categorie }), ...(mandats && { mandats }), ...(visibilite && { visibilite }), ...(archive && { archive }), ...(champs && { champs }),
      date: decrireTitre({ nom, type }).precision ? titre : date ?? creation ?? (estDate(debut) ? debut : lireJour(mtime)), // date écrite dans la note, puis dans son nom. Celle d'une note du jour est toujours son nom
      modification: { date: mtime.toISOString() },
    };
    lues.set(fichier, { mtimeMs, size, proprietes });
    return proprietes;
  }

  // Un fichier ajouté dans le dossier par un autre logiciel reçoit aussi un identifiant.
  function lister() {
    const connus = new Map(Object.entries(notes).map(([id, nom]) => [simplifier(nom), id]));
    let change = false;
    const liste = dossiers.listerSortes().flatMap(listerNoms).flatMap((nom) => {
      let id = connus.get(simplifier(nom));
      if (!id) {
        id = randomUUID();
        change = true;
      }
      if (notes[id] !== nom) {
        notes[id] = nom;
        change = true;
      }
      if (Object.hasOwn(partages, id)) return []; // elle est sur le serveur, et son fichier va dans la corbeille
      try {
        return [{ id, nom, nouveau: false, ...lireNote(nom) }];
      } catch (erreur) {
        console.error(`Note « ${nom} » illisible :`, erreur.message);
        return []; // retiré ou illisible : les autres notes restent dans la liste
      }
    });
    if (change) conserver();
    return liste;
  }

  const lireNomNote = (id) => (Object.hasOwn(notes, id) && existsSync(cheminTexte(notes[id])) ? notes[id] : undefined);
  // Fichier d'une note, supprimée ou non, ou celui des ressources non associées.
  const trouverFichier = (id) => (lireChemin(id) === undefined ? cheminSupprimee(id) : cheminTexte(lireChemin(id)));
  const lireChemin = (id) => (id === NON_ASSOCIEES ? id : Object.hasOwn(notes, id) ? notes[id] : undefined); // undefined pour une note supprimée, dont le fichier est ailleurs
  const lireTexte = (id) => {
    const nom = lireChemin(id);
    const texte = nom === undefined ? readFileSync(cheminSupprimee(id), "utf8") : dossiers.lire(`${ESPACE}/${nom}`);
    if (texte === null && id !== NON_ASSOCIEES) throw new Error(t("Fichier absent"));
    return (texte ?? "").replaceAll("\r\n", "\n");
  };
  // Enregistre le texte d'une note, ou du fichier des ressources non associées, modifié à partir d'une autre page.
  // conserverDate : vrai pour un changement que la personne n'a pas écrit, comme un partage. La note demeure à sa place dans les listes.
  // estAutomatique : vrai si Portulan corrige la note après un renommage. La version n'a alors aucun auteur.
  function ecrireTexte(id, texte, { conserverDate = false, estAutomatique = false, exclusions } = {}) {
    const avant = lireEtat(id);
    deposerTexte(id, texte, conserverDate);
    if (aHistorique(id)) versions.ajouter(id, avant, texte, { estAutomatique, exclusions });
  }
  function deposerTexte(id, texte, conserverDate = false) {
    const fichier = trouverFichier(id);
    const date = conserverDate && statSync(fichier).mtime;
    if (lireChemin(id) === undefined) remplacerFichier(fichier, texte);
    else deposer(lireChemin(id), texte);
    if (date) utimesSync(fichier, date, date);
  }
  const aHistorique = (id) => id !== NON_ASSOCIEES && !estEnAttente(id);
  // Texte d'une note et date de son fichier, ou null si le fichier n'existe pas.
  function lireEtat(id) {
    const fichier = statSync(trouverFichier(id), { throwIfNoEntry: false });
    return fichier ? { texte: lireTexte(id), date: fichier.mtime.toISOString() } : null;
  }
  // Une page enregistre la note. ecrire() : écrit le fichier (voir fichiers.js).
  function suivreSaisie(id, ecrire) {
    const avant = aHistorique(id) ? lireEtat(id) : null;
    ecrire();
    if (avant) versions.saisir(id, avant, lireTexte(id));
  }
  // La page d'une note s'ouvre, ou son historique est demandé : un autre logiciel a pu modifier le fichier.
  const relever = (id) => aHistorique(id) && lireNomNote(id) && versions.relever(id, lireTexte(id));
  const trouver = (nom) => lister().find((note) => simplifier(note.nom) === simplifier(nom))?.id;

  // Note qui a reçu le texte d'une note fusionnée, même après plusieurs fusions.
  function suivreFusions(id) {
    let actuelle = id;
    while (Object.hasOwn(fusions, actuelle)) actuelle = fusions[actuelle];
    return actuelle;
  }

  // La nouvelle note a l'accès choisi dans l'équipe pour son type. Un accès plus ouvert, choisi ensuite, attend la confirmation de la personne.
  function inscrireVisibilite(nom, texte) {
    const type = trouverType(lireSorte(nom));
    const niveau = type && ecrireNiveau(type, lireVisibilite()?.[type]);
    return niveau ? modifierPropriete(texte, "visibilite", niveau) ?? texte : texte;
  }
  // estVierge : note du jour, dont l'historique commence quand la personne y écrit.
  function ajouter(nom, texte, estVierge = false) {
    const id = randomUUID();
    const complet = inscrireVisibilite(nom, texte);
    deposer(nom, complet);
    inscrire(id, nom);
    if (!estVierge && aHistorique(id)) versions.ajouter(id, { texte: "" }, complet);
    return id;
  }
  // Une ancienne note du même nom, retirée du dossier, cède son nom.
  function inscrire(id, nom) {
    rmSync(cheminBase(nom), { force: true }); // version commune d'une note disparue
    for (const [autre, ancien] of Object.entries(notes)) if (simplifier(ancien) === simplifier(nom)) delete notes[autre];
    notes[id] = nom;
    conserver();
  }

  // --- Pages de OneNote à préparer (voir onenote.js). Leur dossier n'est pas celui d'une sorte : aucune liste ne les montre, et le serveur ne les reçoit pas. ---

  // domaine : sous-dossier de la page. Un titre déjà pris reçoit un numéro.
  const nommerLibre = (dossier, titre) => {
    const pris = listerNoms(dossier).map(finDe);
    return `${dossier}/${pris.some((autre) => simplifier(autre) === simplifier(titre)) ? numeroter(titre, pris) : titre}`;
  };
  const ajouterAttente = (domaine, titre, texte) => ajouter(nommerLibre(`${IMPORTATION}/${domaine}`, titre), texte);
  const estEnAttente = (id) => lireNomNote(id)?.startsWith(`${IMPORTATION}/`) ?? false;
  // Retourne la forme d'une note de la liste, où le nom commence par le domaine, ou undefined.
  function lireAttente(id) {
    if (!estEnAttente(id)) return undefined;
    try {
      return { id, nom: notes[id].slice(IMPORTATION.length + 1), nouveau: false, ...lireNote(notes[id]) };
    } catch (erreur) {
      console.error(`Page « ${notes[id]} » illisible :`, erreur.message);
      return undefined;
    }
  }
  // Place une page à préparer dans un autre domaine ou, si estPrete est vrai, parmi les notes du domaine. calculer(texte) : retourne son nouveau texte, ou null si ses propriétés sont illisibles.
  // titre : celui de la page par défaut. deplacer : voir renommer. Retourne un message, ou une chaîne vide.
  function placerAttente(id, domaine, { estPrete = false, calculer = (texte) => texte, titre = finDe(notes[id]) }, deplacer) {
    const ancien = notes[id];
    const texte = calculer(lireTexte(id));
    if (texte === null) return t("Corrigez les métadonnées de cette page en mode source");
    const dossier = estPrete ? domaine : `${IMPORTATION}/${domaine}`;
    const nom = ancien === `${dossier}/${titre}` ? ancien : nommerLibre(dossier, titre);
    deplacer(`${ESPACE}/${nom}`, () => {
      deposer(ancien, estPrete ? inscrireVisibilite(nom, texte) : texte);
      if (nom === ancien) return;
      dossiers.deplacer(`${ESPACE}/${ancien}`, `${ESPACE}/${nom}`);
      rmSync(cheminBase(nom), { force: true }); // version commune d'une note disparue
      if (existsSync(cheminBase(ancien))) {
        mkdirSync(dirname(cheminBase(nom)), { recursive: true });
        renameSync(cheminBase(ancien), cheminBase(nom));
      }
      notes[id] = nom;
      conserver();
    });
    return "";
  }
  // Retire une page qui n'attend plus. remplacante : note qui a reçu son texte. Sans elle, la page n'était pas modifiée : OneNote la contient encore.
  function retirerAttente(id, remplacante) {
    if (!estEnAttente(id)) return;
    rmSync(cheminTexte(notes[id]), { force: true });
    rmSync(cheminBase(notes[id]), { force: true });
    delete notes[id];
    if (remplacante) fusions[id] = remplacante;
    conserver();
  }

  // Écrit une note importée, sous l'identifiant choisi par l'importation (voir obsidian.js). Le titre est déjà vérifié. estPrivee : la note ne reçoit pas l'accès choisi pour son type. date : dernière modification dans l'autre logiciel. Retourne le texte écrit, qui contient l'accès de la note.
  function importer(id, nom, texte, date, estPrivee = false) {
    const complet = estPrivee ? texte : inscrireVisibilite(nom, texte);
    recevoir(id, nom, complet, date);
    return complet;
  }
  // Écrit une note reçue d'un autre ordinateur de la personne, sous le même identifiant. date : celle de sa dernière modification, que le fichier conserve.
  function recevoir(id, nom, texte, date) {
    if (id !== NON_ASSOCIEES && !lireNomNote(id)) {
      rmSync(cheminBase(nom), { force: true }); // version commune d'une note disparue
      for (const registre of [suppressions, fusions, partages]) delete registre[id];
      rmSync(dossierSupprimee(id), { recursive: true, force: true }); // restaurée sur l'autre ordinateur
      notes[id] = nom;
      conserver();
    }
    const avant = id === NON_ASSOCIEES ? null : lireEtat(id);
    deposerTexte(id, texte);
    if (id !== NON_ASSOCIEES) versions.constater(id, avant, texte);
    if (date) utimesSync(cheminTexte(id === NON_ASSOCIEES ? id : notes[id]), new Date(), new Date(date));
  }
  // La note de cet ordinateur est la même que celle d'un autre, par exemple la note du jour : elle reçoit son identifiant.
  function adopter(ancien, id) {
    notes[id] = notes[ancien];
    delete notes[ancien];
    fusions[ancien] = id;
    delete vierges[ancien];
    conserver();
    commentaires.transferer(ancien, id);
    versions.adopter(ancien, id);
  }
  const lireModification = (id) => statSync(cheminTexte(id === NON_ASSOCIEES ? id : notes[id]), { throwIfNoEntry: false })?.mtime.toISOString();
  // Vrai si la personne a supprimé, fusionné ou partagé la note dans Portulan. Un fichier seulement absent du dossier n'est pas une suppression.
  const estRetiree = (id) => [suppressions, fusions, partages].some((registre) => Object.hasOwn(registre, id));

  // entete : autres propriétés du formulaire (voir composerNote).
  // Un titre de Journal déjà pris reçoit la date de la note, puis un numéro. Retourne { id }, ou { erreur }.
  function creer({ titre, type, date, entete }) {
    if (!estDate(date)) return { erreur: DATE_INVALIDE };
    if (!Object.hasOwn(TYPES, type)) return { erreur: t("Ce type de note n'existe pas") };
    const demande = titre.normalize("NFC");
    const erreur = verifierNouveauNom(demande, []);
    if (erreur) return { erreur };
    const nom = choisirTitre(demande, date, listerNoms(JOURNAL).map(finDe));
    return { id: ajouter(`${JOURNAL}/${nom}`, composerNote({ type: TYPES[type], date, entete })) };
  }

  // Un mandat classe des projets. Deux mandats ne peuvent pas avoir le même nom. Retourne { id }, ou { erreur }.
  function creerMandat({ nom, date, etat }) {
    if (!estDate(date)) return { erreur: DATE_INVALIDE };
    const demande = nom.normalize("NFC");
    const erreur = verifierNouveauNom(demande, listerNoms(MANDATS).map(finDe));
    if (erreur) return { erreur };
    return { id: ajouter(`${MANDATS}/${demande}`, composerMandat({ date, etat })) };
  }

  // Contact : une personne, dont le titre est « Prénom Nom », ou une organisation. demande : { genre, prenom, nom, date } et les
  // renseignements de la fiche. Une propriété vide n'est pas écrite. Retourne { id }, ou { erreur }.
  // connus : noms qui ont déjà une fiche sur le serveur.
  // Pour une organisation, personnes : noms à y inscrire. Une personne sans fiche en reçoit une, et l'organisation est écrite dans la fiche de chaque personne.
  function creerContact({ genre, date, personnes = [], connus = [], entete = "", ...demande }) {
    if (!estDate(date)) return { erreur: DATE_INVALIDE };
    if (!Object.hasOwn(TYPES_CONTACT, genre)) return { erreur: t("Ce type de contact n'existe pas") };
    const noms = genre === PERSONNE ? ["prenom", "nom"] : ["nom"];
    const titre = noms.map((nom) => demande[nom]).filter(Boolean).join(" ").normalize("NFC");
    const erreur = verifierNouveauNom(titre, [...listerNoms(CONTACTS).map(finDe), ...connus], "nom");
    if (erreur) return { erreur };
    const proprietes = [["type", TYPES_CONTACT[genre]], ...(genre === PERSONNE ? noms : []).map((nom) => [nom, demande[nom]]),
      ...PROPRIETES_CONTACT[genre].map((nom) => [nom, demande[nom]]), ["creation", date]];
    const texte = proprietes.filter(([, valeur]) => valeur).reduce((resultat, [nom, valeur]) => (nom === "responsables" ? modifierListe(resultat, nom, valeur.split("\n")) : modifierPropriete(resultat, nom, valeur)), "");
    const id = ajouter(`${CONTACTS}/${titre}`, ajouterManquantes(texte, entete));
    for (const personne of genre === ORGANISATION ? personnes.filter((nom) => !connus.some((connu) => simplifier(connu) === simplifier(nom))) : []) inscrireOrganisation(personne, titre, date);
    return { id };
  }
  function inscrireOrganisation(personne, organisation, date) {
    const fiche = lister().find(({ nom }) => lireSorte(nom) === CONTACTS && simplifier(finDe(nom)) === simplifier(personne));
    if (!fiche) {
      creerContact({ genre: PERSONNE, ...separerNom(personne), organisation, date }); // un nom qui ne peut pas être celui d'un fichier n'a pas de fiche
      return;
    }
    const texte = modifierPropriete(lireTexte(fiche.id), "organisation", organisation);
    if (texte !== null) ecrireTexte(fiche.id, texte);
  }

  // Idée : son texte est la description de la demande. Deux idées ne peuvent pas avoir le même nom. Une propriété vide n'est pas écrite.
  // demande : { titre, etat, categorie, description, date, entete }, où etat est absent si le groupe a supprimé ce champ. listes : celles du groupe (voir listes-equipe.js). Retourne { id }, ou { erreur }.
  function creerIdee({ titre, etat, categorie, description = "", date, entete: autres = "" }, listes) {
    if (!estDate(date)) return { erreur: DATE_INVALIDE };
    if (etat && !trouverEtat("idees", etat, listes)) return { erreur: t("Cet état d'une idée n'existe pas") };
    const demande = titre.normalize("NFC");
    const erreur = verifierNouveauNom(demande, listerNoms(IDEES).map(finDe));
    if (erreur) return { erreur };
    const entete = ajouterManquantes([["type", "idée"], ["categorie", categorie], ["etat", etat], ["creation", date]].filter(([, valeur]) => valeur)
      .reduce((texte, [nom, valeur]) => modifierPropriete(texte, nom, valeur), ""), autres);
    const texte = description.replaceAll("\r\n", "\n").trim();
    return { id: ajouter(`${IDEES}/${demande}`, texte ? `${entete}\n${texte}\n` : entete) };
  }

  // Ressource écrite comme une note. Deux ressources ne peuvent pas avoir le même titre. Retourne { id }, ou { erreur }.
  function creerRessource({ titre, date, entete }) {
    if (!estDate(date)) return { erreur: DATE_INVALIDE };
    const demande = titre.normalize("NFC");
    const erreur = verifierNouveauNom(demande, listerNoms(RESSOURCES).map(finDe));
    if (erreur) return { erreur };
    return { id: ajouter(`${RESSOURCES}/${demande}`, composerRessource(date, undefined, entete)) };
  }

  // Note d'un espace que le groupe a ajouté. espace : sa clé et son nom. Deux notes d'un espace ne peuvent pas avoir le même titre. entete : propriétés du formulaire. Retourne { id }, ou { erreur }.
  function creerNote({ espace, titre, date, entete }) {
    if (!estDate(date)) return { erreur: DATE_INVALIDE };
    if (!estAjoute(espace.cle)) return { erreur: t("Cet espace n'existe pas") };
    const demande = titre.normalize("NFC");
    const erreur = verifierNouveauNom(demande, listerNoms(espace.cle).map(finDe));
    if (erreur) return { erreur };
    return { id: ajouter(`${espace.cle}/${demande}`, composerRessource(date, undefined, entete, espace.nom)) };
  }

  // Prépare le lien vers une ressource dans la section « Ressources » des notes choisies, et son retrait des autres. chemin : celui de la ressource, « projet/note ».
  // choisies : identifiants. Retourne { ecrire() }, ou { erreur } : aucune note n'est modifiée avant l'appel d'ecrire.
  function preparerAssociation({ chemin, titre }, choisies) {
    const liste = lister();
    const noms = liste.map(({ nom }) => nom);
    const ecritures = [];
    for (const { id, nom, type } of liste.filter(aRessources)) {
      const texte = lireTexte(id);
      const dossier = lireDossier(nom);
      const actuel = trouverSection(texte, "Ressources")?.elements.find(({ adresse }) => simplifier(trouverChemin(adresse, { projet: ESPACE, dossier, noms }) ?? "") === simplifier(chemin));
      if (Boolean(actuel) === choisies.includes(id)) continue;
      const resultat = actuel ? reporterRessource(texte, actuel) : reporterRessource(texte, undefined, { titre, adresse: ecrireAdresse(`${ESPACE}/${dossier}`, chemin), description: "" });
      if (resultat.erreur) return { erreur: t`« ${nommerTitreComplet({ nom, type })} » : ${resultat.erreur}` };
      ecritures.push(() => ecrireTexte(id, resultat.texte));
    }
    return { ecrire: () => ecritures.forEach((ecrire) => ecrire()) };
  }

  // Écrit le prénom et le nom d'une personne, après le renommage de sa fiche. Retourne un message, ou une chaîne vide.
  function inscrireNom(id, { prenom, nom }) {
    const texte = lireTexte(id);
    const nouveau = Object.entries({ prenom, nom }).reduce((resultat, [cle, valeur]) => (resultat === null ? null : modifierPropriete(resultat, cle, valeur)), texte);
    if (nouveau === null) return t("Corrigez les métadonnées de cette note en mode source");
    if (nouveau !== texte) ecrireTexte(id, nouveau);
    return "";
  }

  // Un contact a un nouveau nom : les notes de Journal et les organisations qui le nomment le suivent, y compris celles qui peuvent être restaurées.
  function suivreContact(ancien, nouveau) {
    for (const { id, ...note } of [...lister(), ...listerSupprimees()]) {
      const texte = Object.entries({ participants: note.participants, formateur: note.formateurs, organisateur: note.organisateurs, responsables: separerNoms(note.contact?.responsables) }).reduce((resultat, [propriete, noms = []]) => (
        resultat === null || !noms.some((autre) => simplifier(autre) === simplifier(ancien)) ? resultat
          : modifierListe(resultat, propriete, noms.map((autre) => (simplifier(autre) === simplifier(ancien) ? `[[${nouveau}]]` : autre)))), lireTexte(id));
      if (texte !== null && texte !== lireTexte(id)) ecrireTexte(id, texte, { estAutomatique: true });
    }
  }

  // Une organisation a un nouveau nom : la fiche de ses personnes le suit.
  function renommerOrganisation(ancien, nouveau) {
    for (const { nom, id, contact } of [...lister(), ...listerSupprimees()]) {
      if (lireSorte(nom) !== CONTACTS || !contact?.organisation || simplifier(contact.organisation) !== simplifier(ancien)) continue;
      const texte = modifierPropriete(lireTexte(id), "organisation", nouveau);
      if (texte !== null) ecrireTexte(id, texte, { estAutomatique: true });
    }
  }

  // Place un projet dans les mandats choisis, et le retire des autres. choisis : identifiants. Le mandat nomme ses projets, et la note
  // de projet ne change pas : les autres membres du projet ne voient pas ce classement. Retourne un message, ou une chaîne vide.
  function classer(projet, choisis) {
    for (const { id, nom, projets } of lister().filter((note) => lireSorte(note.nom) === MANDATS)) {
      const estMeme = (autre) => simplifier(autre) === simplifier(projet);
      if (projets.some(estMeme) === choisis.includes(id)) continue;
      const texte = modifierListe(lireTexte(id), "projet", choisis.includes(id) ? [...projets, `[[${projet}]]`] : projets.filter((autre) => !estMeme(autre)));
      if (texte === null) return t`Corrigez les métadonnées de la note « ${finDe(nom)} » en mode source`;
      ecrireTexte(id, texte);
    }
    return "";
  }

  // Note du jour : son nom est la date, et son mot-clé est celui de Portulan. Retourne son identifiant.
  function ouvrirJour(date) {
    const nom = `${JOURNAL}/${date}`;
    const presente = trouver(nom);
    if (presente) return presente;
    const [retiree] = Object.entries(vierges).find(([id, vierge]) => vierge.nom === nom && !Object.hasOwn(notes, id) && !estRetiree(id)) ?? []; // elle reprend son identifiant
    if (retiree) return remettreVierge(retiree);
    const id = ajouter(nom, modifierPropriete(modifierPropriete("", "date", date), "tags", ["journal"]), true);
    vierges[id] = { nom, texte: lireTexte(id) };
    conserver();
    return id;
  }

  // --- Notes du jour demeurées vides. Un clic sur la date crée la note : si la personne n'y ajoute rien, elle est retirée quand elle n'est plus affichée. ---
  // vierges : { identifiant: { nom, texte } }, où texte est celui de la création. Seules les notes créées par ouvrirJour y sont. L'entrée demeure après le retrait : la page précédente, ou un onglet rouvert, retrouve la note.

  // Vrai si la note a encore le nom et le texte de sa création : aucun texte, et aucune métadonnée ajoutée.
  function estVierge(id) {
    const vierge = Object.hasOwn(vierges, id) && vierges[id];
    return Boolean(vierge) && lireNomNote(id) === vierge.nom && lireTexte(id).trim() === vierge.texte.trim();
  }
  const listerVierges = () => Object.keys(vierges).filter(estVierge);
  // Le fichier ne va pas dans la corbeille : il ne contient rien que la personne a écrit.
  function retirerVierge(id) {
    if (!estVierge(id)) return;
    const { nom } = vierges[id];
    const depot = dossierSupprimee(id);
    mkdirSync(depot, { recursive: true });
    dossiers.sortir(`${ESPACE}/${nom}`, join(depot, "note.md"));
    rmSync(depot, { recursive: true, force: true });
    rmSync(cheminBase(nom), { force: true });
    delete notes[id];
    conserver();
    versions.effacer(id);
  }
  // Remet une note retirée, avec son identifiant. Retourne celui de la note de cette date, qui a pu être créée entre-temps par un autre logiciel, ou undefined.
  function remettreVierge(id) {
    if (!Object.hasOwn(vierges, id) || Object.hasOwn(notes, id) || estRetiree(id)) return undefined;
    const { nom, texte } = vierges[id];
    const presente = trouver(nom);
    if (presente) return presente;
    deposer(nom, texte);
    inscrire(id, nom);
    return id;
  }
  // La note est sur le serveur : un autre appareil peut l'afficher, et elle est ensuite conservée comme les autres.
  function noterEnvoi(id) {
    if (!Object.hasOwn(vierges, id)) return;
    delete vierges[id];
    conserver();
  }

  // Corrige les liens des notes hors projet vers une note renommée. projet : celui de la note renommée.
  // Une note ouverte reçoit la correction comme une modification externe de son fichier. Une note supprimée la reçoit aussi, car elle peut être restaurée.
  function corriger(projet, ancien, nouveau) {
    modifierLiens(projet, nouveau, (texte, liens) => corrigerLiens(texte, { ...liens, ancien, nouveau }), listerSupprimees(), true);
    versions.noterNoms({ projet, ancien, nouveau });
  }
  // Retire les liens des notes hors projet vers une note supprimée : leur texte reste écrit.
  const retirerMentions = (projet, nom) => modifierLiens(projet, nom, (texte, liens) => retirerLiens(texte, { ...liens, cible: nom }));

  // designee : nom actuel de la note que les liens désignent. calculer(texte, liens) : retourne le nouveau texte (voir reconnaitre).
  // supprimees : notes supprimées à modifier aussi.
  function modifierLiens(projet, designee, calculer, supprimees = [], estAutomatique = false) {
    const liste = lister();
    for (const { id, nom } of [...liste, ...supprimees]) {
      try {
        const texte = lireTexte(id);
        const autres = projet === ESPACE ? liste.map((note) => note.nom).filter((autre) => autre !== designee && autre !== nom) : [];
        const corrige = calculer(texte, { source: nom, autres, projetSource: ESPACE, projetCible: projet });
        if (corrige !== texte) ecrireTexte(id, corrige, { estAutomatique });
      } catch (erreur) {
        console.error(`Note « ${nom} », liens non corrigés :`, erreur.message);
      }
    }
  }

  // Un projet ou un mandat a un nouveau nom : la propriété des notes liées le suit. cle : « projets » ou « mandats ».
  function suivreNom(cle, propriete, ancien, nouveau) {
    for (const { id, [cle]: noms = [] } of [...lister(), ...listerSupprimees()]) {
      if (!noms.some((autre) => simplifier(autre) === simplifier(ancien))) continue;
      const suivis = noms.map((autre) => (simplifier(autre) === simplifier(ancien) ? nouveau : autre));
      const texte = modifierListe(lireTexte(id), propriete, suivis.filter((autre, rang) => suivis.findIndex((candidat) => simplifier(candidat) === simplifier(autre)) === rang)
        .map((autre) => (autre === nouveau ? `[[${autre}]]` : autre)));
      if (texte !== null) ecrireTexte(id, texte, { estAutomatique: true });
    }
  }
  const renommerProjet = (ancien, nouveau) => suivreNom("projets", "projet", ancien, nouveau);
  const renommerMandat = (ancien, nouveau) => suivreNom("mandats", "mandat", ancien, nouveau);

  // deplacer(chemin, renommer) : renomme les fichiers pendant que le lien des pages ouvertes est fermé (voir fichiers.js).
  // Retourne un message, ou une chaîne vide.
  function renommer(id, titre, deplacer) {
    const ancien = lireNomNote(id);
    if (!ancien) return t("Cette note n'existe plus");
    const demande = titre.normalize("NFC");
    const dossier = lireDossier(ancien);
    const erreur = verifierNouveauNom(demande, listerNoms(dossier.slice(0, -1)).filter((nom) => nom !== ancien).map(finDe), dossier.endsWith(`${CONTACTS}/`) ? "nom" : "titre");
    if (erreur) return erreur;
    const nouveau = dossier + demande;
    if (nouveau === ancien) return "";
    deplacer(`${ESPACE}/${nouveau}`, () => {
      dossiers.deplacer(`${ESPACE}/${ancien}`, `${ESPACE}/${nouveau}`);
      if (simplifier(nouveau) !== simplifier(ancien)) rmSync(cheminBase(nouveau), { force: true }); // version commune d'une note disparue
      if (existsSync(cheminBase(ancien))) renameSync(cheminBase(ancien), cheminBase(nouveau));
      notes[id] = nouveau;
      conserver();
    });
    corriger(ESPACE, ancien, nouveau);
    if (lireSorte(ancien) === MANDATS) renommerMandat(finDe(ancien), demande);
    if (lireSorte(ancien) === CONTACTS) {
      suivreContact(finDe(ancien), demande);
      renommerOrganisation(finDe(ancien), demande);
    }
    return "";
  }

  // Une fiche fusionnée complète celle qui est conservée : seules les propriétés absentes sont ajoutées.
  function completerContact(texte, ajoute) {
    const [conservee, autre] = [texte, ajoute].map((contenu) => lireSuivi(contenu));
    if (lireGenre(conservee) !== lireGenre(autre)) return texte;
    return PROPRIETES_CONTACT[lireGenre(conservee)].filter((nom) => autre.contact?.[nom] && !conservee.contact?.[nom])
      .reduce((resultat, nom) => (nom === "responsables" ? modifierListe(resultat, nom, separerNoms(autre.contact[nom])) : modifierPropriete(resultat, nom, autre.contact[nom])) ?? resultat, texte);
  }

  // Les projets du mandat ou de l'idée retirés passent dans la note conservée. cle et propriete : voir suivreNom.
  function reunirClassement(texte, ajoute, cle = "projets", propriete = "projet") {
    const [connus, autres] = [texte, ajoute].map((contenu) => lireSuivi(contenu)[cle] ?? []);
    const nouveaux = autres.filter((nom) => !connus.some((connu) => simplifier(connu) === simplifier(nom)));
    return nouveaux.length === 0 ? texte : modifierListe(texte, propriete, [...connus, ...nouveaux.map((nom) => `[[${nom}]]`)]) ?? texte;
  }
  // L'idée conservée garde son état. Elle reçoit le type de l'autre si elle n'en a pas.
  function completerIdee(texte, ajoute) {
    const [{ categorie }, { categorie: autre }] = [texte, ajoute].map((contenu) => lireSuivi(contenu));
    const typee = !categorie && autre ? modifierPropriete(texte, "categorie", autre) ?? texte : texte;
    return reunirClassement(reunirClassement(typee, ajoute), ajoute, "mandats", "mandat");
  }

  // Ajoute le texte d'une note à la fin d'une autre, puis place la première dans la corbeille de l'ordinateur.
  async function fusionner(id, cible) {
    const [ajout, conservee] = [lireNomNote(id), lireNomNote(cible)];
    if (!ajout || !conservee || id === cible) return t("Cette note n'existe plus");
    const [texte, ajoute] = [lireTexte(cible), lireTexte(id)];
    const reuni = reunir(texte, ajoute);
    const completer = { [MANDATS]: (contenu) => reunirClassement(contenu, ajoute), [CONTACTS]: (contenu) => completerContact(contenu, ajoute), [IDEES]: (contenu) => completerIdee(contenu, ajoute) }[lireSorte(conservee)] ?? ((contenu) => contenu);
    ecrireTexte(cible, completer(reuni));
    await jeter(cheminTexte(ajout));
    rmSync(cheminBase(ajout), { force: true });
    delete notes[id];
    fusions[id] = cible;
    conserver();
    const arrivee = new Date().toISOString();
    commentaires.transferer(id, cible, (conversations) => retenirConversations(conversations, versions.lireExclusions(id)).map((conversation) => ({ ...conversation, arrivee }))); // les autres sont effacées avec les versions
    versions.effacer(id);
    corriger(ESPACE, ajout, conservee);
    if (lireSorte(ajout) === MANDATS) suivreNom("mandats", "mandat", finDe(ajout), finDe(conservee));
    return "";
  }

  // Fichier d'une note supprimée : « corbeille/identifiant/Titre.md ». Son titre reste ainsi celui du fichier dans la corbeille de l'ordinateur.
  const dossierSupprimee = (id) => situerCorbeille(bases, id);
  const cheminSupprimee = (id) => join(dossierSupprimee(id), `${finDe(suppressions[id].nom)}.md`);
  // Notes que la personne peut restaurer, avec la forme de celles de la liste. date : celle de la suppression.
  const listerSupprimees = () => Object.entries(suppressions).flatMap(([id, { nom, date }]) => {
    if (!estDansDelai({ date }) || !existsSync(cheminSupprimee(id))) return [];
    try {
      return [{ id, nom, ...lireNote(nom, cheminSupprimee(id)), date }];
    } catch (erreur) {
      console.error(`Note supprimée « ${nom} » illisible :`, erreur.message);
      return []; // illisible : les autres notes restent dans la liste
    }
  });

  // Retire une note de la liste, et conserve son fichier pendant le délai de restauration. Son nom reste écrit dans les autres notes.
  // liens : vrai pour y retirer les liens vers elle. Retourne un message, ou une chaîne vide.
  function supprimer(id, liens = false) {
    const nom = lireNomNote(id);
    if (!nom) return ""; // déjà retirée
    suppressions[id] = { nom, date: new Date().toISOString() };
    conserver(); // avant le déplacement du fichier : une panne ne le laisse jamais sans nom
    try {
      mkdirSync(dossierSupprimee(id), { recursive: true });
      dossiers.sortir(`${ESPACE}/${nom}`, cheminSupprimee(id));
    } catch (erreur) {
      delete suppressions[id];
      conserver();
      console.error(`Note « ${nom} » non supprimée :`, erreur.message);
      return t("La note n'est pas supprimée : l'appareil a refusé la suppression.");
    }
    rmSync(cheminBase(nom), { force: true });
    delete notes[id];
    conserver();
    if (liens) retirerMentions(ESPACE, nom);
    return "";
  }
  const estSupprimee = (id) => Object.hasOwn(suppressions, id);
  const estNomSupprime = (nom) => Object.values(suppressions).some((autre) => simplifier(autre.nom) === simplifier(nom));

  // Remet une note supprimée dans la liste, avec son identifiant et son texte. Si son titre est pris, elle reçoit un numéro.
  // Les liens retirés à la suppression ne reviennent pas. Retourne { id, nom }, ou { erreur }.
  function restaurer(id) {
    if (lireNomNote(id)) return { id, nom: notes[id] }; // la même demande, reçue deux fois
    if (!estSupprimee(id) || !estDansDelai(suppressions[id]) || !existsSync(cheminSupprimee(id))) return { erreur: t("Cette note ne peut plus être restaurée") };
    const { nom: ancien } = suppressions[id];
    const pris = listerNoms(lireSorte(ancien)).map(finDe);
    const titre = finDe(ancien);
    const nom = lireDossier(ancien) + (pris.some((autre) => simplifier(autre) === simplifier(titre)) ? numeroter(titre, pris) : titre);
    inscrire(id, nom); // avant le déplacement du fichier : après une panne, la note peut encore être restaurée
    try {
      dossiers.entrer(cheminSupprimee(id), `${ESPACE}/${nom}`);
    } catch (erreur) {
      delete notes[id];
      conserver();
      console.error(`Note « ${ancien} » non restaurée :`, erreur.message);
      return { erreur: t("La note n'est pas restaurée : l'appareil a refusé de déplacer son fichier.") };
    }
    rmSync(dossierSupprimee(id), { recursive: true, force: true });
    delete suppressions[id];
    conserver();
    return { id, nom };
  }

  // Supprime définitivement une note déjà supprimée : son fichier ne va pas dans la corbeille de l'ordinateur. Son nom demeure connu : un lien dit encore que la note a été supprimée.
  // Retourne un message, ou une chaîne vide.
  function effacer(id) {
    if (!estSupprimee(id)) return t("Cette note n'est plus supprimée");
    try {
      rmSync(dossierSupprimee(id), { recursive: true, force: true });
    } catch (erreur) {
      console.error(`Note « ${suppressions[id].nom} » non supprimée définitivement :`, erreur.message);
      return t("La note n'est pas supprimée définitivement : l'appareil a refusé d'effacer son fichier.");
    }
    suppressions[id] = { nom: suppressions[id].nom, effacee: true };
    conserver();
    versions.effacer(id);
    return "";
  }
  const estEffacee = (id) => Boolean(suppressions[id]?.effacee);

  // Place dans la corbeille de l'ordinateur les notes dont le délai de restauration est terminé. Un échec est suivi d'une nouvelle tentative.
  async function effacerPerimees() {
    for (const [id, suppression] of Object.entries(suppressions)) {
      if (!estPerimee(suppression) || !existsSync(dossierSupprimee(id))) continue;
      try {
        if (existsSync(cheminSupprimee(id))) await jeter(cheminSupprimee(id));
        rmSync(dossierSupprimee(id), { recursive: true, force: true });
        versions.effacer(id);
      } catch (erreur) {
        console.error(`Note « ${suppression.nom} » non supprimée définitivement :`, erreur.message);
      }
    }
  }

  // Texte d'un mandat ou d'une ressource à envoyer à l'équipe. Sa note sera dans le dossier du mandat ou du projet : ses liens partent de cette place.
  // projet : celui qui reçoit la ressource. L'identifiant d'un nouveau mandat n'est pas encore connu. estEnLot : d'autres notes se déplacent aussi, et celui qui appelle convertit ensuite les liens « [[note]] ».
  const lirePartage = (id, projet = "mandat", { estEnLot = false } = {}) => deplacerLiens(lireTexte(id), { depart: `${ESPACE}/${lireDossier(notes[id])}`, arrivee: `${projet}/`, noms: estEnLot ? [] : lister().map(({ nom }) => nom) });

  // Des notes ont une autre place : les liens des notes hors projet vers elles les suivent. places : [[ancien, nouveau]], des chemins « projet/note ». retires : noms des notes qui viennent de quitter cet espace.
  const suivreDeplacement = (ancien, nouveau, retires) => suivreDeplacements([[ancien, nouveau]], retires);
  function suivreDeplacements(places, retires = []) {
    const nouvelles = new Map(places.map(([ancien, nouveau]) => [simplifier(ancien), nouveau]));
    const liste = lister();
    const noms = [...retires, ...liste.map(({ nom }) => nom)];
    const suivre = (chemin) => nouvelles.get(simplifier(chemin)) ?? chemin;
    for (const { id, nom } of [...liste, ...listerSupprimees()]) {
      const texte = lireTexte(id);
      const corrige = deplacerLiens(texte, { depart: `${ESPACE}/${lireDossier(nom)}`, noms, suivre });
      if (corrige !== texte) ecrireTexte(id, corrige, { estAutomatique: true });
    }
    versions.noterNoms({ places });
  }

  // Le serveur conserve maintenant ce mandat ou cette ressource : son fichier va dans la corbeille, et les notes hors projet qui désignent la note mènent à celle de l'équipe.
  // projet : identifiant du mandat, ou du projet qui a reçu la ressource. titre : nom de la note. note : son identifiant, absent pour un mandat. estEnLot : celui qui appelle corrige ensuite les liens, une seule fois (voir suivreDeplacements). Retourne la promesse d'un message, ou d'une chaîne vide.
  async function partager(id, { projet, titre, note, estEnLot = false }) {
    const ancien = lireNomNote(id);
    if (!ancien) return "";
    partages[id] = note ? `${projet}/${note}` : projet;
    conserver(); // avant l'attente : si l'application se ferme, la note du serveur demeure connue
    try {
      await jeter(cheminTexte(ancien));
    } catch (erreur) {
      delete partages[id];
      conserver();
      console.error(`Note « ${ancien} » non retirée :`, erreur.message);
      return t("La note est sur le serveur, mais l'appareil a refusé de supprimer l'ancien fichier");
    }
    rmSync(cheminBase(ancien), { force: true });
    if (!estEnLot) suivreDeplacement(`${ESPACE}/${ancien}`, `${projet}/${titre}`, [ancien]);
    if (lireSorte(ancien) === MANDATS) renommerMandat(finDe(ancien), titre);
    delete notes[id];
    conserver();
    versions.noterNoms({ depart: lireDossier(ancien) }, id);
    return "";
  }
  // Retire le fichier des notes dont l'envoi a été interrompu. Une seule fois par ouverture de l'application : un échec est repris à la suivante.
  let reprise;
  const terminerPartages = () => (reprise ??= retirerInterrompus());
  async function retirerInterrompus() {
    for (const id of interrompus) {
      const nom = notes[id];
      if (!nom || !Object.hasOwn(partages, id)) continue; // reçue de nouveau depuis
      try {
        if (existsSync(cheminTexte(nom))) await jeter(cheminTexte(nom));
        rmSync(cheminBase(nom), { force: true });
        delete notes[id];
        conserver();
      } catch (erreur) {
        console.error(`Note « ${nom} » non retirée :`, erreur.message);
      }
    }
  }
  // Retourne { projet, note }, où note est null pour un mandat, ou undefined.
  function trouverPartage(id) {
    const [projet, note = null] = partages[suivreFusions(id)]?.split("/") ?? [];
    return projet && { projet, note };
  }

  // Texte d'une version, dont les liens suivent les noms et les places donnés aux notes depuis sa fin.
  // partage : pour une note que le serveur conserve maintenant, le dossier de sa nouvelle place, « projet/ » (voir lirePartage).
  function actualiserVersion(id, { fin, texte }, partage) {
    const changements = versions.lireNoms();
    const dossier = lireDossier(notes[id] ?? "") || (changements.find(({ note, depart }) => note === id && depart)?.depart ?? "");
    const noms = lister().map(({ nom }) => nom);
    const corrige = changements.filter(({ date, depart }) => date > fin && depart === undefined).reduce((actuel, { places, projet, ancien, nouveau }) => {
      if (places) {
        const nouvelles = new Map(places.map(([avant, apres]) => [simplifier(avant), apres]));
        return deplacerLiens(actuel, { depart: `${ESPACE}/${dossier}`, noms: [...noms, ...places.map(([avant]) => avant.slice(avant.indexOf("/") + 1))], suivre: (chemin) => nouvelles.get(simplifier(chemin)) ?? chemin });
      }
      const autres = projet === ESPACE ? noms.filter((autre) => autre !== nouveau) : [];
      return corrigerLiens(actuel, { source: `${dossier}note`, ancien, nouveau, autres, projetSource: ESPACE, projetCible: projet });
    }, texte);
    if (!partage) return corrige;
    const sansAcces = modifierPropriete(corrige, "visibilite", null) ?? corrige;
    return deplacerLiens(sansAcces, { depart: `${ESPACE}/${dossier}`, arrivee: partage, noms });
  }
  // Identifiant qu'avait sur cet appareil un mandat que le serveur conserve maintenant. Une autre note partagée conserve le sien.
  const trouverMandatPartage = (projet) => Object.keys(partages).find((id) => partages[id] === projet);

  return { versions, commentaires, suivreSaisie, relever, actualiserVersion, trouverMandatPartage, lister, lireNom: lireNomNote, lireTexte, trouver, suivreFusions, creer, creerMandat, creerContact, creerIdee, creerRessource, creerNote, ajouterAttente, estEnAttente, lireAttente, placerAttente, retirerAttente, preparerAssociation, inscrireNom, ecrireTexte, classer, ouvrirJour, estVierge, listerVierges, retirerVierge, remettreVierge, noterEnvoi, renommer, renommerProjet, renommerMandat, lirePartage, partager, terminerPartages, trouverPartage, corriger, suivreDeplacement, suivreDeplacements, retirerMentions, fusionner, supprimer, listerSupprimees, restaurer, effacer, estEffacee, effacerPerimees, recevoir, adopter, lireModification, estRetiree, estSupprimee, estNomSupprime, importer };
}
