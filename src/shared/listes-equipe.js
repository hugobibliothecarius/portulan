// Champs, états et priorités des notes de chaque espace : ceux qui sont livrés avec Portulan, et ceux que le propriétaire et les administrateurs de l'équipe ont choisis.
// Le serveur conserve seulement les listes que l'équipe a modifiées, dans la clé « reglages » d'equipe.json : { projets: { champs, etats, priorites, disposition }, mandats: { champs, etats, disposition } }. Les idées ont la forme des mandats. Le journal, les ressources et les contacts ont { champs, disposition }.
// espaces : [{ cle, nom, retire, efface }], tous les espaces du groupe, dans l'ordre (voir composerEspaces, espace.js). Les champs d'un espace que le groupe a ajouté sont dans { « espace-3f9a21bc »: { champs, disposition } }.
// disposition : [{ cle, nom }], les champs présents, dans l'ordre. Absente, tous le sont. Un champ fourni qui n'y est pas est supprimé : il n'est ni affiché ni demandé, mais les notes et ses valeurs demeurent. nom : celui que l'équipe a donné à un champ fourni.
// champs : [{ cle, nom, type, valeurs, membres }], où cle est la propriété des notes, qui ne change jamais, et valeurs une liste de { nom, description, anciens, projetsSeulement }.
// membres : vrai pour le champ « Attribution », livré sans valeur, en tête des champs des projets. Chaque membre en reçoit une valeur, qui est celle de ses nouveaux projets et de ses nouveaux mandats. Les mandats ont donc aussi ce champ, qui n'est pas répété dans leur liste. projetsSeulement : la valeur n'est offerte ni aux membres ni aux mandats.
// etats : [{ nom, effet, anciens, retire }]. priorites : [{ nom, description }], où le rang est le numéro écrit dans les notes.
// anciens : noms précédents, que des notes contiennent encore. Un nom changé ne réécrit aucune note.
import { employerEspaces, estAjoute, estFourni as estEspaceFourni, IMPORTATION, listerReglables, NOM_EQUIPE } from "./espace.js";
import { LIBELLES_CONTACT, RESERVEES } from "./suivi.js";
import { dans, lireLangue, t } from "./langue.js";
import { ecrireDossier, listerClesAnglaises } from "./langue-groupe.js";
import { simplifier } from "./notes.js";
import { connaitreNoms, listerPendants, traduireListes, traduireNom } from "./valeurs.js";

export const TYPES_CHAMP = ["Texte", "Date", "Sélection unique", "Sélection multiple", "Personne", "Case à cocher", "Adresse URL"];
// Nom affiché d'un type de champ. Les réglages et les profils des groupes contiennent la valeur « Adresse URL ».
export const nommerTypeChamp = (type) => (type === "Adresse URL" ? "URL" : t(type));
export const estSelection = ({ type }) => type === "Sélection unique" || type === "Sélection multiple";

// Ce que l'application fait d'un état, selon son effet.
export const EFFETS = {
  projets: { nouveau: "Par défaut à la création", "en cours": "Devient « En retard » passé l'échéance", attente: "Ne devient jamais « En retard »", archive: "Archive le projet" },
  mandats: { nouveau: "Par défaut à la création", attente: "Aucun effet", archive: "Archive le mandat" },
  idees: { nouveau: "Par défaut à la création", attente: "Aucun effet", archive: "Archive l'idée" },
};
export const EN_RETARD = t("En retard"); // calculé : aucun état ne peut avoir ce nom

const COMMENTAIRE = { cle: "commentaire", nom: "Résumé", type: "Texte" };
// Ce champ avait le nom « Commentaire », que des réglages et des profils contiennent encore. Il le garde si le groupe a déjà un champ « Résumé ».
export const actualiserNoms = (champs) => champs.map((champ) => (champ.cle === COMMENTAIRE.cle && champ.nom === "Commentaire" && !champs.some(({ nom }) => simplifier(nom) === simplifier(COMMENTAIRE.nom)) ? { ...champ, nom: COMMENTAIRE.nom } : champ));
const creerValeurs = (noms) => noms.map((nom) => ({ nom }));
const creerEtats = (effets) => Object.entries(effets).map(([nom, effet]) => ({ nom, effet }));
export const LIVREES = {
  projets: {
    champs: [{ cle: "demandeur", nom: "Demandeur", type: "Personne" }, { cle: "client", nom: "Client", type: "Personne" }, COMMENTAIRE],
    etats: creerEtats({ "À commencer": "nouveau", "En cours": "en cours", "En attente": "attente", "Terminé": "archive", "Annulé": "archive" }),
    priorites: [
      { nom: "Client", description: "Engagement externe ferme (priorité absolue)" },
      { nom: "Interne", description: "Jalon ou objectif clé pour le groupe" },
      { nom: "Différé", description: "À traiter après les priorités 1 et 2" },
      { nom: "Ultérieur", description: "Planifié à plus long terme, sans urgence immédiate" },
      { nom: "Réserve", description: "Sans date définie, si le temps le permet" },
      { nom: "Exploratoire", description: "Idée, piste ou sujet à étudier" },
    ],
  },
  mandats: { champs: [COMMENTAIRE], etats: creerEtats({ "Actif": "nouveau", "En attente": "attente", "Inactif": "archive" }) },
  journal: { champs: [{ cle: "categorie", nom: "Catégorie", type: "Sélection unique", valeurs: creerValeurs(["Formation", "Atelier", "Conférence", "Journée d'études", "Présentation", "Autre"]) }, COMMENTAIRE] },
  ressources: {
    champs: [
      // Outils d'intelligence artificielle générative, comme dans Portulan pour Obsidian. Un autre texte peut être ajouté : un organisme, un site ou une publication.
      { cle: "provenance", nom: "Provenance", type: "Sélection multiple", valeurs: creerValeurs(["Claude (Anthropic)", "ChatGPT (OpenAI)", "Gemini (Google)", "Copilot (Microsoft)"]) },
      // Portulan pour Obsidian nomme autrement une ressource non retenue.
      { cle: "evaluation", nom: "Évaluation", type: "Sélection unique", valeurs: [...creerValeurs(["À évaluer", "Vérifié", "Retenu"]), { nom: "Non retenu", anciens: ["Écarté"] }] },
      COMMENTAIRE,
    ],
  },
  idees: { champs: [COMMENTAIRE], etats: creerEtats({ "À explorer": "nouveau", "En réflexion": "attente", "Retenue": "archive", "Abandonnée": "archive" }) },
  contacts: { champs: [] },
};
// Origine d'une ressource. Les notes contiennent encore les anciens noms, et ne sont réécrites que si l'origine change.
export const ORIGINE = { cle: "origine", nom: "Origine", type: "Sélection unique", valeurs: [{ nom: "Interne", anciens: ["Production personnelle"] }, { nom: "Externe", anciens: ["Autre source"] }] };
// Champs fournis que l'application emploie elle-même, en plus d'« Attribution » : leurs valeurs ont leur propre liste, ou aucune. valeurs : celles qui ne changent pas. estLibre : la personne écrit la valeur, et les précédentes lui sont proposées.
// estRequis : l'application en a besoin pour classer les notes. Ce champ se renomme et se déplace, mais ne se supprime pas.
const FOURNIS = {
  projets: [{ cle: "etat", nom: "État", type: "Sélection unique" }, { cle: "echeance", nom: "Échéance", type: "Date" }, { cle: "priorite", nom: "Priorité", type: "Sélection unique" }],
  mandats: [{ cle: "etat", nom: "État", type: "Sélection unique" }],
  journal: [
    { cle: "type", nom: "Type", type: "Sélection unique", valeurs: creerValeurs(["Note", "Rencontre", "Évènement"]) }, { cle: "date", nom: "Date", type: "Date", estRequis: true },
    { cle: "formateur", nom: "Formateur", type: "Personne" }, { cle: "organisateur", nom: "Organisateur", type: "Personne" },
  ],
  ressources: [ORIGINE],
  idees: [{ cle: "etat", nom: "État", type: "Sélection unique" }, { cle: "categorie", nom: "Type", type: "Sélection unique", estLibre: true }],
  contacts: Object.entries(LIBELLES_CONTACT).filter(([cle]) => !["prenom", "nom"].includes(cle)).map(([cle, nom]) => ({ cle, nom, ...(cle === "organisation" ? { type: "Sélection unique", estLibre: true } : { type: cle === "responsables" ? "Personne" : "Texte" }) })),
};
const ORDRE_JOURNAL = ["type", "date", "categorie"]; // au départ, avant les autres champs
// Propriétés d'un contact qui donnent son titre : un champ du groupe ne peut pas employer leur nom.
const listerReservees = (cible) => [...RESERVEES, ...(cible === "contacts" ? ["prenom", "nom"] : []), ...listerClesAnglaises()];
const listerFournis = (cible) => traduireListes({ [cible]: { champs: FOURNIS[cible] ?? [] } })[cible].champs; // un espace ajouté n'en a aucun
export const estFourni = (cible, { cle, membres }) => membres === true || listerFournis(cible).some((champ) => champ.cle === cle);
// Champs d'une version précédente, présents dans les projets d'un groupe qui n'a pas encore choisi les siens. Ils se modifient et se suppriment comme les autres.
// Un nouveau groupe ne les a pas, et ne se les voit pas offrir. Une fois supprimé, un tel champ demeure dans la liste avec « masque » : il est alors offert parmi les prédéfinis, et ses valeurs ne sont plus affichées.
const ANCIENS = [
  { cle: "role", nom: "Rôle", type: "Texte" }, { cle: "volet", nom: "Volet", type: "Texte" }, { cle: "secteur", nom: "Secteur", type: "Texte" }, { cle: "stats_rcs", nom: "Statistiques", type: "Case à cocher" },
];
// Nom d'un champ d'une version précédente, tel que les réglages du groupe le contiennent, ou undefined.
export const nommerAncien = (cle) => ANCIENS.find((ancien) => ancien.cle === cle)?.nom;
const estAncien = ({ cle }) => ANCIENS.some((ancien) => ancien.cle === cle);
// Vrai si l'équipe n'a pas changé ce champ : elle peut alors lui donner un autre type, par un profil.
export const estAncienIntact = ({ cle, nom, type }) => ANCIENS.some((ancien) => ancien.cle === cle && traduireNom("champs", ancien.nom) === nom && ancien.type === type);
// Réglages d'un nouveau groupe : aucun champ. Le propriétaire et les administrateurs ajoutent ceux dont ils ont besoin.
export const SANS_CHAMP = { projets: { champs: [], disposition: [] }, mandats: { champs: [], disposition: [] } };

// Champ « Attribution » d'une équipe, et ses autres champs. Une équipe a pu créer ce champ autrement : il conserve sa propriété et ses valeurs.
const ATTRIBUTION = { cle: "attribution", nom: "Attribution", type: "Sélection unique", membres: true, valeurs: [] };
function separerAttribution(champs) {
  const choisi = champs.find(({ membres }) => membres) ?? champs.find(({ cle, type }) => cle === ATTRIBUTION.cle && type === ATTRIBUTION.type);
  const autres = champs.filter((champ) => champ !== choisi);
  const cle = choisi?.cle ?? creerCle(ATTRIBUTION.nom, autres.map((champ) => champ.cle));
  return [{ ...ATTRIBUTION, cle, valeurs: choisi?.valeurs ?? [] }, ...autres];
}

// Toutes les listes : celles de l'équipe, et les listes livrées pour le reste.
export function completer(reglages) {
  const listes = Object.fromEntries(Object.entries(LIVREES).map(([cible, livrees]) => [cible, { ...livrees, ...reglages?.[cible] }]));
  for (const cle of Object.keys(reglages ?? {}).filter(estAjoute)) listes[cle] = { champs: [], disposition: [], ...reglages[cle] };
  if (!reglages?.projets?.champs) listes.projets.champs = ANCIENS.reduce(insererChamp, LIVREES.projets.champs);
  listes.projets.retires = listes.projets.champs.filter((champ) => champ.masque && estAncien(champ)).map(({ masque, ...champ }) => champ);
  for (const liste of Object.values(listes)) liste.champs = actualiserNoms(liste.champs.filter(({ masque }) => !masque)); // une version précédente masquait un champ au lieu de le supprimer
  const [attribution, ...autres] = separerAttribution(listes.projets.champs);
  const nom = Object.values(listes).flatMap(({ disposition = [] }) => disposition).find((place) => place.cle === attribution.cle && place.nom)?.nom; // le même dans les projets et les mandats
  listes.projets.champs = [{ ...attribution, ...(nom && { nom }) }, ...autres];
  return listes;
}

// Listes et espaces que la page emploie : ceux de la dernière équipe reçue du serveur. Un serveur plus ancien n'en envoie aucun : ce sont alors ceux que Portulan livre.
let actuelles = traduireListes(completer());
let modifiees = {};
export function employerListes(reglages) {
  modifiees = reglages ?? {};
  connaitreNoms(reglages);
  actuelles = traduireListes(completer(reglages));
  employerEspaces(reglages);
}
export const lireListes = () => actuelles;
const AUCUNE = { champs: [], disposition: [] }; // espace dont le groupe n'a choisi aucun champ
const trouverListes = (cible, listes) => listes[cible] ?? AUCUNE;
// Vrai si l'équipe a choisi elle-même cette liste.
export const estModifiee = (cible, liste) => modifiees[cible]?.[liste] !== undefined;

// --- Champs présents ---

// Champs d'une liste sans « Attribution ».
export const listerAutres = (champs) => champs.filter(({ membres }) => !membres);
const lireAttribution = (listes) => listes.projets.champs.find(({ membres }) => membres);
// Tous les champs que Portulan connaît pour cette sorte de note : les champs fournis, puis les autres.
const listerConnus = (cible, listes) => [...(["projets", "mandats"].includes(cible) ? [lireAttribution(listes)] : []), ...listerFournis(cible), ...listerAutres(trouverListes(cible, listes).champs)];
// Place un champ à la fin, avant le résumé.
export function insererChamp(champs, champ) {
  const rang = champs.at(-1)?.cle === COMMENTAIRE.cle ? champs.length - 1 : champs.length;
  return champs.toSpliced(rang, 0, champ);
}
// Liste à conserver quand l'équipe change les autres champs que « Attribution ». champs : ceux qui sont présents. Un champ d'une version précédente qui n'y est pas est conservé avec « masque ».
export function composerChamps(cible, champs, listes = actuelles) {
  if (cible !== "projets") return champs;
  const { champs: avant, retires } = listes.projets;
  const absents = [...avant, ...retires].filter((ancien) => estAncien(ancien) && !champs.some(({ cle }) => cle === ancien.cle));
  return [lireAttribution(listes), ...champs, ...listerAutres(absents).map((champ) => ({ ...champ, masque: true }))];
}
// Champs présents, dans l'ordre que l'équipe a choisi. Sans disposition : tous.
export function listerDisposition(cible, listes = actuelles) {
  const connus = listerConnus(cible, listes);
  const { disposition } = trouverListes(cible, listes);
  if (!disposition) return cible === "journal" ? [...ORDRE_JOURNAL.map((cle) => connus.find((champ) => champ.cle === cle)), ...connus.filter(({ cle }) => !ORDRE_JOURNAL.includes(cle))].filter(Boolean) : connus;
  const autres = listerAutres(trouverListes(cible, listes).champs);
  const places = disposition.map(({ cle, nom }) => {
    const champ = autres.find((autre) => autre.cle === cle);
    if (champ) return champ;
    const fourni = connus.find((autre) => autre.cle === cle);
    return fourni && { ...fourni, ...(nom && { nom }) };
  }).filter(Boolean);
  return autres.filter((champ) => !places.includes(champ)).reduce(insererChamp, places);
}
// Champs offerts par Portulan et absents, dans l'ordre alphabétique. Un espace ajouté n'en a aucun.
export function listerPredefinis(cible, listes = actuelles) {
  if (estAjoute(cible)) return [];
  const presents = listerDisposition(cible, listes).map(({ cle }) => cle);
  return [...listerConnus(cible, listes).filter((champ) => estFourni(cible, champ)), ...traduireListes(LIVREES)[cible].champs, ...listes[cible].retires ?? []].filter(({ cle }) => !presents.includes(cle)).sort((a, b) => a.nom.localeCompare(b.nom, lireLangue()));
}
// Nom livré d'un champ que l'application emploie elle-même.
export const nommerLivre = (cible, { cle, membres }) => traduireNom("champs", (membres ? ATTRIBUTION : FOURNIS[cible].find((champ) => champ.cle === cle)).nom);
// Forme conservée des champs présents : la clé, et le nom d'un champ fourni que l'équipe a renommé.
export const composerDisposition = (cible, champs) => champs.map((champ) => ({ cle: champ.cle, ...(estFourni(cible, champ) && champ.nom !== nommerLivre(cible, champ) && { nom: champ.nom }) }));
export const estPresent = (cible, cle, listes = actuelles) => listerDisposition(cible, listes).some((champ) => champ.cle === cle);
// Nom d'un champ que Portulan fournit : « État », ou celui que l'équipe lui a donné.
export const nommerChamp = (cible, cle) => traduireNom("champs", [...listerDisposition(cible), ...FOURNIS[cible], ...LIVREES[cible].champs].find((champ) => champ.cle === cle)?.nom);

// --- Recherche d'un nom ---

const estNomme = (nom) => (element) => simplifier(element.nom) === simplifier(nom);
const eutNom = (nom) => ({ anciens = [] }) => anciens.some((ancien) => simplifier(ancien) === simplifier(nom));
// Élément qui a ce nom, ou qui l'a déjà eu. undefined si la liste ne le connaît pas.
export const trouverNomme = (elements = [], nom = "") => elements.find(estNomme(nom)) ?? elements.find(eutNom(nom)) ?? elements.find((element) => listerPendants(nom).some((pendant) => estNomme(pendant)(element)));

// État que le nom écrit dans une note désigne. Un état livré que l'équipe n'a plus conserve son effet : un projet terminé reste archivé.
// listes : celles de la page, sauf dans le processus principal, qui en lit pour plusieurs groupes.
export const trouverEtat = (cible, ecrit, listes = actuelles) => (ecrit ? trouverNomme(listes[cible].etats, ecrit) ?? trouverNomme(traduireListes({ [cible]: { etats: LIVREES[cible].etats } })[cible].etats, ecrit) : undefined);
export const ANCIEN_INACTIF = "Terminé"; // ancien nom d'« Inactif », l'état d'un mandat, encore lu dans les notes. La note est réécrite seulement quand son état change.
const lireEffet = (cible, etat, listes) => trouverEtat(cible, etat, listes)?.effet ?? (cible === "mandats" && etat === ANCIEN_INACTIF ? "archive" : undefined);
// Vrai si un projet, un mandat ou une idée est archivé, par son état ou par la commande « Archiver », qui remplace le champ « État » d'un groupe qui l'a supprimé. suivi : { etat, archive }.
// Sans ce champ, un projet que son état archivait le demeure, sauf si la commande « Désarchiver » a écrit « archive: false » dans sa note.
export function estArchiveSuivi(cible, { etat, archive }, listes = actuelles) {
  const estFerme = lireEffet(cible, etat, listes) === "archive";
  return estPresent(cible, "etat", listes) ? archive === true || estFerme : archive ?? estFerme;
}
// Vrai si l'état écrit dans la note l'archive, sans la commande.
export const estFermeParEtat = (cible, { etat }) => lireEffet(cible, etat, actuelles) === "archive";
export const listerEtats = (cible, listes = actuelles) => listes[cible].etats.filter(({ retire }) => !retire);
// Noms des états d'un projet, dans l'ordre du filtre : « En retard » précède les états qui archivent.
export function ordonnerEtats() {
  const [archives, autres] = [true, false].map((voulu) => listerEtats("projets").filter(({ effet }) => (effet === "archive") === voulu).map(({ nom }) => nom));
  return [...autres, EN_RETARD, ...archives];
}
// État donné à un nouveau projet ou à un nouveau mandat, si le champ est présent.
export const trouverPremierEtat = (cible, listes = actuelles) => listerEtats(cible, listes).find(({ effet }) => effet === "nouveau").nom;
// Champs d'un type de note, avec « Attribution » si l'équipe lui a donné des valeurs. L'état, l'échéance et la priorité ont leur place sous le titre : ils n'en font pas partie. listes : toutes celles de l'équipe.
export const reunirChamps = (cible, listes = actuelles) => listerDisposition(cible, listes).filter((champ) => champ.membres || !estFourni(cible, champ))
  .map((champ) => (champ.membres ? trouverAttribution(listes, cible) : champ)).filter(Boolean);
// Champs à afficher dans une note de projet ou de mandat. remplis : { clé: textes }, ceux que la note contient. Un groupe d'une version précédente a pu perdre un ancien champ sans le supprimer : une valeur déjà écrite reste visible. Le résumé reste en dernier.
export function listerChampsNote(cible, remplis = {}) {
  const champs = reunirChamps(cible);
  const connues = trouverListes(cible, actuelles).champs.map(({ cle }) => cle);
  const attribution = lireAttribution(actuelles); // sans valeur offerte, une valeur déjà écrite reste visible
  if (remplis[attribution.cle] && estPresent(cible, attribution.cle) && !champs.some(({ cle }) => cle === attribution.cle)) champs.unshift(attribution);
  const autres = cible === "projets" ? ANCIENS.map((ancien) => ({ ...ancien, nom: traduireNom("champs", ancien.nom) })).filter(({ cle }) => remplis[cle] && !connues.includes(cle) && !actuelles.projets.retires.some((retire) => retire.cle === cle)) : [];
  const fin = champs.at(-1)?.cle === "commentaire" ? champs.length - 1 : champs.length;
  return champs.toSpliced(fin, 0, ...autres);
}
// Champs du formulaire « Ajouter un projet » : ceux que Portulan y demande, et ceux que l'équipe a créés. Les autres se remplissent dans la page du projet. Le champ attribué aux membres a déjà sa place (voir champs-creation.js).
const A_LA_CREATION = ["demandeur", "secteur", "stats_rcs"];
export const listerChampsCreation = () => listerChampsNote("projets").filter(({ cle, membres }) => !membres
  && (A_LA_CREATION.includes(cle) || ![...LIVREES.projets.champs, ...ANCIENS].some((champ) => champ.cle === cle)));
// Champs que le groupe a ajoutés à un espace, que Portulan demande à la création d'une note. Ceux que Portulan fournit ont leur propre place dans chaque formulaire.
export const listerCrees = (cible) => reunirChamps(cible).filter(({ cle }) => !LIVREES[cible].champs.some((champ) => champ.cle === cle));
// Champs dont les mots se cherchent comme ceux du texte. Un état, un type, une origine et une date se filtrent.
const FILTRES = { journal: ["type", "date"], ressources: ["origine"], idees: ["etat", "categorie"], contacts: [] };
export const listerChampsCherches = (cible, listes = actuelles) => (FILTRES[cible] ? listerDisposition(cible, listes).filter(({ cle }) => !FILTRES[cible].includes(cle)) : reunirChamps(cible, listes));
// Propriétés à lire dans une note pour connaître tous ses champs.
export const listerCles = () => [...new Set([...Object.values(actuelles).flatMap(({ champs }) => champs), ...ANCIENS].map(({ cle }) => cle))];
// Nom actuel d'une valeur écrite dans une note. Une valeur inconnue est affichée telle quelle.
export const nommerValeur = ({ valeurs }, ecrit) => trouverNomme(valeurs, ecrit)?.nom ?? ecrit;
// Textes affichés d'un champ, d'après ceux que la note contient.
export const nommerValeurs = (champ, textes) => (champ.type === "Case à cocher" ? textes.map((texte) => ({ true: t("Oui"), false: t("Non") })[texte] ?? texte) : estSelection(champ) ? textes.map((texte) => nommerValeur(champ, texte)) : textes);
// Description de cette valeur, affichée au survol, ou undefined.
export const decrireValeur = ({ valeurs }, ecrit) => trouverNomme(valeurs, ecrit)?.description;

// Champ « Attribution », ou undefined si l'équipe l'a supprimé ou ne lui a donné aucune valeur : rien n'est alors affiché ni exigé. listes : toutes celles de l'équipe.
// cible : « mandats » pour les seules valeurs qu'un mandat peut avoir. Sans cible : celui des membres, présent si les projets ou les mandats l'ont.
export function trouverAttribution(listes = actuelles, cible) {
  const champ = lireAttribution(listes);
  if (!(cible ? [cible] : ["projets", "mandats"]).some((sorte) => estPresent(sorte, champ.cle, listes))) return undefined;
  const valeurs = champ.valeurs.filter(({ projetsSeulement }) => cible !== "mandats" || !projetsSeulement);
  return valeurs.length > 0 ? { ...champ, valeurs } : undefined;
}
export const listerAttribuables = ({ valeurs }) => valeurs.filter(({ projetsSeulement }) => !projetsSeulement).map(({ nom }) => nom);
// Valeur attribuée à un membre, sous son nom actuel, ou undefined. Une valeur retirée de la liste, ou réservée depuis aux projets, n'est plus attribuée.
export function nommerAttribution(membre, listes = actuelles) {
  const champ = trouverAttribution(listes);
  if (!champ || !membre?.profil?.attribution) return undefined;
  const valeur = nommerValeur(champ, membre.profil.attribution);
  return listerAttribuables(champ).includes(valeur) ? valeur : undefined;
}

// --- Modification d'une liste ---

// Donne un nom à une valeur ou à un état. Les notes contiennent encore le nom précédent.
export const renommer = (element, nom) => (corrigerTexte(nom) === element.nom ? element : { ...element, nom, anciens: [...element.anciens ?? [], element.nom] });
const estRetireNomme = (etat, nom) => etat.retire === true && estNomme(corrigerTexte(nom))(etat);
// Place un état après les autres du même effet. Un état retiré qui avait ce nom revient dans la liste.
export function insererEtat(etats, etat) {
  const autres = etats.filter((autre) => !estRetireNomme(autre, etat.nom));
  const retrouve = etats.find((autre) => estRetireNomme(autre, etat.nom));
  const dernier = autres.findLastIndex(({ effet }) => effet === etat.effet);
  return autres.toSpliced(dernier === -1 ? autres.length : dernier + 1, 0, { ...etat, ...(retrouve?.anciens && { anciens: retrouve.anciens }) });
}
// Remplace les états affichés par ceux d'un formulaire. saisies : [{ nom, effet, etat }], où etat est celui d'avant, ou undefined pour un état ajouté.
// Un état absent des saisies est retiré : il conserve son effet dans les notes qui le contiennent encore. Un état retiré dont le nom est repris revient dans la liste.
export function composerEtats(etats, saisies) {
  const actifs = saisies.map(({ nom, effet, etat = etats.find((autre) => estRetireNomme(autre, nom)) }) => ({ ...(etat?.anciens && { anciens: etat.anciens }), nom, effet, ...(etat && etat.nom !== corrigerTexte(nom) && { anciens: renommer(etat, nom).anciens }) }));
  const retires = etats.filter((etat) => !saisies.some((saisie) => saisie.etat === etat)).map((etat) => ({ ...etat, retire: true }));
  return [...actifs, ...retires.filter((etat) => !saisies.some(({ nom }) => estRetireNomme(etat, nom)))];
}

// --- Vérification, par la page et par le serveur ---

const LONGUEUR = 100;
const NOMBRE = 200;
const estTexte = (valeur) => typeof valeur === "string";
const estObjet = (valeur) => typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
export const corrigerTexte = (texte) => (estTexte(texte) ? texte.trim().replace(/\s+/g, " ").normalize("NFC") : "");

// Un ancien nom donné à un autre élément désigne maintenant cet élément.
function corrigerAnciens(elements) {
  const vus = new Set(elements.map(({ nom }) => simplifier(nom)));
  return elements.map(({ anciens, ...element }) => {
    const retenus = (Array.isArray(anciens) ? anciens : []).map(corrigerTexte).filter((nom) => nom && !vus.has(simplifier(nom)) && vus.add(simplifier(nom)));
    return { ...element, ...(retenus.length > 0 && { anciens: retenus }) };
  });
}
const CORRECTIONS = {
  champs: (champs) => champs.map(({ cle, nom, type, valeurs, masque, membres }) => ({
    cle, nom: corrigerTexte(nom), type,
    ...(estSelection({ type }) && { valeurs: corrigerAnciens((Array.isArray(valeurs) ? valeurs : []).map((valeur) => ({ nom: corrigerTexte(valeur?.nom), ...(corrigerTexte(valeur?.description) && { description: corrigerTexte(valeur.description) }), anciens: valeur?.anciens, ...(membres === true && valeur?.projetsSeulement === true && { projetsSeulement: true }) }))) }),
    ...(masque === true && { masque }),
    ...(membres === true && { membres }),
  })),
  etats: (etats) => corrigerAnciens(etats.map(({ nom, effet, anciens, retire }) => ({ nom: corrigerTexte(nom), effet, anciens, ...(retire === true && { retire }) }))),
  espaces: (espaces) => espaces.map(({ cle, nom, retire, efface }) => ({ cle, ...(corrigerTexte(nom) && { nom: corrigerTexte(nom) }), ...(retire === true && { retire }), ...(retire === true && efface === true && estAjoute(cle) && { efface }) })),
  priorites: (priorites) => priorites.map(({ nom, description }) => ({ nom: corrigerTexte(nom), description: corrigerTexte(description) })),
  disposition: (places) => places.map(({ cle, nom }) => ({ cle, ...(corrigerTexte(nom) && { nom: corrigerTexte(nom) }) })),
};
// Forme conservée par le serveur, sans clé inconnue. null si la demande n'a pas la forme attendue.
export function corrigerReglages(reglages) {
  if (!estObjet(reglages)) return null;
  const resultat = {};
  if (reglages.espaces !== undefined) {
    if (!Array.isArray(reglages.espaces) || !reglages.espaces.every(estObjet)) return null;
    resultat.espaces = CORRECTIONS.espaces(reglages.espaces);
  }
  const cibles = { ...LIVREES, ...Object.fromEntries(Object.keys(reglages).filter(estAjoute).map((cle) => [cle, AUCUNE])) };
  for (const [cible, listes] of Object.entries(cibles)) {
    for (const liste of new Set([...Object.keys(listes), "disposition"])) {
      const elements = reglages[cible]?.[liste];
      if (elements === undefined) continue;
      if (!Array.isArray(elements) || !elements.every(estObjet)) return null;
      (resultat[cible] ??= {})[liste] = CORRECTIONS[liste](elements);
    }
  }
  return resultat;
}

const trouverDouble = (noms) => noms.find((nom, rang) => noms.findIndex((autre) => simplifier(autre) === simplifier(nom)) !== rang);
function verifierNoms(elements, quoi) {
  if (elements.length > NOMBRE) return t`Une liste contient ${NOMBRE} éléments au plus.`;
  if (elements.some(({ nom }) => nom === "")) return t`Le nom ${dans("nom", quoi)} est vide.`;
  const long = elements.find(({ nom }) => nom.length > LONGUEUR);
  if (long) return t`« ${long.nom.slice(0, 30)}… » dépasse ${LONGUEUR} caractères.`;
  const double = trouverDouble(elements.map(({ nom }) => nom));
  return double ? t`« ${double} » est déjà dans la liste.` : "";
}
// Noms qui désignent déjà autre chose dans l'application, ou parmi les dossiers de l'ordinateur.
const listerReserves = () => [NOM_EQUIPE, IMPORTATION, "Archives", "Sans accès"].flatMap((nom) => [nom, ecrireDossier(nom)]);
// Espaces fournis dont les champs ne se choisissaient pas dans les versions précédentes.
const RECENTS = ["journal", "ressources", "idees", "contacts"];
// Conserve ce qu'une version précédente de Portulan n'envoie pas : les espaces du groupe et leurs champs. Un espace ajouté ne disparaît jamais de la liste : ses notes demeurent. Seul le serveur efface un espace (voir effacerEspaces) : la marque de la demande n'est pas retenue.
export function conserverEspaces(recus, precedents) {
  const { espaces: avant = [] } = precedents;
  const reglages = { ...Object.fromEntries(RECENTS.filter((cible) => precedents[cible]).map((cible) => [cible, precedents[cible]])), ...recus };
  if (!reglages.espaces) return { ...Object.fromEntries(Object.entries(precedents).filter(([cle]) => cle === "espaces" || estAjoute(cle))), ...reglages };
  const absents = avant.filter(({ cle }) => estAjoute(cle) && !reglages.espaces.some((espace) => espace.cle === cle));
  const estEfface = (cle) => avant.some((espace) => espace.cle === cle && espace.efface);
  const suivants = [...reglages.espaces, ...absents.map((espace) => ({ ...espace, retire: true }))];
  return { ...reglages, espaces: suivants.map(({ efface: _, ...espace }) => ({ ...espace, ...(espace.retire && estEfface(espace.cle) && { efface: true }) })) };
}
// Efface les espaces ajoutés que le groupe a supprimés et qui n'ont aucune note, avec leurs champs. estVide(cle) : le serveur, et l'appareil qui fait la demande, n'en connaissent aucune.
export function effacerEspaces(reglages, estVide) {
  if (!reglages.espaces) return reglages;
  const espaces = reglages.espaces.map((espace) => (estAjoute(espace.cle) && espace.retire && (espace.efface || estVide(espace.cle)) ? { ...espace, efface: true } : espace));
  const effaces = espaces.filter(({ efface }) => efface).map(({ cle }) => cle);
  return { ...Object.fromEntries(Object.entries(reglages).filter(([cle]) => !effaces.includes(cle))), espaces };
}
// Un serveur plus ancien accepte la demande, mais ne conserve aucun espace, ou seulement les champs des projets et des mandats. envoyes : les réglages de la demande. liste : celle que la page a demandée ensuite, sans « erreur » si le serveur a répondu. Retourne un message, ou une chaîne vide.
export function verifierConservation(envoyes, liste) {
  if (!liste?.equipe || liste.erreur) return "";
  const estPerdu = (cle) => envoyes[cle] && !liste.equipe.reglages?.[cle];
  if (estPerdu("espaces")) return t("Les espaces ne sont pas modifiés : le serveur doit être mis à jour.");
  return RECENTS.some(estPerdu) ? t("Les métadonnées ne sont pas modifiées : le serveur doit être mis à jour.") : "";
}
function verifierEspaces(reglages) {
  const { espaces } = reglages;
  if (!espaces) return Object.keys(reglages).some(estAjoute) ? t("Un champ désigne un espace inconnu.") : "";
  if (espaces.some(({ cle }) => !estEspaceFourni(cle) && !estAjoute(cle)) || trouverDouble(espaces.map(({ cle }) => cle))) return t("Un espace n'a pas de clé valide.");
  if (espaces.some(({ cle, retire }) => cle === "journal" && retire)) return t("L'espace « Journal » ne peut pas être supprimé.");
  if (Object.keys(reglages).some((cle) => estAjoute(cle) && !espaces.some((espace) => espace.cle === cle))) return t("Un champ désigne un espace inconnu.");
  if (espaces.some(({ cle, nom }) => estAjoute(cle) && !nom)) return t("Le nom de l'espace est vide.");
  const complets = listerReglables(reglages);
  const reserve = complets.find(({ nom }) => listerReserves().some((autre) => simplifier(autre) === simplifier(nom)));
  if (reserve) return t`Le nom « ${reserve.nom} » est réservé.`;
  const retire = complets.find((espace) => espace.retire && complets.some((autre) => autre !== espace && simplifier(autre.nom) === simplifier(espace.nom)));
  if (retire) return t`« ${retire.nom} » est le nom d'un espace supprimé. Ajoutez cet espace de nouveau, ou choisissez un autre nom.`;
  return verifierNoms(complets, "de l'espace");
}
const estReservee = (cible, cle) => (listerReservees(cible).includes(cle) || listerFournis(cible).some((champ) => champ.cle === cle)) && !LIVREES[cible]?.champs.some((champ) => champ.cle === cle);
const VERIFICATIONS = {
  champs(champs, cible, avant) {
    const erreur = verifierNoms(listerAutres(champs).filter(({ masque }) => !masque), "du champ");
    if (erreur) return erreur;
    if (champs.some(({ cle }) => !estTexte(cle) || !/^[a-z0-9_]{1,60}$/.test(cle) || estReservee(cible, cle)) || trouverDouble(champs.map(({ cle }) => cle))) return t("Un champ n'a pas de métadonnée valide.");
    for (const { cle, nom, type, valeurs, membres } of champs) {
      if (!TYPES_CHAMP.includes(type)) return t`Le type du champ « ${nom} » est inconnu.`;
      const precedent = avant.find((champ) => champ.cle === cle) ?? LIVREES[cible]?.champs.find((champ) => champ.cle === cle);
      if (precedent && precedent.type !== type && !estAncienIntact(precedent)) return t`Le type du champ « ${nom} » ne peut pas changer.`;
      const refus = valeurs && verifierNoms(valeurs, "d'une valeur");
      if (refus) return refus;
      if (valeurs?.length === 0 && !membres) return t`Le champ « ${nom} » n'a aucune valeur.`;
    }
    const [attribue, second] = champs.filter(({ membres }) => membres);
    if (attribue && (cible !== "projets" || attribue.type !== "Sélection unique")) return t`Le champ « ${attribue.nom} » ne peut pas être attribué aux membres.`;
    if (second) return t`Un seul champ est attribué aux membres : « ${attribue.nom} » ou « ${second.nom} ».`;
    if (attribue?.valeurs.length > 0 && listerAttribuables(attribue).length === 0) return t("Au moins une attribution doit être disponible pour les membres, les projets et les mandats.");
    return "";
  },
  etats(etats, cible) {
    const erreur = verifierNoms(etats, "de l'état");
    if (erreur) return erreur;
    if (etats.some(({ nom }) => simplifier(nom) === simplifier(EN_RETARD))) return t("« En retard » est calculé d'après l'échéance. Choisissez un autre nom.");
    if (etats.some(({ effet }) => !estTexte(effet) || !Object.hasOwn(EFFETS[cible], effet))) return t("L'effet d'un état est inconnu.");
    const absent = ["nouveau", "archive"].find((effet) => !etats.some((etat) => etat.effet === effet && !etat.retire));
    return absent ? t`Au moins un état doit avoir l'effet « ${t(EFFETS[cible][absent])} ».` : "";
  },
  // Les notes contiennent le numéro d'une priorité : en retirer une au milieu changerait la priorité de projets existants.
  priorites: (priorites) => (priorites.length === 0 ? t("La liste des priorités est vide.") : verifierNoms(priorites, "de la priorité")),
  disposition(places, cible) {
    if (places.length > NOMBRE || places.some(({ cle }) => !estTexte(cle)) || trouverDouble(places.map(({ cle }) => cle))) return t("L'ordre des champs est invalide.");
    const requis = listerFournis(cible).find(({ cle, estRequis }) => estRequis && !places.some((place) => place.cle === cle));
    if (requis) return t`Le champ « ${requis.nom} » ne peut pas être supprimé.`;
    return places.some(({ nom = "" }) => nom.length > LONGUEUR) ? t`Le nom d'un champ dépasse ${LONGUEUR} caractères.` : "";
  },
};
// Nom que deux champs présents ont tous les deux, ou undefined.
const trouverNomDouble = (cible, listes) => trouverDouble(listerDisposition(cible, listes).map(({ nom }) => nom));
// Retourne un message si les listes ne peuvent pas être conservées, ou un texte vide. reglages : déjà corrigés. precedents : ceux que le serveur a.
export function verifierReglages(reglages, precedents) {
  const avant = completer(precedents);
  const { espaces, ...champs } = reglages;
  const refus = verifierEspaces(reglages);
  if (refus) return refus;
  for (const [cible, listes] of Object.entries(champs)) {
    for (const [liste, elements] of Object.entries(listes)) {
      const erreur = VERIFICATIONS[liste](elements, cible, trouverListes(cible, avant)[liste]);
      if (erreur) return erreur;
    }
  }
  // Les mandats ont déjà le champ attribué aux membres.
  const listes = completer(reglages);
  const attribue = trouverAttribution(listes, "mandats") && trouverAttribution(listes);
  const double = attribue && listes.mandats.champs.find(({ cle, nom }) => cle === attribue.cle || simplifier(nom) === simplifier(attribue.nom));
  if (!double) {
    const nom = Object.keys(listes).filter((cible) => !trouverNomDouble(cible, avant)).map((cible) => trouverNomDouble(cible, listes)).find(Boolean);
    return nom ? t`« ${nom} » est déjà dans la liste.` : "";
  }
  return t`Les mandats ont déjà le champ « ${attribue.nom} », attribué aux membres. Supprimez leur champ « ${double.nom} ».`;
}

// Propriété d'un nouveau champ, tirée de son nom : « Personne-ressource » donne « personne_ressource ». prises : celles des autres champs. cible : espace de ses notes.
export function creerCle(nom, prises, cible) {
  const base = nom.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("œ", "oe").replaceAll("æ", "ae").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 50) || "champ";
  const libre = (cle) => !prises.includes(cle) && !listerReservees(cible).includes(cle);
  if (libre(base)) return base;
  let numero = 2;
  while (!libre(`${base}_${numero}`)) numero += 1;
  return `${base}_${numero}`;
}
