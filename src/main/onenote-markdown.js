// Met en Markdown une page de OneNote, telle que la décrit lecteur-onenote/src/lib.rs.
// Le texte seul est conservé : une mention remplace une image, un dessin ou un fichier joint. Les couleurs, le soulignement et la place des blocs ne sont pas repris.
import { t } from "../shared/langue.js";

const MENTIONS = { image: t("Image non importée"), encre: t("Écriture manuscrite non importée"), inconnu: t("Contenu non importé") };
const mentionner = (contenu) => `*${contenu.type === "fichier" ? t`Fichier non importé\u00a0: ${proteger(contenu.nom || t("sans nom"))}` : MENTIONS[contenu.type]}*`;

// Signes que Markdown interpréterait. Au début d'une ligne, « 1. », « - », « + » et « # » en font aussi partie : voir protegerDebut.
// Une adresse écrite dans le texte ne change pas : elle demeure un lien.
const proteger = (texte) => texte.split(/(https?:\/\/[^\s<>]+)/).map((partie, rang) => (rang % 2 ? partie : partie.replace(/[\\`*_[\]<~|]/g, "\\$&"))).join("");
const protegerDebut = (ligne) => ligne.replace(/^(\s*)(#{1,6}(?=\s|$)|[-+](?=\s|$)|>|={3,}|-{3,})/, "$1\\$2").replace(/^(\s*\d+)([.)])(?=\s|$)/, "$1\\$2");

const SIGNES = [["barre", "~~"], ["gras", "**"], ["italique", "*"]];

// Texte d'un paragraphe : passages de même forme, avec leurs signes. Les espaces du bord demeurent à l'extérieur des signes, sinon Markdown ne les reconnaît pas.
function formerPassages({ texte, passages = [], liens = [], ...style }) {
  const fins = passages.map(({ fin }) => Math.min(fin ?? texte.length, texte.length));
  const bornes = [...new Set([0, ...fins, ...liens.flatMap(({ debut, fin }) => [debut, fin]), texte.length])].filter((borne) => borne <= texte.length).sort((a, b) => a - b);
  const morceaux = [];
  for (let rang = 1; rang < bornes.length; rang += 1) {
    const [debut, fin] = [bornes[rang - 1], bornes[rang]];
    const forme = passages[fins.findIndex((autre) => debut < autre)] ?? style;
    if (forme.masque) continue; // adresse d'un lien, que OneNote écrit dans le texte
    const lien = liens.find((autre) => debut >= autre.debut && fin <= autre.fin)?.cible;
    const cle = SIGNES.filter(([nom]) => forme[nom]).map(([, signe]) => signe).join(" ");
    const precedent = morceaux.at(-1);
    if (precedent && precedent.cle === cle && precedent.lien === lien) precedent.texte += texte.slice(debut, fin);
    else morceaux.push({ texte: texte.slice(debut, fin), cle, lien });
  }
  return morceaux;
}
const estAdresse = (cible) => /^(https?:|mailto:|tel:)/i.test(cible); // un lien vers une page de OneNote ne mène nulle part dans Portulan : son texte seul demeure
function ecrireMorceau({ texte, cle, lien }) {
  const [, avant, coeur, apres] = texte.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!coeur) return texte;
  const signes = cle ? cle.split(" ") : [];
  const contenu = signes.join("") + proteger(coeur) + signes.toReversed().join("");
  return `${avant}${lien && estAdresse(lien) ? `[${contenu}](${/[\s()]/.test(lien) ? `<${lien.replace(/[<>]/g, encodeURIComponent)}>` : lien})` : contenu}${apres}`;
}

// Lignes d'un paragraphe. OneNote sépare les lignes par un retour (U+000B ou un saut de ligne). Un passage mis en forme est fermé à la fin de chaque ligne.
const RETOUR = /\r\n|[\r\n\v\u2028]/;
function ecrireLignes(contenu) {
  const lignes = [[]];
  for (const morceau of formerPassages(contenu)) {
    morceau.texte.split(RETOUR).forEach((texte, rang) => {
      if (rang > 0) lignes.push([]);
      lignes.at(-1).push(ecrireMorceau({ ...morceau, texte }));
    });
  }
  return lignes.map((ligne) => ligne.join("").replace(/[\ufffc\ufddf\ufdef\ufff3\ufff4\0]/g, "").trim());
}
const lireTitre = (style) => Number(style?.match(/^h([1-6])$/i)?.[1] ?? 0);

// Cellule d'un tableau : une seule ligne en Markdown.
const ecrireCellule = (elements) => elements.flatMap(listerContenus).map((contenu) => (contenu.type === "texte" ? ecrireLignes(contenu).filter(Boolean).join(" ") : contenu.type === "tableau" ? contenu.rangees.map((rangee) => rangee.map(ecrireCellule).filter(Boolean).join(", ")).join(" ") : mentionner(contenu))).filter(Boolean).join(" ");
const listerContenus = ({ contenu, enfants }) => [...contenu, ...enfants.flatMap(listerContenus)];
function ecrireTableau({ rangees }) {
  if (rangees.length === 0) return [];
  const largeur = Math.max(...rangees.map((rangee) => rangee.length));
  const [entete, ...suite] = rangees.map((rangee) => `| ${Array.from({ length: largeur }, (_, rang) => ecrireCellule(rangee[rang] ?? [])).join(" | ")} |`);
  return [entete, `|${" --- |".repeat(largeur)}`, ...suite];
}

// Un élément donne des blocs : { liste, lignes, retrait }. liste : « puces » ou « nombres », ou null pour un paragraphe. Une case à cocher est toujours dans une liste à puces.
// retrait : profondeur dans les listes. Un paragraphe en retrait sous un autre paragraphe n'a pas de forme en Markdown : il demeure un paragraphe.
function* listerBlocs({ liste, contenu, enfants }, retrait) {
  const tache = contenu.find(({ tache: etat }) => typeof etat === "boolean")?.tache;
  const sorte = tache === undefined ? liste ?? null : "puces";
  const marque = sorte !== null;
  let premier = true;
  for (const partie of contenu) {
    if (partie.type === "tableau") {
      yield { liste: null, retrait: retrait + (marque && !premier ? 1 : 0), lignes: ecrireTableau(partie), entier: true };
      premier = false;
      continue;
    }
    const mention = partie.type === "texte" ? undefined : mentionner(partie);
    const lignes = mention ? [mention] : ecrireLignes(partie);
    if (partie.encre) lignes.push(`*${MENTIONS.encre}*`);
    while (lignes.length > 0 && !lignes.at(-1)) lignes.pop();
    while (lignes.length > 0 && !lignes[0]) lignes.shift();
    if (lignes.length === 0) continue;
    const niveau = partie.type === "texte" && !marque ? lireTitre(partie.style) : 0;
    if (niveau > 0) yield { liste: null, retrait, lignes: [`${"#".repeat(Math.min(niveau + 1, 6))} ${lignes.filter(Boolean).join(" ")}`], entier: true }; // le titre de la page est le nom de la note
    else yield { liste: premier ? sorte : null, tache: premier ? tache : undefined, retrait: retrait + (marque && !premier ? 1 : 0), lignes: lignes.map(protegerDebut), mention };
    premier = false;
  }
  for (const enfant of enfants) yield* listerBlocs(enfant, retrait + (marque ? 1 : 0));
}

// Un bloc de même liste suit le précédent sans ligne vide. Les autres sont séparés. Le retrait suit la largeur du signe de chaque niveau : deux espaces sous « - », trois sous « 1. ».
function reunir(blocs) {
  const largeurs = []; // de chaque niveau de liste ouvert
  const numeros = [];
  let texte = "";
  let precedent;
  for (const bloc of blocs) {
    if (!bloc.liste && precedent?.mention && bloc.mention === precedent.mention) continue; // un dessin a souvent plusieurs parties : une seule mention suffit
    const retrait = Math.min(bloc.retrait, largeurs.length); // OneNote permet de sauter un niveau
    largeurs.length = retrait;
    const marge = " ".repeat(largeurs.reduce((somme, largeur) => somme + largeur, 0));
    let signe = "";
    if (bloc.liste) {
      const suite = numeros[retrait]?.liste === bloc.liste ? numeros[retrait].numero + 1 : 1;
      numeros.length = retrait;
      numeros[retrait] = { liste: bloc.liste, numero: suite };
      signe = bloc.liste === "nombres" ? `${suite}. ` : "- ";
      largeurs[retrait] = signe.length;
      if (bloc.tache !== undefined) signe += `[${bloc.tache ? "x" : " "}] `;
    } else numeros.length = retrait;
    const interieur = marge + " ".repeat(bloc.liste ? largeurs[retrait] : 0);
    const lignes = bloc.lignes.map((ligne, rang) => (ligne === "" ? "" : `${rang === 0 ? marge + signe : interieur}${ligne}`));
    // Un saut de ligne dans un paragraphe s'écrit avec une barre oblique inverse à la fin de la ligne.
    const contenu = bloc.entier ? lignes.join("\n") : lignes.map((ligne, rang) => (ligne && lignes[rang + 1] ? `${ligne}\\` : ligne)).join("\n");
    const estSerre = bloc.liste && precedent?.liste;
    const changeDeListe = bloc.liste && precedent?.liste && precedent.liste !== bloc.liste && precedent.retrait === retrait;
    if (precedent) texte += estSerre && !changeDeListe ? "\n" : "\n\n";
    texte += contenu;
    precedent = { liste: bloc.liste, retrait, mention: bloc.mention };
  }
  return texte;
}

// page : { blocs }. Retourne le texte, sans saut de ligne à la fin, ou une chaîne vide.
export const ecrireMarkdown = ({ blocs }) => reunir(blocs.flatMap((bloc) => [...listerBlocs(bloc, 0)])).replace(/\n{3,}/g, "\n\n").trim();
