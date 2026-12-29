// Copie d'avance des notes : chaque note des projets de la personne est conservée sur l'ordinateur, sans être ouverte.
// Dans l'autre sens, le texte écrit sans serveur, ou dans un autre logiciel, est envoyé.
// Une note ouverte est laissée à sa fenêtre : deux liens vers un même fichier .md se nuiraient.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmdirSync, rmSync } from "node:fs";
import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider";
import * as Y from "yjs";
import { remplacerFichier } from "../server/conservation.js";
import { A_RELIRE, decrireCopie } from "../shared/avis.js";
import { EQUIPE, estEspaceVisible, MANDAT, PARTAGEE, VISIBLES } from "../shared/espace.js";
import { relierFichier } from "./fichier.js";
import { situerRegistre, situerVersion, situerVersions } from "../server/fichiers-internes.js";
import { transformer } from "./liste.js";
import { estCheminValide } from "../shared/notes.js";
import { nommerTitreComplet } from "../shared/types.js";

const DELAI = 10_000; // attente la plus longue d'une réponse du serveur

function lireDocument(etat) {
  const document = new Y.Doc();
  if (etat) Y.applyUpdate(document, etat);
  return document;
}
const lireTexte = (document) => document.getText("contenu").toString();
// Vrai si le document contient déjà tout le texte et toutes les suppressions de l'état.
const contient = (document, etat) => Y.snapshotContainsUpdate(Y.snapshot(document), etat);

// Attend qu'une condition soit remplie. Vérifiée à chaque évènement de la connexion.
function attendre(connexion, evenements, estRemplie) {
  return new Promise((resoudre, rejeter) => {
    const minuterie = setTimeout(() => finir(rejeter, new Error("Serveur sans réponse")), DELAI);
    const verifier = () => estRemplie() && finir(resoudre);
    const refuser = () => finir(rejeter, new Error("Accès refusé"));
    function finir(action, valeur) {
      clearTimeout(minuterie);
      for (const evenement of evenements) connexion.off(evenement, verifier);
      connexion.off("authenticationFailed", refuser);
      action(valeur);
    }
    for (const evenement of evenements) connexion.on(evenement, verifier);
    connexion.on("authenticationFailed", refuser);
    verifier();
  });
}

// dossiers et bases : fichiers .md et fichiers internes de la personne (voir noms.js). estOuverte(id) : la note est affichée dans une fenêtre.
// jeter(chemin) : place un fichier dans la corbeille de l'ordinateur. surChangement() : un avis ou une annonce est à afficher.
export function ouvrirCopies({ dossiers, bases, serveur, lireAdresse = () => serveur, jeton, noms, estOuverte, jeter, surChangement }) {
  // lireAdresse() : adresse actuelle du serveur, s'il a été déplacé.
  // Forme de copies.json : { adresse du serveur: { identifiant: { enregistrement, empreinte, avis } } }.
  // enregistrement : date de la note sur le serveur. empreinte : celle du texte commun au serveur et au fichier .md.
  const chemin = situerRegistre(bases, "copies");
  const serveurs = lireSuivi();
  const suivi = serveurs[serveur] ??= {};
  const annonces = [];

  // Un suivi absent ou abîmé est vide : les notes sont copiées de nouveau.
  function lireSuivi() {
    try {
      return JSON.parse(readFileSync(chemin, "utf8")) ?? {};
    } catch {
      return {};
    }
  }
  const conserver = () => remplacerFichier(chemin, JSON.stringify(serveurs, null, 2));

  const lireFichiers = (note) => ({ md: dossiers.situer(note), yjs: situerVersion(bases, note) });
  const calculerEmpreinte = (texte) => createHash("sha256").update(texte).digest("hex");
  // Empreinte du texte d'un fichier. attendue : retournée si le fichier contient la version commune, même quand un de ses liens est écrit d'une façon inhabituelle.
  function lireEmpreinte(note, attendue) {
    const texte = dossiers.lire(note);
    if (texte === null) return null;
    const empreinte = calculerEmpreinte(texte);
    const { yjs } = lireFichiers(note);
    return empreinte === attendue || !existsSync(yjs) ? empreinte : calculerEmpreinte(dossiers.lire(note, lireTexte(lireDocument(readFileSync(yjs)))));
  }

  function estAJour(note, { id, enregistrement }) {
    const { yjs } = lireFichiers(note);
    const connue = suivi[id];
    return Boolean(connue) && connue.enregistrement === enregistrement && existsSync(yjs) && lireEmpreinte(note, connue.empreinte) === connue.empreinte;
  }

  // Compare la note du serveur et le fichier .md, puis écrit le résultat. Retourne les avis à afficher à l'ouverture de la note.
  // S'exécute sans interruption : aucune fenêtre ne peut ouvrir la note pendant ce temps.
  function rapprocher(note, document, modifiable) {
    const { yjs } = lireFichiers(note);
    const partage = Y.encodeStateAsUpdate(document);
    const avis = [];
    const lien = relierFichier(dossiers.acceder(note), yjs, () => {});
    const ouvrir = () => {
      const { etat, copie } = lien.ouvrir(modifiable, partage);
      if (copie) avis.push(decrireCopie(copie));
      return etat;
    };
    try {
      const etat = ouvrir();
      const aEnvoyer = Boolean(etat) && !contient(document, etat);
      if (aEnvoyer && modifiable) {
        if (!contient(lireDocument(etat), partage)) avis.push(A_RELIRE);
        Y.applyUpdate(document, etat);
      } else if (aEnvoyer) {
        // Le droit est passé à « lecture » : le texte jamais envoyé devient une copie datée.
        const refuse = lireDocument(partage);
        Y.applyUpdate(refuse, etat);
        lien.separer(lireTexte(refuse));
        ouvrir();
      }
      lien.ecrire(lireTexte(document), Y.encodeStateAsUpdate(document));
    } finally {
      lien.fermer();
    }
    return avis;
  }

  async function copier(prise, projet, note, { id, enregistrement }) {
    const document = new Y.Doc();
    const connexion = new HocuspocusProvider({ websocketProvider: prise, name: `${projet.id}/${id}`, document, token: jeton });
    try {
      connexion.attach();
      await attendre(connexion, ["synced"], () => connexion.synced);
      if (estOuverte(id)) return false;
      const avis = rapprocher(note, document, connexion.authorizedScope === "read-write");
      const empreinte = calculerEmpreinte(lireTexte(document));
      await attendre(connexion, ["unsyncedChanges"], () => !connexion.hasUnsyncedChanges);
      // Un avis reste jusqu'à l'ouverture de la note.
      const { avis: anciens = [], empreinte: ancienne } = suivi[id] ?? {};
      suivi[id] = { enregistrement, empreinte, avis: [...new Set([...anciens, ...avis])] };
      conserver();
      return avis.length > 0 || empreinte !== ancienne; // une page affiche les liens des copies
    } finally {
      connexion.destroy();
      document.destroy();
    }
  }

  const estRecue = (note, empreintes, connue) => empreintes.includes(lireEmpreinte(note, connue));
  // Titres des notes dont le serveur n'a peut-être pas reçu tout le texte : leur retrait en conserve une copie datée. Une note modifiée depuis sa dernière copie en fait partie, même si sa page l'a envoyée.
  const listerNonEnvoyees = () => noms.lister()
    .filter((id) => !noms.estPartagee(id) && existsSync(lireFichiers(noms.lireNom(id)).md) && !estRecue(noms.lireNom(id), [suivi[id]?.empreinte], suivi[id]?.empreinte))
    .map((id) => nommerTitreComplet({ nom: noms.lireNom(id) }));

  // Retire une note de l'ordinateur. Un texte jamais envoyé reste dans le dossier, sous un nom daté.
  // empreintes : celles des textes que le serveur a reçus. Retourne { jetee } ou { copie }, où copie est le nom de la copie datée.
  // estVisible : copie de la note personnelle d'un autre membre. Elle est effacée sans passer par la corbeille, où son texte demeurerait lisible.
  async function retirerNote(id, empreintes, estVisible = false) {
    const note = noms.lireNom(id);
    const { md, yjs } = lireFichiers(note);
    const resultat = {};
    if (!noms.estPartagee(id)) {
      if (existsSync(md) && !estRecue(note, empreintes, suivi[id]?.empreinte)) {
        resultat.copie = noms.mettreDeCote(note);
        rmSync(lireFichiers(resultat.copie).yjs, { force: true });
      } else if (existsSync(md)) {
        if (estVisible) rmSync(md);
        else await jeter(md);
        resultat.jetee = true;
      }
      rmSync(yjs, { force: true });
    }
    noms.oublier(id);
    delete suivi[id];
    conserver();
    return resultat;
  }

  // Retire les notes que le serveur a retirées : fusionnées, leur texte est dans une autre note. Supprimées, dans la corbeille du serveur.
  async function retirerDisparues(projets) {
    let change = false;
    const disparues = projets.flatMap(({ fusions = [], suppressions = [] }) => [
      ...fusions.map((fusion) => ({ ...fusion, raison: "a été fusionnée avec une autre" })),
      ...suppressions.map((suppression) => ({ ...suppression, raison: "a été supprimée" })),
    ]);
    for (const { id, empreinte, raison } of disparues) {
      const note = noms.lireNom(id);
      if (!note || estOuverte(id)) continue;
      const { copie } = await retirerNote(id, [empreinte, suivi[id]?.empreinte]);
      if (!copie) continue;
      annonces.push(`La note « ${dossiers.nommer(note)} » ${raison}. Votre texte qui n'a pas été envoyé est conservé dans « ${dossiers.nommer(copie)}.md ».`);
      change = true;
    }
    return change;
  }

  // Retire de l'ordinateur les notes d'un projet dont la personne n'est plus membre.
  // estSupprime : le projet est supprimé. Une page le dit déjà à la personne qui l'a supprimé, et une notification, aux autres.
  // empreintes : celle du dernier texte que le serveur a reçu pour chaque note d'un projet supprimé. Une note affichée jusque-là a changé depuis sa dernière copie.
  // depart : la personne n'est plus dans l'équipe, ou « groupe » si le groupe est supprimé. La page le dit une fois : seul un texte conservé est annoncé, au lieu de chaque projet.
  async function retirer(projet, { nom, sorte = "projet", estSupprime = false, empreintes = {} }, ids, depart) {
    const conservees = [];
    const titres = ids.map((id) => nommerTitreComplet({ nom: noms.lireNom(id) })); // avant leur retrait
    let jetees = 0;
    for (const id of ids) {
      if (estOuverte(id)) continue; // à la prochaine vérification
      const { copie, jetee } = await retirerNote(id, [empreintes[id], suivi[id]?.empreinte], sorte === VISIBLES);
      if (copie) conservees.push(`« ${dossiers.nommer(copie)}.md »`);
      if (jetee) jetees += 1;
    }
    try {
      rmdirSync(situerVersions(bases, projet)); // seulement s'il est vide
    } catch { /* le dossier contient d'autres fichiers */ }
    dossiers.retirer(projet);
    if (jetees + conservees.length === 0) return false;
    if (((depart || estSupprime) && conservees.length === 0) || sorte === VISIBLES) return true; // personne n'a perdu un accès : un autre membre ne montre plus ses notes
    const estSeule = sorte === PARTAGEE || (sorte === MANDAT && jetees <= 1); // un mandat contient parfois des ressources, et une note partagée est seule dans son espace
    const annonce = [
      estSupprime ? `Le ${sorte} « ${nom} » a été supprimé.` : sorte === EQUIPE ? "Vous n'avez plus accès aux notes du groupe." : sorte === PARTAGEE ? `Vous n'avez plus accès à la note « ${titres[0]} ».` : `Vous n'avez plus accès au ${sorte} « ${nom} ».`,
      ...(jetees > 0 && !estSupprime ? [`${estSeule ? "Son texte est supprimé" : "Ses notes sont supprimées"} de cet appareil${depart === "groupe" ? "" : `, mais ${estSeule ? "demeure" : "demeurent"} sur le serveur`}.`] : []),
      ...(conservees.length > 0 ? [`Votre texte qui n'a pas été envoyé est conservé dans ${conservees.join(", ")}.`] : []),
    ].join(" ");
    if (!annonces.includes(annonce)) annonces.push(annonce); // une note ouverte est retirée plus tard que les autres
    return true;
  }

  // Conserve sous un nom daté une note que le serveur a refusé de créer.
  function abandonner(id) {
    const note = noms.lireNom(id);
    const copie = noms.mettreDeCote(note);
    rmSync(lireFichiers(copie).yjs, { force: true });
    noms.oublier(id);
    annonces.push(`Le serveur a refusé la nouvelle note « ${dossiers.nommer(note)} ». Son texte est conservé dans « ${dossiers.nommer(copie)}.md ».`);
  }

  // Vérifie toutes les notes. projets : liste reçue du serveur. connus : chaque projet de la liste précédente, d'après son identifiant : { nom, sorte, estSupprime }, où sorte est absente, « mandat », « equipe » ou « partagee ».
  async function verifier(projets, connus, depart) {
    let change = false;
    const retires = Map.groupBy(noms.lister().filter((id) => !projets.some((projet) => noms.lireNom(id).startsWith(`${projet.id}/`))),
      (id) => noms.lireNom(id).split("/")[0]);
    for (const [projet, ids] of retires) {
      try {
        change = await retirer(projet, connus.get(projet) ?? { nom: projet }, ids, depart) || change;
      } catch (erreur) {
        console.error(`Copies non retirées de ${projet} :`, erreur.message); // nouvelle tentative à la prochaine vérification
      }
    }
    // La personne ne participe plus à un projet, mais sa note reste visible : les autres notes sont retirées de l'ordinateur. Une note qu'un autre membre ne montre plus l'est aussi.
    for (const projet of projets.filter(({ participe, droit }) => participe === false && droit === "lecture")) {
      const ids = noms.lister().filter((id) => noms.lireNom(id).startsWith(`${projet.id}/`) && !projet.notes.some((note) => note.id === id));
      for (const id of ids.filter((note) => !estOuverte(note))) {
        const note = noms.lireNom(id);
        const { copie } = await retirerNote(id, [suivi[id]?.empreinte], estEspaceVisible(projet));
        if (copie && !estEspaceVisible(projet)) annonces.push(`Vous ne participez plus au projet « ${projet.nom} ». Votre texte de « ${dossiers.nommer(note)} », qui n'a pas été envoyé, est conservé dans « ${dossiers.nommer(copie)}.md ».`);
        change = true;
      }
    }
    // Notes du groupe que le propriétaire ne montre plus aux autres membres. Elles demeurent sur le serveur, et reviennent si l'accès est rétabli.
    for (const { inaccessibles = [] } of projets) {
      for (const id of inaccessibles.filter((autre) => noms.lireNom(autre) && !estOuverte(autre))) {
        const note = noms.lireNom(id);
        const { copie } = await retirerNote(id, [suivi[id]?.empreinte], true);
        if (copie) annonces.push(`Vous n'avez plus accès à la note « ${dossiers.nommer(note)} ». Votre texte qui n'a pas été envoyé est conservé dans « ${dossiers.nommer(copie)}.md ».`);
        change = true;
      }
    }
    try {
      change = await retirerDisparues(projets) || change;
    } catch (erreur) {
      console.error("Notes fusionnées ou supprimées non retirées :", erreur.message);
    }

    // Un serveur d'une version antérieure ne donne pas la date d'enregistrement : ses notes ne sont copiées qu'à l'ouverture.
    const aCopier = projets.flatMap((projet) => projet.notes
      .filter(({ enregistrement }) => enregistrement !== undefined)
      .map((description) => ({ projet, description, note: `${projet.id}/${description.nom}` })))
      .filter(({ description, note }) => estCheminValide(note) && noms.lireNom(description.id) === note
        && !estOuverte(description.id) && !estAJour(note, description));
    if (aCopier.length === 0) return change;

    const prise = new HocuspocusProviderWebsocket({ url: `${lireAdresse()}/?copie`, maxAttempts: 1 });
    try {
      for (const { projet, description, note } of aCopier) {
        if (estOuverte(description.id)) continue;
        try {
          change = await copier(prise, projet, note, description) || change;
        } catch (erreur) {
          console.error(`${note} : copie non terminée,`, erreur.message);
          if (prise.status !== "connected") break; // coupure : le reste attend la prochaine vérification
        }
      }
    } finally {
      prise.destroy();
    }
    return change;
  }

  // Une seule vérification à la fois. Une demande reçue entre-temps est traitée ensuite, avec la liste la plus récente.
  let enCours;
  let suivante;
  function synchroniser(projets, connus = new Map(), depart = false) {
    suivante = { projets, connus, depart };
    enCours ??= (async () => {
      while (suivante) {
        const demande = suivante;
        suivante = undefined;
        if (await verifier(demande.projets, demande.connus, demande.depart)) surChangement();
      }
    })().catch((erreur) => console.error("Copies :", erreur)).finally(() => { enCours = undefined; });
    return enCours;
  }

  // Ajoute à la liste des projets les avis de leurs notes et les annonces.
  const completer = (liste) => ({
    ...transformer(liste, (projet) => ({ ...projet, notes: projet.notes.map((note) => ({ ...note, aRelire: Boolean(suivi[note.id]?.avis.length) })) })),
    annonces,
  });

  // Retourne les avis d'une note qui s'ouvre, puis les efface.
  function prendreAvis(id) {
    const avis = suivi[id]?.avis ?? [];
    if (avis.length > 0) {
      suivi[id].avis = [];
      conserver();
    }
    return avis.join(" ");
  }

  // Texte de la note conservé sur l'ordinateur, y compris celui qui n'est pas encore envoyé, ou null.
  function lire(id) {
    const note = noms.lireNom(id);
    return note ? dossiers.lire(note) : null;
  }

  return { synchroniser, listerNonEnvoyees, completer, prendreAvis, lire, abandonner };
}
