// Erreurs de l'application, conservées sur l'ordinateur : un fichier par jour, pendant 14 jours. Rien n'est envoyé.
// Chaque erreur commence par sa date et son heure. Les lignes en retrait disent où elle s'est produite dans le code.
// Le texte des notes et les jetons ne sont pas écrits. Le titre d'une note peut l'être.
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const JOURS = 14;
const FICHIER = /^\d{4}-\d{2}-\d{2}\.log$/;
const ERREUR = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) (.*)$/;
const REPETITION = 60_000; // la même erreur, répétée sans arrêt, est écrite une fois par minute

// Heure de l'ordinateur : { jour: "2026-12-25", heure: "13:28:05" }.
function decouper(date) {
  const deux = (nombre) => String(nombre).padStart(2, "0");
  return {
    jour: `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`,
    heure: `${deux(date.getHours())}:${deux(date.getMinutes())}:${deux(date.getSeconds())}`,
  };
}

// Première ligne seulement : les suivantes, et l'extrait d'un message de JSON.parse, peuvent citer le contenu d'un fichier.
const resumer = (texte) => String(texte).split("\n")[0].replace(/,? ?(\.\.\.)?".*"(\.\.\.)? is not valid JSON/, " : JSON non valide").trim();
function decrire(element) {
  if (!(element instanceof Error)) return { texte: resumer(typeof element === "object" ? "" : element), appels: [] };
  return { texte: resumer(element.message || element.name), appels: (element.stack ?? "").split("\n").filter((ligne) => /^\s+at /.test(ligne)) };
}

// secrets : textes à masquer, comme les jetons. lireDate : remplacée dans les tests.
export function ouvrirErreurs({ dossier, secrets = [], lireDate = () => new Date() }) {
  let precedente = { texte: "", moment: 0 };
  const masquer = (texte) => secrets.filter(Boolean).reduce((masque, secret) => masque.replaceAll(secret, "[masqué]"), texte);
  const lister = () => readdirSync(dossier).filter((nom) => FICHIER.test(nom)).sort();

  // Écrire une erreur ne doit jamais en causer une autre : un disque plein, par exemple, est ignoré.
  function noter(...elements) {
    try {
      const date = lireDate();
      const parties = elements.map(decrire);
      const texte = masquer(parties.map((partie) => partie.texte).filter(Boolean).join(" "));
      if (texte === precedente.texte && date - precedente.moment < REPETITION) return;
      precedente = { texte, moment: date };
      const { jour, heure } = decouper(date);
      mkdirSync(dossier, { recursive: true });
      appendFileSync(join(dossier, `${jour}.log`), [`${jour} ${heure} ${texte}`, ...parties.flatMap(({ appels }) => appels).map(masquer), ""].join("\n"));
      for (const nom of lister().slice(0, -JOURS)) rmSync(join(dossier, nom));
    } catch {}
  }

  // Dernière erreur conservée : { date, texte }, ou undefined.
  function lireDerniere() {
    try {
      for (const nom of lister().reverse()) {
        const trouvee = readFileSync(join(dossier, nom), "utf8").split("\n").findLast((ligne) => ERREUR.test(ligne));
        if (!trouvee) continue;
        const [, jour, heure, texte] = trouvee.match(ERREUR);
        return { date: new Date(`${jour}T${heure}`).toISOString(), texte };
      }
    } catch {} // aucun dossier : aucune erreur
    return undefined;
  }

  // Le dossier est créé au besoin : la personne peut l'ouvrir avant la première erreur.
  function preparer() {
    mkdirSync(dossier, { recursive: true });
    return dossier;
  }
  return { noter, lireDerniere, preparer, dossier };
}

// Conserve aussi tout ce que l'application écrit avec console.error, et les erreurs que le code n'a pas prévues.
export function suivreErreurs(erreurs) {
  const afficher = console.error;
  console.error = (...elements) => {
    afficher(...elements);
    erreurs.noter(...elements);
  };
  process.on("uncaughtExceptionMonitor", (erreur) => erreurs.noter("Erreur non prévue :", erreur)); // sans changer ce que fait Electron ensuite
  process.on("unhandledRejection", (erreur) => console.error("Erreur non prévue :", erreur));
}
