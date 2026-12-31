// Propriétés des notes d'un coffre d'Obsidian, et métadonnée de Portulan qui reçoit chacune. Ce sont les champs du groupe. Dans Journal, Ressources, Idées et Contacts, Portulan reconnaît déjà les siens : seuls ceux que le groupe a créés sont à associer.
// Une correspondance est { propriété du coffre: clé du champ }. Une clé vide est le choix « Aucun » : la propriété demeure dans la note, sans être affichée.
import { lireLangue, t } from "./langue.js";
import { listerAssociations } from "./coffre.js";
import { CONTACTS, estAjoute, IDEES, JOURNAL, MANDATS, PROJETS, RESSOURCES } from "./espace.js";
import { completer, estFourni, estSelection, listerDisposition, LIVREES, nommerAncien, nommerAttribution, trouverAttribution, trouverNomme } from "./listes-equipe.js";
import { lireProprietes, modifierPropriete } from "./modification.js";
import { simplifier } from "./notes.js";
import { estDate, LIBELLES, LIBELLES_CONTACT, lireNom, RESERVEES } from "./suivi.js";
import { traduireNom } from "./valeurs.js";

// Propriétés d'Obsidian et de l'ancien tableau de suivi, sans valeur à afficher.
// L'état, l'échéance et la priorité ont une seule valeur, dont l'application dépend. Des noms courants en français et en anglais les proposent.
const SYNONYMES = { etat: ["statut", "status", "state"], echeance: ["date limite", "due", "due date", "deadline"], priorite: ["priority"] };
const IGNOREES = [...RESERVEES.filter((nom) => !SYNONYMES[nom]), "visibilite", "cssclasses", "publish", "metadonnees_partagees", "mois", "source", "dossier", "lien", "maj", "attentes_recues"];
const COCHE = "Case à cocher";
// Métadonnées que Portulan donne lui-même à chaque domaine, avec le même nom de propriété.
const LIENS = { projet: "Projet", mandat: "Mandat" };
const PROPRES = {
  [JOURNAL]: { date: "Date", participants: "Participants", categorie: "Catégorie", formateur: "Formateur", organisateur: "Organisateur", projet: LIENS.projet, commentaire: LIBELLES.commentaire },
  [RESSOURCES]: { creation: "Création", provenance: LIBELLES.provenance, consulte: LIBELLES.consulte, evaluation: LIBELLES.evaluation, commentaire: LIBELLES.commentaire },
  [IDEES]: { creation: "Création", etat: "État", categorie: "Type", ...LIENS, commentaire: LIBELLES.commentaire },
  [CONTACTS]: { creation: "Création", ...LIBELLES_CONTACT },
  [PROJETS]: { objectif: "Objectif" },
  [MANDATS]: { creation: "Création", projet: LIENS.projet },
};
const CIBLES = { [PROJETS]: "projets", [MANDATS]: "mandats", [JOURNAL]: "journal", [RESSOURCES]: "ressources", [IDEES]: "idees", [CONTACTS]: "contacts" };
const estReconnu = (cible, { cle }) => ["journal", "ressources", "idees", "contacts"].includes(cible) && (estFourni(cible, { cle }) || LIVREES[cible].champs.some((champ) => champ.cle === cle));
const PROPRES_AJOUTE = { creation: "Création" };
// La date et l'autre personne d'une rencontre en duo ont un autre nom dans Portulan pour Obsidian (voir convertirNote).
const nommerReconnue = ({ domaine, estDuo, suivi }, nom) => (nom === "tags" ? "Mots-clés" : domaine === JOURNAL && ((nom === "seance" && suivi.seance && !suivi.date) || (nom === "avec" && estDuo)) ? PROPRES[JOURNAL][{ seance: "date", avec: "participants" }[nom]] : (PROPRES[domaine] ?? PROPRES_AJOUTE)[nom]);
// Un champ de Portulan a le nom que le groupe lui a donné. S'il l'a supprimé, la propriété n'est pas reconnue. listes : celles du groupe.
function nommerPropre(note, nom, listes) {
  const reconnue = t(nommerReconnue(note, nom));
  const cible = CIBLES[note.domaine];
  const cle = { seance: "date" }[nom] ?? nom;
  if (!reconnue || !estReconnu(cible, { cle })) return reconnue;
  return listerDisposition(cible, listes).find((champ) => champ.cle === cle)?.nom;
}
const BOOLEENS = { true: true, oui: true, false: false, non: false };
const lireBooleen = (texte) => BOOLEENS[simplifier(texte)];
const lireCible = ({ domaine }) => (estAjoute(domaine) ? domaine : CIBLES[domaine]);

// Champs que le groupe affiche dans une note du coffre. reglages : ceux du groupe (voir listes-equipe.js).
// L'état et la priorité ont leurs propres listes de valeurs. Le rang d'une priorité est le numéro écrit dans la note.
function listerChamps(note, reglages) {
  const cible = lireCible(note);
  if (!cible) return [];
  const listes = completer(reglages);
  const valeurs = { etat: listes[cible].etats, priorite: listes[cible].priorites };
  return listerDisposition(cible, listes).filter((champ) => !estReconnu(cible, champ)).map((champ) => (champ.membres ? trouverAttribution(listes, cible) : { ...champ, ...(valeurs[champ.cle] && { valeurs: valeurs[champ.cle] }) })).filter(Boolean);
}
const estPriorite = ({ cle }) => cle === "priorite";
const lireRang = ({ valeurs }, texte) => (/^\d+$/.test(texte) ? Number(texte) : valeurs.indexOf(trouverNomme(valeurs, texte)) + 1);
const estRang = (champ, texte) => lireRang(champ, texte) >= 1 && lireRang(champ, texte) <= champ.valeurs.length;
// Champs qui peuvent recevoir une propriété, { valeurs, notes } : une case à cocher reçoit seulement un oui ou un non, une date, des dates, et la priorité, des priorités du groupe.
export const listerAcceptables = (champs, { valeurs, notes }) => champs.filter((champ) => (champ.type !== COCHE || valeurs.every((valeur) => lireBooleen(valeur) !== undefined))
  && (champ.type !== "Date" || valeurs.every(estDate)) && (!estPriorite(champ) || valeurs.every((valeur) => estRang(champ, valeur)))
  && (!SYNONYMES[champ.cle] || notes.every((note) => note.valeurs.length === 1)));
// Valeurs que la liste du champ ne contient pas. Elles sont importées et affichées telles quelles.
const listerHorsListe = (champ, valeurs) => (champ && estSelection(champ) ? valeurs.filter((valeur) => !(estPriorite(champ) ? estRang(champ, valeur) : trouverNomme(champ.valeurs, valeur))) : []);

// Vrai si aucune métadonnée du groupe n'est à associer à cette propriété.
const estIgnoree = (note, nom, listes) => IGNOREES.includes(nom) || nommerPropre(note, nom, listes) !== undefined;
const reunirValeurs = (notes) => [...new Set(notes.flatMap(({ valeurs }) => valeurs))];

// Champ proposé : même nom, puis début du nom, puis au moins la moitié des valeurs.
function proposer(lue, champs) {
  const { nom: propriete, valeurs } = lue;
  const acceptables = listerAcceptables(champs, lue);
  const noms = [propriete.replaceAll(/[_-]/g, " "), nommerAncien(propriete) ?? ""].map(simplifier);
  const offerts = acceptables.filter(({ cle }) => !SYNONYMES[cle]);
  return acceptables.find(({ nom }) => noms.includes(simplifier(nom))) ?? acceptables.find(({ cle }) => SYNONYMES[cle]?.includes(noms[0])) ?? offerts.find(({ cle }) => propriete.startsWith(`${cle}_`))
    ?? offerts.find((champ) => estSelection(champ) && listerHorsListe(champ, valeurs).length * 2 <= valeurs.length);
}

// Retourne { proprietes: [{ nom, notes, valeurs, choisi }], champs }, où notes : [{ chemin, titre, valeurs }] contient celles qui ont cette propriété, et choisi, la clé de son champ, ou une chaîne vide.
// Les propriétés que Portulan emploie et les propriétés vides n'y sont pas. choix : correspondances que la personne a choisies.
export function analyserMetadonnees(notes, reglages, choix = {}) {
  const champs = new Map();
  const proprietes = new Map();
  const listes = completer(reglages);
  for (const note of notes) {
    const offerts = note.raison ? [] : listerChamps(note, reglages);
    if (note.raison || !lireCible(note) || (offerts.length === 0 && PROPRES[note.domaine] && ![PROJETS, MANDATS].includes(note.domaine))) continue; // aucun champ à offrir dans cet espace
    for (const champ of offerts) champs.set(champ.cle, champ);
    for (const [nom, textes] of Object.entries(lireProprietes(note.texte))) {
      if (estIgnoree(note, nom, listes) || textes.length === 0) continue;
      proprietes.set(nom, [...proprietes.get(nom) ?? [], { chemin: note.chemin, titre: note.titre, valeurs: textes.map(lireNom) }]);
    }
  }
  const libres = new Map([...champs].filter(([cle]) => !proprietes.has(cle)));
  const lues = [...proprietes].map(([nom, avec]) => ({ nom, notes: avec, valeurs: reunirValeurs(avec) })).sort((a, b) => a.nom.localeCompare(b.nom, lireLangue()));
  for (const propriete of lues) {
    const choisie = choix[propriete.nom];
    if (champs.has(propriete.nom)) propriete.choisi = propriete.nom;
    else if (choisie === "" || champs.has(choisie)) propriete.choisi = choisie;
    if (propriete.choisi) libres.delete(propriete.choisi);
  }
  for (const propriete of lues) {
    if (propriete.choisi !== undefined) continue;
    propriete.choisi = proposer(propriete, [...libres.values()])?.cle ?? "";
    libres.delete(propriete.choisi);
  }
  return { proprietes: lues, champs: [...champs.values()] };
}
// Texte d'une valeur du coffre : un oui ou un non, comme dans une case à cocher.
const nommerValeurLue = (valeur) => ({ true: t("Oui"), false: t("Non") }[valeur] ?? valeur);

// Correspondance qui s'applique à une note : { champs, absentes }. champs : { propriété: clé }. absentes : propriétés qu'aucun champ de la note n'affiche.
export function choisirChamps(note, reglages, proprietes) {
  const offerts = listerChamps(note, reglages).map(({ cle }) => cle);
  const listes = completer(reglages);
  const [champs, absentes] = [{}, []];
  const presentes = Object.entries(lireProprietes(note.texte)).filter(([nom, textes]) => textes.length > 0 && !estIgnoree(note, nom, listes)).map(([nom]) => nom);
  for (const nom of presentes) {
    if (offerts.includes(nom)) continue;
    const choisi = proprietes.find((propriete) => propriete.nom === nom)?.choisi;
    if (choisi && offerts.includes(choisi) && !presentes.includes(choisi) && !Object.values(champs).includes(choisi)) champs[nom] = choisi;
    else absentes.push(nom);
  }
  return { champs, absentes };
}

// Le serveur exige une valeur de la liste pour le champ attribué aux membres : sinon, il écrit celle du responsable (voir completerAttribution, serveur.js).
// Retourne ce que la note aura, ou undefined si sa valeur convient : { nom, valeur, perdues }, où valeur est celle de la personne, absente si elle n'en a pas, et perdues les valeurs de la note qui sont remplacées. membre : la personne, avec son profil.
export function prevoirAttribution(note, reglages, champs, membre) {
  const listes = completer(reglages);
  const champ = lireCible(note) && trouverAttribution(listes, lireCible(note));
  if (!champ) return undefined;
  const source = Object.keys(champs).find((nom) => champs[nom] === champ.cle) ?? champ.cle;
  const ecrites = (lireProprietes(note.texte)[source] ?? []).map(lireNom);
  return trouverNomme(champ.valeurs, ecrites[0]) ? undefined : { nom: champ.nom, valeur: nommerAttribution(membre, listes), perdues: ecrites };
}

// Déplace des valeurs d'une propriété à une autre. avant et apres : correspondances de la note. liste : champs du groupe, qui donnent la forme de la valeur.
// Un champ que la personne a déjà rempli dans Portulan n'est pas remplacé.
export function deplacerValeurs(texte, avant, apres, liste) {
  return [...new Set([...Object.keys(avant), ...Object.keys(apres)])].reduce((actuel, nom) => {
    const [de, vers] = [avant, apres].map((champs) => champs[nom] ?? nom);
    const proprietes = lireProprietes(actuel);
    const textes = proprietes[de] ?? [];
    if (de === vers || textes.length === 0 || proprietes[vers]?.length > 0) return actuel;
    const champ = liste.find(({ cle }) => cle === vers) ?? {};
    const { type } = champ;
    const valeur = SYNONYMES[vers] ? (champ.valeurs && estPriorite(champ) ? lireRang(champ, textes[0]) : textes[0]) : type === COCHE ? lireBooleen(textes[0]) : textes.length > 1 || type === "Personne" ? textes : textes[0];
    return modifierPropriete(modifierPropriete(actuel, vers, valeur), de, null);
  }, texte);
}

// Lignes affichées sous une note : [{ propriete, valeurs, metadonnee, estReglable, avis }]. propriete : absente si la valeur vient de Portulan ou du dossier. metadonnee : absente si aucune ne reçoit la propriété. estReglable : la personne peut en choisir une autre. avis : ce qui arrive à une valeur, en phrases.
// proprietes : voir analyserMetadonnees. champs : voir choisirChamps. attribution : voir prevoirAttribution.
export function decrireMetadonnees(note, reglages, proprietes, { champs = {}, attribution } = {}) {
  const offerts = listerChamps(note, reglages);
  const listes = completer(reglages);
  const lignes = Object.entries(lireProprietes(note.texte)).filter(([, textes]) => textes.length > 0).flatMap(([propriete, textes]) => {
    const valeurs = textes.map(lireNom).map(nommerValeurLue);
    const propre = nommerPropre(note, propriete, listes);
    if (propre) return [{ propriete, valeurs, metadonnee: propre, avis: [] }];
    if (IGNOREES.includes(propriete)) return [];
    const choisi = proprietes.find(({ nom }) => nom === propriete)?.choisi;
    const champ = offerts.find(({ cle }) => cle === (offerts.some((offert) => offert.cle === propriete) ? propriete : champs[propriete]));
    const voulu = !champ && offerts.find(({ cle }) => cle === choisi);
    const estAttribuee = attribution && champ?.nom === attribution.nom && attribution.valeur;
    return [{
      propriete, valeurs, metadonnee: champ?.nom, estReglable: offerts.length > 0 && champ?.cle !== propriete,
      avis: voulu ? [t`«\u00a0${traduireNom("champs", voulu.nom)}\u00a0» a déjà une valeur.`] : listerHorsListe(champ, textes.map(lireNom)).map((valeur) => (estAttribuee ? t`«\u00a0${valeur}\u00a0» devient «\u00a0${attribution.valeur}\u00a0».` : t`«\u00a0${valeur}\u00a0» n'est pas dans la liste.`)),
    }];
  });
  return [
    ...lignes,
    ...(attribution?.valeur && attribution.perdues.length === 0 ? [{ valeurs: [attribution.valeur], metadonnee: attribution.nom, avis: [] }] : []),
    ...listerAssociations(note).slice(0, 1).map(({ titre }) => ({ valeurs: [titre], metadonnee: t("Association"), avis: [] })),
    ...(note.archive && !lireProprietes(note.texte).archive?.length ? [{ valeurs: [t("Oui")], metadonnee: t("Archive"), avis: [] }] : []),
  ];
}
