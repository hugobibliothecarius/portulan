// Pages de OneNote : lecture des copies de sauvegarde que la personne choisit, préparation, puis importation dans ses notes. OneNote n'est jamais modifié.
// Les copies sont lues une seule fois, à la demande de la personne : ni leur emplacement ni leur contenu ne sont surveillés ensuite.
// Une page lue devient un fichier dans « Hors projets/Importation ». Elle entre dans les notes seulement à la demande de la personne.
// Forme de onenote.json : { domaines: { section: { domaine, genre } }, pages: { cle: page } }.
// page : { etat, id, section, creation, modification, titre, empreinte, origine, remplacee }. etat : « attente », « retiree » ou « importee ». id : celui de la note, ou de la page à préparer.
// empreinte : celle de la page dans OneNote. origine : celle de son texte à la lecture, qui dit si la personne l'a modifié. remplacee : { id, origine, modification } de la note déjà importée, quand la personne choisit de nouveau la page.
import { t } from "../shared/langue.js";
import { createHash } from "node:crypto";
import { contientMotsCles } from "../shared/mots-cles.js";
import { remplacerFichier } from "../server/conservation.js";
import { lireDossier } from "../shared/renommage.js";
import { situerRegistre } from "../server/fichiers-internes.js";
import { lireRegistre } from "./registres.js";
import { basculerTag, modifierPropriete } from "../shared/modification.js";
import { estDate, lireSuivi } from "../shared/suivi.js";
import { listerCopies, lireCopies } from "./onenote-copies.js";
import { reprendreGenre } from "../shared/contacts-liste.js";
import { decrirePage, estChoix, listerChoix, preparerTexte, retirerEntete, SANS_DOMAINE, SANS_TITRE } from "../shared/onenote-pages.js";
import { composerEspaces, estLocale, JOURNAL, lireSorte } from "../shared/espace.js";
import { choisirTitre, proposerNom } from "../shared/notes.js";

const finDe = (nom) => nom.slice(lireDossier(nom).length);
const calculerEmpreinte = (...textes) => createHash("sha256").update(textes.join("\0")).digest("base64url").slice(0, 22);
const lireJour = (date) => new Date(date).toLocaleDateString("sv-SE"); // AAAA-MM-JJ, à l'heure locale
const LONGUEUR = 120; // OneNote prend parfois une phrase entière comme titre
const choisirNom = (titre) => {
  const nom = proposerNom(titre).slice(0, LONGUEUR);
  return proposerNom(new TextEncoder().encode(nom).length > 180 ? nom.slice(0, LONGUEUR / 2) : nom).replace(/^\.+|\.+$/g, "").trim() || SANS_TITRE;
};
const REFUS = { EPERM: t("L'appareil n'a pas donné accès à cet emplacement."), ENOENT: t("Cet emplacement est introuvable.") };
REFUS.EACCES = REFUS.EPERM;
const ACTIVITE = "importation";

// deplacer(id, chemin, renommer) : voir fichiers.js. fermer(id) : ferme le fichier d'une page qui va disparaître. estOuverte(id) : la page est affichée. lire : voir lireCopies, remplacée dans les tests.
// surChangement() : la liste des pages a changé. lireEspaces() : espaces du groupe (voir composerEspaces, espace.js).
export function ouvrirOnenote({ bases, locales, activites, deplacer, fermer = () => {}, estOuverte = () => false, lire = lireCopies, surChangement = () => {}, lireEspaces = composerEspaces, lireReglages = () => undefined }) {
  const chemin = situerRegistre(bases, "onenote");
  const { domaines = {}, pages = {} } = lireRegistre(chemin);
  const registre = { domaines, pages }; // une version antérieure conservait aussi un emplacement, lu chaque heure
  activites.resoudre(ACTIVITE); // une erreur de cette lecture
  let enCours = Promise.resolve();

  const conserver = () => remplacerFichier(chemin, JSON.stringify(registre, null, 2));
  const nommerEspace = (domaine) => lireEspaces().find(({ sorte }) => sorte === domaine)?.nom;
  const trouver = (id) => Object.values(registre.pages).find((page) => page.id === id && page.etat !== "importee");
  const lireCorps = (id) => retirerEntete(locales.lireTexte(id));
  const estIntacte = ({ id, origine }) => calculerEmpreinte(lireCorps(id)) === origine;

  // Pages à préparer. Un fichier retiré du dossier par un autre logiciel n'est plus dans la liste.
  const lister = () => Object.values(registre.pages).filter(({ etat }) => etat === "attente").flatMap(({ id, section, modification, remplacee }) => {
    const note = locales.lireAttente(id);
    return note ? [{ ...note, section, estDejaImportee: Boolean(remplacee) && existe({ id: remplacee.id, etat: "importee" }), modification: { date: modification } }] : [];
  });

  // --- Lecture ---

  function remplacerCorps(texte, corps) {
    const [entete] = texte.match(/^---\n(?:[\s\S]*?\n)??---[ \t]*(?:\n|$)/) ?? [];
    return entete ? `${entete}\n${corps}` : corps;
  }

  function creer(cle, { section, titre, creation, modification, texte, empreinte }, remplacee) {
    const nom = titre ? choisirNom(titre) : SANS_TITRE;
    const contenu = texte && `${texte}\n`;
    // Une page déjà importée, puis modifiée dans OneNote, reprend le domaine et les propriétés de sa note.
    const importee = remplacee && locales.lireNom(remplacee.id);
    const { domaine, genre } = importee ? { domaine: lireSorte(importee) } : registre.domaines[section] ?? { domaine: SANS_DOMAINE };
    const complet = importee ? remplacerCorps(locales.lireTexte(remplacee.id), contenu) : preparerTexte(contenu, domaine, { date: lireJour(creation), titre: nom, genre: reprendreGenre(genre), nomEspace: nommerEspace(domaine), reglages: lireReglages() }) ?? contenu;
    const id = locales.ajouterAttente(domaine, nom, complet);
    registre.pages[cle] = { etat: "attente", id, section, creation, modification, titre, empreinte, origine: calculerEmpreinte(texte), ...(remplacee && { remplacee }) };
  }
  // Une page a un identifiant dans OneNote. S'il change d'une copie à l'autre, la page est reconnue par sa section, sa création et son titre.
  function reconnaitre(cle, { section, creation, titre }, lues) {
    if (registre.pages[cle]) return registre.pages[cle];
    // Un fichier choisi seul ne dit pas le nom de son bloc-notes : « /page » et « Bloc-notes/page » sont la même page.
    const fin = cle.slice(cle.lastIndexOf("/"));
    const [ancienne] = Object.entries(registre.pages).find(([autre]) => autre.endsWith(fin) && [cle, autre].includes(fin)) ?? Object.entries(registre.pages).find(([autre, page]) => !lues.has(autre) && page.section === section && page.creation === creation && page.titre === titre) ?? [];
    if (!ancienne) return undefined;
    registre.pages[cle] = registre.pages[ancienne];
    delete registre.pages[ancienne];
    return registre.pages[cle];
  }
  const existe = ({ id, etat }) => (etat === "importee" ? Boolean(locales.lireNom(locales.suivreFusions(id)) || locales.trouverPartage(id)) : locales.estEnAttente(id));
  // Retourne vrai si la page est ajoutée à la liste, pour la première fois ou de nouveau.
  function integrer(cle, lue, lues) {
    const connue = reconnaitre(cle, lue, lues);
    if (!connue || !existe(connue) || connue.etat === "importee") {
      creer(cle, lue, connue && existe(connue) ? { id: connue.id, origine: connue.origine, modification: connue.modification } : undefined);
      return true;
    }
    const etaitRetiree = connue.etat === "retiree";
    connue.etat = "attente";
    if (connue.empreinte === lue.empreinte) connue.section = lue.section;
    // Le travail de la personne n'est jamais remplacé.
    else if (lue.modification >= connue.modification && !estOuverte(connue.id) && estIntacte(connue) && !locales.lireAttente(connue.id)?.motsCles.length) {
      fermer(connue.id);
      locales.retirerAttente(connue.id);
      creer(cle, lue, connue.remplacee);
      return true;
    }
    return etaitRetiree;
  }

  function listerSources(chemins) {
    try {
      return listerCopies(chemins);
    } catch (erreur) {
      throw new Error(REFUS[erreur.code] ?? t("Cet emplacement n'a pas pu être lu."), { cause: erreur });
    }
  }
  // Ajoute à la liste les pages des fichiers et des dossiers choisis, même retirées ou déjà importées : ce choix est une demande de la personne. Une seule lecture à la fois.
  // Retourne { nombre, total, erreur }, où nombre est celui des pages ajoutées à la liste, et total celui des pages lues.
  function ajouter(chemins) {
    enCours = enCours.then(() => lireSources(chemins));
    return enCours;
  }
  async function lireSources(chemins) {
    const ajoutees = [];
    const illisibles = [];
    const lues = new Map(); // l'ancienne copie d'une section renommée contient encore ses pages : la version récente de chacune est retenue
    let erreur = "";
    try {
      const copies = new Map(listerSources(chemins).map((copie) => [copie.chemin, copie]));
      if (copies.size === 0) throw new Error(t("Aucun fichier .one n'est dans cet emplacement."));
      await lire([...copies.keys()], ({ chemin: lu, pages: recues, erreur: raison }) => {
        const { carnet, section } = copies.get(lu);
        if (raison) {
          console.error(`Section OneNote « ${section} » illisible :`, raison);
          illisibles.push(section);
          return;
        }
        for (const { cle, ...page } of recues) {
          const complete = `${carnet}/${cle}`;
          if (!page.titre && !page.texte || lues.get(complete)?.modification > page.modification) continue; // une page vide, ou une ancienne version
          lues.set(complete, { ...page, section, empreinte: calculerEmpreinte(page.titre, page.texte) });
        }
      });
      for (const [cle, lue] of lues) if (integrer(cle, lue, lues)) ajoutees.push(lue.titre || SANS_TITRE);
      if (illisibles.length > 0) erreur = t`${illisibles.length > 1 ? t("Sections illisibles") : t("Section illisible")} : ${illisibles.join(", ")}.`;
    } catch (echec) {
      console.error("Copies de OneNote non lues :", echec.message);
      erreur = echec.message;
    }
    conserver();
    activites.noter(ACTIVITE, "preparees", ajoutees);
    surChangement();
    return { nombre: ajoutees.length, total: lues.size, erreur };
  }

  // --- Préparation ---

  // Attribue un domaine à des pages. Les prochaines pages de leur section y seront placées aussi. Retourne un message, ou une chaîne vide.
  function attribuer(ids, { domaine, genre }) {
    const choix = listerChoix(lireEspaces()).find((offert) => offert.domaine === domaine && offert.genre === genre);
    if (!choix) return t("Cet espace n'existe pas");
    let refus = "";
    for (const id of ids) {
      const page = trouver(id);
      const note = page && locales.lireAttente(id);
      if (!note || estChoix(choix, decrirePage(note))) continue;
      const { titre } = decrirePage(note);
      const refusee = locales.placerAttente(id, domaine, { calculer: (texte) => preparerTexte(texte, domaine, { date: lireJour(page.creation), titre, genre, nomEspace: nommerEspace(domaine), reglages: lireReglages() }) }, (nouveau, renommer) => deplacer(id, nouveau, renommer));
      if (refusee) refus ||= t`« ${titre} » : ${refusee}`;
      else registre.domaines[page.section] = { domaine, genre };
    }
    conserver();
    surChangement();
    return refus;
  }
  // Ajoute un mot-clé à des pages, ou le retire. Retourne un message, ou une chaîne vide.
  function marquer(ids, motCle, estAjoute) {
    let refus = "";
    for (const id of ids.filter(trouver)) {
      const texte = locales.lireTexte(id);
      if (contientMotsCles(lireSuivi(texte).motsCles ?? [], [motCle]) === estAjoute) continue;
      const nouveau = basculerTag(texte, motCle);
      if (nouveau === null) refus ||= t`« ${finDe(locales.lireNom(id))} » : corrigez les métadonnées de cette page en mode source`;
      else locales.ecrireTexte(id, nouveau);
    }
    surChangement();
    return refus;
  }
  // Retire des pages de la liste, ou les y remet. Leur texte est conservé : il revient si la personne choisit de nouveau leur fichier.
  function retirer(ids, estRetiree) {
    for (const page of ids.map(trouver)) if (page) page.etat = estRetiree ? "retiree" : "attente";
    conserver();
    surChangement();
  }

  // --- Importation ---

  function terminer(page, id) {
    Object.assign(page, { etat: "importee", id });
    delete page.remplacee;
  }
  // La page a changé dans OneNote après son importation. Si la note est encore telle qu'elle a été importée, elle reçoit le nouveau texte et conserve son titre et sa visibilité.
  function remplacer(page, domaine) {
    const { remplacee, id } = page;
    const nom = remplacee && locales.lireNom(remplacee.id);
    if (!nom || lireSorte(nom) !== domaine || !estIntacte(remplacee) || page.modification < remplacee.modification) return false; // une copie plus ancienne ne remplace pas la note
    const { visibilite } = lireSuivi(locales.lireTexte(remplacee.id));
    const texte = modifierPropriete(locales.lireTexte(id), "visibilite", visibilite ?? null);
    if (texte === null) return false;
    if (!estIntacte(page)) page.origine = ""; // la personne a modifié ce texte : il ne sera plus remplacé
    fermer(id);
    locales.ecrireTexte(remplacee.id, texte);
    locales.retirerAttente(id, remplacee.id);
    terminer(page, remplacee.id);
    return true;
  }
  // Fait passer des pages dans les notes de la personne. Une page incomplète, ou d'un domaine que le serveur conserve, est refusée. Retourne { importees: [{ id, titre }], erreur }.
  function importer(ids, estRefuse = () => false) {
    const importees = [];
    let erreur = "";
    for (const id of ids) {
      const page = trouver(id);
      const note = page && locales.lireAttente(id);
      if (!note) continue;
      const { titre, domaine, manques } = decrirePage(note);
      if (manques.length > 0 || estRefuse(domaine)) {
        erreur ||= manques.length > 0 ? t`« ${titre} » : à remplir : ${manques.join(", ").toLowerCase()}` : t`« ${titre} » : cette page s'importe à partir de son formulaire`;
        continue;
      }
      if (remplacer(page, domaine)) {
        importees.push({ id: page.id, titre });
        continue;
      }
      // Une note déjà importée, puis modifiée, demeure : la nouvelle version a la date de sa modification dans OneNote.
      const estCopie = page.remplacee && locales.lireNom(page.remplacee.id);
      const jour = domaine === JOURNAL && estDate(note.date) ? note.date : lireJour(page.modification);
      const pris = locales.lister().filter(({ nom }) => lireSorte(nom) === domaine).map(({ nom }) => nom.slice(domaine.length + 1));
      const intacte = estIntacte(page);
      const nouveau = domaine === JOURNAL || estCopie ? choisirTitre(titre, estCopie ? lireJour(page.modification) : jour, pris) : titre;
      const refus = locales.placerAttente(id, domaine, { estPrete: true, titre: nouveau }, (place, renommer) => deplacer(id, place, renommer));
      if (refus) erreur ||= t`« ${titre} » : ${refus}`;
      else {
        if (!intacte) page.origine = "";
        terminer(page, id);
        importees.push({ id, titre: locales.lireNom(id).slice(domaine.length + 1) });
      }
    }
    conserver();
    activites.noter(ACTIVITE, "importees", importees.map(({ titre }) => titre));
    surChangement();
    return { importees, erreur };
  }
  // Le serveur vient de créer un projet ou un mandat à partir de la page. id demeure celui de la page, qui mène ensuite au projet (voir partager, locales.js).
  async function terminerPartage(id, { projet, titre }) {
    const page = trouver(id);
    if (!page || estLocale(projet)) return "";
    fermer(id);
    const refus = await locales.partager(id, { projet, titre });
    if (refus) return refus;
    terminer(page, id);
    conserver();
    activites.noter(ACTIVITE, "importees", [titre]);
    surChangement();
    return "";
  }

  return {
    ajouter, lister, attribuer, marquer, retirer, importer, terminerPartage,
    lirePage: (id) => (trouver(id) ? { corps: lireCorps(id), motsCles: lireSuivi(locales.lireTexte(id)).motsCles ?? [] } : undefined),
  };
}
