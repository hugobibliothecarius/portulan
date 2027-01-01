// Commentaires de la note affichée, comme sur GitHub : une bulle à côté du passage, sa fenêtre, et la section « Commentaires » sous la note.
// Le fichier .md n'en contient aucun. Le serveur décide des droits : la page montre seulement les commandes qu'il permet. Les commentaires d'une note hors projet sont sur l'appareil, avec la même forme, sauf si les membres la lisent.
import { t } from "../shared/langue.js";
import { EditorView } from "@codemirror/view";
import { couperNommes } from "../shared/arobase.js";
import { estPermise, nommerAdresse } from "../shared/liens.js";
import { estHorsLigne, signalerCommande } from "./banniere.js";
import { surveillerChamps } from "./champs-requis.js";
import { estMasquee, reglerMasque, surMasques } from "./commentaires-masques.js";
import { creer, creerPastilleMuette, trouver } from "./commun.js";
import { associerMenu, creerActions } from "./contexte.js";
import { estDeplacee, rendreDeplacable } from "./fenetres.js";
import { creerChamp, creerEntete, ouvrirFormulaire, placer } from "./formulaire.js";
import { estLocale } from "../shared/espace.js";
import { lireCitation } from "../shared/lien.js";
import { decrirePassage, situerPassage, surlignage } from "./passages.js";
import { creerSigne } from "./pictogrammes.js";
import { nommerMoment } from "../shared/tableau.js";
import { completerNoms } from "./saisie-arobase.js";
import { MODIFIER, nommerFenetre, RESOUDRE, SUPPRIMER } from "../shared/verbes.js";

const COMMENTER = t("Commenter");
const REPONDRE = t("Répondre");
const REPONDRE_RESOUDRE = t("Répondre et résoudre");
const ROUVRIR = t("Rouvrir");
const [MASQUER, AFFICHER] = [t("Masquer"), t("Afficher")]; // une conversation résolue, dans le texte seulement
const ANCIEN_MEMBRE = t("Ancien membre"); // une personne retirée de l'équipe n'a plus de nom
const INSTANT = 60_000;
const RESOLUES_VISIBLES = 3; // les autres suivent « Afficher les »

const citer = ({ citation }) => t`«\u00a0${lireCitation(citation)}\u00a0»`;
const compter = (nombre) => t`${nombre} commentaire${nombre > 1 ? "s" : ""}`;
const compterVisibles = ({ commentaires }) => commentaires.filter(({ supprime }) => !supprime).length;
// « à l'instant », « hier à 14 h 05 » ou « 2026-12-18 à 11 h 02 ».
function decrireMoment(date) {
  const maintenant = new Date();
  if (maintenant - new Date(date) < INSTANT) return t("à l'instant");
  const moment = nommerMoment(date, maintenant);
  return moment[0].toLowerCase() + moment.slice(1);
}

function creerBouton(classe, titre, agir) {
  const bouton = creer("button", classe, titre);
  bouton.type = "button";
  bouton.addEventListener("click", () => agir(bouton));
  return bouton;
}

// decrire() : { projet, id, estOffert, participants, estEquipe, personne }, où participants contient ceux de la note, sauf la personne : [{ id, nom, precision }], où precision distingue deux personnes du même nom. estEquipe : tous les membres de l'équipe lisent la note. personne : identifiant de la personne. estOffert : la personne peut commenter cette note.
// creerLien(titre, adresse) : lien qui s'ouvre dans le navigateur. surNombre() : le nombre de commentaires a changé.
export function creerCommentaires({ decrire, creerLien, surNombre }) {
  const section = trouver("commentaires");
  let conversations = [];
  let surface; // éditeur de la note (voir surface.js)
  let texte; // texte partagé
  let volet; // fenêtre ouverte près d'un passage : { element, ids, choisi, montrer, ajuster }
  let resoluesVisibles = false; // toutes, au lieu des premières
  const depliees = new Set(); // conversations résolues dont les commentaires sont affichés
  let saisies = 0; // chaque champ a son propre identifiant

  const listerOuvertes = () => conversations.filter(({ resolution }) => !resolution);
  const listerActives = (ids) => ids.filter((id) => listerOuvertes().some((conversation) => conversation.id === id));
  const estCachee = (conversation) => estMasquee(decrire().personne, conversation);
  const situer = ({ passage }) => (passage && texte ? situerPassage(texte, passage) : null);
  const compterOuvertes = () => listerOuvertes().reduce((somme, conversation) => somme + compterVisibles(conversation), 0);

  // --- Échanges avec le serveur ---

  function recevoir(recues) {
    const avant = compterOuvertes();
    conversations = recues;
    afficher();
    if (compterOuvertes() !== avant) surNombre();
  }

  // Une seule demande à la fois. Un changement annoncé entre-temps est demandé ensuite.
  let demande;
  let aRefaire = false;
  function charger() {
    if (!decrire().estOffert) return undefined;
    aRefaire = Boolean(demande);
    demande ??= (async () => {
      const { projet, id } = decrire();
      if (conversations.length === 0) recevoir(await window.pont.lireCommentaires({ projet, id })); // la copie, sans attendre le serveur
      do {
        aRefaire = false;
        const reponse = await window.pont.demanderCommentaires({ projet, id });
        if (!reponse.erreur) recevoir(reponse.conversations);
        if (!aRefaire) await marquerLues(true);
      } while (aRefaire); // aussi pour un changement annoncé pendant marquerLues
    })().finally(() => { demande = undefined; });
    return demande;
  }

  // Une conversation qui a une bulle est lue quand la personne l'ouvre. Les autres le sont dès que la note est affichée.
  // demander : la liste des notifications est lue sur le serveur, car le point de la bulle doit apparaître avec le commentaire.
  const lireDerniere = ({ commentaires }) => commentaires.map(({ date }) => date ?? "").sort().at(-1) ?? "";
  const consultees = new Map(); // { conversation: date de son dernier commentaire vu }, jusqu'à la réponse du serveur
  let nonLues = new Set();
  async function marquerLues(demander = false) {
    if (!decrire().estOffert || (estLocale(decrire().projet) && !conversations.some(({ estEnvoyee }) => estEnvoyee))) return; // les commentaires de l'appareil n'ont pas de notifications
    const avis = await window.pont.lireNotifications() ?? [];
    const enAttente = conversations.filter(({ id }) => avis.some((autre) => autre.id === id && !autre.lue));
    if (document.hasFocus() && !trouver("contenu").hidden) {
      for (const conversation of enAttente) {
        if (volet?.ids.includes(conversation.id) || estCachee(conversation) || !situer(conversation)) consultees.set(conversation.id, lireDerniere(conversation));
      }
    }
    const vues = enAttente.filter((conversation) => consultees.get(conversation.id) >= lireDerniere(conversation));
    nonLues = new Set(enAttente.filter((conversation) => !vues.includes(conversation)).map(({ id }) => id));
    surligner();
    if (estHorsLigne() || (vues.length === 0 && !demander)) return;
    const refus = await window.pont.reglerNotifications({ action: "lire", conversations: vues.map((conversation) => ({ id: conversation.id, date: lireDerniere(conversation) })) });
    if (!refus) for (const { id } of vues) consultees.delete(id);
  }

  // Retourne un message si le serveur refuse.
  async function envoyer(suite) {
    const { projet, id } = decrire();
    const reponse = await window.pont.commenter({ projet, id, demande: suite });
    if (reponse.erreur) return reponse.erreur;
    recevoir(reponse.conversations);
    // Une réponse ou une résolution, sans ouvrir la bulle : la conversation est lue aussi.
    const touchee = conversations.find((conversation) => conversation.id === (suite.conversation ?? suite.id));
    if (touchee) consultees.set(touchee.id, lireDerniere(touchee));
    marquerLues();
    return "";
  }

  // Le choix ne vaut que pour la personne : le serveur ne le reçoit pas. La section sous la note conserve la conversation.
  function basculerMasque(id) {
    const conversation = conversations.find((autre) => autre.id === id);
    if (!conversation?.resolution) return;
    reglerMasque(decrire().personne, conversation, !estCachee(conversation));
    afficher();
  }
  surMasques(() => decrire().estOffert && afficher());

  // --- Un commentaire et sa conversation ---

  // Texte simple. Ses adresses Web sont des liens, et les personnes nommées sont en gras.
  function creerTexte(contenu, nommes) {
    const ecrire = (partie) => couperNommes(partie, nommes).map(({ texte: morceau, estNomme }) => (estNomme ? creer("strong", "", morceau) : morceau));
    const paragraphe = creer("p", "texte-commentaire");
    let suite = 0;
    for (const { 0: trouve, index } of contenu.matchAll(/https?:\/\/[^\s<>«»"]+/g)) {
      const adresse = trouve.replace(/[.,;:!?)\]]+$/, "");
      if (!estPermise(adresse)) continue;
      paragraphe.append(...ecrire(contenu.slice(suite, index)), creerLien(nommerAdresse(adresse), adresse));
      suite = index + adresse.length;
    }
    paragraphe.append(...ecrire(contenu.slice(suite)));
    return paragraphe;
  }

  // Champ d'un commentaire, où « @ » nomme un participant. choisis : identifiants des personnes que le texte nomme déjà, pour distinguer deux personnes du même nom.
  function decrireTexte(nom, libelle, valeur = "", choisis = []) {
    const { participants, estEquipe } = decrire();
    return {
      nom, libelle, type: "texte", valeur, requis: true,
      ...(participants.length > 0 && { indication: t`@ pour s'adresser à un ${estEquipe ? "membre" : "participant"}`, completer: (saisie) => completerNoms(saisie, `${nom}-adresses`, participants, choisis) }),
    };
  }
  // Un nom seul n'est pas un commentaire. Retourne un message, ou undefined.
  const verifier = (contenu) => (couperNommes(contenu, decrire().participants.map(({ nom }) => nom)).every(({ texte: partie, estNomme }) => estNomme || partie.trim() === "") ? t("Le commentaire est vide") : undefined);
  const lireAdresses = (valeur) => (valeur ?? "").split("\n").filter(Boolean);

  const modifier = ({ id, texte: actuel, adresses }, ancre) => ouvrirFormulaire({
    ancre, titre: t("Modifier le commentaire"),
    champs: [decrireTexte("texte", t("Commentaire"), actuel, adresses)],
    enregistrer: ({ texte: nouveau, "texte-adresses": choisies }) => verifier(nouveau) ?? envoyer({ action: "modifier", id, texte: nouveau, destinataires: lireAdresses(choisies) }),
  });
  const supprimer = ({ id, nom }, ancre) => ouvrirFormulaire({
    ancre, titre: t("Supprimer le commentaire"), objet: { signe: "commentaire", nom: t`Commentaire de ${nom ?? ANCIEN_MEMBRE}` }, bouton: SUPPRIMER, danger: true, champs: [],
    effets: () => [{ texte: [t("Il ne pourra pas être restauré.")] }],
    enregistrer: () => envoyer({ action: "supprimer", id }),
  });

  // Sans serveur, seules les conversations que l'appareil conserve se modifient. estPrivee : antérieure au partage de la note. estEnvoyee : sur le serveur, pour une note hors projet.
  const estBloquee = ({ estPrivee, estEnvoyee }) => estHorsLigne(estEnvoyee ? undefined : decrire().projet) && !estPrivee;

  function creerCommentaire(commentaire, horsLigne) {
    const ligne = creer("li", "commentaire");
    if (commentaire.supprime) {
      ligne.append(creer("p", "vide", t("Commentaire supprimé")));
      return ligne;
    }
    const nom = commentaire.nom ?? ANCIEN_MEMBRE;
    const entete = creer("div", "auteur-commentaire");
    entete.append(creer("strong", "", nom));
    const { destinataires = [], nommes = [] } = commentaire;
    const autres = destinataires.filter((_, rang) => !nommes[rang]); // ceux que le texte ne nomme pas : commentaire plus ancien
    if (autres.length > 0) {
      entete.append(t(" à "), ...autres.flatMap((autre, rang) => [...(rang > 0 ? [", "] : []), creer("strong", "", autre ?? ANCIEN_MEMBRE)]));
    }
    const moment = creer("time", "", commentaire.enAttente ? t("en attente du serveur") : decrireMoment(commentaire.date));
    moment.dateTime = commentaire.date;
    entete.append(" ", moment, ...(commentaire.modification ? [creer("span", "", t(", modifié"))] : []));
    const corps = creer("div", "");
    corps.append(entete, creerTexte(commentaire.texte, nommes));
    ligne.append(creerPastilleMuette(nom), corps);
    if (commentaire.modifiable || commentaire.supprimable) {
      const actions = creerActions(t`Commentaire de ${nom}`);
      associerMenu(ligne, () => ({
        commandes: [
          ...(commentaire.modifiable ? [{ titre: MODIFIER, inactif: horsLigne, executer: () => modifier(commentaire, actions) }] : []),
          ...(commentaire.supprimable ? [{ titre: SUPPRIMER, inactif: horsLigne, executer: () => supprimer(commentaire, actions) }] : []),
        ],
      }));
      ligne.append(actions);
    }
    return ligne;
  }

  // Commentaires d'une version de la note, en lecture seulement.
  function creerLecture(lues) {
    const lecture = creer("section", "");
    lecture.id = "commentaires-version";
    const intitule = creer("header", "");
    intitule.append(creer("h2", "", t("Commentaires")));
    const zone = creer("div", "cadre-commentaires");
    zone.append(...lues.map(({ id, passage, resolution, estPrivee, commentaires }) => {
      const element = creer("article", "conversation");
      element.dataset.conversation = id;
      const mention = creer("p", "mention-resolue");
      if (resolution) mention.append(creerSigne("coche"), t`Résolue par ${resolution.nom ?? ANCIEN_MEMBRE}, ${decrireMoment(resolution.date)}`);
      const citation = creer("div", "citation-commentaire");
      if (passage) citation.append(creer("span", "", citer(passage)));
      const liste = creer("ol", "");
      liste.append(...commentaires.map((commentaire) => creerCommentaire({ ...commentaire, modifiable: false, supprimable: false }, true)));
      element.append(...(resolution ? [mention] : []), ...(estPrivee ? [creer("p", "mention-resolue", t("Visible par vous seulement"))] : []), ...(passage ? [citation] : []), liste);
      return element;
    }));
    lecture.append(intitule, zone);
    return lecture;
  }

  // Champ d'un commentaire, avec ses boutons. nomme : facultatif, participant que le texte nomme d'avance. ajouter({ texte, destinataires }, bouton) : retourne la promesse d'un message en cas de refus.
  // autre : facultatif, deuxième bouton d'envoi, { titre, inactif }. ajouter reçoit le bouton choisi, ou undefined pour le clavier.
  function creerSaisie({ libelle = t("Commentaire"), bouton, autre, nomme, ajouter, fermer }) {
    const nomTexte = `commentaire-${saisies += 1}`;
    const formulaire = creer("form", "saisie-commentaire");
    const champs = creer("div", "champs");
    champs.append(creerChamp(decrireTexte(nomTexte, libelle, nomme && `@${nomme.nom} `, nomme && [nomme.id])));
    const message = creer("p", "retard");
    message.role = "alert";
    champs.append(message);
    const principal = creer("button", "bouton principal", bouton);
    const boutons = creer("div", "boutons");
    const second = autre && creer("button", "bouton", autre.titre);
    if (second) second.disabled = autre.inactif;
    boutons.append(creerBouton("bouton annuler", t("Annuler"), fermer), ...(second ? [second] : []), principal);
    formulaire.append(champs, boutons);
    formulaire.addEventListener("input", () => { message.textContent = ""; });
    formulaire.addEventListener("keydown", (evenement) => {
      if (evenement.key === "Enter" && (evenement.metaKey || evenement.ctrlKey)) principal.click();
    });
    surveillerChamps(formulaire, [...(second ? [second] : []), principal]);
    let enCours = false;
    formulaire.addEventListener("submit", async (evenement) => {
      evenement.preventDefault();
      if (enCours) return;
      enCours = true;
      const valeurs = new FormData(formulaire);
      const destinataires = lireAdresses(valeurs.get(`${nomTexte}-adresses`));
      message.textContent = verifier(valeurs.get(nomTexte)) ?? await ajouter({ texte: valeurs.get(nomTexte), ...(destinataires.length > 0 && { destinataires }) }, Boolean(second) && evenement.submitter === second);
      enCours = false;
    });
    return formulaire;
  }
  function viser(saisie) {
    const champ = saisie.querySelector("textarea");
    champ.focus();
    champ.setSelectionRange(champ.value.length, champ.value.length); // après le nom écrit d'avance
  }

  // La première réponse attend que le serveur ait reçu le commentaire. Une conversation résolue se rouvre d'abord.
  const accepteReponse = ({ resolution, commentaires }) => !resolution && !commentaires.every((commentaire) => commentaire.enAttente);

  // Conversation affichée dans la fenêtre ou dans la section. actualiser() change les commentaires sans toucher à une réponse en cours d'écriture.
  // avecPassage : le passage cité précède les commentaires. dansVolet : une conversation résolue y est toujours dépliée, sous la mention « Résolue par ».
  function creerConversation(id, avecPassage, dansVolet) {
    const element = creer("article", "conversation");
    element.dataset.conversation = id;
    const citation = creer("div", "citation-commentaire");
    const liste = creer("ol", "");
    const pied = creer("div", "pied-conversation");
    // Une conversation résolue tient sur une ligne. Un clic affiche ses commentaires, comme sur GitHub.
    const resume = creerBouton("resume-conversation", "", () => {
      if (!depliees.delete(id)) depliees.add(id);
      empreinte = undefined;
      actualiser();
    });
    const mention = creer("p", "mention-resolue");
    const portee = creer("p", "mention-resolue", t("Visible par vous seulement"));
    portee.hidden = !conversations.find((autre) => autre.id === id).estPrivee;
    element.append(...(dansVolet ? [mention] : [resume]), portee, ...(avecPassage ? [citation] : []), liste, pied);
    let saisie;
    let empreinte;

    function actualiser() {
      const conversation = conversations.find((autre) => autre.id === id);
      const place = situer(conversation);
      const horsLigne = estBloquee(conversation);
      const nouvelle = JSON.stringify([conversation, Boolean(place), horsLigne, estCachee(conversation), conversation.commentaires.map(({ date }) => date && decrireMoment(date))]);
      if (nouvelle === empreinte) return;
      empreinte = nouvelle;
      const { resolution, passage } = conversation;
      const estRepliee = Boolean(resolution) && !dansVolet && !depliees.has(id);
      resume.hidden = mention.hidden = !resolution;
      if (resolution) {
        mention.replaceChildren(creerSigne("coche"), t`Résolue par ${resolution.nom ?? ANCIEN_MEMBRE}, ${decrireMoment(resolution.date)}`);
        resume.ariaExpanded = String(!estRepliee);
        resume.dataset.infobulle = t`Résolue ${decrireMoment(resolution.date)}`;
        resume.replaceChildren(creerSigne("coche"), creer("span", "sujet", passage ? citer(passage) : conversation.commentaires.find(({ supprime }) => !supprime).texte),
          creer("span", "precision", t`Résolue par ${resolution.nom ?? ANCIEN_MEMBRE}, ${compter(compterVisibles(conversation))}`),
          ...(estCachee(conversation) && place ? [creer("span", "etiquette", t("Masquée"))] : []), creerSigne(estRepliee ? "deplier" : "replier"));
      }
      for (const partie of [liste, pied]) partie.hidden = estRepliee;
      element.ariaLabel = t`Conversation, ${compter(compterVisibles(conversation))}`;
      liste.replaceChildren(...conversation.commentaires.map((commentaire) => creerCommentaire(commentaire, horsLigne)));
      if (avecPassage) {
        citation.hidden = !passage || (Boolean(resolution) && !dansVolet);
        const extrait = passage && citer(passage);
        citation.replaceChildren(...(!passage ? [] : place && !dansVolet ? [creerBouton("lien-passage", extrait, () => ouvrirPassage(id))] : [creer("span", "", extrait)]),
          ...(passage && !place ? [creer("span", "etiquette", t("Passage effacé"))] : []));
      }
      if (saisie) return;
      const { resoluble } = conversation;
      const basculer = creerBouton("bouton", resolution ? ROUVRIR : RESOUDRE, async (bouton) => {
        bouton.disabled = true;
        const refus = await envoyer({ action: resolution ? "rouvrir" : "resoudre", id });
        if (!refus) return;
        bouton.disabled = false;
        pied.append(creer("p", "retard", refus));
      });
      basculer.disabled = horsLigne;
      const masque = creerBouton("bouton", estCachee(conversation) ? AFFICHER : MASQUER, () => basculerMasque(id));
      masque.dataset.infobulle = t`${masque.textContent} dans le texte, pour vous seulement`;
      pied.replaceChildren(
        ...(!resolution && accepteReponse(conversation) ? [creerBouton("bouton", REPONDRE, repondre)] : []),
        ...(resoluble ? [basculer] : []),
        ...(resolution && place ? [masque] : []),
      );
      pied.hidden = estRepliee || pied.children.length === 0;
    }
    // La réponse nomme d'avance l'auteur du dernier commentaire adressé à la personne, s'il participe encore à la note.
    function trouverExpediteur() {
      const { expediteur } = conversations.find((autre) => autre.id === id).commentaires.findLast((commentaire) => commentaire.expediteur) ?? {};
      return decrire().participants.find((participant) => participant.id === expediteur);
    }
    function repondre() {
      if (saisie) return viser(saisie); // le texte en cours d'écriture demeure
      saisie = creerSaisie({
        libelle: t("Réponse"), bouton: REPONDRE, nomme: trouverExpediteur(),
        ...(conversations.find((autre) => autre.id === id).resoluble && { autre: { titre: REPONDRE_RESOUDRE, inactif: estBloquee(conversations.find((autre) => autre.id === id)) } }),
        async ajouter(contenu, estResolue) {
          const refus = await envoyer({ action: "ajouter", id: crypto.randomUUID(), conversation: id, ...contenu });
          if (refus) return refus;
          (volet?.element.contains(element) ? fermerVolet : fermer)();
          if (estResolue) signalerCommande(await envoyer({ action: "resoudre", id })); // la réponse est déjà envoyée : un refus s'affiche dans la page
          return "";
        },
        fermer,
      });
      pied.replaceChildren(saisie);
      viser(saisie);
    }
    function fermer() {
      saisie = undefined;
      empreinte = undefined;
      actualiser();
      pied.querySelector("button")?.focus();
    }
    actualiser();
    return { element, actualiser, repondre };
  }

  // Conversations d'un conteneur, dans l'ordre reçu. La fonction retournée les affiche, puis retourne une Map de celles qui sont présentes. Celles qui y sont déjà restent en place, avec une réponse en cours d'écriture.
  function creerSuite(element, avecPassage, dansVolet) {
    const presentes = new Map();
    return (ids) => {
      for (const id of presentes.keys()) if (!ids.includes(id)) presentes.delete(id);
      for (const id of ids) {
        if (presentes.has(id)) presentes.get(id).actualiser();
        else presentes.set(id, creerConversation(id, avecPassage, dansVolet));
      }
      const elements = ids.map((id) => presentes.get(id).element);
      if (elements.length !== element.children.length || elements.some((autre, rang) => autre !== element.children[rang])) element.replaceChildren(...elements);
      return presentes;
    };
  }

  // --- Fenêtre près d'un passage ---
  // Elle se ferme après l'envoi d'un commentaire ou d'une réponse. Après un refus, elle demeure ouverte avec le texte.

  function fermerVolet() {
    if (!volet) return;
    const { element } = volet;
    const avaitFocus = element.contains(document.activeElement);
    volet = undefined;
    element.remove();
    surligner();
    if (avaitFocus) surface.focus();
  }
  // Une conversation disparaît avec son passage pendant le défilement. Un commentaire en cours d'écriture et une fenêtre déplacée demeurent visibles.
  window.addEventListener("scroll", () => {
    if (!volet) return;
    const { element, lireCoins } = volet;
    const coins = lireCoins();
    const estVisible = !coins || surface.contient(document.elementFromPoint(coins.left + 1, coins.bottom - 4));
    element.classList.toggle("hors-vue", !estVisible && !estDeplacee(element) && !element.querySelector("form"));
  }, { passive: true });
  // Échap ferme d'abord la liste des participants, si elle est ouverte.
  document.addEventListener("keydown", ({ key }) => {
    if (key === "Escape" && volet && !document.querySelector(":is(.propositions, .liste-ouverte):popover-open, dialog[open]")) fermerVolet();
  });

  // lirePlace() : place actuelle du passage dans le texte. La fenêtre la suit pendant le défilement et la frappe des autres.
  // extrait : passage cité dans le titre, facultatif. Le titre demeure sur une ligne : l'extrait est coupé avant le guillemet fermant (projet.css).
  function ouvrirVolet(action, extrait, lirePlace) {
    fermerVolet();
    const element = creer("section", "volet formulaire");
    element.popover = "manual"; // un clic ailleurs ne ferme pas la fenêtre : le texte saisi serait perdu
    const titre = element.ariaLabel = extrait ? nommerFenetre(action, extrait) : action;
    const { entete, croix } = creerEntete(titre);
    if (extrait) {
      const [avant, apres] = nommerFenetre(action, "\n").split("\n");
      const intitule = entete.querySelector("h2");
      intitule.className = "titre-passage";
      intitule.replaceChildren(creer("span", "", avant), creer("span", "passage-cite", extrait), creer("span", "", apres));
    }
    croix.addEventListener("click", fermerVolet);
    const corps = creer("div", "corps-volet");
    element.append(entete, corps);
    document.body.append(element);
    const lireCoins = () => {
      const place = lirePlace();
      return place ? surface.lireCoins(place) : undefined;
    };
    volet = { element, corps, ids: [], choisi: null, lireCoins };
    volet.ajuster = placer(element, { closest: () => null, checkVisibility: () => Boolean(lireCoins()), getBoundingClientRect: lireCoins });
    rendreDeplacable(element, entete, volet.ajuster);
    return volet;
  }

  // Écrit un commentaire. ici : position du clic droit, { x, y }, ou undefined pour une commande du menu de l'application.
  function commenter(ici) {
    if (!decrire().estOffert || !surface) return;
    const passage = surface.choisir(ici);
    if (!passage) {
      commenterNote();
      return;
    }
    const decrit = decrirePassage(texte, passage);
    const ouvert = ouvrirVolet(COMMENTER, lireCitation(decrit.citation), () => situerPassage(texte, decrit));
    ouvert.choisi = decrit;
    surface.deselectionner(); // la sélection cacherait le surlignage
    const id = crypto.randomUUID();
    const saisie = creerSaisie({
      bouton: COMMENTER, fermer: fermerVolet,
      async ajouter(contenu) {
        const refus = await envoyer({ action: "ajouter", id, passage: decrit, ...contenu });
        if (!refus && volet === ouvert) fermerVolet();
        return refus;
      },
    });
    ouvert.corps.append(saisie);
    surligner();
    viser(saisie);
  }

  // Affiche les conversations d'une bulle. Un deuxième clic sur la bulle ferme la fenêtre.
  function ouvrirConversations(ids) {
    const connues = ids.filter((id) => conversations.some((autre) => autre.id === id));
    if (connues.length === 0) return;
    // Plusieurs conversations : chacune cite déjà son passage.
    const extrait = connues.length === 1 && lireCitation(conversations.find((autre) => autre.id === connues[0]).passage.citation);
    const ouvert = ouvrirVolet(t("Commentaires"), extrait, () => situer(conversations.find((autre) => autre.id === connues[0]) ?? {}));
    ouvert.ids = connues;
    ouvert.actives = listerActives(connues);
    ouvert.montrer = creerSuite(ouvert.corps, connues.length > 1, true);
    ouvert.montrer(connues);
    surligner();
    marquerLues();
    ouvert.element.querySelector(".pied-conversation button")?.focus({ preventScroll: true });
  }
  const estAffichee = (ids) => volet?.ids.toSorted().join() === ids.toSorted().join(); // l'ordre d'une bulle change quand une conversation est résolue ou rouverte
  const basculerBulle = (ids) => (ids.length > 0 && estAffichee(ids) ? fermerVolet() : ouvrirConversations(ids));
  // Clic droit sur une bulle : les boutons de sa fenêtre. Une bulle de plusieurs conversations n'a pas de commande : sa fenêtre s'ouvre, pour en choisir une.
  function lireMenuBulle(ids) {
    const conversation = ids.length === 1 && conversations.find((autre) => autre.id === ids[0]);
    if (!conversation) return [];
    const { id, resoluble, resolution } = conversation;
    return [
      ...(accepteReponse(conversation) ? [{ titre: REPONDRE, executer() {
        if (!estAffichee([id])) ouvrirConversations([id]);
        volet?.montrer([id]).get(id).repondre();
      } }] : []),
      ...(resoluble ? [{ titre: resolution ? ROUVRIR : RESOUDRE, inactif: estBloquee(conversation), executer: async () => signalerCommande(await envoyer({ action: resolution ? "rouvrir" : "resoudre", id })) }] : []),
      ...(resolution ? [{ titre: MASQUER, executer: () => basculerMasque(id) }] : []),
    ];
  }

  const preparerBulle = (bouton, ids) => associerMenu(bouton, () => {
    const commandes = lireMenuBulle(ids);
    return commandes.length > 0 ? { commandes } : { ouvrir: () => basculerBulle(ids) };
  });

  // Montre une conversation à son passage, ou dans la section si elle n'en a plus ou si elle est masquée.
  function ouvrirPassage(id) {
    const conversation = conversations.find((autre) => autre.id === id);
    const place = conversation && !estCachee(conversation) && situer(conversation);
    if (place) {
      surface.atteindre(place.from);
      requestAnimationFrame(() => ouvrirConversations([id]));
      return;
    }
    if (conversation?.resolution) {
      resoluesVisibles = true;
      depliees.add(id);
      afficherSection();
    }
    (section.querySelector(`[data-conversation="${CSS.escape(id)}"]`) ?? section).scrollIntoView({ block: "center" });
  }

  // --- Surlignage du texte ---

  function surligner() {
    if (!surface) return;
    const passages = conversations.filter((conversation) => !estCachee(conversation)).flatMap((conversation) => {
      const place = situer(conversation);
      return place ? [{ id: conversation.id, ...place, nombre: compterVisibles(conversation), estResolue: Boolean(conversation.resolution), estNonLue: nonLues.has(conversation.id) }] : [];
    });
    surface.surligner({ passages, choisi: volet?.choisi ? situerPassage(texte, volet.choisi) : null, ouvertes: volet?.ids ?? [] });
  }

  // --- Section sous la note ---

  const titre = creer("h2", "", t("Commentaires"));
  const compteur = creer("span", "compteur");
  titre.append(" ", compteur);
  const entete = creer("header", "");
  entete.append(titre);
  const saisieNote = creer("div", "conversation");
  saisieNote.hidden = true;
  const [zoneOuvertes, zoneResolues] = [creer("div", "conversations"), creer("div", "conversations")];
  const suite = creerBouton("suite", "", () => {
    resoluesVisibles = true;
    afficherSection();
  });
  const cadre = creer("div", "cadre-commentaires"); // un seul cadre : les conversations y sont séparées par un filet, comme les lignes d'une liste
  cadre.append(saisieNote, zoneOuvertes, zoneResolues);
  section.append(entete, cadre, suite);
  const montrerOuvertes = creerSuite(zoneOuvertes, true);
  const montrerResolues = creerSuite(zoneResolues, true);

  // Commente la note entière.
  function commenterNote() {
    fermerVolet();
    const fermer = () => {
      saisieNote.hidden = true;
      saisieNote.replaceChildren();
      afficherSection();
      surface?.focus();
    };
    if (saisieNote.hidden) {
      saisieNote.replaceChildren(creerSaisie({
        bouton: COMMENTER, fermer,
        async ajouter(contenu) {
          const refus = await envoyer({ action: "ajouter", id: crypto.randomUUID(), ...contenu });
          if (!refus) fermer();
          return refus;
        },
      }));
      saisieNote.hidden = false;
      afficherSection();
    }
    viser(saisieNote);
    saisieNote.scrollIntoView({ block: "nearest" });
  }

  // La note entière d'abord, puis les passages dans l'ordre du texte, puis ceux qui ont été effacés.
  function afficherSection() {
    const { estOffert } = decrire();
    section.hidden = !estOffert || (conversations.length === 0 && saisieNote.hidden); // sans commentaire, la section n'occupe aucune place
    if (!estOffert) return;
    const lireRang = (conversation) => (conversation.passage ? situer(conversation)?.from ?? Infinity : -1);
    const ouvertes = listerOuvertes().map((conversation) => [conversation, lireRang(conversation)]).sort((a, b) => (a[1] === b[1] ? 0 : a[1] - b[1])).map(([{ id }]) => id);
    const resolues = conversations.filter(({ resolution }) => resolution).map(({ id }) => id);
    const nombre = compterOuvertes();
    compteur.textContent = nombre;
    compteur.hidden = nombre === 0;
    montrerOuvertes(ouvertes);
    suite.hidden = resoluesVisibles || resolues.length <= RESOLUES_VISIBLES;
    suite.textContent = t`Afficher les ${resolues.length} conversations résolues`;
    montrerResolues(resoluesVisibles ? resolues : resolues.slice(0, RESOLUES_VISIBLES));
  }

  function afficher() {
    if (volet?.montrer) {
      // Une conversation qui vient d'être résolue, masquée ou supprimée quitte sa fenêtre. Une conversation déjà résolue à l'ouverture y demeure, et peut y être rouverte.
      const { ids, actives } = volet;
      const restantes = ids.filter((id) => conversations.some((autre) => autre.id === id && !estCachee(autre) && !(autre.resolution && actives.includes(id))));
      volet.actives = listerActives(restantes);
      if (restantes.length === 0) fermerVolet();
      else volet.montrer(volet.ids = restantes);
    }
    afficherSection();
    surligner();
  }

  // Les positions sont lues de nouveau dans le texte partagé après la dernière lettre : un passage a pu être effacé, ou remis.
  let attente;
  const suivreTexte = ({ docChanged, geometryChanged }) => {
    if (geometryChanged || docChanged) requestAnimationFrame(() => volet?.ajuster());
    if (!docChanged) return;
    clearTimeout(attente);
    attente = setTimeout(afficher, 300);
  };

  return {
    charger, marquerLues, commenter, commenterNote, ouvrirPassage, creerLecture, compter: compterOuvertes, estOfferte: () => decrire().estOffert,
    bulle: { ouvrir: basculerBulle, preparer: preparerBulle },
    actualiser: () => (decrire().estOffert ? afficher() : afficherSection()),
    // Réglages de l'éditeur de la note affichée.
    creerReglages(recu) {
      texte = recu;
      return [surlignage(basculerBulle, preparerBulle), EditorView.updateListener.of(suivreTexte)];
    },
    relier(nouvelle) {
      surface = nouvelle;
      afficher();
    },
  };
}
