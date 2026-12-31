// Métadonnées d'un espace, dans la page « Réglages » de l'équipe : le tableau de ses champs. Le propriétaire et les administrateurs les modifient.
// Chaque champ se modifie dans sa page (voir valeurs-champ.js), se déplace et se supprime, qu'il soit fourni par Portulan ou ajouté par le groupe. Les valeurs de l'attribution, de l'état et de la priorité ont en plus un effet, une description ou des destinataires. Un autre champ que l'application emploie elle-même se renomme, et ses valeurs ne changent pas.
import { traduireListes } from "../shared/valeurs.js";
import { t } from "../shared/langue.js";
import { associerMenu } from "./contexte.js";
import { creer, creerBoutonAction, dessinerPriorite } from "./commun.js";
import { ajouterPoignee } from "./deplacement.js";
import { fort } from "./effets.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { nommerCle } from "../shared/espace.js";
import { completer, composerChamps, composerDisposition, composerEtats, corrigerReglages, creerCle, EFFETS, EN_RETARD, estFourni, estSelection, insererChamp, listerAutres, listerDisposition, listerPredefinis, nommerTypeChamp, renommer, TYPES_CHAMP, verifierReglages } from "../shared/listes-equipe.js";
import { adresserEspaceRegle, suivreSurPlace } from "./section-affichee.js";
import { creerAbsence, creerTableauReglages } from "./tableau-reglages.js";
import { AJOUTER, MODIFIER, nommerFenetre, SUPPRIMER } from "../shared/verbes.js";

const OFFRES = { titre: t("Disponible pour"), options: [{ valeur: "tous", titre: t("Membres, projets et mandats") }, { valeur: "projets", titre: t("Projets seulement") }] };
// Valeurs d'un champ, des textes ou des éléments, séparées par des virgules.
function enumerer(valeurs) {
  const liste = creer("span", "");
  liste.append(...valeurs.flatMap((valeur, rang) => (rang === 0 ? [valeur] : [", ", valeur])));
  return liste;
}
const DESCRIPTION = { titre: t("Description au survol") }; // facultative : vide, elle n'affiche aucune infobulle
const SINGULIERS = { projets: t("un projet"), mandats: t("un mandat"), idees: t("une idée") };

// equipe : { role, reglages }. changer(reglages) : enregistre tous les réglages, et retourne la promesse d'un message si le serveur refuse.
// signaler(message) : affiche le refus d'une commande sans formulaire. estInactif() : vrai si l'équipe ne peut pas changer maintenant. ouvrir(cible, champ) : affiche la page d'un champ.
// Retourne { section, trouverChamp(cle) }, où trouverChamp décrit un champ pour sa page, ou retourne undefined s'il est absent :
// { nom, type, fixes, renommer(nom), valeurs, detail, choix, numerotees, enregistrer(saisies) }. fixes : valeurs que le groupe ne change pas, ou undefined. Sans valeurs à régler, la suite est absente (voir valeurs-champ.js).
export function creerListes(cible, { equipe, changer, signaler, estInactif, ouvrir }) {
  const completes = traduireListes(completer(equipe.reglages));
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
  // Le nom de l'attribution est le même dans les projets et les mandats.
  function renommerFourni(champ, nom) {
    const changees = {};
    for (const sorte of new Set([cible, "projets", "mandats"])) {
      if (sorte !== cible && !(champ.membres && completes[sorte].disposition)) continue;
      const places = listerDisposition(sorte, completes);
      if (nom === champ.nom || !places.some(({ cle }) => cle === champ.cle)) continue;
      changees[sorte] = { disposition: composerDisposition(sorte, places.map((autre) => (autre.cle === champ.cle ? { ...autre, nom } : autre))) };
    }
    return enregistrer(changees);
  }
  const executer = async (promesse) => signaler(await promesse);

  // --- Ajout et modification ---

  // Valeurs d'un champ après la saisie. Une valeur renommée conserve ses anciens noms.
  const composerValeurs = (valeurs, saisies) => saisies.map(({ nom, rang, detail }) => ({ ...(rang === undefined ? { nom } : renommer(valeurs[rang], nom)), description: detail }));
  const decrireValeurs = (valeurs) => valeurs.map(({ nom, description = "" }) => ({ nom, detail: description }));

  const ouvrirNouveau = (ancre) => ouvrirFormulaire({
    ancre, titre: t("Ajouter un champ"), bouton: AJOUTER,
    champs: [
      { nom: "nom", libelle: t("Nom"), requis: true },
      { nom: "type", libelle: t("Type"), type: "choix", valeur: TYPES_CHAMP[0], options: TYPES_CHAMP.map((type) => ({ valeur: type, titre: nommerTypeChamp(type) })) },
      { nom: "valeurs", libelle: t("Valeurs"), type: "valeurs", detail: DESCRIPTION.titre, visible: estSelection },
    ],
    enregistrer({ nom, type, valeurs }) {
      // Un nouveau « Client » reprend la propriété du champ prédéfini, si le type est le même : les valeurs déjà écrites reviennent.
      const prises = [...presents, attribution, ...predefinis.filter((autre) => autre.type !== type || (estFourni(cible, autre) && estSelection(autre)))].map(({ cle }) => cle);
      return ajouterChamp({ cle: creerCle(nom, prises, cible), nom, type, ...(estSelection({ type }) && { valeurs: composerValeurs([], JSON.parse(valeurs)) }) });
    },
  });

  const modifierAutre = (champ, changement) => enregistrer({ [cible]: ecrireChamps(autres.map((autre) => (autre.cle === champ.cle ? { ...autre, ...changement } : autre))) });
  const etats = (listes.etats ?? []).filter(({ retire }) => !retire);
  // Valeurs des champs fournis. affichees : celles de la liste des champs. reglage() : ce que leur page modifie (voir creerListes).
  const FOURNIS = {
    [attribution.cle]: {
      affichees: attribution.valeurs.filter(({ projetsSeulement }) => cible === "projets" || !projetsSeulement),
      reglage: () => ({
        valeurs: decrireValeurs(attribution.valeurs).map((valeur, rang) => ({ ...valeur, choix: attribution.valeurs[rang].projetsSeulement ? "projets" : "tous" })),
        detail: DESCRIPTION, choix: OFFRES,
        enregistrer: (saisies) => enregistrer({ projets: { champs: [
          { ...attribution, valeurs: composerValeurs(attribution.valeurs, saisies).map((valeur, rang) => ({ ...valeur, projetsSeulement: saisies[rang].choix === "projets" })) },
          ...composerChamps("projets", listerAutres(completes.projets.champs), completes).slice(1),
        ] } }),
      }),
    },
    etat: {
      affichees: etats,
      reglage: () => ({
        valeurs: etats.map(({ nom, effet }) => ({ nom, detail: effet })),
        detail: { titre: t("Effet"), options: Object.entries(EFFETS[cible]).map(([valeur, titre]) => ({ valeur, titre: t(titre) })), defaut: "attente" },
        enregistrer: (saisies) => enregistrer({ [cible]: { etats: composerEtats(listes.etats, saisies.map(({ nom, rang, detail }) => ({ nom, effet: detail, etat: etats[rang] }))) } }),
      }),
    },
    priorite: {
      affichees: listes.priorites, dessiner: ({ nom }, rang) => dessinerPriorite(rang + 1, nom),
      reglage: () => ({
        valeurs: decrireValeurs(listes.priorites),
        detail: DESCRIPTION, numerotees: true, // les notes contiennent le numéro d'une priorité : l'ordre ne change pas, et seule la dernière peut être supprimée
        enregistrer: (saisies) => enregistrer({ projets: { priorites: saisies.map(({ nom, detail }) => ({ nom, description: detail })) } }),
      }),
    },
  };
  function trouverChamp(cle) {
    const champ = presents.find((autre) => autre.cle === cle);
    if (!champ) return undefined;
    const { nom, type, valeurs = [], estLibre } = champ;
    const reglable = estFourni(cible, champ) ? FOURNIS[cle]?.reglage() : estSelection(champ) && { valeurs: decrireValeurs(valeurs), detail: DESCRIPTION, enregistrer: (saisies) => modifierAutre(champ, { valeurs: composerValeurs(valeurs, saisies) }) };
    return {
      nom, type, ...(reglable || { fixes: estLibre ? t("Texte libre") : valeurs.map((valeur) => valeur.nom).join(", ") }),
      renommer: (nouveau) => (estFourni(cible, champ) ? renommerFourni(champ, nouveau) : modifierAutre(champ, { nom: nouveau })),
    };
  }

  // Conséquence propre à un champ que l'application emploie elle-même.
  const PERTES = {
    etat: { texte: [t("La commande «\u00a0"), fort(t("Archiver")), t`\u00a0» remplacera les états qui archivent ${SINGULIERS[cible]}.`] },
    echeance: { texte: [t("Aucun projet ne sera affiché «\u00a0"), fort(EN_RETARD), "\u00a0»."] },
    type: { texte: [t("Les champs des rencontres et des évènements seront disponibles dans toutes les notes.")] },
    origine: { texte: [t("La provenance et l'évaluation seront disponibles pour toutes les ressources.")] },
    courriel: { texte: [t("Le lien vers Teams ne sera plus affiché.")] },
    organisation: { texte: [t("Les personnes d'une organisation ne seront plus affichées dans sa fiche.")] },
  };
  async function ouvrirSuppression(ancre, champ) {
    const nombre = (await window.pont.demanderUsages())?.[cible]?.champs[champ.cle];
    const restants = placerChamps(presents.filter((autre) => autre !== champ));
    ouvrirFormulaire({
      ancre, titre: nommerFenetre(t("Supprimer le champ"), champ.nom), bouton: SUPPRIMER, danger: true, champs: [],
      effets: () => [
        ...(nombre ? [{ texte: [t("Ce champ est utilisé dans "), fort(`${nombre} ${nombre > 1 ? cible : cible.slice(0, -1)}`), "."] }] : []),
        ...(estFourni(cible, champ) && PERTES[champ.cle] ? [PERTES[champ.cle]] : []),
        { texte: [t("Les valeurs "), fort(t("demeureront")), t(" inscrites.")] },
      ],
      enregistrer: () => enregistrer({ [cible]: { ...(!estFourni(cible, champ) && ecrireChamps(autres.filter(({ cle }) => cle !== champ.cle))), ...restants } }),
    });
  }

  const ajouterChamp = (champ) => enregistrer({ [cible]: { ...(!estFourni(cible, champ) && ecrireChamps(insererChamp(autres, champ))), ...placerChamps(insererChamp(presents, champ)) } });
  // Un champ prédéfini est ajouté sans formulaire. Ses valeurs se modifient ensuite.
  function ouvrirAjout(ancre) {
    if (predefinis.length === 0) return ouvrirNouveau(ancre);
    return ouvrirChoix(ancre, AJOUTER, [
      { contenu: [t("Nouveau")], choisir: () => ouvrirNouveau(ancre) },
      ...predefinis.map((champ, rang) => ({ contenu: [champ.nom], groupe: rang === 0 ? t("Prédéfinis") : undefined, choisir: () => executer(ajouterChamp(champ)) })),
    ]);
  }

  // --- Tableau ---

  const champs = presents.map((champ) => ({ champ, ...champ, ...(estFourni(cible, champ) && FOURNIS[champ.cle] && { valeurs: FOURNIS[champ.cle].affichees, dessiner: FOURNIS[champ.cle].dessiner }) }));
  function creerLien({ cle, nom }) {
    const lien = creer("a", "", nom);
    lien.href = adresserEspaceRegle(cible, cle);
    suivreSurPlace(lien, () => ouvrir(cible, cle));
    return lien;
  }

  const section = creer("section", "liste-equipe");
  const entete = creer("header", "");
  const intitule = creer("h3", "", t("Métadonnées"));
  intitule.id = `titre-champs-${cible}`;
  entete.append(intitule);
  if (estModifiable) {
    const bouton = creerBoutonAction({ titre: AJOUTER, signe: "plus" });
    bouton.ariaLabel = t`Ajouter un champ : ${nomCible}`;
    bouton.addEventListener("click", () => ouvrirAjout(bouton));
    entete.append(bouton);
  }
  const tableau = creerTableauReglages({
    titre: intitule.id, colonnes: [t("Nom"), t("Type"), t("Valeurs")], classe: "trois-colonnes",
    vide: t("Aucun"),
    rangees: champs.map(({ champ, nom, type, estLibre, valeurs = [], dessiner = ({ nom: valeur }) => valeur }) => ({
      nom, contenu: [creerLien(champ)], cellules: [nommerTypeChamp(type), valeurs.length > 0 ? enumerer(valeurs.map(dessiner)) : estLibre ? t("Texte libre") : creerAbsence(t("Aucune"))],
      ...(estModifiable && { commandes: () => [] }), // remplacées ci-dessous, avec les déplacements
    })),
  });
  tableau.id = `champs-${cible}`;
  [...tableau.tBodies[0].rows].forEach((ligne, rang) => {
    if (!estModifiable || presents.length === 0) return;
    const { nom, champ } = champs[rang];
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
      const deplacements = [{ titre: t("Déplacer"), commandes: [placer(t("Monter"), rang - 1, rang === 0), placer(t("Descendre"), rang + 1, rang === presents.length - 1), placer(t("Déplacer en haut"), 0, rang === 0)] }];
      return { titre: nom, commandes: [{ titre: MODIFIER, executer: () => ouvrir(cible, champ.cle) }, ...(estDeplacable ? deplacements : []), ...(champ.estRequis ? [] : [null, creerCommande(SUPPRIMER, ouvrirSuppression)])] };
    });
  });
  section.append(entete, tableau);
  return { section, trouverChamp };
}
