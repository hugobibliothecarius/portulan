// Installation du serveur sans terminal, sous Windows : un double-clic sur l'exécutable ouvre la fenêtre « Serveur de Portulan ».
// Ce fichier décide des étapes et des textes. La fenêtre les affiche (voir fenetre-windows.cs).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { getAsset, isSea } from "node:sea";
import { createInterface } from "node:readline";
import { lireRegistre } from "./acces.js";
import { decrireSysteme, installer, lirePort, PORT, rendreRegistres, trouverGroupe } from "./installation.js";
import { creerCodeCreation } from "./invitations.js";
import { relier, trouverAdresse } from "./tailscale.js";
import { choisirLangue, estAnglais, suivreLangue, t } from "../shared/langue.js";
import { ADRESSE_REFUSEE, corrigerAdresse, creerLien } from "../shared/lien-invitation.js";

const PROGRAMME = "portulan-service.exe";
const situerGuide = () => `https://github.com/portulan-org/portulan/blob/main/docs/${estAnglais() ? "server.md#server-url" : "fr/serveur.md#adresse-url-du-serveur"}`;

// Vrai pour un double-clic : l'exécutable de Windows est lancé sans commande ni réglage. Le service reçoit toujours DONNEES.
export const estOuvertSeul = () => process.platform === "win32" && isSea() && process.argv.length <= 2 && process.env.DONNEES === undefined;

const suivreLangueSysteme = () => {
  const langue = choisirLangue([Intl.DateTimeFormat().resolvedOptions().locale]);
  suivreLangue(() => langue);
};
const decrireInstalle = () => {
  const groupe = trouverGroupe(dirname(process.execPath));
  return { estInstalle: groupe !== null, systeme: decrireSysteme(groupe ?? "") }; // estInstalle : cet exécutable est celui du service
};

// etat : « absent », « ancien » si un serveur est déjà installé, ou « installe » si cet exécutable est celui du service.
export function decrireAccueil(etat) {
  if (etat === "installe") return { titre: t("Le serveur est installé"), texte: t("Exécution automatique en arrière-plan dès le démarrage de Windows (aucune fenêtre ni ouverture de session requise)."), principal: t("Continuer"), bouclier: true, fermer: t("Fermer") };
  const estAncien = etat === "ancien";
  return {
    titre: estAncien ? t("Mettre à jour le serveur") : t("Installer le serveur"),
    texte: estAncien ? t("Le serveur s'arrête pendant la mise à jour. Les données du groupe sont conservées.") : t("Déploiement sur cet appareil. Exécution automatique en arrière-plan dès le démarrage de Windows (aucune fenêtre ni ouverture de session requise)."),
    note: t("Windows demandera ensuite votre autorisation."),
    principal: estAncien ? t("Mettre à jour") : t("Installer"),
    bouclier: true,
    fermer: t("Annuler"),
  };
}

// Premier écran, sans droit d'administrateur. La fenêtre relance l'exécutable avec la commande « fenetre » quand la personne accepte.
export function ouvrirAccueil() {
  suivreLangueSysteme();
  const { estInstalle, systeme } = decrireInstalle();
  const ecran = decrireAccueil(estInstalle ? "installe" : existsSync(systeme.service) ? "ancien" : "absent");
  const dossier = join(tmpdir(), "portulan-serveur");
  mkdirSync(dossier, { recursive: true });
  const programme = join(dossier, PROGRAMME);
  try {
    writeFileSync(programme, Buffer.from(getAsset("service")));
  } catch (erreur) {
    if (!["EBUSY", "EPERM", "EACCES"].includes(erreur.code)) throw erreur; // une première fenêtre est encore ouverte : le même programme sert de nouveau
  }
  spawn(programme, ["--accueil", process.execPath, Buffer.from(JSON.stringify(ecran)).toString("base64")], { cwd: dossier, detached: true, stdio: "ignore" }).unref();
  console.log(t("La fenêtre « Serveur de Portulan » est ouverte. Dans un terminal, la commande « installer » a le même effet."));
}

// Écrans qui suivent l'autorisation.
// fenetre : { afficher(ecran), attendre() }. attendre retourne le contenu du champ après un clic, ou null si la personne a fermé la fenêtre.
// actions : { installer, aUnGroupe, trouverAdresse, relier, creerLien }. Le test en fournit d'autres.
export async function guider(fenetre, actions) {
  const fermer = t("Fermer");
  if (actions.installer) {
    fenetre.afficher({ titre: t("Installation du serveur"), occupe: true });
    try {
      await actions.installer();
    } catch (erreur) {
      fenetre.afficher({ titre: t("Le serveur n'est pas installé"), texte: erreur.message, fermer });
      await fenetre.attendre();
      return;
    }
  }
  const titre = t("Le serveur est installé");
  if (actions.aUnGroupe()) {
    fenetre.afficher({ titre, texte: t("Les membres du groupe peuvent s'y connecter."), fermer });
    await fenetre.attendre();
    return;
  }

  const lien = { texte: t("Ouvrir le guide"), adresse: situerGuide() };
  let valeur;
  let erreur;
  for (;;) {
    const trouvee = await actions.trouverAdresse();
    const note = trouvee
      ? t("Cette adresse, générée par Tailscale, est requise pour se connecter au serveur. Le nom de cet appareil y sera visible publiquement.")
      : t("Vos autres appareils emploient cette adresse. Pour en obtenir une, installez Tailscale, connectez-vous, puis ouvrez de nouveau ce fichier.");
    fenetre.afficher({
      titre, champ: { libelle: t("Adresse URL du serveur"), valeur: valeur || trouvee || "", modifiable: true }, erreur, note,
      lien, principal: t("Créer le lien"), fermer,
    });
    valeur = await fenetre.attendre();
    if (valeur === null) return;
    const serveur = corrigerAdresse(valeur.trim());
    if (!serveur) { erreur = t(ADRESSE_REFUSEE); continue; }
    try {
      if (trouvee && serveur === corrigerAdresse(trouvee)) {
        const attente = new AbortController();
        fenetre.afficher({ titre: t("Connexion à Tailscale"), occupe: true });
        const activer = (page) => {
          fenetre.afficher({ titre: t("Activer le protocole HTTPS"), texte: t("Tailscale demande votre accord sur une page Web. La fenêtre continue ensuite automatiquement."), lien: { texte: t("Ouvrir la page"), adresse: page }, fermer });
          fenetre.attendre().then((clic) => { if (clic === null) attente.abort(); });
        };
        await actions.relier(new URL(trouvee).hostname, activer, attente.signal);
      }
      fenetre.afficher({
        titre: t("Héberger un groupe"), champ: { libelle: t("Lien du serveur, valide pendant 7 jours"), valeur: actions.creerLien(serveur) }, copier: t("Copier"),
        consigne: t("Dans Portulan, créez un groupe ou ouvrez les réglages d'un groupe existant. Choisissez « Serveur dédié », puis collez le lien."), lien, fermer,
      });
      await fenetre.attendre();
      return;
    } catch (echec) {
      if (echec.name === "AbortError") return;
      erreur = echec.message;
    }
  }
}

// Fenêtre à qui ce programme donne ses écrans, un par ligne.
export function relierFenetre(programme, options) {
  const processus = spawn(programme, options, { stdio: ["pipe", "pipe", "ignore"] });
  let repondre = null;
  let estFermee = false;
  const terminer = () => { estFermee = true; repondre?.(null); repondre = null; };
  processus.stdin.on("error", () => {}); // la personne vient de fermer la fenêtre
  createInterface({ input: processus.stdout }).on("line", (ligne) => {
    const { valeur } = JSON.parse(ligne);
    if (valeur === undefined) terminer();
    else { repondre?.(valeur); repondre = null; }
  });
  processus.on("error", terminer);
  processus.on("close", terminer);
  return {
    afficher: (ecran) => { if (!estFermee) processus.stdin.write(`${JSON.stringify(ecran)}\n`); },
    attendre: () => (estFermee ? Promise.resolve(null) : new Promise((resoudre) => { repondre = resoudre; })),
    // Retourne le code de sortie du programme.
    fermer: () => new Promise((resoudre) => {
      if (processus.exitCode !== null) { resoudre(processus.exitCode); return; }
      processus.on("close", resoudre);
      processus.stdin.end();
    }),
  };
}

// Commande « fenetre », lancée avec les droits d'administrateur par le premier écran.
// Le programme de la fenêtre a ces droits : il est placé dans Program Files, où un autre programme de la personne ne peut pas le remplacer.
export async function installerParFenetre() {
  suivreLangueSysteme();
  const { estInstalle, systeme } = decrireInstalle();
  systeme.exigerDroits();
  const dossier = mkdtempSync(join(dirname(systeme.code), "portulan-installation-"));
  try {
    writeFileSync(join(dossier, PROGRAMME), Buffer.from(getAsset("service")));
    const fenetre = relierFenetre(join(dossier, PROGRAMME), ["--suite"]);
    await guider(fenetre, {
      installer: estInstalle ? undefined : () => installer(),
      aUnGroupe: () => Object.keys(lireRegistre(systeme.donnees).personnes).length > 0,
      trouverAdresse,
      relier: (nom, activer, signal) => relier(nom, lirePort(systeme.donnees) ?? PORT, activer, signal),
      creerLien(serveur) {
        const lien = creerLien({ serveur, code: creerCodeCreation(systeme.donnees) });
        rendreRegistres(systeme.donnees, systeme);
        return lien;
      },
    });
    await fenetre.fermer();
  } finally {
    rmSync(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
