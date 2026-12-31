// Profil d'une équipe : fichier YAML qui contient ses espaces, ses champs, ses états, ses priorités et la politique de partage. Il ne contient aucun membre et aucune note.
// L'importation ajoute et modifie : ce qui est absent du fichier est conservé. Un espace que le fichier dit supprimé l'est aussi dans le groupe, après confirmation, et ses notes demeurent. Ce module est sans interface : les tests le lisent.
import { traduireEspaces, traduireListes, traduireProfil } from "../shared/valeurs.js";
import { parler, t } from "../shared/langue.js";
import { parseDocument, stringify } from "yaml";
import { abregerEspaces, composerEspaces, estAjoute, listerReglables, estFourni as estEspaceFourni } from "../shared/espace.js";
import { estNiveau } from "../shared/visibilite.js";
import { actualiserNoms, completer, composerChamps, composerDisposition, corrigerReglages, corrigerTexte, creerCle, EFFETS, estAncienIntact, estFourni, estPresent, estSelection, insererChamp, insererEtat, listerAutres, listerDisposition, listerPredefinis, nommerLivre, nommerTypeChamp, renommer, trouverNomme, verifierReglages } from "../shared/listes-equipe.js";
import { lireEtat } from "../shared/mandats-liste.js";
import { listerTypes, nommerNiveau } from "../shared/niveaux.js";
import { simplifier } from "../shared/notes.js";
import { composerPriorite } from "./priorites.js";

const VERSION = 1; // forme du fichier
const PRECISIONS = { projets: "", mandats: t(" des mandats") };
const RECENTS = ["journal", "ressources", "idees", "contacts"]; // absents du fichier d'une version précédente : rien n'y change alors

// --- Exportation ---

// equipe : { nom, reglages, visibilite }. Les listes livrées sont écrites aussi : le fichier décrit toute l'équipe.
// disposition : les champs présents, dans l'ordre. Un champ fourni que l'équipe a renommé y a son nom. Les valeurs d'un champ supprimé ne sont pas écrites.
// Le fichier est le même pour toutes les langues : les noms fournis y sont en français.
export const composerProfil = (equipe) => parler("fr", () => composerFichier(equipe));
function composerFichier({ nom, reglages, visibilite }) {
  const completes = completer(reglages);
  const espaces = composerEspaces(reglages).filter(({ cle, retire }) => !(estAjoute(cle) && retire)); // un espace ajouté, puis supprimé, n'est pas écrit
  const estPorte = (cible) => !estAjoute(cible) || espaces.some(({ cle }) => cle === cible);
  const estEcrit = ({ membres, cle }) => !membres || Object.keys(PRECISIONS).some((cible) => estPresent(cible, cle, completes));
  const listes = Object.entries(completes).filter(([cible]) => estPorte(cible)).map(([cible, { champs, etats, priorites }]) => [cible, {
    disposition: composerDisposition(cible, listerDisposition(cible, completes)).map(({ cle, nom: titre }) => (titre ? { cle, nom: titre } : cle)),
    champs: champs.filter(estEcrit).map(({ cle, nom: titre, type, valeurs, membres }) => ({ cle, nom: titre, type, ...(valeurs && { valeurs: valeurs.map(({ nom: valeur, description, projetsSeulement }) => (description || projetsSeulement ? { nom: valeur, ...(description && { description }), ...(projetsSeulement && { projets_seulement: true }) } : valeur)) }), ...(membres && { membres }) })),
    ...(estPresent(cible, "etat", completes) && { etats: etats.filter(({ retire }) => !retire).map(({ nom: titre, effet }) => ({ nom: titre, effet })) }),
    ...(estPresent(cible, "priorite", completes) && { priorites }),
  }]);
  return stringify({ profil: VERSION, equipe: nom, espaces: abregerEspaces(espaces).map((espace) => (Object.keys(espace).length > 1 ? espace : espace.cle)), ...Object.fromEntries(listes), ...(visibilite && { visibilite: Object.fromEntries(Object.entries(visibilite).filter(([type]) => estPorte(type))) }) }, { lineWidth: 0 });
}

// --- Lecture ---

const estObjet = (valeur) => typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
const estTexte = (valeur) => typeof valeur === "string";
const INVALIDE = t("Ce fichier n'est pas un profil de groupe.");

// Retourne { profil }, ou { erreur }. Toutes les valeurs sont lues comme des textes : « 2027 » reste « 2027 ».
export function lireProfil(texte) {
  let contenu;
  try {
    const document = parseDocument(texte, { schema: "failsafe" });
    if (document.errors.length > 0) return { erreur: t`Le fichier est illisible, ligne ${document.errors[0].linePos?.[0].line ?? 1}.` };
    contenu = document.toJS();
  } catch {
    return { erreur: INVALIDE };
  }
  if (!estObjet(contenu) || !/^\d+$/.test(contenu.profil)) return { erreur: INVALIDE };
  if (Number(contenu.profil) > VERSION) return { erreur: t("Ce profil vient d'une version plus récente de Portulan.") };
  const { espaces } = contenu;
  if (espaces !== undefined && !(Array.isArray(espaces) && espaces.every((espace) => estTexte(espace) || (estObjet(espace) && estTexte(espace.cle))))) return { erreur: INVALIDE };
  const places = espaces?.map((espace) => (estTexte(espace) ? { cle: espace } : { cle: espace.cle, nom: corrigerTexte(espace.nom), retire: espace.retire === "true" }));
  if (places?.some(({ cle, nom }) => !estEspaceFourni(cle) && !(estAjoute(cle) && nom))) return { erreur: t("Un espace n'a pas de clé valide, ou n'a pas de nom.") };
  const profil = { visibilite: {}, ...(places && { espaces: places }) };
  for (const cible of [...Object.keys(PRECISIONS), ...RECENTS.filter((cle) => contenu[cle] !== undefined), ...(places ?? []).map(({ cle }) => cle).filter(estAjoute)]) {
    const { champs = [], etats = [], priorites = [] } = estObjet(contenu[cible]) ? contenu[cible] : {};
    if (![champs, etats, priorites].every((liste) => Array.isArray(liste) && liste.every((element) => estObjet(element) && estTexte(element.nom)))) return { erreur: INVALIDE };
    const disposition = contenu[cible]?.disposition;
    if (disposition !== undefined && !(Array.isArray(disposition) && disposition.every((place) => estTexte(place) || (estObjet(place) && estTexte(place.cle))))) return { erreur: INVALIDE };
    if (champs.some(({ valeurs = [] }) => !Array.isArray(valeurs) || !valeurs.every((valeur) => estTexte(valeur) || (estObjet(valeur) && estTexte(valeur.nom))))) return { erreur: INVALIDE };
    profil[cible] = {
      ...(disposition && { disposition: disposition.map((place) => (estTexte(place) ? { cle: place } : { cle: place.cle, nom: corrigerTexte(place.nom) })) }),
      champs: actualiserNoms(champs.filter(({ masque, membres }) => masque !== "true" || membres === "true")).map(({ cle, nom, type, valeurs = [], membres }) => ({ cle, nom: corrigerTexte(nom), type, ...(estSelection({ type }) && { valeurs: valeurs.map((valeur) => (estTexte(valeur) ? { nom: corrigerTexte(valeur) } : { nom: corrigerTexte(valeur.nom), description: corrigerTexte(valeur.description), ...(valeur.projets_seulement === "true" && { projetsSeulement: true }) })) }), ...(membres === "true" && { membres: true }) })),
      etats: etats.map(({ nom, effet }) => ({ nom: corrigerTexte(nom), effet })),
      priorites: cible === "projets" ? priorites.map(({ nom, description }) => ({ nom: corrigerTexte(nom), description: corrigerTexte(description) })) : [],
    };
  }
  for (const [type, niveau] of Object.entries(estObjet(contenu.visibilite) ? contenu.visibilite : {})) {
    if (!estNiveau(type, niveau)) return { erreur: t`Le niveau d'accès par défaut de « ${type} » est inconnu.` };
    profil.visibilite[type] = niveau;
  }
  const { espaces: lus, visibilite, ...listes } = profil;
  return { profil: { visibilite, ...(lus && { espaces: lus }), ...traduireProfil(listes) } };
}

// --- Comparaison ---

const compter = (nombre, nom) => `${nombre} ${t(nombre > 1 ? `${nom}s` : nom)}`;
const enMinuscule = (texte) => texte.charAt(0).toLowerCase() + texte.slice(1);
// Ordre du profil, si le profil nomme tous les éléments de l'équipe. Sinon, l'ordre de l'équipe ne change pas.
function ordonner(elements, ordre) {
  return elements.every((element) => ordre.includes(element)) ? ordre : elements;
}
const estDeplace = (avant, apres) => avant.filter((element) => apres.includes(element)).some((element, rang) => element !== apres.filter((autre) => avant.includes(autre))[rang]);

// Espaces du groupe après l'importation. Un espace du fichier est celui qui a la même clé, sinon l'espace ajouté qui a le même nom. Ses notes et ses champs suivent alors la clé du groupe.
// Retourne { espaces, cles, ajouts, modifications, suppressions, conserves }. cles : { clé dans le fichier: clé dans le groupe }.
function comparerEspaces(places, equipe) {
  const actuels = listerReglables(equipe.reglages);
  const resultat = { espaces: actuels, cles: {}, ajouts: [], modifications: [], suppressions: [], conserves: [] };
  if (!places) return resultat;
  const noms = Object.fromEntries(traduireEspaces(composerEspaces()).map(({ cle, nom }) => [cle, nom]));
  const suivants = new Map(actuels.map((espace) => [espace.cle, espace]));
  for (const { cle, nom = noms[cle], retire } of places) {
    const connu = suivants.get(cle) ?? (estAjoute(cle) ? actuels.find((espace) => estAjoute(espace.cle) && simplifier(espace.nom) === simplifier(nom)) : undefined);
    resultat.cles[cle] = connu?.cle ?? cle;
    if (!connu) {
      suivants.set(cle, { cle, nom, retire: false });
      resultat.ajouts.push({ nom, texte: t("espace") });
      continue;
    }
    if (retire && !connu.retire) resultat.suppressions.push({ nom: connu.nom, texte: t("espace") });
    else if (!retire && connu.retire) resultat.ajouts.push({ nom, texte: t("espace") });
    else if (!retire && nom !== connu.nom) resultat.modifications.push({ nom: connu.nom, texte: t`espace, devient « ${nom} »` });
    suivants.set(connu.cle, { ...connu, nom, retire: Boolean(retire) });
  }
  const demandes = places.map(({ cle }) => resultat.cles[cle]);
  for (const { cle, nom, retire } of actuels) if (!retire && !demandes.includes(cle)) resultat.conserves.push({ nom, texte: t("espace") });
  const listerPresents = (espaces) => espaces.filter(({ retire }) => !retire).map(({ cle }) => cle);
  const presents = listerPresents([...suivants.values()]);
  const ordre = ordonner(presents, demandes).filter((cle) => presents.includes(cle));
  if (estDeplace(listerPresents(actuels), ordre)) resultat.modifications.push({ nom: t("Espaces"), texte: t("ordre") });
  resultat.espaces = [...ordre.map((cle) => suivants.get(cle)), ...[...suivants.values()].filter(({ retire }) => retire)];
  return resultat;
}

// Compare un profil à l'équipe : { reglages, visibilite, role }. usages : voir compterUsages (serveur.js), facultatif.
// Retourne { reglages, niveaux, nouveaux, ajouts, modifications, suppressions, conserves }, où les quatre derniers sont des listes de { nom, texte }, ou { erreur }.
// L'équipe est celle dont la page emploie les listes (voir employerListes). Un champ qu'elle a supprimé revient s'il est dans le fichier.
// reglages : tous ceux de l'équipe après l'importation. niveaux : ceux à changer, [{ type, niveau }]. Seul le propriétaire les change. nouveaux : { clé: niveau }, l'accès de départ des espaces ajoutés.
export function comparerProfil(profil, equipe, usages) {
  const { espaces, cles, ajouts, modifications, suppressions, conserves } = comparerEspaces(profil.espaces, equipe);
  const actuels = traduireListes(completer(equipe.reglages));
  const reglages = {};
  const attribution = actuels.projets.champs.find(({ membres }) => membres);
  const cleAttribution = profil.projets.champs.find(({ membres }) => membres)?.cle ?? attribution.cle; // dans le fichier

  const cibles = [
    ...Object.entries(PRECISIONS).map(([cible, precision]) => [cible, cible, precision]),
    ...RECENTS.filter((cible) => profil[cible]).map((cible) => [cible, cible, t` de l'espace « ${espaces.find(({ cle }) => cle === cible).nom} »`]),
    ...(profil.espaces ?? []).filter(({ cle }) => estAjoute(cle)).map(({ cle, nom }) => [cle, cles[cle], t` de l'espace « ${nom} »`]),
  ];
  for (const [ecrite, cible, precision] of cibles) {
    const { champs, etats, priorites, disposition } = profil[ecrite];
    const listes = actuels[cible] ??= { champs: [], disposition: [] };
    const usage = usages?.[cible]; // absent pour un autre espace : le serveur compte les projets et les mandats
    const presents = listerDisposition(cible, actuels);
    const estAffiche = (cle) => presents.some((champ) => champ.cle === cle);
    const decrireAjout = ({ type }, valeurs) => t`champ${precision}, ${enMinuscule(nommerTypeChamp(type ?? ""))}${valeurs ? `, ${compter(valeurs.length, "valeur")}` : ""}`;
    const decrireUsage = (nombre, accord = "") => (usage ? `, ${nombre ? t`employé${accord} dans ${compter(nombre, cible.slice(0, -1))}` : t`employé${accord} dans aucun ${t(cible.slice(0, -1))}`}` : "");
    const additionner = (comptes = {}, estCompte) => Object.entries(comptes).reduce((total, [ecrit, nombre]) => (estCompte(ecrit) ? total + nombre : total), 0);

    // Champs : le même champ a la même propriété, ou le même nom si le fichier n'en donne pas.
    // « Attribution » est le même champ, quelle que soit sa propriété dans le fichier.
    let resultat = listes.champs;
    const ordre = [];
    const reprises = {}; // { propriété dans le fichier: propriété dans l'équipe } d'un champ d'une version précédente, reconnu à son nom : les notes conservent leurs valeurs
    for (const { cle, membres, ...champ } of champs) {
      if (!membres && cle !== undefined && estFourni(cible, { cle })) return { erreur: t`Le champ « ${champ.nom} » n'a pas de métadonnée valide.` };
      const actuel = resultat.find((autre) => (membres ? autre.membres : autre.cle === cle)) ?? trouverNomme(cle === undefined ? resultat : resultat.filter(estAncienIntact), champ.nom);
      if (!actuel) {
        const nouveau = { cle: cle ?? creerCle(champ.nom, resultat.map((autre) => autre.cle), cible), ...champ };
        resultat = insererChamp(resultat, nouveau);
        ordre.push(nouveau.cle);
        ajouts.push({ nom: champ.nom, texte: decrireAjout(champ, champ.valeurs) });
        continue;
      }
      if (!actuel.membres) ordre.push(actuel.cle);
      if (cle !== undefined && !actuel.membres) reprises[cle] = actuel.cle;
      if (actuel.type !== champ.type && estAncienIntact(actuel)) {
        modifications.push({ nom: actuel.nom, texte: t`champ, « ${nommerTypeChamp(actuel.type)} » devient « ${nommerTypeChamp(champ.type)} »${champ.valeurs ? `, ${compter(champ.valeurs.length, "valeur")}` : ""}` });
        resultat = resultat.map((autre) => (autre === actuel ? { cle: actuel.cle, ...champ } : autre));
        continue;
      }
      if (actuel.type !== champ.type) return { erreur: t`Le champ « ${actuel.nom} » a le type « ${nommerTypeChamp(actuel.type)} » dans le groupe, et « ${nommerTypeChamp(champ.type)} » dans le fichier.` };
      if (actuel.membres) champ.nom = actuel.nom;
      const change = { ...actuel, nom: champ.nom };
      if (champ.nom !== actuel.nom) modifications.push({ nom: actuel.nom, texte: t`champ${precision}, devient « ${champ.nom} »` });
      if (champ.valeurs) {
        const valeurs = [];
        const estRempli = actuel.valeurs.length > 0;
        if (!estRempli && champ.valeurs.length > 0 && estAffiche(actuel.cle)) ajouts.push({ nom: champ.nom, texte: compter(champ.valeurs.length, "valeur") });
        for (const { nom, description, projetsSeulement } of champ.valeurs) { // ce qui est absent du fichier est conservé
          const connue = trouverNomme(actuel.valeurs, nom);
          if (connue) {
            if (connue.nom !== nom) modifications.push({ nom: champ.nom, texte: t`valeur « ${connue.nom} », devient « ${nom} »` });
            if (description && description !== connue.description) modifications.push({ nom: champ.nom, texte: t`description de la valeur « ${nom} »` });
            if (projetsSeulement && !connue.projetsSeulement) modifications.push({ nom: champ.nom, texte: t`valeur « ${nom} », est offerte aux projets seulement` });
            valeurs.push([connue, { ...renommer(connue, nom), description: description || connue.description, projetsSeulement: projetsSeulement || connue.projetsSeulement }]);
          } else {
            valeurs.push([undefined, { nom, description, projetsSeulement }]);
            if (estRempli) ajouts.push({ nom: champ.nom, texte: t`valeur « ${nom} »` });
          }
        }
        const absentes = actuel.valeurs.filter((valeur) => !valeurs.some(([connue]) => connue === valeur));
        for (const valeur of absentes) {
          conserves.push({ nom: champ.nom, texte: t`valeur « ${valeur.nom} »${decrireUsage(additionner(usage?.valeurs[actuel.cle], (ecrit) => trouverNomme(actuel.valeurs, ecrit) === valeur), "e")}` });
        }
        if (estDeplace(actuel.valeurs, valeurs.map(([connue]) => connue))) modifications.push({ nom: champ.nom, texte: t("ordre des valeurs") });
        change.valeurs = [...valeurs.map(([, valeur]) => valeur), ...absentes];
      }
      resultat = resultat.map((autre) => (autre === actuel ? change : autre));
    }
    if (champs.length > 0) { // une liste absente du fichier n'est pas comparée
      for (const { cle, nom } of listerAutres(listes.champs)) if (!ordre.includes(cle)) conserves.push({ nom, texte: t`champ${precision}${decrireUsage(usage?.champs[cle])}` });
    }

    // Champs présents. Un fichier d'une version précédente n'a pas de disposition : un champ fourni y est présent si ses valeurs y sont. L'échéance n'en a pas.
    const deduire = () => (champs.length + etats.length + priorites.length === 0 ? [] : [
      ...(profil.projets.champs.some(({ membres }) => membres) ? [{ cle: cleAttribution }] : []), ...(etats.length > 0 ? [{ cle: "etat" }] : []),
      ...(cible === "projets" ? [{ cle: "echeance" }] : []), ...(priorites.length > 0 ? [{ cle: "priorite" }] : []), ...ordre.map((cle) => ({ cle })),
    ]);
    const places = (disposition ?? deduire()).map((place) => (place.cle === cleAttribution ? { ...place, cle: attribution.cle } : { ...place, cle: reprises[place.cle] ?? place.cle }));
    const predefinis = listerPredefinis(cible, actuels).filter((champ) => estFourni(cible, champ));
    let suivants = presents.map((champ) => (estFourni(cible, champ) ? champ : resultat.find(({ cle }) => cle === champ.cle)));
    for (const champ of resultat) if (!estFourni(cible, champ) && !estAffiche(champ.cle)) suivants = insererChamp(suivants, champ);
    for (const { cle, nom } of places) {
      const [present, ajoute] = [suivants, predefinis].map((liste) => liste.find((champ) => champ.cle === cle && estFourni(cible, champ)));
      if (ajoute) {
        const champ = { ...ajoute, nom: nom || ajoute.nom };
        const valeurs = { [attribution.cle]: cible === "projets" ? resultat.find(({ membres }) => membres).valeurs : undefined, etat: etats, priorite: priorites }[cle];
        suivants = insererChamp(suivants, champ);
        ajouts.push({ nom: champ.nom, texte: decrireAjout(champ, valeurs?.length > 0 ? valeurs : undefined) });
      } else if (present && disposition) {
        const nouveau = nom || nommerLivre(cible, present);
        if (nouveau === present.nom) continue;
        suivants = suivants.map((champ) => (champ === present ? { ...champ, nom: nouveau } : champ));
        if (!present.membres || cible === "projets" || !estPresent("projets", cle, actuels)) modifications.push({ nom: present.nom, texte: t`champ${present.membres ? "" : precision}, devient « ${nouveau} »` });
      }
    }
    if (disposition) for (const { cle, nom, ...champ } of presents) if (estFourni(cible, { cle, ...champ }) && !places.some((place) => place.cle === cle)) conserves.push({ nom, texte: t`champ${precision}${decrireUsage(usage?.champs[cle])}` });
    const ordonnes = ordonner(suivants.map(({ cle }) => cle), places.map(({ cle }) => cle)).map((cle) => suivants.find((champ) => champ.cle === cle)).filter(Boolean);
    if (estDeplace(presents.map(({ cle }) => cle), ordonnes.map(({ cle }) => cle))) modifications.push({ nom: t("Champs"), texte: t`ordre${precision}` });
    if (champs.length > 0) (reglages[cible] ??= {}).champs = [...resultat.filter(({ membres }) => membres), ...composerChamps(cible, ordonnes.filter((champ) => !estFourni(cible, champ)), actuels).slice(cible === "projets" ? 1 : 0)];
    // La disposition est conservée seulement si l'équipe en a déjà une, ou si elle diffère de l'ordre livré.
    const suivante = composerDisposition(cible, ordonnes);
    const livree = composerDisposition(cible, listerDisposition(cible, { ...actuels, [cible]: { ...listes, champs: reglages[cible]?.champs ?? listes.champs, disposition: undefined } }));
    if (listes.disposition || JSON.stringify(suivante) !== JSON.stringify(livree)) (reglages[cible] ??= {}).disposition = suivante;

    // États : le même état a le même nom, ou l'a déjà eu.
    // Dans une équipe sans champ « État », seuls ceux du fichier sont affichés.
    const aChampEtat = estAffiche("etat");
    const affiches = aChampEtat ? listes.etats.filter(({ retire }) => !retire) : [];
    let etatsApres = aChampEtat || !listes.etats ? listes.etats : listes.etats.map((etat) => ({ ...etat, retire: true }));
    const nommes = [];
    const reconnus = [];
    for (const { nom, effet } of etats) {
      const connu = trouverNomme(affiches, nom);
      nommes.push(nom);
      if (!connu) {
        etatsApres = insererEtat(etatsApres, { nom, effet });
        if (aChampEtat) ajouts.push({ nom, texte: t`état${precision}, ${enMinuscule(t(EFFETS[cible][effet] ?? ""))}` });
        continue;
      }
      reconnus.push(connu);
      if (connu.nom !== nom) modifications.push({ nom: connu.nom, texte: t`état${precision}, devient « ${nom} »` });
      if (connu.effet !== effet) modifications.push({ nom, texte: t`état${precision}, « ${t(EFFETS[cible][connu.effet])} » devient « ${t(EFFETS[cible][effet] ?? effet)} »` });
      etatsApres = etatsApres.map((autre) => (autre === connu ? { ...renommer(connu, nom), effet } : autre));
    }
    if (etats.length > 0) {
      const aEtat = (etat) => (ecrit) => (cible === "mandats" ? lireEtat({ etat: ecrit }) === etat.nom : trouverNomme(affiches, ecrit) === etat); // le premier état d'un mandat n'est pas écrit dans sa note
      for (const etat of affiches) if (!reconnus.includes(etat)) conserves.push({ nom: etat.nom, texte: t`état${precision}${decrireUsage(additionner(usage?.etats, aEtat(etat)))}` });
      const visibles = etatsApres.filter(({ retire }) => !retire);
      const ordonnes = ordonner(visibles.map(({ nom }) => nom), nommes);
      if (ordonnes === nommes && estDeplace(affiches, reconnus)) modifications.push({ nom: t("États"), texte: t`ordre${precision}` });
      (reglages[cible] ??= {}).etats = [...ordonnes.map((nom) => visibles.find((etat) => etat.nom === nom)), ...etatsApres.filter(({ retire }) => retire)];
    }

    // Priorités : la même priorité a le même numéro.
    if (priorites.length > 0 && !estAffiche("priorite")) (reglages[cible] ??= {}).priorites = priorites;
    else if (priorites.length > 0) {
      const nommer = (priorite, rang) => composerPriorite(rang + 1, priorite.nom);
      priorites.forEach((priorite, rang) => {
        const actuelle = listes.priorites[rang];
        if (!actuelle) ajouts.push({ nom: nommer(priorite, rang), texte: t("priorité") });
        else if (actuelle.nom !== priorite.nom) modifications.push({ nom: nommer(actuelle, rang), texte: t`devient « ${nommer(priorite, rang)} »` });
        else if (actuelle.description !== priorite.description) modifications.push({ nom: nommer(actuelle, rang), texte: t("description") });
      });
      listes.priorites.forEach((priorite, rang) => {
        if (rang >= priorites.length) conserves.push({ nom: nommer(priorite, rang), texte: t`priorité${decrireUsage(usage?.priorites[rang + 1], "e")}` });
      });
      (reglages[cible] ??= {}).priorites = [...priorites, ...listes.priorites.slice(priorites.length)];
    }
  }

  const niveauxDemandes = Object.fromEntries(Object.entries(profil.visibilite).map(([type, niveau]) => [cles[type] ?? type, niveau]));
  const estNouveau = (cle) => estAjoute(cle) && !composerEspaces(equipe.reglages).some((espace) => espace.cle === cle);
  const nouveaux = Object.fromEntries(Object.entries(niveauxDemandes).filter(([type]) => estNouveau(type) && Object.hasOwn(cles, type)));
  const niveaux = equipe.role === "proprietaire" && equipe.visibilite ? Object.entries(niveauxDemandes).filter(([type, niveau]) => ![undefined, niveau].includes(equipe.visibilite[type])).map(([type, niveau]) => ({ type, niveau })) : [];
  for (const { type, niveau } of niveaux) modifications.push({ nom: Object.fromEntries(listerTypes())[type], texte: t`« ${nommerNiveau(equipe.visibilite[type])} » devient « ${nommerNiveau(niveau)} »` });

  const corriges = corrigerReglages({ ...equipe.reglages, ...(profil.espaces && { espaces: abregerEspaces(espaces, equipe.reglages) }), ...Object.fromEntries(cibles.map(([, cible]) => [cible, { ...equipe.reglages?.[cible], ...reglages[cible] }])) });
  const erreur = verifierReglages(corriges, equipe.reglages);
  return erreur ? { erreur } : { reglages: corriges, niveaux, nouveaux, ajouts, modifications, suppressions, conserves };
}
