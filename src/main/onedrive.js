// OneDrive : dossier d'une note, créé dans le dossier que OneDrive synchronise sur cet ordinateur. Aucun compte n'est relié à Portulan.
// Forme de integrations.json : { onedrive: { dossier, adresse, estLue, groupe }, dossiers, deplacements }. dossier : celui qui reçoit un dossier par domaine, puis un par note. adresse : celle des documents
// de la personne (voir adresses-onedrive.js), absente si Portulan ne l'a pas trouvée et si la personne ne l'a pas inscrite. estLue : Portulan l'a trouvée dans les réglages de OneDrive. dossiers : { [cle]: { nom, chemin, estLocal } }, ceux qui suivent le titre de leur note. estLocal : sans adresse, le lien n'est pas dans la note, et cet appareil seulement le connaît, comme pour iCloud Drive. Il est écrit dans la note quand la personne inscrit l'adresse (voir completer). Une note est décrite ainsi : { cle, domaine, nom }, où domaine peut avoir plusieurs niveaux, comme « Journal/2026/2026-12 ». Sans nom, la note n'a pas son propre dossier : ses documents vont dans celui de son domaine, avec ceux des autres notes (voir listerDossiers, principal.js). groupe : nom du dossier du groupe, absent si la personne a choisi un autre dossier.
// deplacements : [{ ancien, nouveau, restantes }], adresses à corriger dans les notes après un nouveau nom du groupe. restantes : clés des notes à vérifier.
// onedrive est absent tant que la personne ne l'a pas activé, et après une désactivation : ses réglages sont alors dans onedrivePrecedent, pour une nouvelle activation.
import { t } from "../shared/langue.js";
import { mkdirSync, realpathSync, statSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { adresserDossier, lireRacine, remplacerAdresse, situerAdresse } from "../shared/adresses-onedrive.js";
import { choisirChemin, deplacerDossier, estApplication, estDossier, listerNiveaux, nommerNiveaux, ouvrirIntegrations, prevoirSuite, renommerRacine, situer, suivreCles, suivreRacine } from "./dossiers-synchronises.js";
import { lireAdresseChoisie, lireAdresseOneDrive, situerProtege } from "./reglages-onedrive.js";
import { trouverDossiers } from "./sauvegarde.js";

const INTROUVABLE = t("Le dossier OneDrive est introuvable sur cet appareil.");
// Un clic ouvre seulement ces fichiers dans leur application. Un autre participant peut écrire l'adresse et le fichier : un programme n'est jamais lancé.
const OUVRABLES = new Set([".docx", ".doc", ".xlsx", ".xls", ".csv", ".pptx", ".ppt", ".pdf", ".md", ".txt", ".drawio", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".heic", ".tif", ".tiff", ".mp4", ".mov", ".m4v", ".mp3", ".m4a", ".wav"]);

// Comptes d'une organisation : { nom, chemin }. L'adresse Web d'un dossier du compte personnel de Microsoft ne se déduit pas de son nom.
// ONEDRIVE_DOSSIER, dans l'environnement, les remplace par un seul dossier de test.
export function trouverComptes({ environnement = process.env, trouver = trouverDossiers } = {}) {
  const test = environnement.ONEDRIVE_DOSSIER;
  if (test) return [{ nom: basename(test), chemin: test }];
  return trouver().filter(({ nom }) => /^OneDrive(, | - )/.test(nom)).map(({ nom, chemin }) => ({ nom: nom.replace(/^OneDrive(, | - )/, ""), chemin }));
}

// Noms que OneDrive refuse, en plus de ceux que nommerDossier corrige (voir noms-dossiers.js).
const estRefuse = (nom) => /^desktop\.ini$|^~\$|_vti_/i.test(nom);

// integrations : voir ouvrirIntegrations. lireAdresse : voir lireAdresseOneDrive. protege : voir situerProtege. lireGroupe : nom du dossier du groupe sur cet ordinateur (voir emplacements.js).
export function ouvrirOneDrive({ bases, integrations = ouvrirIntegrations(bases), comptes = trouverComptes, lireAdresse = lireAdresseOneDrive, protege = situerProtege(), lireGroupe = () => undefined }) {
  const trouverCompte = (dossier) => comptes().find(({ chemin }) => situer(chemin, dossier));
  const nommer = (dossier) => nommerNiveaux(trouverCompte(dossier)?.chemin, dossier);

  // offerts : dossiers à choisir. dossier et adresse : absents si OneDrive n'est pas activé. estLue : l'adresse vient des réglages de OneDrive. protege : dossier de ces réglages, si la personne peut en autoriser la lecture. liens : { [cle]: niveaux du dossier }, ceux que cet appareil seulement connaît. precedent : { dossier, adresse } d'avant la désactivation.
  function lire() {
    const { dossier, adresse, estLue = false } = integrations.lire().onedrive ?? {};
    const [presents, niveaux] = [comptes(), listerNiveaux(lireGroupe())];
    const offerts = presents.map(({ nom, chemin }) => ({ dossier: join(chemin, ...niveaux), titre: niveaux.join(" / "), compte: nom }));
    if (dossier && !offerts.some((offert) => offert.dossier === dossier)) {
      offerts.push({ dossier, titre: nommer(dossier), ...(trouverCompte(dossier) ? { compte: trouverCompte(dossier).nom } : { absence: t("Introuvable sur cet appareil") }) });
    }
    return { offerts, dossier, adresse, estLue, protege: adresse ? undefined : protege, racine: presents[0]?.chemin, precedent: integrations.lire().onedrivePrecedent, liens: listerLocaux() };
  }

  const listerLocaux = () => Object.fromEntries(Object.entries(integrations.lire().dossiers ?? {}).filter(([, { estLocal }]) => estLocal).map(([cle, { chemin }]) => [cle, nommer(chemin)]));

  // adresse : celle que la personne inscrit, une chaîne vide si elle l'efface, ou undefined. Elle est alors cherchée sur l'appareil, sauf si elle est déjà connue pour ce compte.
  async function activer({ dossier, adresse }) {
    const compte = trouverCompte(dossier);
    if (!compte) return t("Ce dossier n'est pas dans OneDrive.");
    const connue = integrations.lire().onedrive ?? integrations.lire().onedrivePrecedent;
    if (adresse !== undefined && adresse !== connue?.adresse) return enregistrer(dossier, adresse, false);
    if (connue?.adresse && trouverCompte(connue.dossier)?.chemin === compte.chemin) return enregistrer(dossier, connue.adresse, connue.estLue);
    const lue = await lireAdresse({ chemin: compte.chemin, estSeul: comptes().length === 1 });
    return enregistrer(dossier, lue, Boolean(lue));
  }
  // choisi : dossier des réglages de OneDrive que la personne autorise dans la fenêtre du système. Il est lu une seule fois, puis l'adresse est conservée.
  async function trouverAdresse(choisi) {
    const { dossier } = integrations.lire().onedrive ?? {};
    const compte = dossier && trouverCompte(dossier);
    if (!compte) return INTROUVABLE;
    const { adresse, erreur } = await lireAdresseChoisie({ choisi, chemin: compte.chemin, estSeul: comptes().length === 1 });
    return erreur ?? enregistrer(dossier, adresse, true);
  }
  function enregistrer(dossier, adresse, estLue) {
    const racine = adresse ? lireRacine(adresse) : undefined;
    if (adresse && !racine) return t("Cette URL n'est pas celle d'un dossier OneDrive de votre organisation.");
    const { onedrive, onedrivePrecedent } = integrations.lire();
    const [actuel, groupe] = [onedrive ?? onedrivePrecedent, lireGroupe()];
    const suivi = dossier === actuel?.dossier ? actuel.groupe : dossier === join(trouverCompte(dossier).chemin, ...listerNiveaux(groupe)) ? groupe : undefined;
    integrations.modifier({ onedrive: { dossier, adresse: racine, estLue: estLue || undefined, groupe: suivi }, onedrivePrecedent: undefined });
    return "";
  }
  function desactiver() {
    const { onedrive } = integrations.lire();
    if (onedrive) integrations.modifier({ onedrive: undefined, onedrivePrecedent: onedrive });
    return "";
  }

  // Adresse Web du dossier de cette note, ou undefined si OneDrive n'est pas activé ou n'a pas d'adresse.
  function adresser(cle, notes) {
    const { dossier, adresse } = integrations.lire().onedrive ?? {};
    const [compte, note] = [dossier && trouverCompte(dossier), notes.find((autre) => autre.cle === cle)];
    return adresse && compte && note ? adresserDossier(adresse, situer(compte.chemin, choisirChemin({ dossier, note, notes, registre: integrations.lire().dossiers }))) : undefined;
  }

  const inscrire = (cle, suivi) => integrations.modifier({ dossiers: { ...integrations.lire().dossiers, [cle]: suivi } });
  // Le dossier demeure dans OneDrive, et ne suit plus la note.
  function oublier(cle) {
    const { [cle]: _, ...autres } = integrations.lire().dossiers ?? {};
    integrations.modifier({ dossiers: autres });
  }
  // Retire le lien que cet appareil seulement connaît.
  function retirer(cle) {
    if (integrations.lire().dossiers?.[cle]?.estLocal) oublier(cle);
    return "";
  }
  // Écrit dans les notes les liens que cet appareil seulement connaît, une fois l'adresse inscrite.
  // ecrire(note, adresse) : vrai si l'adresse est dans la note. Une note qui ne peut pas être modifiée pour l'instant est reprise à la prochaine liste.
  function completer(notes, ecrire) {
    const { adresse } = integrations.lire().onedrive ?? {};
    if (!adresse) return;
    for (const note of notes) {
      const suivi = integrations.lire().dossiers?.[note.cle];
      const compte = suivi?.estLocal && trouverCompte(suivi.chemin);
      if (!compte || !ecrire(note, adresserDossier(adresse, situer(compte.chemin, suivi.chemin)))) continue;
      if (suivi.nom === undefined) oublier(note.cle);
      else inscrire(note.cle, { nom: suivi.nom, chemin: suivi.chemin });
    }
  }

  // Crée le dossier d'une note, dans celui de son domaine. Un dossier du même nom est conservé, avec son contenu, sauf s'il est celui d'une autre note : « Guide (2) ».
  // Retourne { adresse }, absente si elle n'est pas connue, ou { erreur }.
  function creer(cle, notes) {
    const note = notes.find((autre) => autre.cle === cle);
    if (!note) return { erreur: t("Le dossier de cette note est introuvable.") };
    const { dossier, adresse } = integrations.lire().onedrive ?? {};
    const compte = dossier && trouverCompte(dossier);
    if (!compte || !estDossier(compte.chemin)) return { erreur: INTROUVABLE }; // OneDrive retiré de l'ordinateur : son dossier n'est pas recréé
    if (note.nom !== undefined && estRefuse(note.nom)) return { erreur: t("OneDrive n'accepte pas ce titre.") };
    const chemin = choisirChemin({ dossier, note, notes, registre: integrations.lire().dossiers });
    try {
      mkdirSync(chemin, { recursive: true });
    } catch (erreur) {
      console.error("Dossier OneDrive non créé :", erreur.message);
      return { erreur: erreur.code === "EEXIST" ? t("Un fichier a déjà ce nom dans OneDrive.") : t("Le dossier n'a pas pu être créé dans OneDrive.") };
    }
    if (!adresse) {
      inscrire(cle, { nom: note.nom, chemin, estLocal: true });
      return {};
    }
    if (note.nom !== undefined) inscrire(cle, { nom: note.nom, chemin });
    else oublier(cle);
    return { adresse: adresserDossier(adresse, situer(compte.chemin, chemin)) };
  }

  // Le dossier du groupe prend le nouveau nom du groupe. Un nom déjà pris est essayé de nouveau à la prochaine liste.
  function renommerGroupe(notes) {
    const { dossier: ancien, groupe: actuel } = integrations.lire().onedrive;
    const groupe = lireGroupe();
    const compte = trouverCompte(ancien);
    if (!actuel || !groupe || groupe === actuel || !compte || !estDossier(compte.chemin)) return;
    const nouveau = renommerRacine(ancien, groupe);
    if (!nouveau) return;
    const deplacements = [...(integrations.lire().deplacements ?? []), { ancien, nouveau, restantes: notes.map(({ cle }) => cle) }];
    integrations.modifier({ onedrive: { ...integrations.lire().onedrive, dossier: nouveau, groupe }, dossiers: suivreRacine(integrations.lire().dossiers, ancien, nouveau), deplacements });
  }

  // Corrige ensuite les adresses, dans l'ordre des noms successifs. Une note qui ne peut pas être modifiée pour l'instant est reprise à la prochaine liste.
  function suivreGroupe(notes, preparer) {
    const { dossier, adresse } = integrations.lire().onedrive ?? {};
    if (!dossier) return;
    renommerGroupe(notes);
    if (!adresse) return; // les adresses sont corrigées quand la personne l'inscrit de nouveau
    const deplacements = integrations.lire().deplacements ?? [];
    if (deplacements.length === 0) return;
    const adresser = (chemin) => {
      const compte = trouverCompte(chemin);
      return compte && adresserDossier(adresse, situer(compte.chemin, chemin));
    };
    const corrections = deplacements.map(({ ancien, nouveau }) => [adresser(ancien), adresser(nouveau)]);
    if (corrections.flat().some((lue) => !lue)) return; // OneDrive absent de l'ordinateur
    const refusees = new Set();
    for (const note of notes) {
      if (!deplacements.some(({ restantes }) => restantes.includes(note.cle))) continue;
      const textes = preparer(note);
      if (!textes) refusees.add(note.cle);
      for (const { texte, ecrire } of textes ?? []) {
        const corrige = corrections.reduce((actuel, [ancienne, nouvelle]) => remplacerAdresse(actuel, ancienne, nouvelle), texte);
        if (corrige !== texte) ecrire(corrige);
      }
    }
    const suivants = deplacements.map((deplacement) => ({ ...deplacement, restantes: deplacement.restantes.filter((cle) => refusees.has(cle)) })).filter(({ restantes }) => restantes.length > 0);
    if (JSON.stringify(suivants) === JSON.stringify(deplacements)) return;
    integrations.modifier({ deplacements: suivants });
  }

  // Donne au dossier d'une note le nouveau titre de cette note, le place dans « Archives » quand elle est archivée, l'en retire quand elle ne l'est plus, et corrige son adresse.
  // preparer(note) : textes à corriger, [{ texte, ecrire }], ou undefined si elles ne peuvent pas être modifiées pour l'instant. Une tentative sans succès est reprise à la prochaine liste.
  function suivreNotes(notes, preparer) {
    const { dossier, adresse } = integrations.lire().onedrive ?? {};
    if (!dossier) return;
    for (const note of notes) {
      const suivi = integrations.lire().dossiers?.[note.cle];
      const compte = suivi && trouverCompte(suivi.chemin);
      if (!compte || (!adresse && !suivi.estLocal) || estRefuse(note.nom ?? "") || !estDossier(suivi.chemin)) continue;
      const chemin = prevoirSuite({ dossier, note, suivi });
      if (!chemin) continue;
      const textes = suivi.estLocal ? [] : preparer(note); // un lien de cet appareil n'est pas dans la note
      if (!textes) continue;
      const [ancienne, nouvelle] = [suivi.chemin, chemin].map((autre) => adresse && adresserDossier(adresse, situer(compte.chemin, autre)));
      const corrections = textes.map((prepare) => ({ ...prepare, corrige: remplacerAdresse(prepare.texte, ancienne, nouvelle) })).filter(({ texte, corrige }) => corrige !== texte);
      const { [note.cle]: _, ...autres } = integrations.lire().dossiers;
      if (!suivi.estLocal && corrections.length === 0 && chemin !== suivi.chemin) {
        integrations.modifier({ dossiers: autres }); // le lien a été retiré de la note : le dossier ne la suit plus
        continue;
      }
      try {
        deplacerDossier(suivi.chemin, chemin);
      } catch (erreur) {
        console.error("Dossier OneDrive non renommé ou non déplacé :", erreur.message);
        continue;
      }
      integrations.modifier({ dossiers: { ...autres, [note.cle]: { ...suivi, nom: note.nom, chemin } } });
      for (const { corrige, ecrire } of corrections) ecrire(corrige);
    }
  }

  function suivrePartages(trouver) {
    const dossiers = suivreCles(integrations.lire().dossiers, trouver);
    if (dossiers) integrations.modifier({ dossiers });
  }

  // Chemin du dossier d'une note dont cet appareil seulement connaît le lien, s'il est sur l'appareil et peut être ouvert sans risque.
  function trouverDossier(cle) {
    const suivi = integrations.lire().dossiers?.[cle];
    const compte = suivi?.estLocal && trouverCompte(suivi.chemin);
    try {
      return compte && situer(realpathSync(compte.chemin), realpathSync(suivi.chemin)) && estDossier(suivi.chemin) && !estApplication(suivi.chemin) ? suivi.chemin : undefined;
    } catch {
      return undefined; // absent de l'appareil
    }
  }

  // Retourne le chemin du document ou du dossier que cette adresse désigne, s'il est sur l'ordinateur et peut être ouvert sans risque.
  function trouverLocal(adresse) {
    const { dossier, adresse: racine } = integrations.lire().onedrive ?? {};
    const compte = dossier && trouverCompte(dossier);
    const parties = compte && situerAdresse(racine, adresse);
    if (!parties) return undefined;
    const chemin = join(compte.chemin, ...parties);
    try {
      if (!situer(realpathSync(compte.chemin), realpathSync(chemin))) return undefined; // un raccourci mène hors de OneDrive
      if (statSync(chemin).isDirectory()) return estApplication(chemin) ? undefined : chemin;
      return OUVRABLES.has(extname(chemin).toLowerCase()) ? chemin : undefined;
    } catch {
      return undefined; // absent de l'ordinateur
    }
  }
  return { lire, nommer, activer, trouverAdresse, desactiver, adresser, creer, retirer, completer, suivreGroupe, suivreNotes, suivrePartages, trouverDossier, trouverLocal };
}
