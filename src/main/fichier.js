// Lien entre la note partagée et son fichier .md. S'exécute dans le processus principal.
import { existsSync, mkdirSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import * as Y from "yjs";
import { ecrireCopie } from "../shared/langue-groupe.js";
import { integrer } from "../shared/fusion.js";

const lire = (chemin, encodage) => (existsSync(chemin) ? readFileSync(chemin, encodage) : null);
// Fichier dont le texte est celui de la note, sans aucun lien à traduire.
const ouvrirAcces = (chemin) => ({ chemin, lire: () => lire(chemin, "utf8"), ecrire: (texte) => writeFileSync(chemin, texte), versDisque: (texte) => texte });

function texteDe(etat) {
  const note = new Y.Doc();
  Y.applyUpdate(note, etat);
  return note.getText("contenu").toString();
}

// Vrai si l'état contient déjà tout le texte et toutes les suppressions de l'autre.
function contient(etat, autre) {
  const note = new Y.Doc();
  Y.applyUpdate(note, etat);
  return Y.snapshotContainsUpdate(Y.snapshot(note), autre);
}

// fichier : accès au fichier .md de la note (voir dossiers.js), ou son chemin.
// cheminBase : dernière version commune au fichier et à la note, au format Yjs.
// surModification : appelée après une modification externe, avec l'état à fusionner
//                   ou, en lecture seule, avec le nom de la copie.
export function relierFichier(fichier, cheminBase, surModification) {
  const acces = typeof fichier === "string" ? ouvrirAcces(fichier) : fichier;
  let connu = null; // dernier texte du fichier lu ou écrit par l'application
  let base = null;
  let modifiable = false;
  let ouvert = false;
  let surveillance;
  let minuterie;

  mkdirSync(dirname(acces.chemin), { recursive: true });
  mkdirSync(dirname(cheminBase), { recursive: true });

  function conserverBase(etat) {
    base = etat;
    writeFileSync(cheminBase, etat);
  }

  // Écrit une copie datée à côté du fichier, pour ne perdre aucun texte.
  function conserverCopie(contenu) {
    const date = new Date().toLocaleString("sv-SE").replace(/:(\d+):(\d+)/, " h $1 min $2");
    const { chemin } = acces;
    const nommer = (rang) => `${basename(chemin, ".md")}${ecrireCopie(`${date}${rang > 1 ? `, ${rang}` : ""}`)}.md`;
    let rang = 1;
    while (existsSync(join(dirname(chemin), nommer(rang)))) rang += 1;
    const nom = nommer(rang);
    writeFileSync(join(dirname(chemin), nom), acces.versDisque(contenu));
    return { copie: nom };
  }

  // Traite un texte du fichier que l'application n'a pas écrit.
  function reprendre(contenu) {
    connu = contenu;
    if (!modifiable) return conserverCopie(contenu);
    conserverBase(integrer(base, contenu));
    return { etat: base };
  }

  // Relit le fichier. Un fichier supprimé ne vide pas la note.
  function verifier() {
    const contenu = acces.lire(connu);
    if (contenu === null || contenu === connu) return false;
    surModification(reprendre(contenu));
    return true;
  }

  function surveiller() {
    surveillance = watch(dirname(acces.chemin), () => {
      clearTimeout(minuterie);
      minuterie = setTimeout(verifier, 200); // laisse l'autre logiciel finir d'écrire
    });
  }

  // Compare le fichier et la note à l'ouverture, puis surveille le fichier.
  function ouvrir(droitComplet, etatNote) {
    modifiable = droitComplet;
    base = lire(cheminBase);
    const texteNote = texteDe(etatNote);
    connu = acces.lire(base && texteDe(base), texteNote);
    fermer();
    ouvert = true;
    surveiller();

    if (connu === null || connu === texteNote) return { etat: base };
    if (base) return connu === texteDe(base) ? { etat: base } : { etat: base, ...reprendre(connu) };
    // Sans version commune, une note déjà remplie a priorité et le fichier est copié.
    return texteNote === "" ? reprendre(connu) : conserverCopie(connu);
  }

  // Écrit la note, sauf si le fichier contient une modification externe encore non lue.
  // Une autre page a pu écrire un texte que cet état ne contient pas encore : les deux sont réunis.
  // Retourne l'état écrit s'il contient du nouveau texte, à transmettre aux autres pages de la note.
  function ecrire(contenu, etat) {
    if (!ouvert || verifier()) return null; // avant la lecture du fichier, son texte serait perdu
    const apporte = !base || !contient(base, etat);
    const complet = !base || contient(etat, base);
    const reuni = complet ? etat : Y.mergeUpdates([base, etat]);
    const texte = complet ? contenu : texteDe(reuni);
    if (texte !== acces.lire(texte)) acces.ecrire(texte);
    connu = texte;
    conserverBase(reuni);
    return apporte ? reuni : null;
  }

  // Le serveur a refusé une partie du texte, qui ne sera jamais dans la note partagée. Le fichier conserve ce texte,
  // mais sans version commune : à la prochaine ouverture, il devient une copie datée et le fichier reçoit la note partagée.
  function separer(contenu) {
    const actuel = acces.lire(connu, contenu);
    if (actuel !== null && actuel !== connu && actuel !== contenu) conserverCopie(actuel); // modification externe non lue
    acces.ecrire(contenu);
    rmSync(cheminBase, { force: true });
    fermer();
    ouvert = false; // une écriture encore en route remettrait la version commune
  }

  function fermer() {
    clearTimeout(minuterie);
    surveillance?.close();
  }

  // Le dossier de la note va changer de nom, puis il a changé (voir dossiers.js). Un texte écrit entre-temps par un autre logiciel est lu.
  function reprendreSuivi() {
    if (!ouvert) return;
    surveiller();
    verifier();
  }

  return { ouvrir, ecrire, separer, fermer, suspendre: fermer, reprendre: reprendreSuivi };
}
