// Page « Réglages » d'une note : ses participants, leur rôle et le choix d'un autre responsable. Elle remplace le texte de la note.
// Toute personne qui a accès à la note l'ouvre. Le responsable et le propriétaire de l'équipe la modifient, avec le serveur, qui vérifie chaque changement.
// Les accès sont ceux du projet : dans une autre note du projet, la page les montre sans les modifier.
import { lireLangue, t } from "../shared/langue.js";
import { ECRITURE, estLisible, NOTE, TITRE } from "../shared/visibilite.js";
import { adresserProjet, adresserReglages, REGLAGES_EQUIPE } from "../shared/adresses.js";
import { estHorsLigne, signalerCommande } from "./banniere.js";
import { creer, creerPastilleMuette, marquerAjout } from "./commun.js";
import { estEspaceEquipe, estLocale, estMandatEquipe, estNotePartagee } from "../shared/espace.js";
import { fort } from "./effets.js";
import { creerListeDeroulante, ouvrirFormulaire } from "./formulaire.js";
import { informer } from "./information.js";
import { DROITS_NOTES, ROLES_NOTES } from "../shared/libelles.js";
import { nommerNiveau } from "../shared/niveaux.js";
import { creerTableauPersonnes } from "./personnes.js";
import { creerSigne } from "./pictogrammes.js";
import { nommerAttribution, trouverAttribution } from "../shared/listes-equipe.js";
import { listerResponsables, nommerRole, trierPersonnes } from "../shared/tableau.js";
import { AJOUTER, nommerFenetre, PARTAGER } from "../shared/verbes.js";

const ACCES = t("Accès");
const PROPRIETAIRE = t("Propriétaire du groupe");
const ROLES = Object.entries(ROLES_NOTES).map(([valeur, titre]) => ({ valeur, titre }));

// Pourquoi un rôle ne se change pas : texte affiché au survol.
const MOTIF_RESPONSABLE = t("Pour changer le responsable, choisissez ce rôle pour un autre participant.");
const MOTIF_PROPRIETAIRE = t("Accès à tous les projets et mandats du groupe");
const MOTIF_EQUIPE = t("Accès contrôlés par le propriétaire");
const MOTIF_REGLAGES = t("Accès contrôlés dans les réglages du groupe"); // le même motif, pour le propriétaire

// Ce qu'un ancien participant voit encore, comme les autres membres de l'équipe.
const ACCES_RETIRE = {
  [TITRE]: (nom) => [fort(nom), t(" verra seulement les "), fort(t("métadonnées")), t(" de la note.")],
  [NOTE]: (nom) => [fort(nom), t(" pourra encore "), fort(t("consulter")), t(" la note.")],
  [ECRITURE]: (nom) => [fort(nom), t(" pourra encore "), fort(t("modifier")), t(" le contenu de la note.")],
};

// Chaque participant ajouté a son rôle, dans un champ à son nom.
const nommerChampRole = (id) => `role-${id}`;
function creerChoixRole(id, nom) {
  const liste = creerListeDeroulante(ROLES.map((role) => ({ ...role, precision: DROITS_NOTES[role.valeur] })));
  liste.name = nommerChampRole(id);
  liste.ariaLabel = t`Rôle de ${nom}`;
  return liste;
}

// projet : { id, membres, estResponsable, … }, comme dans la liste, où membres contient aussi les noms écrits dans la propriété « participants » de la note, sans droit.
// equipe : { role, membres }, où role est celui de la personne. estNote : la page est celle d'une autre note que la note de projet.
// estPartageable : faux pour une note de l'ordinateur qui n'a jamais de participants, comme un contact. La page montre alors ses accès sans les modifier.
// partager(participants) : seulement pour une note de l'ordinateur, que son premier participant fait passer sur le serveur. participants : { identifiant d'un membre: droit }. Retourne la promesse d'un message, ou undefined.
// retirerNom(nom) : retire un nom de la propriété, et retourne un message si c'est impossible. surChangement() : promesse, la page demande la liste.
export function creerReglages({ projet, equipe, estNote, estPartageable, partager, retirerNom, surChangement }) {
  const responsables = listerResponsables(projet);
  const pourEquipe = estEspaceEquipe(projet); // tous les membres ont accès à ses notes, selon le niveau que le propriétaire a choisi
  const niveauGroupe = pourEquipe ? equipe.visibilite?.groupe ?? ECRITURE : undefined;
  const estLimite = pourEquipe && niveauGroupe !== ECRITURE;
  // Sous « Écriture », la personne qui a créé la note et le propriétaire du groupe sont seuls à la modifier. Les autres membres sont réunis dans une seule ligne.
  const estAuteur = ({ id, nom }) => nom === projet.createur || equipe.membres.some((membre) => membre.id === id && membre.role === "proprietaire");
  const membres = estLimite ? projet.membres.filter((membre) => !membre.droit || estAuteur(membre)) : projet.membres;
  const estPersonnelle = estLocale(projet.id) || estNotePartagee(projet);
  const nommerObjet = (article) => (estPersonnelle ? { au: t("à la note"), du: t("de la note") } : estMandatEquipe(projet) ? { au: t("au mandat"), du: t("du mandat") } : { au: t("au projet"), du: t("du projet") })[article];

  // Le propriétaire de l'équipe a les droits du responsable dans ses projets et ses mandats, même s'il n'y participe pas. La page le montre. Un serveur plus ancien ne donne pas les rôles.
  const proprietaire = estPersonnelle || pourEquipe ? undefined : equipe.membres.find(({ role }) => role === "proprietaire");
  const estProprietaire = ({ id, nom, droit }) => proprietaire !== undefined && (droit ? id === proprietaire.id : nom === proprietaire.nom);

  async function terminer(refus) {
    if (!refus) await surChangement();
    return refus;
  }
  const changer = async (personnes, droit) => terminer(await window.pont.modifierAcces({ projet: projet.id, personnes, droit }));

  // Le serveur donne un seul rôle par demande. Après un refus, la fenêtre reste ouverte et la demande peut être refaite telle quelle.
  async function ajouter(personnes, saisie) {
    if (partager) return partager(Object.fromEntries(personnes.map((id) => [id, saisie[nommerChampRole(id)]])));
    for (const { valeur: droit } of ROLES) {
      const concernees = personnes.filter((id) => saisie[nommerChampRole(id)] === droit);
      const refus = concernees.length > 0 && await window.pont.modifierAcces({ projet: projet.id, personnes: concernees, droit });
      if (refus) return refus;
    }
    return terminer();
  }

  // Les membres de l'équipe qui n'ont pas encore accès au projet. Ceux que la note nomme déjà sont proposés en premier.
  function ouvrirAjout(ancre) {
    const absents = equipe.membres.filter(({ id }) => !membres.some((membre) => membre.id === id));
    const estNomme = ({ nom }) => membres.some((membre) => membre.nom === nom);
    ouvrirFormulaire({
      ancre,
      titre: nommerFenetre(t`${PARTAGER} la note`, projet.nom),
      bouton: PARTAGER,
      champs: [
        { nom: "personnes", libelle: t("Participants"), type: "liens", requis: true, valeur: [], autre: t("Partager avec un autre membre"), image: (_, nom) => creerPastilleMuette(nom), reglage: creerChoixRole,
          vide: absents.length > 0 ? t("Aucun membre trouvé dans le groupe") : t`Tous les membres du groupe participent déjà ${nommerObjet("au")}.`,
          options: absents.toSorted((a, b) => estNomme(b) - estNomme(a) || a.nom.localeCompare(b.nom, lireLangue())).map(({ id, nom }) => ({ valeur: id, titre: nom })) },
      ],
      enregistrer: ({ personnes, ...saisie }) => ajouter(personnes.split("\n"), saisie),
    });
  }

  const ouvrirRetrait = ({ id, nom, droit }, ancre) => ouvrirFormulaire({
    ancre,
    titre: t("Retirer le participant"),
    bouton: t("Retirer"),
    danger: true,
    champs: [],
    effets: () => [{ texte: !droit ? [t("Le nom "), fort(nom), t(" sera retiré de la note.")]
      : (estPersonnelle && ACCES_RETIRE[projet.visibilite]?.(nom)) || [fort(nom), t(" n'aura "), fort(t("plus accès")), estPersonnelle ? t(" à la note.") : t` aux notes ${nommerObjet("du")}.`] },
    ...(droit && !estPersonnelle && estLisible(projet.visibilite) ? [{ texte: ACCES_RETIRE[projet.visibilite](nom) }] : [])],
    enregistrer: () => (droit ? changer([id], null) : retirerNom(nom)),
  });

  // Un clic ne suffit pas : l'ancien responsable ne peut pas reprendre ce rôle de sa propre initiative.
  const ouvrirResponsable = ({ id, nom }, ancre) => ouvrirFormulaire({
    ancre,
    titre: t("Changer le responsable"),
    bouton: t("Changer"),
    champs: [],
    effets: () => [{ texte: projet.responsable ? [fort(nom), t(" remplacera "), fort(projet.responsable), t`, qui aura le rôle «\u00a0${ROLES_NOTES.modification}\u00a0».`]
      : [fort(nom), t` sera responsable ${nommerObjet("du")}.`] }],
    enregistrer: async () => terminer(await window.pont.nommerResponsable({ projet: projet.id, responsable: id })),
  });

  const listerRoles = (membre) => (ancre) => [
    { contenu: [t("Responsable")], precision: DROITS_NOTES.responsable, actif: false, choisir: () => ouvrirResponsable(membre, ancre) },
    ...ROLES.map(({ valeur, titre }) => ({
      contenu: [titre],
      precision: DROITS_NOTES[valeur],
      actif: valeur === membre.droit,
      choisir: async () => { if (valeur !== membre.droit) signalerCommande(await changer([membre.id], valeur)); },
    })),
  ];
  const creerRetrait = (membre) => (ancre) => ({ titre: t`Retirer ${nommerObjet("du")}`, inactif: estHorsLigne(), executer: () => ouvrirRetrait(membre, ancre) });

  const lireAttribution = (id) => nommerAttribution(equipe.membres.find((membre) => membre.id === id)) ?? "";
  const section = creer("section", "");
  section.dataset.section = "acces";
  const entete = creer("header", "");
  const titre = creer("h2", "", ACCES);
  titre.id = "titre-acces";
  entete.append(informer(titre, estNote && !pourEquipe ? t`Personnes autorisées sur la note et leur rôle, comme dans les réglages ${nommerObjet("du")}.` : t("Personnes autorisées sur la note et leur rôle.")));
  if (estNote) {
    const lien = creer("a", "reglage");
    lien.ariaLabel = lien.dataset.infobulle = pourEquipe ? t("Réglages du groupe") : t`Réglages ${nommerObjet("du")}`;
    lien.append(creerSigne("engrenage"));
    lien.href = pourEquipe ? REGLAGES_EQUIPE : adresserReglages(adresserProjet(projet.id));
    entete.append(lien);
  } else if (projet.estResponsable && estPartageable) {
    const bouton = creer("button", "bouton", AJOUTER);
    bouton.type = "button";
    bouton.ariaLabel = t("Ajouter un participant");
    marquerAjout(bouton);
    bouton.addEventListener("click", () => ouvrirAjout(bouton));
    entete.append(bouton);
  }
  const estReglable = ({ nom, droit }) => projet.estResponsable && !responsables.includes(nom) && (!droit || !estNote);
  const regleAcces = projet.estResponsable && estPartageable && !estNote; // sinon, la page montre les accès sans les modifier : aucun bouton
  // Les autres membres ont l'accès choisi pour ce domaine dans les réglages de l'équipe, une fois confirmé : il ne se règle pas ici.
  const aAutresMembres = estLimite ? equipe.membres.some(({ id }) => !membres.some((membre) => membre.id === id)) : !estNote && projet.visibilite !== undefined && equipe.membres.some(({ id }) => id !== proprietaire?.id && !membres.some((membre) => membre.id === id && membre.droit));
  section.append(entete, creerTableauPersonnes(titre.id, [
    ...trierPersonnes(membres, responsables).map((membre) => ({
      id: membre.id,
      nom: membre.nom,
      attribution: lireAttribution(membre.id),
      ...(estProprietaire(membre) && { titre: PROPRIETAIRE }),
      role: estProprietaire(membre) && !membre.droit ? PROPRIETAIRE : nommerRole(membre, responsables),
      ...(estReglable(membre) ? { ...(membre.droit && { listerRoles: listerRoles(membre) }), retrait: creerRetrait(membre) } : // une personne sans droit est seulement nommée dans la note : elle ne peut qu'être retirée
        regleAcces && { motif: MOTIF_RESPONSABLE }),
    })),
    ...(proprietaire && !membres.some(estProprietaire) ? [{ id: proprietaire.id, nom: proprietaire.nom, titre: PROPRIETAIRE, attribution: lireAttribution(proprietaire.id), role: PROPRIETAIRE, ...(regleAcces && { motif: MOTIF_PROPRIETAIRE }) }] : []),
    ...(aAutresMembres ? [{ signe: "equipe", nom: t("Autres membres du groupe"), role: nommerNiveau(niveauGroupe ?? projet.visibilite), ...(regleAcces && { motif: equipe.role === "proprietaire" ? MOTIF_REGLAGES : MOTIF_EQUIPE }) }] : []),
  ], trouverAttribution() && { attribution: trouverAttribution().nom }));
  return [section];
}
