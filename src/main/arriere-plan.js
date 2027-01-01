// Serveur en arrière-plan : la fermeture de la dernière fenêtre ne quitte pas l'application quand cet appareil a le serveur d'un groupe. Ce fichier ne dépend pas d'Electron (voir icone-systeme.js).
// Forme de arriere-plan.json : { actif, eveil, avisMontre }. Une valeur absente est fausse.
import { t } from "../shared/langue.js";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { remplacerFichier } from "../server/conservation.js";
import { lireRegistre } from "./registres.js";

export const ARGUMENT_SESSION = "--session"; // l'application s'ouvre avec la session de Windows ou de Linux. macOS le dit autrement (voir principal.js)

// appliquer(etat, precedent) : règle l'ouverture avec la session, la veille et l'icône. precedent est absent au lancement.
export function ouvrirArrierePlan({ chemin, appliquer }) {
  const registre = lireRegistre(chemin);
  let etat = { actif: registre.actif === true, eveil: registre.eveil === true, avisMontre: registre.avisMontre === true };

  function changer(choix) {
    const suivant = { ...etat, ...choix };
    remplacerFichier(chemin, JSON.stringify(suivant, null, 2));
    const precedent = etat;
    etat = suivant;
    appliquer(etat, precedent);
  }

  return {
    lire: () => etat,
    demarrer: () => appliquer(etat),
    choisir: ({ actif = etat.actif, eveil = etat.eveil }) => changer({ actif, eveil: actif && eveil }),
    noterAvis: () => changer({ avisMontre: true }),
    // Sans aucun serveur sur l'appareil, le choix n'a plus d'objet, et aucune page ne l'offre.
    suivreServeurs: (nombre) => { if (nombre === 0 && etat.actif) changer({ actif: false, eveil: false }); },
  };
}

// Ouverture avec la session sous Linux, qu'Electron ne règle pas : un fichier dans le dossier « autostart » de la personne (freedesktop.org, « Desktop Application Autostart Specification »).
// reglages : dossier des réglages de la personne, comme ~/.config. TryExec : le système ignore le fichier si l'application est désinstallée.
export function reglerSessionLinux(actif, { reglages, executable }) {
  const dossier = join(reglages, "autostart");
  const chemin = join(dossier, "portulan.desktop");
  if (!actif) return rmSync(chemin, { force: true });
  mkdirSync(dossier, { recursive: true });
  writeFileSync(chemin, `[Desktop Entry]\nType=Application\nName=Portulan\nIcon=portulan\nTryExec=${executable}\nExec="${executable}" ${ARGUMENT_SESSION}\n`);
}

// Lignes du menu de l'icône. groupes : { cle, nom } de ceux dont le serveur est sur l'appareil. Un clic sur un groupe l'affiche. version : celle qui est téléchargée, ou undefined.
export const decrireMenu = ({ groupes, version }) => [
  { titre: groupes.length > 1 ? t("Serveurs actifs") : t("Serveur actif") },
  ...groupes.toSorted((a, b) => a.nom.localeCompare(b.nom)).map(({ cle, nom }) => ({ titre: nom, action: "ouvrir", cle })),
  {},
  ...(version ? [{ titre: t`Redémarrer pour installer la version ${version}`, action: "redemarrer" }] : []),
  { titre: groupes.length > 1 ? t("Arrêter les serveurs") : t("Arrêter le serveur"), action: "quitter" },
];
