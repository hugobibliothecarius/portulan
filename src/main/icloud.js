// iCloud Drive : dossier d'une note, créé dans le dossier que iCloud synchronise sur cet ordinateur. Aucun compte n'est relié à Portulan.
// L'adresse Web d'un dossier ne se déduit pas de son nom. Son lien n'est donc jamais écrit dans la note : il est dans integrations.json, sur cet appareil, et les autres participants ne le voient pas.
// Forme : { icloud: { dossier, groupe }, dossiersICloud }. dossier : celui qui reçoit un dossier par domaine. dossiersICloud : registre des dossiers (voir dossiers-synchronises.js), où nom est absent pour un dossier commun, comme celui d'un mois du Journal.
// groupe : nom du dossier du groupe, absent si la personne a choisi un autre dossier. icloud est absent tant que la personne ne l'a pas activé, et après une désactivation : ses réglages sont alors dans icloudPrecedent.
import { t } from "../shared/langue.js";
import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { choisirChemin, deplacerDossier, estApplication, estDossier, listerNiveaux, nommerNiveaux, prevoirSuite, renommerRacine, situer, suivreCles, suivreRacine } from "./dossiers-synchronises.js";
import { trouverDossiers } from "./sauvegarde.js";

const INTROUVABLE = t("Le dossier iCloud Drive est introuvable sur cet appareil.");

// ICLOUD_DOSSIER, dans l'environnement, remplace celui de l'ordinateur par un dossier de test.
export const trouverICloud = ({ environnement = process.env, trouver = trouverDossiers } = {}) => environnement.ICLOUD_DOSSIER ?? trouver().find(({ nom }) => nom === "iCloud Drive")?.chemin;

// integrations : voir ouvrirIntegrations. lireGroupe : nom du dossier du groupe sur cet ordinateur (voir emplacements.js).
export function ouvrirICloud({ integrations, trouver = trouverICloud, lireGroupe = () => undefined }) {
  const lireReglages = () => integrations.lire().icloud ?? {};
  const lireRegistre = () => integrations.lire().dossiersICloud ?? {};
  const inscrire = (cle, suivi) => integrations.modifier({ dossiersICloud: { ...lireRegistre(), [cle]: suivi } });
  const nommer = (dossier) => nommerNiveaux(trouver(), dossier);

  // offerts : dossiers à choisir. dossier : absent si iCloud Drive n'est pas activé. precedent : { dossier } d'avant la désactivation. liens : { [cle]: niveaux du dossier }.
  function lire() {
    const [racine, { dossier }, niveaux] = [trouver(), lireReglages(), listerNiveaux(lireGroupe())];
    const offerts = racine ? [{ dossier: join(racine, ...niveaux), titre: niveaux.join(" / ") }] : [];
    if (dossier && !offerts.some((offert) => offert.dossier === dossier)) offerts.push({ dossier, titre: nommer(dossier), absence: racine && situer(racine, dossier) ? undefined : t("Introuvable sur cet appareil") });
    return { offerts, dossier, racine, precedent: integrations.lire().icloudPrecedent, liens: Object.fromEntries(Object.entries(lireRegistre()).map(([cle, { chemin }]) => [cle, nommer(chemin)])) };
  }
  function activer({ dossier }) {
    const racine = trouver();
    if (!racine || !situer(racine, dossier)) return t("Ce dossier n'est pas dans iCloud Drive.");
    const [actuel, groupe] = [integrations.lire().icloud ?? integrations.lire().icloudPrecedent ?? {}, lireGroupe()];
    const suivi = dossier === actuel.dossier ? actuel.groupe : dossier === join(racine, ...listerNiveaux(groupe)) ? groupe : undefined;
    integrations.modifier({ icloud: { dossier, groupe: suivi }, icloudPrecedent: undefined });
    return "";
  }
  function desactiver() {
    const { icloud } = integrations.lire();
    if (icloud) integrations.modifier({ icloud: undefined, icloudPrecedent: icloud });
    return "";
  }

  // Crée le dossier d'une note, dans celui de son domaine. Un dossier du même nom est conservé, avec son contenu, sauf s'il est celui d'une autre note. Retourne un message, ou une chaîne vide.
  function creer(cle, notes) {
    const note = notes.find((autre) => autre.cle === cle);
    if (!note) return t("Le dossier de cette note est introuvable.");
    const [racine, { dossier }] = [trouver(), lireReglages()];
    if (!dossier || !racine || !estDossier(racine)) return INTROUVABLE; // iCloud Drive retiré de l'ordinateur : son dossier n'est pas recréé
    const chemin = choisirChemin({ dossier, note, notes, registre: lireRegistre() });
    try {
      mkdirSync(chemin, { recursive: true });
    } catch (erreur) {
      console.error("Dossier iCloud Drive non créé :", erreur.message);
      return erreur.code === "EEXIST" ? t("Un fichier a déjà ce nom dans iCloud Drive.") : t("Le dossier n'a pas pu être créé dans iCloud Drive.");
    }
    inscrire(cle, { nom: note.nom, chemin });
    return "";
  }
  // Retire le lien. Le dossier demeure dans iCloud Drive, et ne suit plus la note.
  function retirer(cle) {
    const { [cle]: _, ...autres } = lireRegistre();
    integrations.modifier({ dossiersICloud: autres });
    return "";
  }

  function suivreGroupe() {
    const [{ dossier, groupe: actuel }, groupe, racine] = [lireReglages(), lireGroupe(), trouver()];
    if (!dossier || !actuel || !groupe || groupe === actuel || !racine || !estDossier(racine)) return;
    const nouveau = renommerRacine(dossier, groupe);
    if (nouveau) integrations.modifier({ icloud: { dossier: nouveau, groupe }, dossiersICloud: suivreRacine(lireRegistre(), dossier, nouveau) });
  }
  // Le dossier d'une note prend le nouveau titre de cette note, et va dans « Archives » ou en revient avec elle.
  function suivreNotes(notes) {
    const { dossier } = lireReglages();
    if (!dossier) return;
    for (const note of notes) {
      const suivi = lireRegistre()[note.cle];
      if (!suivi) continue;
      if (!estDossier(suivi.chemin)) {
        // Un autre appareil de la personne l'a peut-être déjà déplacé, et iCloud a transmis ce changement.
        const attendu = note.nom !== undefined && join(dossier, note.domaine, note.nom);
        const estPris = Object.values(lireRegistre()).some(({ chemin }) => chemin === attendu);
        if (attendu && !estPris && estDossier(attendu)) inscrire(note.cle, { nom: note.nom, chemin: attendu });
        continue;
      }
      const chemin = prevoirSuite({ dossier, note, suivi });
      if (!chemin) continue;
      try {
        deplacerDossier(suivi.chemin, chemin);
      } catch (erreur) {
        console.error("Dossier iCloud Drive non renommé ou non déplacé :", erreur.message);
        continue;
      }
      inscrire(note.cle, { nom: note.nom, chemin });
    }
  }
  function suivrePartages(trouverCle) {
    const suivis = suivreCles(lireRegistre(), trouverCle);
    if (suivis) integrations.modifier({ dossiersICloud: suivis });
  }

  // Chemin du dossier d'une note, s'il est sur l'ordinateur et peut être ouvert sans risque.
  function trouverLocal(cle) {
    const [chemin, racine] = [lireRegistre()[cle]?.chemin, trouver()];
    try {
      return chemin && situer(realpathSync(racine), realpathSync(chemin)) && estDossier(chemin) && !estApplication(chemin) ? chemin : undefined;
    } catch {
      return undefined; // absent de l'ordinateur
    }
  }
  return { lire, nommer, activer, desactiver, creer, retirer, suivreGroupe, suivreNotes, suivrePartages, trouverLocal };
}
