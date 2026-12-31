// Importation d'un coffre d'Obsidian. Le coffre est seulement lu, et ses notes entrent dans Portulan à la demande de la personne.
// Forme d'obsidian.json : { notes: { chemin: { id, projet, titre, source, copie, estCommencee, estAssociee, ancienne, estRecue, pieces, champs } }, choix }, où chemin est celui de la note dans le coffre. estAssociee : la ressource est dans son projet ou son mandat. ancienne : sa place d'avant, absente quand les liens qui mènent à elle sont corrigés (voir listerDeplacees). estRecue : l'appareil a déjà reçu du serveur la note partagée. projet : absent pour une note personnelle.
// source : empreinte de la note du coffre à son importation. copie : empreinte du texte importé, qui dit si la personne l'a modifié ensuite. Absente tant que le texte d'une note du serveur n'est pas revenu sur l'appareil.
// estCommencee : la demande est partie, sans réponse encore. La même demande, reprise avec le même identifiant, ne crée pas une deuxième note.
// pieces : { chemin dans le coffre: { nom, adresse } }, pièces jointes copiées dans le dossier OneDrive de la note. adresse : absente si la personne ne l'a pas inscrite.
// champs : { propriété du coffre: clé du champ }, correspondance appliquée à la note. choix : celles que la personne a choisies, pour tout le coffre (voir coffre-champs.js).
import { t } from "../shared/langue.js";
import { createHash, randomUUID } from "node:crypto";
import { constants, copyFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setImmediate as ceder, setTimeout as attendre } from "node:timers/promises";
import { A_IMPORTER, AUCUN, analyserCoffre, convertirLiens, convertirNote, DOSSIER_PORTULAN, estPiece, IMPORTEES, listerAssociations, listerManque, listerProjetsDe, NON_IMPORTEES } from "../shared/coffre.js";
import { analyserMetadonnees, choisirChamps, decrireMetadonnees, deplacerValeurs, listerAcceptables, prevoirAttribution } from "../shared/coffre-champs.js";
import { adresserDossier } from "../shared/adresses-onedrive.js";
import { composerEspaces, ESPACE, estAjoute, MANDATS, PROJETS, RESSOURCES } from "../shared/espace.js";
import { ajouterManquantes } from "../shared/modification.js";
import { parlerGroupe } from "../shared/langue-groupe.js";
import { agirEnFrancais, donnerAuGroupe } from "../shared/traduction-groupe.js";
import { simplifier } from "../shared/notes.js";
import { lireDossier } from "../shared/renommage.js";
import { deplacerLiens } from "../shared/liens-deplaces.js";
import { remplacerFichier } from "../server/conservation.js";
import { situerRegistre } from "../server/fichiers-internes.js";
import { lireRegistre } from "./registres.js";
import { lireCoffre } from "./coffre-lecture.js";
import { traduireNom } from "../shared/valeurs.js";

const calculerEmpreinte = (texte) => createHash("sha256").update(texte).digest("base64url").slice(0, 22);
const REFUS = { EPERM: t("L'appareil n'a pas donné accès à cet emplacement."), ENOENT: t("Cet emplacement est introuvable.") };
REFUS.EACCES = REFUS.EPERM;
const ACTIVITE = "importation";
const [ESSAIS, DELAI] = [80, 250]; // attente du texte d'une note que le serveur vient de créer : 20 secondes
const EN_COURS = t("Une importation est déjà en cours.");
const ATTENTE_PROGRESSION = 500; // en millisecondes. Une importation plus courte n'affiche pas de progression
const PAUSE = 50; // travail sans arrêt, en millisecondes. Une page affichée répond ainsi pendant une longue importation

// Fonction à appeler après chaque note d'un long travail : elle laisse répondre les pages, si la dernière pause est assez ancienne.
// avant() : appelée avant chaque pause. L'application peut se fermer pendant une pause.
function creerPauses(avant = () => {}) {
  let derniere = performance.now();
  return async () => {
    if (performance.now() - derniere < PAUSE) return;
    avant();
    await ceder();
    derniere = performance.now();
  };
}

// Suivi d'un long travail. noter(part) : part qui est faite, de 0 à 1. terminer() : à appeler à la fin. Un travail court n'affiche rien.
function creerSuivi(surProgression) {
  const debut = performance.now();
  let annoncee = -1;
  return {
    noter(part) {
      const centieme = Math.floor(part * 100);
      if (centieme === annoncee || performance.now() - debut < ATTENTE_PROGRESSION) return;
      annoncee = centieme;
      surProgression(centieme / 100);
    },
    terminer: () => { if (annoncee >= 0) surProgression(undefined); },
  };
}

// locales : voir locales.js. lireNom() : nom de la personne. listerFiches() : projets et mandats du groupe que la personne peut ouvrir, [{ id, nom, domaine }]. offreMandats() : le serveur conserve les mandats.
// creerFiche(domaine, { id, nom, texte }) : crée un projet ou un mandat, et retourne { projet, nom } ou { erreur }. associer(id, { projet, titre }) : place une ressource dans un projet, et retourne un message ou une chaîne vide. Ses liens « [[note]] » demeurent (voir relier), et ceux des autres notes vers elle sont corrigés à la fin (voir listerDeplacees).
// nommer(id) : chemin d'une note du serveur, « projet/note ». lire({ projet, note }) : { texte, ecrire } ou { erreur }. actualiser() : demande la liste au serveur. lireReglages() : champs du groupe (voir listes-equipe.js). lireMembre() : la personne, avec son profil.
// aOneDrive() : OneDrive est activé. preparerPieces({ projet, note }) : crée le dossier OneDrive de la note, et retourne { chemin, adresse } ou { erreur }.
// surProgression(part) : part de l'importation, ou de sa reprise au choix du coffre, qui est faite, de 0 à 1, puis undefined à la fin.
export function ouvrirObsidian({ bases, locales, activites, lireNom, lireMembre, lireReglages, listerFiches, offreMandats, creerFiche, associer, nommer, lire, actualiser, aOneDrive, preparerPieces, surChangement = () => {}, surProgression = () => {}, delai = DELAI }) {
  const chemin = situerRegistre(bases, "obsidian");
  const conservees = { notes: {}, ...lireRegistre(chemin) };
  let registre = conservees; // notes, domaines et métadonnées du coffre choisi. Un coffre qui n'est pas celui de Portulan pour Obsidian a les siens : deux coffres ont souvent des notes du même nom.
  let coffre; // dernier coffre lu, jusqu'à la fermeture de l'application
  let enCours = false;
  let estInterruptible = false; // une fermeture de l'application laisserait une importation à terminer

  const conserver = () => remplacerFichier(chemin, JSON.stringify(conservees, null, 2));

  // --- Notes déjà importées ---

  // Place d'une note importée : { projet, note, chemin }, ou undefined si elle n'est plus dans Portulan. fiches : celles du groupe.
  // Une ressource que le serveur vient de recevoir n'a pas encore de nom sur l'appareil. Si l'appareil l'a déjà reçue (estRecue), l'absence de nom veut dire qu'elle est supprimée.
  function situer({ id, projet, estCommencee, estRecue }, fiches) {
    if (estCommencee) return undefined;
    const partage = projet ? { projet, note: id } : locales.trouverPartage(id);
    if (partage) {
      const fiche = fiches.find((autre) => autre.id === partage.projet);
      const note = partage.note ?? id;
      if (estRecue && !nommer(note)) return undefined;
      return fiche && { projet: fiche.id, note, chemin: nommer(note) ?? `${fiche.id}/${fiche.nom}` };
    }
    const actuelle = locales.suivreFusions(id);
    const nom = locales.lireNom(actuelle);
    return nom && { projet: ESPACE, note: actuelle, chemin: `${ESPACE}/${nom}` };
  }
  function lireActuel(place) {
    try {
      return lire(place).texte;
    } catch {
      return undefined; // fichier retiré par un autre logiciel
    }
  }
  const estPersonnelle = ({ domaine }) => domaine !== PROJETS && !(domaine === MANDATS && offreMandats());

  // --- Métadonnées ---

  const analyserChamps = () => analyserMetadonnees(coffre.notes, lireReglages(), registre.choix);
  // Vrai si une métadonnée de la note a un champ depuis son importation, ou un autre champ. Un champ retiré du groupe ne ramène pas la note dans la liste : sa valeur demeure.
  const estAReclasser = ({ champs: avant = {} }, champs) => Object.entries(champs).some(([nom, cle]) => avant[nom] !== cle);
  // Fonction qui donne la correspondance d'une note, d'après les champs actuels du groupe.
  function preparerChamps() {
    const { proprietes, champs: liste } = analyserChamps();
    const reglages = lireReglages();
    const membre = lireMembre();
    return { liste, choisir: (note) => choisirChamps(note, reglages, proprietes), prevoir: (note, champs) => prevoirAttribution(note, reglages, champs, membre), decrire: (note, choix) => decrireMetadonnees(note, reglages, proprietes, choix) };
  }
  // Pour la page : [{ nom, choisi, options }], les propriétés du coffre et les champs qui peuvent recevoir chacune, [{ cle, nom }].
  function listerMetadonnees() {
    if (!coffre) return [];
    const { proprietes, champs } = analyserChamps();
    return proprietes.map((propriete) => ({ nom: propriete.nom, choisi: propriete.choisi, options: listerAcceptables(champs, propriete).map(({ cle, nom }) => ({ cle, nom })) }));
  }
  // « Aucune » n'est conservé que si la personne a retiré un champ proposé : un champ que le groupe ajoute ensuite peut ainsi être proposé.
  function associerMetadonnees(choix) {
    if (enCours) return t("Les métadonnées ne peuvent pas être changées pendant une importation.");
    const { proprietes } = analyserChamps();
    const estProposee = ([nom, cle]) => cle === "" && registre.choix?.[nom] === undefined && proprietes.some((propriete) => propriete.nom === nom && propriete.choisi === "");
    registre.choix = { ...registre.choix, ...Object.fromEntries(Object.entries(choix).filter((entree) => !estProposee(entree))) };
    conserver();
    surChangement();
    return "";
  }

  // État de chaque note du coffre : { note, portee, raison, place }.
  function evaluer() {
    const fiches = listerFiches();
    const { choisir: choisirPour, prevoir } = preparerChamps();
    const titres = new Set([...fiches.map(({ domaine, nom }) => `${domaine}/${simplifier(nom)}`), ...locales.lister().map(({ nom }) => `${lireDossier(nom)}${simplifier(nom.slice(lireDossier(nom).length))}`)]);
    return coffre.notes.map((note) => {
      const refuser = (raison) => ({ note, portee: NON_IMPORTEES, raison });
      if (note.raison) return refuser(note.raison);
      const connue = registre.notes[note.chemin];
      const place = connue && situer(connue, fiches);
      if (!place) {
        if (!connue?.estCommencee && titres.has(`${note.domaine}/${simplifier(note.titre)}`)) return refuser(t("Ce titre existe déjà dans Portulan"));
        const attribution = estPersonnelle(note) ? undefined : prevoir(note, choisirPour(note).champs);
        return attribution && !attribution.valeur ? refuser(t`${traduireNom("champs", attribution.nom)} à choisir dans les réglages du groupe`) : { note, portee: A_IMPORTER, attribution };
      }
      if (connue.source === calculerEmpreinte(note.texte)) return { note, portee: listerPiecesACopier(note).length > 0 || estAReclasser(connue, choisirPour(note).champs) ? A_IMPORTER : IMPORTEES, place };
      return calculerEmpreinte(lireActuel(place) ?? "") === connue.copie ? { note, portee: A_IMPORTER, place } : refuser(t("Également modifiée dans Portulan"));
    });
  }

  const listerPiecesACopier = ({ chemin: cle, pieces }) => (aOneDrive() ? pieces.filter((piece) => !registre.notes[cle]?.pieces?.[piece]) : []);

  // --- Lecture ---

  const analyser = ({ notes, fichiers, estAutre }) => parlerGroupe("fr", () => analyserCoffre({ notes, fichiers, estAutre, personne: lireNom(), domaines: registre.domaines, ajoutes: composerEspaces(lireReglages()).filter(({ cle, retire }) => estAjoute(cle) && !retire) }));
  // Donne un domaine à des notes qui ne sont pas encore importées. ids : leurs chemins. choix : { domaine, genre }. Retourne un message, ou une chaîne vide.
  function attribuerDomaine(ids, { domaine, genre }) {
    if (enCours) return t("L'espace ne peut pas être changé pendant une importation.");
    if (!coffre) return "";
    const libres = evaluer().filter(({ note, raison, place }) => ids.includes(note.chemin) && !raison && !place);
    registre.domaines = { ...registre.domaines, ...Object.fromEntries(libres.map(({ note }) => [note.chemin, { domaine, genre }])) };
    conserver();
    Object.assign(coffre, analyser(coffre.lu));
    surChangement();
    return "";
  }

  // Lit un coffre. Retourne un message, ou une chaîne vide.
  async function choisir(racine) {
    try {
      const lu = await lireCoffre(racine);
      if (enCours) return EN_COURS; // le registre du coffre en cours d'importation ne change pas
      registre = lu.estAutre ? ((conservees.coffres ??= {})[racine] ??= { notes: {} }) : conservees;
      coffre = { racine, lu, fichiers: lu.fichiers, reels: lu.reels, ...analyser(lu) };
    } catch (erreur) {
      console.error("Coffre d'Obsidian non lu :", erreur.message);
      return erreur.code ? REFUS[erreur.code] ?? t("Cet emplacement n'a pas pu être lu.") : erreur.message;
    }
    enCours = true;
    const suivi = creerSuivi(surProgression);
    let estReprise = false;
    // La progression est au-dessus de la liste : la page affiche la liste avant la fin.
    const noterFait = (part) => {
      if (!estReprise) surChangement();
      estReprise = estInterruptible = true;
      suivi.noter(part);
    };
    try {
      await locales.terminerPartages();
      // L'application s'est peut-être fermée pendant la dernière importation : ce qui restait à faire pour les notes importées est terminé.
      if (await associerRessources(({ titre }, raison) => console.error(`Ressource « ${titre} » non associée :`, raison), (part) => noterFait(part / 2)) > 0) {
        await actualiser();
        await terminerLiens(undefined, (part) => noterFait((1 + part) / 2));
      } else await relier();
    } finally {
      enCours = estInterruptible = false;
      suivi.terminer();
    }
    surChangement();
    return "";
  }

  function decrireNote({ choisir: choisirPour, decrire }) {
    const avecOneDrive = aOneDrive();
    return ({ note, portee, raison, place, attribution }) => {
      const { champs, absentes } = choisirPour(note);
      return {
        id: note.chemin, titre: note.titre, dossier: note.dossier.slice(0, -1), domaine: raison ? AUCUN : note.domaine, type: note.type ?? note.suivi.type, motsCles: note.suivi.motsCles ?? [], portee, estDossier: note.estDossier,
        metadonnees: raison ? [] : decrire(note, { champs, attribution }),
        manque: raison ? [raison] : listerManque(note, { avecOneDrive, absentes, attribution }),
        ...(place && { place: { projet: place.projet, id: place.note }, estDejaImportee: portee === A_IMPORTER }),
      };
    };
  }
  function decrireFichier(fichier) {
    const titre = fichier.slice(fichier.lastIndexOf("/") + 1);
    return { id: fichier, titre, dossier: fichier.slice(0, -titre.length - 1), domaine: AUCUN, motsCles: [], portee: NON_IMPORTEES, metadonnees: [], manque: [estPiece(titre) ? t("Pièce jointe") : "Tableau (.base)"] };
  }
  // Éléments du coffre pour la page, ou null si aucun coffre n'est choisi.
  // Une pièce jointe d'une note fait partie de cette note. Les autres sont dans la liste.
  function lister() {
    if (!coffre) return null;
    const evaluees = evaluer();
    const jointes = new Set(aOneDrive() ? evaluees.flatMap(({ note, raison }) => (raison ? [] : note.pieces)) : []);
    return [
      ...evaluees.map(decrireNote(preparerChamps())), ...coffre.fichiers.filter((fichier) => !jointes.has(fichier)).map(decrireFichier),
      ...(coffre.lu.estAutre ? [] : [{ id: DOSSIER_PORTULAN, titre: DOSSIER_PORTULAN, dossier: "", domaine: AUCUN, motsCles: [], portee: NON_IMPORTEES, metadonnees: [], manque: [t("Réglages et modèles")] }]),
    ];
  }

  // --- Importation ---

  // Le coffre contient les mots français de Portulan pour Obsidian. Une note importée prend ceux du groupe.
  const composer = (note, { champs, liste }) => donnerAuGroupe(parlerGroupe("fr", () => deplacerValeurs(convertirNote(note, note.domaine === MANDATS ? listerProjetsDe(note, coffre.notes) : []), {}, champs, liste)));
  const preparer = (note, { choisir: choisirPour, liste }) => ({ champs: choisirPour(note).champs, liste });

  // Crée une note. Retourne un message, ou une chaîne vide.
  async function creer(note, metadonnees) {
    const { titre, domaine, modification } = note;
    const connue = registre.notes[note.chemin];
    const id = connue?.estCommencee ? connue.id : randomUUID();
    const entree = { id, titre, source: calculerEmpreinte(note.texte), champs: metadonnees.champs };
    const texte = composer(note, metadonnees);
    if (estPersonnelle(note)) {
      registre.notes[note.chemin] = { ...entree, copie: calculerEmpreinte(locales.importer(id, `${domaine}/${titre}`, texte, modification, note.estDuo)) };
      conserver();
      return "";
    }
    registre.notes[note.chemin] = { ...entree, estCommencee: true };
    conserver();
    const { projet, erreur } = await creerFiche(domaine, { id, nom: titre, texte });
    if (erreur) return erreur;
    registre.notes[note.chemin] = { ...entree, projet };
    conserver();
    return "";
  }
  // La note a changé dans le coffre, et non dans Portulan : elle reçoit le nouveau texte. Une propriété que Portulan a ajoutée, comme l'accès de la note, est conservée.
  function remplacer(note, place, metadonnees) {
    const connue = registre.notes[note.chemin];
    const { champs, liste } = metadonnees;
    const estInchangee = connue.source === calculerEmpreinte(note.texte); // seules ses pièces jointes ou ses métadonnées sont à placer
    if (estInchangee && !estAReclasser(connue, champs)) return "";
    const { texte, ecrire, erreur } = lire(place);
    if (erreur) return erreur;
    const deplace = agirEnFrancais(texte, (francais) => deplacerValeurs(francais, connue.champs ?? {}, champs, liste));
    const nouveau = estInchangee ? deplace : ajouterManquantes(composer(note, metadonnees), deplace);
    const estIntacte = connue.copie === calculerEmpreinte(texte);
    if (nouveau !== texte) ecrire(nouveau);
    Object.assign(connue, { source: calculerEmpreinte(note.texte), champs, ...(estIntacte && { copie: calculerEmpreinte(nouveau) }) });
    conserver();
    return "";
  }

  // Chemins des notes importées dont le texte est encore celui de l'importation.
  function listerIntactes() {
    const fiches = listerFiches();
    return new Set(Object.entries(registre.notes).filter(([, connue]) => {
      const place = situer(connue, fiches);
      return !connue.copie || (place && calculerEmpreinte(lireActuel(place) ?? "") === connue.copie);
    }).map(([cle]) => cle));
  }
  // Ressources associées depuis la dernière correction des liens : { ancienne place: nouvelle place }, des chemins « projet/note ». Le registre conserve l'ancienne place jusqu'à ce que toutes les notes soient corrigées, même si l'application se ferme avant.
  // Une autre note a pu recevoir le même nom depuis : ses liens ne changent pas.
  function listerDeplacees(fiches) {
    const occupees = new Set(locales.lister().map(({ nom }) => simplifier(`${ESPACE}/${nom}`)));
    return Object.values(registre.notes).filter(({ ancienne }) => ancienne && !occupees.has(simplifier(ancienne)))
      .map((connue) => [connue.ancienne, situer(connue, fiches)]).filter(([, place]) => place && place.projet !== ESPACE).map(([ancienne, { chemin: nouvelle }]) => [ancienne, nouvelle]);
  }

  // Convertit les liens des notes importées, et corrige ceux qui mènent à une ressource déplacée. Le texte actuel d'une note peut avoir changé. intactes : voir listerIntactes. noterFait(part) : part des notes déjà vues. Retourne le nombre de notes dont le texte n'est pas encore sur l'appareil.
  async function relier(intactes = listerIntactes(), noterFait = () => {}) {
    const fiches = listerFiches();
    const places = new Map(coffre.notes.map((note) => [note, registre.notes[note.chemin] && situer(registre.notes[note.chemin], fiches)]));
    const pause = creerPauses(conserver);
    const deplacees = listerDeplacees(fiches);
    const nouvelles = new Map(deplacees.map(([ancienne, nouvelle]) => [simplifier(ancienne), nouvelle]));
    if (deplacees.length > 0) locales.suivreDeplacements(deplacees, deplacees.map(([ancienne]) => ancienne.slice(ESPACE.length + 1)));
    let attendues = 0;
    let vues = 0;
    for (const [note, place] of places) {
      noterFait(vues / places.size);
      vues += 1;
      if (!place) continue;
      await pause();
      const { texte, ecrire } = lire(place);
      if (texte === undefined) {
        attendues += 1;
        continue;
      }
      const connue = registre.notes[note.chemin];
      if (place.projet !== ESPACE) connue.estRecue = true;
      const converti = convertirLiens(texte, { dossier: note.dossier, arrivee: lireDossier(place.chemin), situer: (cible) => places.get(cible)?.chemin, trouver: coffre.trouver, trouverPiece: coffre.trouverPiece, adresser: (piece) => connue.pieces?.[piece]?.adresse });
      const corrige = nouvelles.size === 0 ? converti : deplacerLiens(converti, { depart: lireDossier(place.chemin), noms: [], suivre: (cible) => nouvelles.get(simplifier(cible)) ?? cible });
      if (corrige !== texte) ecrire(corrige, { conserverDate: true });
      if (intactes.has(note.chemin)) connue.copie = calculerEmpreinte(corrige);
    }
    if (attendues === 0) for (const connue of Object.values(registre.notes)) delete connue.ancienne;
    conserver();
    return attendues;
  }

  // Comme relier, et attend le texte des notes que le serveur vient de créer.
  async function terminerLiens(intactes = listerIntactes(), noterFait) {
    let attendues = await relier(intactes, noterFait);
    for (let essai = 0; attendues > 0 && essai < ESSAIS; essai += 1) {
      await attendre(delai);
      attendues = await relier(intactes);
    }
    return attendues;
  }

  // Place les ressources importées dans leur projet ou leur mandat, une seule fois : la personne peut ensuite les associer autrement. noterFait(part) : appelée avant chaque ressource à placer, avec la part des notes déjà vues. Retourne le nombre de ressources placées.
  async function associerRessources(noter, noterFait = () => {}) {
    const fiches = listerFiches();
    const pause = creerPauses();
    let nombre = 0;
    for (const [rang, note] of coffre.notes.entries()) {
      await pause();
      const connue = registre.notes[note.chemin];
      const [cible] = listerAssociations(note);
      if (note.domaine !== RESSOURCES || !cible || !connue || connue.estAssociee) continue;
      const place = situer(connue, fiches);
      if (connue.ancienne && place && place.projet !== ESPACE) { // l'application s'est fermée juste après son placement
        Object.assign(connue, { estAssociee: true, copie: undefined });
        nombre += 1;
        conserver();
        continue;
      }
      if (place?.projet !== ESPACE) continue;
      const destination = registre.notes[cible.chemin] && situer(registre.notes[cible.chemin], fiches);
      if (!destination || destination.projet === ESPACE) continue;
      noterFait(rang / coffre.notes.length);
      connue.ancienne = place.chemin;
      conserver();
      const refus = await associer(connue.id, { projet: destination.projet, titre: note.titre });
      if (refus) noter(note, refus);
      else {
        Object.assign(connue, { estAssociee: true, copie: undefined });
        nombre += 1;
      }
      conserver();
    }
    return nombre;
  }

  // Copie les pièces jointes d'une note dans son dossier OneDrive. Un fichier du même nom est conservé : la copie reçoit un numéro, sauf si le contenu est le même.
  async function copierPieces(note, place) {
    const pieces = listerPiecesACopier(note);
    const connue = registre.notes[note.chemin];
    if (pieces.length === 0) return "";
    const { chemin: dossier, adresse, erreur } = await preparerPieces(place);
    if (erreur || !dossier) return erreur || t("le dossier OneDrive est introuvable");
    for (const piece of pieces) {
      const source = join(coffre.racine, ...coffre.reels.get(piece).split("/"));
      const [, debut, fin = ""] = piece.slice(piece.lastIndexOf("/") + 1).match(/^(.+?)(\.[^.]+)?$/);
      try {
        const contenu = readFileSync(source);
        const estPris = (nom) => existsSync(join(dossier, nom)) && !contenu.equals(readFileSync(join(dossier, nom)));
        let nom = debut + fin;
        for (let rang = 2; estPris(nom); rang += 1) nom = `${debut} (${rang})${fin}`;
        if (!existsSync(join(dossier, nom))) copyFileSync(source, join(dossier, nom), constants.COPYFILE_EXCL);
        connue.pieces = { ...connue.pieces, [piece]: { nom, ...(adresse && { adresse: adresserDossier(adresse, [nom]) }) } };
      } catch (echec) {
        console.error("Pièce jointe non copiée :", echec.message);
        return t`la pièce jointe « ${debut}${fin} » n'a pas pu être copiée dans OneDrive`;
      } finally {
        conserver();
      }
    }
    return "";
  }

  // Importe des notes du coffre. ids : leurs chemins. Une seule importation à la fois. Retourne { nombre, erreur }.
  async function importer(ids) {
    if (!coffre || enCours) return { nombre: 0, erreur: enCours ? EN_COURS : "" };
    enCours = estInterruptible = true;
    const refus = [];
    const importees = [];
    const pause = creerPauses();
    const { noter: noterFait, terminer } = creerSuivi(surProgression);
    const noter = ({ titre }, raison) => refus.push(t`« ${titre} » : ${raison}`);
    try {
      const demandees = evaluer().filter(({ note }) => ids.includes(note.chemin));
      const choisies = demandees.filter(({ portee }) => portee === A_IMPORTER);
      for (const { note, raison } of demandees) if (raison) noter(note, raison); // refusée depuis l'affichage de la liste
      const metadonnees = preparerChamps();
      // Les projets et les mandats sont les premiers : les autres notes leur sont associées.
      for (const [rang, { note, place }] of choisies.toSorted((a, b) => estPersonnelle(a.note) - estPersonnelle(b.note)).entries()) {
        noterFait(rang / choisies.length / 2); // la deuxième moitié est celle des liens
        await pause();
        const erreur = place ? remplacer(note, place, preparer(note, metadonnees)) : await creer(note, preparer(note, metadonnees));
        if (erreur) noter(note, erreur);
        else importees.push(note.titre);
      }
      await actualiser();
      await associerRessources(noter);
      await actualiser();
      const intactes = listerIntactes(); // l'adresse d'un dossier OneDrive, écrite ensuite, n'est pas une modification de la personne
      const fiches = listerFiches();
      for (const { note } of choisies) {
        await pause();
        const place = registre.notes[note.chemin] && situer(registre.notes[note.chemin], fiches);
        const erreur = place ? await copierPieces(note, place) : "";
        if (erreur) noter(note, erreur);
      }
      await actualiser(); // les adresses écrites partent au serveur ensemble
      const attendues = await terminerLiens(intactes, (part) => noterFait((1 + part) / 2));
      if (attendues > 0) refus.push(t("Des liens ne sont pas encore convertis. Choisissez de nouveau le dossier de notes pour terminer."));
    } finally {
      enCours = estInterruptible = false;
      terminer();
    }
    activites.noter(ACTIVITE, "importees", importees);
    surChangement();
    return { nombre: importees.length, erreur: refus.length > 1 ? `${refus[0]} ${refus.length > 2 ? t`${refus.length - 1} autres avis.` : t("1 autre avis.")}` : refus[0] ?? "" };
  }

  return { choisir, lister, importer, attribuerDomaine, listerMetadonnees, associerMetadonnees, estEnCours: () => estInterruptible };
}
