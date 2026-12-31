// Things : projet créé dans l'application Things de ce Mac, par AppleScript (https://culturedcode.com/things/support/articles/4562654/). Aucun compte n'est relié à Portulan, et aucun jeton n'est nécessaire.
// Le projet demeure propre à la personne : son lien n'est jamais écrit dans la note. Il est dans integrations.json, sur cet appareil, comme celui de iCloud Drive.
// Forme : { things, projetsThings: { [projet]: { id, nom, echeance, etat } } }. things : vrai si la personne a activé l'intégration. id : celui que Things donne. nom, echeance et etat : dernières valeurs transmises.
// Portulan transmet seulement ce qui change dans la note : un titre ou une échéance modifiés dans Things y demeurent jusque-là.
import { t } from "../shared/langue.js";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { estDate } from "../shared/suivi.js";
import { estArchiveSuivi, estPresent, trouverEtat } from "../shared/listes-equipe.js";
import { simplifier } from "../shared/notes.js";

const [OUVERT, TERMINE, ANNULE] = ["open", "completed", "canceled"]; // termes d'AppleScript dans Things
const [ABSENT, TACHES] = ["absent", "taches"]; // réponses de SUIVRE
const DELAI = 60_000; // macOS demande l'autorisation à la personne la première fois

// Une date passe par « current date » : un texte serait lu selon la langue de l'ordinateur. Le jour 1 évite un mois trop court.
const LIRE_DATE = `on lireDate(texte)
  set resultat to current date
  set time of resultat to 0
  set day of resultat to 1
  set year of resultat to (text 1 thru 4 of texte) as integer
  set month of resultat to (text 6 thru 7 of texte) as integer
  set day of resultat to (text 9 thru 10 of texte) as integer
  return resultat
end lireDate`;
// Arguments : « projet », titre, échéance ou texte vide, puis les domaines possibles. Le premier évite qu'un titre qui commence par « - » soit lu comme une option d'osascript. Un projet ouvert du même titre est conservé tel quel. Le premier domaine présent dans Things reçoit le projet : aucun n'y est créé.
export const CREER = `on run arguments
  set titre to item 2 of arguments
  set echeance to item 3 of arguments
  tell application "Things3"
    if exists project titre then
      if status of project titre is open then return id of project titre
    end if
    set nouveau to make new project with properties {name:titre}
    repeat with rang from 4 to count of arguments
      set domaine to item rang of arguments
      if exists area domaine then
        set area of nouveau to area domaine
        exit repeat
      end if
    end repeat
    if echeance is not "" then set due date of nouveau to my lireDate(echeance)
    return id of nouveau
  end tell
end run
${LIRE_DATE}`;
// Arguments : identifiant, titre, échéance, état. « = » : valeur inchangée. Un projet qui contient une tâche à faire n'est pas terminé : ses tâches le seraient aussi.
export const SUIVRE = `on run arguments
  set {numero, titre, echeance, etat} to arguments
  tell application "Things3"
    if not (exists project id numero) then return "${ABSENT}"
    set suivi to project id numero
    if titre is not "=" then set name of suivi to titre
    if echeance is "" then
      set due date of suivi to missing value
    else if echeance is not "=" then
      set due date of suivi to my lireDate(echeance)
    end if
    if etat is "${OUVERT}" then set status of suivi to open
    if etat is "${TERMINE}" or etat is "${ANNULE}" then
      if (count of (to dos of suivi whose status is open)) > 0 then return "${TACHES}"
      if etat is "${TERMINE}" then set status of suivi to completed
      if etat is "${ANNULE}" then set status of suivi to canceled
    end if
  end tell
  return ""
end run
${LIRE_DATE}`;

// Lance un script. Les valeurs sont des arguments, jamais une partie du script. commande : remplace osascript dans un test.
const lancerScript = (commande) => (script, valeurs) => new Promise((resoudre, rejeter) => {
  execFile(commande, ["-e", script, ...valeurs], { timeout: DELAI }, (erreur, sortie) => (erreur ? rejeter(erreur) : resoudre(sortie.trim())));
});
// Un script qui nomme une application absente ouvre une fenêtre de macOS : sa présence est vérifiée avant.
const trouverThings = () => ["/Applications", join(homedir(), "Applications")].some((dossier) => existsSync(join(dossier, "Things3.app")));

// Le message complet contient le script : seule la réponse de macOS est écrite dans le journal.
const lireMotif = ({ stderr, message }) => (stderr || message).trim();
const expliquer = ({ message = "" }) => (message.includes("-1743")
  ? t("macOS refuse l'accès à Things. Vous pouvez l'autoriser dans «\u00a0Réglages Système\u00a0», «\u00a0Confidentialité et sécurité\u00a0», «\u00a0Automatisation\u00a0».")
  : t("Things n'a pas répondu."));

// État de Things qui correspond à celui d'un projet. listes : celles du groupe (voir listes-equipe.js), où un état peut avoir un autre nom.
// suivi : { etat, archive }.
export function lireEtatThings(suivi, listes) {
  const etat = trouverEtat("projets", suivi.etat, listes);
  if (!estArchiveSuivi("projets", suivi, listes)) return OUVERT;
  return etat && etat === trouverEtat("projets", "Annulé", listes) ? ANNULE : TERMINE;
}

// Un projet est décrit ainsi : { cle, nom, echeance, etat, domaines }, où etat est celui de Things et domaines le titre de ses mandats.
// integrations : voir ouvrirIntegrations. essai : programme qui tient lieu de Things dans un test.
export function ouvrirThings({ integrations, essai, systeme = process.platform, estPresent = trouverThings, executer = lancerScript(essai ?? "/usr/bin/osascript") }) {
  const lireRegistre = () => integrations.lire().projetsThings ?? {};
  const inscrire = (cle, suivi) => integrations.modifier({ projetsThings: { ...lireRegistre(), [cle]: suivi } });
  const enCours = new Set(); // projets dont une transmission est en cours
  const refus = new Map(); // valeurs que Things n'a pas prises : nouvel essai au prochain lancement, ou quand elles changent

  const trouverAbsence = () => {
    if (essai) return "";
    if (systeme !== "darwin") return t("Things est disponible seulement sur un Mac.");
    return estPresent() ? "" : t("Things n'est pas installé sur cet appareil.");
  };
  // absence : motif, ou une chaîne vide. liens : { [cle]: vrai }.
  const lire = () => ({ absence: trouverAbsence(), estActif: integrations.lire().things === true, liens: Object.fromEntries(Object.keys(lireRegistre()).map((cle) => [cle, true])) });
  function activer(estActif) {
    const absence = trouverAbsence();
    if (estActif && absence) return absence;
    integrations.modifier({ things: estActif || undefined });
    return "";
  }

  // Retourne un message, ou une chaîne vide.
  async function creer(projet) {
    if (!projet) return t("Ce projet est introuvable.");
    if (!lire().estActif || trouverAbsence()) return trouverAbsence() || t("Things n'est pas activé.");
    const { cle, nom, echeance, etat, domaines } = projet;
    if (enCours.has(cle)) return t("Ce projet est en cours d'ajout dans Things.");
    enCours.add(cle);
    try {
      const id = await executer(CREER, ["projet", nom, echeance, ...domaines]);
      if (!/^\w[\w-]*$/.test(id)) return t("Things n'a pas répondu.");
      inscrire(cle, { id, nom, echeance, etat });
      return "";
    } catch (erreur) {
      console.error("Projet Things non créé :", lireMotif(erreur));
      return expliquer(erreur);
    } finally {
      enCours.delete(cle);
    }
  }
  // Retire le lien. Le projet demeure dans Things, et ne suit plus celui de Portulan.
  function retirer(cle) {
    const { [cle]: _, ...autres } = lireRegistre();
    integrations.modifier({ projetsThings: autres });
    return "";
  }

  async function transmettre({ cle, nom, echeance, etat }) {
    const suivi = lireRegistre()[cle];
    const voulu = { nom, echeance, etat };
    const valeurs = Object.entries(voulu).map(([propriete, valeur]) => (suivi[propriete] === valeur ? "=" : valeur));
    if (valeurs.every((valeur) => valeur === "=") || refus.get(cle) === JSON.stringify(voulu) || enCours.has(cle)) return;
    enCours.add(cle);
    try {
      const reponse = await executer(SUIVRE, [suivi.id, ...valeurs]);
      if (reponse) refus.set(cle, JSON.stringify(voulu)); // projet supprimé dans Things, ou tâches à faire
      const actuel = lireRegistre()[cle]; // le lien a pu être retiré pendant l'attente
      if (actuel && reponse !== ABSENT) inscrire(cle, { ...actuel, nom, echeance, etat: reponse === TACHES ? actuel.etat : etat });
    } catch (erreur) {
      refus.set(cle, JSON.stringify(voulu));
      console.error("Projet Things non modifié :", lireMotif(erreur));
    } finally {
      enCours.delete(cle);
    }
  }
  // Transmet le titre, l'échéance et la fin des projets qui ont un lien.
  async function suivre(projets) {
    if (!lire().estActif || trouverAbsence()) return;
    for (const projet of projets) if (lireRegistre()[projet.cle]) await transmettre(projet);
  }
  const adresser = (cle) => {
    const id = lireRegistre()[cle]?.id;
    return id && `things:///show?id=${encodeURIComponent(id)}`;
  };
  return { lire, activer, creer, retirer, suivre, adresser };
}

// Projets du groupe à transmettre. mandats : [{ titre, projets }], ceux que la personne voit, dans l'ordre. Le domaine de Things a le titre d'un mandat du projet. listes : celles du groupe.
// Un projet dont les métadonnées sont illisibles est exclu : il paraîtrait actif et sans échéance.
export function decrireProjets(projets, mandats, listes) {
  return projets.filter(({ suivi }) => suivi && !suivi.erreur).map(({ id, nom, suivi }) => ({
    cle: id, nom, echeance: estPresent("projets", "echeance", listes) && estDate(suivi.echeance ?? "") ? suivi.echeance : "", etat: lireEtatThings(suivi, listes),
    domaines: [...new Set(mandats.filter(({ projets: classes }) => classes.some((classe) => simplifier(classe) === simplifier(nom))).map(({ titre }) => titre))],
  }));
}
