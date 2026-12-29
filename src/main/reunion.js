// Réunit deux versions d'une même note, écrites sur deux ordinateurs à partir d'un texte commun.
import * as Y from "yjs";
import { comparerTextes } from "../shared/fusion.js";

const ENTETE = /^---\n([\s\S]*?\n)?---(\n|$)/;
const estMeme = (a, b) => a.position === b.position && a.retire === b.retire && a.ajoute === b.ajoute;

// Applique des passages, de la fin vers le début : les positions restantes demeurent exactes.
function modifier(etat, passages) {
  const copie = new Y.Doc();
  Y.applyUpdate(copie, etat);
  const texte = copie.getText("contenu");
  copie.transact(() => {
    for (const { position, retire, ajoute } of passages.toReversed()) {
      texte.delete(position, retire.length);
      texte.insert(position, ajoute);
    }
  });
  return Y.encodeStateAsUpdate(copie);
}

// Texte que les deux versions ont en commun, employé quand leur origine n'est pas connue : rien n'est alors retiré.
const lireCommun = (local, distant) => comparerTextes(local, distant).toReversed()
  .reduce((texte, { position, retire }) => texte.slice(0, position) + texte.slice(position + retire.length), local);

function reunirCorps(base, local, distant) {
  const recus = comparerTextes(base, distant);
  const ecrits = comparerTextes(base, local).filter((passage) => !recus.some((autre) => estMeme(passage, autre))); // la même correction, faite des deux côtés, reste une seule fois
  const document = new Y.Doc();
  document.getText("contenu").insert(0, base);
  const etat = Y.encodeStateAsUpdate(document);
  for (const passages of [recus, ecrits]) Y.applyUpdate(document, modifier(etat, passages));
  return document.getText("contenu").toString();
}

// Propriétés d'un en-tête : { nom, lignes }, où les lignes d'une liste suivent le nom.
function lireBlocs(entete) {
  const blocs = [];
  for (const ligne of entete.split("\n").slice(1, -1).filter((texte) => texte !== "---")) {
    if (blocs.length === 0 || /^[^\s#-][^:]*:/.test(ligne)) blocs.push({ nom: ligne.split(":")[0], lignes: [ligne] });
    else blocs.at(-1).lignes.push(ligne);
  }
  return blocs;
}
const ecrireBloc = ({ lignes }) => lignes.join("\n");

// Une propriété changée d'un seul côté prend sa nouvelle valeur. Changée des deux côtés, elle garde celle de cet ordinateur, et une liste reçoit les ajouts et les retraits des deux.
function reunirEntetes(base, local, distant) {
  const [anciens, ecrits, recus] = [base, local, distant].map(lireBlocs);
  const trouver = (blocs, nom) => blocs.find((bloc) => bloc.nom === nom);
  const lire = (bloc) => bloc && ecrireBloc(bloc);
  const noms = [...new Set([...ecrits, ...recus].map(({ nom }) => nom))];
  const blocs = noms.flatMap((nom) => {
    const [ancien, ecrit, recu] = [anciens, ecrits, recus].map((liste) => trouver(liste, nom));
    if (lire(ecrit) === lire(ancien)) return recu ?? [];
    if (lire(recu) === lire(ancien) || lire(recu) === lire(ecrit)) return ecrit ?? [];
    if (!ecrit || !recu) return ecrit ?? recu; // retirée d'un côté et changée de l'autre : elle reste
    if (ecrit.lignes.length === 1 || recu.lignes.length === 1) return ecrit;
    const connues = ancien?.lignes.slice(1) ?? [];
    const conservees = ecrit.lignes.slice(1).filter((ligne) => recu.lignes.includes(ligne) || !connues.includes(ligne));
    const ajoutees = recu.lignes.slice(1).filter((ligne) => !connues.includes(ligne) && !conservees.includes(ligne));
    return { nom, lignes: [ecrit.lignes[0], ...conservees, ...ajoutees] };
  });
  return blocs.length > 0 ? `---\n${blocs.map(ecrireBloc).join("\n")}\n---\n` : "";
}

// base : dernier texte commun aux deux ordinateurs, ou undefined.
export function reunirVersions(base, local, distant) {
  if (local === distant || distant === base) return local;
  if (local === base) return distant;
  const separer = (texte) => {
    const entete = texte.match(ENTETE)?.[0] ?? "";
    return [entete, texte.slice(entete.length)];
  };
  const [[enteteLocal, corpsLocal], [enteteDistant, corpsDistant]] = [local, distant].map(separer);
  const [enteteBase, corpsBase] = base === undefined ? ["", lireCommun(corpsLocal, corpsDistant)] : separer(base);
  const entete = enteteLocal === enteteDistant ? enteteLocal : reunirEntetes(enteteBase, enteteLocal, enteteDistant);
  return entete + (corpsLocal === corpsDistant ? corpsLocal : reunirCorps(corpsBase, corpsLocal, corpsDistant));
}
