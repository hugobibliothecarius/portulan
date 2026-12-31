// Métadonnées d'un espace, dans la page « Réglages » de l'équipe : le tableau de ses champs. Le propriétaire et les administrateurs les modifient.
// Chaque champ se modifie, se déplace et se supprime, qu'il soit fourni par Portulan ou ajouté par le groupe. L'attribution, l'état et la priorité ont chacun leur formulaire : leurs valeurs ont en plus un effet, une description ou des destinataires. Un autre champ que l'application emploie elle-même se renomme, et ses valeurs ne changent pas.
import { associerMenu } from "./contexte.js";
import { creer, creerBoutonAction, dessinerPriorite } from "./commun.js";
import { ajouterPoignee } from "./deplacement.js";
import { fort } from "./effets.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { nommerCle } from "../shared/espace.js";
import { completer, composerChamps, composerDisposition, composerEtats, corrigerReglages, creerCle, EFFETS, EN_RETARD, estFourni, estSelection, insererChamp, listerAutres, listerDisposition, listerPredefinis, nommerTypeChamp, renommer, TYPES_CHAMP, verifierReglages } from "../shared/listes-equipe.js";
import { creerAbsence, creerTableauReglages } from "./tableau-reglages.js";
import { AJOUTER, MODIFIER, nommerFenetre, SUPPRIMER } from "../shared/verbes.js";

const OFFRES = { titre: "Disponible pour", options: [{ valeur: "tous", titre: "Membres, projets et mandats" }, { valeur: "projets", titre: "Projets seulement" }], defaut: "tous" };
// Valeurs d'un champ, des textes ou des éléments, séparées par des virgules.
function enumerer(valeurs) {
  const liste = creer("span", "");
  liste.append(...valeurs.flatMap((valeur, rang) => (rang === 0 ? [valeur] : [", ", valeur])));
  return liste;
}
const DESCRIPTION = { titre: "Description au survol", defaut: "" }; // facultative : vide, elle n'affiche aucune infobulle
const SINGULIERS = { projets: "un projet", mandats: "un mandat", idees: "une idée" };

// equipe : { role, reglages }. changer(reglages) : enregistre tous les réglages, et retourne la promesse d'un message si le serveur refuse.
// signaler(message) : affiche le refus d'une commande sans formulaire. estInactif() : vrai si l'équipe ne peut pas changer maintenant.
export function creerListes(cible, { equipe, changer, signaler, estInactif }) {
  const completes = completer(equipe.reglages);
  const listes = completes[cible] ?? { champs: [] }; // un espace ajouté n'a aucun champ au départ
  const nomCible = nommerCle(cible);
  const attribution = completes.projets.champs.find(({ membres }) => membres); // les mandats emploient celle des projets : elle se modifie des deux tableaux
  const autres = listerAutres(listes.champs);
  const presents = listerDisposition(cible, completes);
  const predefinis = listerPredefinis(cible, completes);
  const estModifiable = equipe.role !== "membre";

  // Vérifie les listes changées avant de les envoyer. Le serveur les vérifie aussi. changees : { clé d'un espace: listes }, où une liste absente ne change pas.
  async function enregistrer(changees) {
    const reglages = corrigerReglages({ ...equipe.reglages, ...Object.fromEntries(Object.entries(changees).map(([sorte, valeur]) => [sorte, { ...equipe.reglages[sorte], ...valeur }])) });
    return verifierReglages(reglages, equipe.reglages) || changer(reglages);
  }
  const ecrireChamps = (champs) => ({ champs: composerChamps(cible, champs, completes) });
  const placerChamps = (champs) => ({ disposition: composerDisposition(cible, champs) });
  // Change le nom d'un champ fourni, et ses valeurs s'il en a. valeurs : { projets, mandats }. Le nom de l'attribution est le même dans les projets et les mandats.
  function renommerFourni(champ, nom, valeurs = {}) {
    const changees = { ...valeurs };
    for (const sorte of new Set([cible, "projets", "mandats"])) {
      if (sorte !== cible && !(champ.membres && completes[sorte].disposition)) continue;
      const places = listerDisposition(sorte, completes);
      if (nom === champ.nom || !places.some(({ cle }) => cle === champ.cle)) continue;
      changees[sorte] = { ...changees[sorte], disposition: composerDisposition(sorte, places.map((autre) => (autre.cle === champ.cle ? { ...autre, nom } : autre))) };
    }
    return enregistrer(changees);
  }
  const executer = async (promesse) => signaler(await promesse);

  // --- Formulaires ---

  // Valeurs d'un champ après la saisie. Une valeur renommée conserve ses anciens noms.
  const composerValeurs = (valeurs, saisies) => saisies.map(({ nom, rang, detail }) => ({ ...(rang === undefined ? { nom } : renommer(valeurs[rang], nom)), description: detail }));

  function ouvrirChamp(ancre, champ) {
    ouvrirFormulaire({
      ancre,
      titre: champ ? "Modifier le champ" : "Ajouter un champ",
      bouton: champ ? undefined : AJOUTER,
      champs: [
        { nom: "nom", libelle: "Nom", valeur: champ?.nom, requis: true },
        { nom: "type", libelle: "Type", type: "choix", valeur: champ?.type ?? TYPES_CHAMP[0], options: TYPES_CHAMP.map((type) => ({ valeur: type, titre: nommerTypeChamp(type) })), fige: Boolean(champ) },
        { nom: "valeurs", libelle: "Valeurs", type: "valeurs", valeur: champ?.valeurs?.map(({ nom, description = "" }) => ({ nom, detail: description })), detail: DESCRIPTION, visible: ({ type }) => estSelection(champ ?? { type }) },
      ],
      enregistrer({ nom, type = champ?.type, valeurs }) {
        const saisies = estSelection({ type }) && { valeurs: composerValeurs(champ?.valeurs, JSON.parse(valeurs)) };
        if (champ) return enregistrer({ [cible]: ecrireChamps(autres.map((autre) => (autre.cle === champ.cle ? { ...champ, nom, ...saisies } : autre))) });
        // Un nouveau « Client » reprend la propriété du champ prédéfini, si le type est le même : les valeurs déjà écrites reviennent.
        const prises = [...presents, attribution, ...predefinis.filter((autre) => autre.type !== type || (estFourni(cible, autre) && estSelection(autre)))].map(({ cle }) => cle);
        return ajouterChamp({ cle: creerCle(nom, prises, cible), nom, type, ...saisies });
      },
    });
  }

  // Formulaire d'un champ fourni : son nom, puis ses valeurs s'il en a. valeurs : champ du formulaire. composer(saisies) : { projets, mandats }, les listes à enregistrer.
  const ouvrirFourni = (ancre, champ, { large, composer = () => ({}), ...valeurs } = {}) => ouvrirFormulaire({
    ancre, titre: "Modifier le champ", large,
    champs: [
      { nom: "nom", libelle: "Nom", valeur: champ.nom, requis: true },
      ...(valeurs.valeur ? [{ nom: "valeurs", libelle: "Valeurs", type: "valeurs", ...valeurs }] : []),
    ],
    enregistrer: (saisie) => renommerFourni(champ, saisie.nom.trim(), saisie.valeurs && composer(JSON.parse(saisie.valeurs))),
  });
  const ouvrirAttributions = (ancre, champ) => ouvrirFourni(ancre, champ, {
    valeur: attribution.valeurs.map(({ nom, description = "", projetsSeulement }) => ({ nom, detail: description, choix: projetsSeulement ? "projets" : "tous" })),
    detail: DESCRIPTION, choix: OFFRES, large: true, // chaque valeur a trois champs
    composer: (saisies) => ({ projets: { champs: [
      { ...attribution, valeurs: composerValeurs(attribution.valeurs, saisies).map((valeur, rang) => ({ ...valeur, projetsSeulement: saisies[rang].choix === "projets" })) },
      ...composerChamps("projets", listerAutres(completes.projets.champs), completes).slice(1),
    ] } }),
  });
  const etats = (listes.etats ?? []).filter(({ retire }) => !retire);
  const ouvrirEtats = (ancre, champ) => ouvrirFourni(ancre, champ, {
    valeur: etats.map(({ nom, effet }) => ({ nom, detail: effet })),
    detail: { titre: "Effet", options: Object.entries(EFFETS[cible]).map(([valeur, titre]) => ({ valeur, titre })), defaut: "attente" },
    composer: (saisies) => ({ [cible]: { etats: composerEtats(listes.etats, saisies.map(({ nom, rang, detail }) => ({ nom, effet: detail, etat: etats[rang] }))) } }),
  });
  // Les notes contiennent le numéro d'une priorité : l'ordre ne change pas, et seule la dernière peut être retirée.
  const ouvrirPriorites = (ancre, champ) => ouvrirFourni(ancre, champ, {
    valeur: listes.priorites.map(({ nom, description }) => ({ nom, detail: description })),
    detail: DESCRIPTION, numerotees: true,
    composer: (saisies) => ({ projets: { priorites: saisies.map(({ nom, detail }) => ({ nom, description: detail })) } }),
  });

  // Conséquence propre à un champ que l'application emploie elle-même.
  const PERTES = {
    etat: { texte: ["La commande ", fort("Archiver"), ` remplacera les états qui archivent ${SINGULIERS[cible]}.`] },
    echeance: { texte: ["Aucun projet ne sera affiché ", fort(EN_RETARD), "."] },
    type: { texte: ["Les champs des rencontres et des évènements seront offerts dans toutes les notes."] },
    origine: { texte: ["La provenance et l'évaluation seront offertes pour toutes les ressources."] },
    courriel: { texte: ["Le lien vers Teams ne sera plus affiché."] },
    organisation: { texte: ["Les personnes d'une organisation ne seront plus affichées dans sa fiche."] },
  };
  async function ouvrirSuppression(ancre, champ) {
    const nombre = (await window.pont.demanderUsages())?.[cible]?.champs[champ.cle];
    const restants = placerChamps(presents.filter((autre) => autre !== champ));
    ouvrirFormulaire({
      ancre, titre: nommerFenetre("Supprimer le champ", champ.nom), bouton: SUPPRIMER, danger: true, champs: [],
      effets: () => [
        ...(nombre ? [{ texte: ["Ce champ est utilisé dans ", fort(`${nombre} ${nombre > 1 ? cible : cible.slice(0, -1)}`), "."] }] : []),
        ...(estFourni(cible, champ) && PERTES[champ.cle] ? [PERTES[champ.cle]] : []),
        { texte: ["Les valeurs ", fort("demeureront"), " inscrites."] },
      ],
      enregistrer: () => enregistrer({ [cible]: { ...(!estFourni(cible, champ) && ecrireChamps(autres.filter(({ cle }) => cle !== champ.cle))), ...restants } }),
    });
  }

  // --- Ajout ---

  const ajouterChamp = (champ) => enregistrer({ [cible]: { ...(!estFourni(cible, champ) && ecrireChamps(insererChamp(autres, champ))), ...placerChamps(insererChamp(presents, champ)) } });
  // Un champ prédéfini est ajouté sans formulaire. Ses valeurs se modifient ensuite.
  function ouvrirAjout(ancre) {
    if (predefinis.length === 0) return ouvrirChamp(ancre);
    return ouvrirChoix(ancre, AJOUTER, [
      { contenu: ["Nouveau"], choisir: () => ouvrirChamp(ancre) },
      ...predefinis.map((champ, rang) => ({ contenu: [champ.nom], groupe: rang === 0 ? "Prédéfinis" : undefined, choisir: () => executer(ajouterChamp(champ)) })),
    ]);
  }

  // --- Tableau ---

  // Valeurs et formulaire des champs fournis.
  const FOURNIS = {
    [attribution.cle]: { valeurs: attribution.valeurs.filter(({ projetsSeulement }) => cible === "projets" || !projetsSeulement), ouvrir: ouvrirAttributions },
    etat: { valeurs: etats, ouvrir: ouvrirEtats },
    priorite: { valeurs: listes.priorites, dessiner: ({ nom }, rang) => dessinerPriorite(rang + 1, nom), ouvrir: ouvrirPriorites },
  };
  const champs = presents.map((champ) => ({ champ, ...champ, ouvrir: ouvrirChamp, ...(estFourni(cible, champ) && { ouvrir: ouvrirFourni, ...FOURNIS[champ.cle] }) }));

  const section = creer("section", "liste-equipe");
  const entete = creer("header", "");
  const intitule = creer("h3", "", "Métadonnées");
  intitule.id = `titre-champs-${cible}`;
  entete.append(intitule);
  if (estModifiable) {
    const bouton = creerBoutonAction({ titre: AJOUTER, signe: "plus" });
    bouton.ariaLabel = `Ajouter un champ : ${nomCible}`;
    bouton.addEventListener("click", () => ouvrirAjout(bouton));
    entete.append(bouton);
  }
  const tableau = creerTableauReglages({
    titre: intitule.id, colonnes: ["Nom", "Type", "Valeurs"], classe: "trois-colonnes",
    vide: "Aucun",
    rangees: champs.map(({ nom, type, estLibre, valeurs = [], dessiner = ({ nom: valeur }) => valeur }) => ({
      nom, contenu: [nom], cellules: [nommerTypeChamp(type), valeurs.length > 0 ? enumerer(valeurs.map(dessiner)) : estLibre ? "Libres" : creerAbsence("Aucune")],
      ...(estModifiable && { commandes: () => [] }), // remplacées ci-dessous, avec les déplacements
    })),
  });
  tableau.id = `champs-${cible}`;
  [...tableau.tBodies[0].rows].forEach((ligne, rang) => {
    if (!estModifiable || presents.length === 0) return;
    const { nom, champ, ouvrir } = champs[rang];
    const deplacer = (nouveau) => executer(enregistrer({ [cible]: placerChamps(presents.toSpliced(rang, 1).toSpliced(nouveau, 0, champ)) }));
    const estDeplacable = presents.length > 1;
    if (estDeplacable) {
      ajouterPoignee(ligne, nom, async (nouveau) => {
        await deplacer(nouveau);
        document.getElementById(tableau.id)?.querySelectorAll(".poignee")[nouveau]?.focus();
      }, ligne.cells[0]);
    }
    associerMenu(ligne, () => {
      const inactif = estInactif();
      const creerCommande = (titre, agir) => ({ titre, inactif, executer: () => agir(ligne.querySelector(".actions"), champ) });
      const placer = (titre, nouveau, absent) => ({ titre, inactif: inactif || absent, executer: () => deplacer(nouveau) });
      const deplacements = [{ titre: "Déplacer", commandes: [placer("Monter", rang - 1, rang === 0), placer("Descendre", rang + 1, rang === presents.length - 1), placer("Mettre en tête", 0, rang === 0)] }];
      return { titre: nom, commandes: [creerCommande(MODIFIER, ouvrir), ...(estDeplacable ? deplacements : []), ...(champ.estRequis ? [] : [null, creerCommande(SUPPRIMER, ouvrirSuppression)])] };
    });
  });
  section.append(entete, tableau);
  return section;
}
