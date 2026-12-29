// Vérifie les modifications qu'une page fait dans une note de projet, seule ou en même temps qu'une autre personne.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as Y from "yjs";
import { comparerTextes } from "../src/shared/fusion.js";
import {
  ajouterElement, basculerTag, composerMandat, composerProjet, deplacerAttentes, deplacerElement, deplacerObjectif, inscrireNotes, listerAdresses, modifierAdresses, modifierElement, modifierListe, modifierPropriete, nettoyer, remplacerAdresse, retirerElement,
} from "../src/shared/modification.js";
import { ajouterNotes, partagerNote } from "../src/shared/note.js";

const NOTE = `---
etat: En cours # rappel
echeance: 2027-01-29
volet: Recherche
demandeur:
  - "[[Fiche|Chloé Gagnon]]"
code: https://github.com/exemple/outil
---

Texte du projet.

## Documents

- [Affiche](https://exemple.org/a) : version finale
- [Budget](https://exemple.org/b)
- [Rôles](R%C3%B4les.md)

## Jalons

- [ ] 2027-01-08 Rédiger
- [ ] 2027-01-15 Réserver
- [x] 2026-12-20 Choisir
`;
const jalon = (rang, note = NOTE) => partagerNote(note).jalons[rang];
const documentDe = (rang) => partagerNote(NOTE).ressources[rang];

const cas = [
  ["terminer un jalon", modifierElement(NOTE, "Jalons", jalon(0), { ...jalon(0), termine: true }), "- [ ] 2027-01-08", "- [x] 2027-01-08"],
  ["rouvrir un jalon", modifierElement(NOTE, "Jalons", jalon(2), { ...jalon(2), termine: false }), "- [x] 2026-12-20", "- [ ] 2026-12-20"],
  ["modifier un jalon et retirer sa date", modifierElement(NOTE, "Jalons", jalon(1), { ...jalon(1), texte: "Louer", date: "" }), "2027-01-15 Réserver", "Louer"],
  ["ajouter une attente à un jalon", modifierElement(NOTE, "Jalons", jalon(0), { ...jalon(0), attentes: ["Avis", "Budget"] }), "Rédiger", "Rédiger (attente\u00a0: Avis, Budget)"],
  ["une attente avec une virgule", modifierElement(NOTE, "Jalons", jalon(0), { ...jalon(0), attentes: ["Avis, puis budget", "1,5 h"] }), "Rédiger", "Rédiger (attente\u00a0: Avis\\, puis budget, 1,5 h)"],
  ["retirer un jalon", retirerElement(NOTE, "Jalons", jalon(1)), "- [ ] 2027-01-15 Réserver\n", ""],
  ["ajouter un jalon", ajouterElement(NOTE, "Jalons", { texte: "Bilan", date: "", termine: false }), "Choisir\n", "Choisir\n- [ ] Bilan\n"],
  ["modifier un document", modifierElement(NOTE, "Ressources", documentDe(1), { titre: "Budget [2027]", adresse: "https://exemple.org/b (1)", description: "à jour" }),
    "[Budget](https://exemple.org/b)", "[Budget \\[2027\\]](<https://exemple.org/b (1)>) : à jour"],
  ["monter un document", deplacerElement(NOTE, "Ressources", documentDe(2), (rang) => rang - 1),
    "- [Budget](https://exemple.org/b)\n- [Rôles](R%C3%B4les.md)", "- [Rôles](R%C3%B4les.md)\n- [Budget](https://exemple.org/b)"],
  ["changer l'état en conservant le commentaire", modifierPropriete(NOTE, "etat", "Terminé"), "En cours", "Terminé"],
  ["ajouter une propriété", modifierPropriete(NOTE, "priorite", 2), "outil\n---", "outil\npriorite: 2\n---"],
  ["retirer une propriété", modifierPropriete(NOTE, "echeance", null), "echeance: 2027-01-29\n", ""],
  ["ajouter un nom sans défaire le lien vers une fiche", modifierListe(NOTE, "demandeur", ["Chloé Gagnon", "Louis Tremblay"]), "Gagnon]]\"\n", "Gagnon]]\"\n  - Louis Tremblay\n"],
  ["inscrire un seul responsable en texte", modifierListe(NOTE, "responsable", ["Alice"]), "outil\n---", "outil\nresponsable: Alice\n---"],
  ["inscrire une attente qui ressemble à du YAML", modifierListe(NOTE, "attentes", ["Avis : oui # non"]), "outil\n---", "outil\nattentes:\n  - \"Avis : oui # non\"\n---"],
];
for (const [nom, resultat, avant, apres] of cas) test(nom, () => {
  assert.equal(resultat, NOTE.replace(avant, apres));
  assert.equal(partagerNote(resultat).suivi.erreur, undefined);
});

test("ce qui est écrit est relu à l'identique", () => {
  for (const titre of ["a [b] \\c", "Côté (1)"]) for (const adresse of ["https://exemple.org/a_(1", "Notes de l'atelier.md", "https://exemple.org/a"]) {
    const nouveau = { titre, adresse, description: "d : e" };
    assert.deepEqual(partagerNote(ajouterElement(NOTE, "Ressources", nouveau)).ressources[0], nouveau);
  }
});

test("la première liste et la première valeur sont créées", () => {
  const element = { texte: "Un", date: "", termine: false };
  for (const [note, attendu] of [["", "\n## Jalons\n\n- [ ] Un\n"], ["Texte", "Texte\n\n## Jalons\n\n- [ ] Un\n"], ["Texte\n", "Texte\n\n## Jalons\n\n- [ ] Un\n"]]) {
    assert.equal(ajouterElement(note, "Jalons", element), attendu);
    assert.equal(partagerNote(attendu).libres.length, 1, "un endroit où écrire");
  }
  assert.equal(modifierPropriete("Texte", "etat", "En cours"), "---\netat: En cours\n---\n\nTexte");
  assert.equal(modifierPropriete("---\netat:\n---\n", "etat", "En cours"), "---\netat: En cours\n---\n");
  assert.equal(modifierPropriete("---\n---\n", "etat", "En cours"), "---\netat: En cours\n---\n");
});

test("la section disparaît avec son dernier élément", () => {
  const note = "Avant.\n\n## Jalons\n\n- [ ] Un\n\n## Après\n";
  assert.equal(retirerElement(note, "Jalons", jalon(0, note)), "Avant.\n\n## Après\n");
});

test("un texte écrit à côté d'un bloc de Portulan reste quand le dernier élément est retiré", () => {
  const bloc = "```portulan\navancement\n2027-01-08 Rédiger\n```\n";
  const note = `## Avancement\n\nSur le bloc.\n\n${bloc}\nSous le bloc.\n\n## Après\n`;
  assert.equal(retirerElement(note, "Jalons", jalon(0, note)), note.replace(bloc, ""));
});

test("un bloc de Portulan conserve sa forme", () => {
  const note = "## Avancement\n\n```portulan\navancement\n✓ 2026-12-20 Choisir\n2027-01-08 Rédiger\n```\n";
  assert.equal(modifierElement(note, "Jalons", jalon(1, note), { ...jalon(1, note), termine: true }), note.replace("2027", "✓ 2027"));
  assert.equal(ajouterElement(note, "Jalons", { texte: "Bilan", date: "", termine: false }), note.replace("Rédiger", "Rédiger\nBilan"));
});

test("une nouvelle adresse va dans la propriété de son service", () => {
  const adresses = [...listerAdresses(NOTE), "https://github.com/exemple/site", "things:///show?id=1", "https://exemple.org/dossier"];
  const note = modifierAdresses(NOTE, adresses);
  assert.ok(note.includes("code: https://github.com/exemple/outil\n"));
  assert.ok(note.includes("repertoires_github:\n  - https://github.com/exemple/site\n"));
  assert.ok(note.includes("taches: things:///show?id=1\n"));
  assert.ok(note.includes("dossiers_en_ligne:\n  - https://exemple.org/dossier\n"));
  assert.equal(modifierAdresses(note, listerAdresses(NOTE)), NOTE);
});

test("l'adresse de teams reste dans sa propriété quand un autre lien change", () => {
  const note = "---\nteams: https://exemple.org/equipe\ntaches: things:///show?id=1\n---\n";
  const apres = modifierAdresses(note, ["https://exemple.org/equipe", "https://exemple.sharepoint.com/a"]);
  assert.ok(apres.includes("teams: https://exemple.org/equipe\n"));
  assert.ok(apres.includes("dossiers_en_ligne:\n  - https://exemple.sharepoint.com/a\n"));
});

test("les participants d'une rencontre restent dans sa note quand son commentaire change", () => {
  const note = "---\ntype: rencontre\nparticipants:\n  - Alice\n---\n";
  const apres = modifierListe(note, "commentaire", ["Relire"]);
  assert.ok(apres.includes("participants:\n  - Alice\n"));
  assert.ok(apres.includes("commentaire: Relire\n"));
});

test("une entête illisible n'est pas modifiée", () => {
  assert.equal(modifierPropriete("---\netat En cours\nb: 1\n---\n", "etat", "Terminé"), null);
});

test("un élément modifié ou retiré par une autre personne n'est pas remplacé par un autre", () => {
  const note = NOTE.replace("2027-01-15 Réserver", "2027-01-20 Réserver");
  assert.equal(retirerElement(note, "Jalons", jalon(1)), null);
  assert.equal(modifierElement(note, "Jalons", jalon(1), jalon(0)), null);
  // Une ligne ajoutée plus haut ne change pas la cible.
  const decalee = NOTE.replace("- [ ] 2027-01-08", "- [ ] Nouveau\n- [ ] 2027-01-08");
  assert.equal(retirerElement(decalee, "Jalons", jalon(1)), decalee.replace("- [ ] 2027-01-15 Réserver\n", ""));
});

// Deux personnes modifient la même note avant d'avoir reçu la modification de l'autre.
const modifierEnsemble = (...modifications) => modifierEnsembleDepuis(NOTE, ...modifications);
function modifierEnsembleDepuis(note, ...modifications) {
  const copies = modifications.map((modifier) => {
    const depart = new Y.Doc();
    depart.clientID = 1;
    depart.getText("contenu").insert(0, note);
    const copie = new Y.Doc();
    Y.applyUpdate(copie, Y.encodeStateAsUpdate(depart));
    const texte = copie.getText("contenu");
    copie.transact(() => {
      for (const { position, retire, ajoute } of comparerTextes(note, modifier(note)).reverse()) {
        texte.delete(position, retire.length);
        texte.insert(position, ajoute);
      }
    });
    return copie;
  });
  for (const copie of copies) for (const autre of copies) Y.applyUpdate(copie, Y.encodeStateAsUpdate(autre));
  const [un, deux] = copies.map((copie) => copie.getText("contenu").toString());
  assert.equal(un, deux);
  return un;
}
const terminer = (note) => modifierElement(note, "Jalons", jalon(0), { ...jalon(0), termine: true });

test("titre et date d'un même jalon modifiés en même temps : les deux sont conservés", () => {
  const titre = (note) => modifierElement(note, "Jalons", jalon(0), { ...jalon(0), texte: "Relire" });
  const date = (note) => modifierElement(note, "Jalons", jalon(0), { ...jalon(0), date: "2027-02-01" });
  assert.equal(modifierEnsemble(titre, date), NOTE.replace("2027-01-08 Rédiger", "2027-02-01 Relire"));
});

test("même jalon terminé par deux personnes : il est terminé, et rien d'autre ne change", () => {
  const { jalons } = partagerNote(modifierEnsemble(terminer, terminer));
  assert.deepEqual(jalons, partagerNote(terminer(NOTE)).jalons);
});

test("jalon terminé pendant qu'un autre est retiré ou ajouté", () => {
  const retirer = (note) => retirerElement(note, "Jalons", jalon(1));
  const ajouter = (note) => ajouterElement(note, "Jalons", { texte: "Bilan", date: "", termine: false });
  assert.equal(modifierEnsemble(terminer, retirer), retirer(terminer(NOTE)));
  assert.equal(modifierEnsemble(terminer, ajouter), ajouter(terminer(NOTE)));
  assert.equal(partagerNote(modifierEnsemble(ajouter, ajouter)).jalons.length, 4, "le même jalon ajouté par deux personnes est affiché une fois");
});

test("les attentes de l'entête passent dans la ligne du prochain jalon, une seule fois", () => {
  const note = NOTE.replace("volet:", "attentes:\n  - Avis\n  - Budget\nattentes_recues:\n  - Salle\nvolet:");
  const attendu = NOTE.replace("volet:", "attentes_recues:\n  - Salle\nvolet:").replace("Rédiger", "Rédiger (attente\u00a0: Avis, Budget)");
  assert.equal(deplacerAttentes(note), attendu);
  assert.equal(deplacerAttentes(attendu), attendu);
  const ensemble = partagerNote(modifierEnsembleDepuis(note, deplacerAttentes, deplacerAttentes));
  assert.deepEqual(ensemble.jalons[0].attentes, ["Avis", "Budget"]);
  assert.equal(ensemble.suivi.attentes, undefined);
  const sansJalon = "---\nattentes: Avis\n---\n\nTexte";
  assert.equal(deplacerAttentes(sansJalon), sansJalon);
});

test("état et échéance modifiés en même temps", () => {
  const etat = (note) => modifierPropriete(note, "etat", "Terminé");
  const echeance = (note) => modifierPropriete(note, "echeance", "2027-03-01");
  assert.equal(modifierEnsemble(etat, echeance), echeance(etat(NOTE)));
});

test("un mot-clé s'ajoute ou se retire, sans changer ceux de Portulan", () => {
  const texte = '---\ntags:\n  - projet-suivi\n  - "#Entrevues"\n---\nTexte';
  assert.equal(basculerTag(texte, "archives"), '---\ntags:\n  - projet-suivi\n  - "#Entrevues"\n  - archives\n---\nTexte');
  assert.equal(basculerTag(texte, "entrevues"), "---\ntags:\n  - projet-suivi\n---\nTexte");
  assert.equal(partagerNote(basculerTag("Texte", "archives")).suivi.motsCles[0], "archives", "note sans propriété");
});

test("un nouveau projet contient seulement les propriétés remplies", () => {
  const saisie = { etat: "À commencer", echeance: "", priorite: "2" };
  const { suivi } = partagerNote(composerProjet(saisie, "Alice Martin"));
  assert.deepEqual([suivi.type, suivi.etat, suivi.echeance, suivi.priorite, suivi.responsables],
    ["projet", "À commencer", undefined, 2, ["Alice Martin"]]);
  assert.match(composerProjet({ ...saisie, attribution: { cle: "specialite", valeur: "Son" } }, "Alice Martin"), /^specialite: Son$/m);
  assert.equal(composerMandat({ date: "2026-12-26", etat: "Actif", attribution: { cle: "specialite", valeur: "Son" } }), "---\ntype: mandat\ncreation: 2026-12-26\netat: Actif\nspecialite: Son\n---\n");
  assert.equal(composerMandat({ date: "2026-12-26" }), "---\ntype: mandat\ncreation: 2026-12-26\n---\n");
});

test("un objectif s'ajoute, se coche, se déplace et se retire", () => {
  const [un, deux] = [{ texte: "Informer", termine: false }, { texte: "2027-01-08 [Plan](Plan.md)", termine: false }];
  const note = ajouterElement(ajouterElement("Texte\n", "Objectifs", un), "Objectifs", deux);
  assert.equal(note, "Texte\n\n## Objectifs\n\n- [ ] Informer\n- [ ] 2027-01-08 [Plan](Plan.md)\n");
  assert.deepEqual(partagerNote(note).objectifs, [un, deux]);
  const coche = (texte) => modifierElement(texte, "Objectifs", un, { ...un, termine: true });
  assert.equal(coche(note), note.replace("[ ] Informer", "[x] Informer"));
  assert.deepEqual(partagerNote(modifierEnsembleDepuis(note, coche, coche)).objectifs, [{ ...un, termine: true }, deux], "coché par deux personnes");
  assert.deepEqual(partagerNote(deplacerElement(note, "Objectifs", deux, () => 0)).objectifs, [deux, un]);
  assert.equal(retirerElement(retirerElement(note, "Objectifs", un), "Objectifs", deux).trim(), "Texte");
});

test("l'objectif de l'entête passe en tête de la liste, une seule fois", () => {
  const entete = "---\nobjectif: Informer les classes\netat: En cours\n---\n\nTexte\n";
  const attendu = "---\netat: En cours\n---\n\nTexte\n\n## Objectifs\n\n- [ ] Informer les classes\n";
  assert.deepEqual(partagerNote(entete).objectifs, [{ texte: "Informer les classes", termine: false }]);
  assert.equal(deplacerObjectif(entete), attendu);
  assert.equal(deplacerObjectif(attendu), attendu);
  assert.equal(deplacerObjectif(`${entete}\n## Objectifs\n\n- [x] Publier\n`), attendu.replace("classes\n", "classes\n- [x] Publier\n"));
  const inscrit = `${entete}\n## Objectifs\n\n- [x] Informer les classes\n`;
  assert.deepEqual(partagerNote(inscrit).objectifs, [{ texte: "Informer les classes", termine: true }], "déjà dans la liste");
  assert.equal(deplacerObjectif(inscrit), attendu.replace("[ ]", "[x]"));
  assert.equal(deplacerObjectif("---\nobjectif:\n---\n"), "---\nobjectif:\n---\n", "propriété vide");
});

test("remplace une adresse à sa place", () => {
  const note = modifierAdresses("---\ntitre: A\n---\n", ["https://exemple.org/a", "https://exemple.org/b", "https://exemple.org/c"]);
  const adresses = listerAdresses(note);
  const apres = remplacerAdresse(note, adresses[1], "https://exemple.org/d");
  assert.deepEqual(listerAdresses(apres), [adresses[0], "https://exemple.org/d", adresses[2]]);
  assert.equal(remplacerAdresse(note, "https://exemple.org/absente", "https://exemple.org/d"), null);
  const deplacee = remplacerAdresse(note, adresses[1], "things:///show?id=1");
  assert.deepEqual(listerAdresses(deplacee).toSorted(), [adresses[0], adresses[2], "things:///show?id=1"].toSorted());
});

test("deux modifications d'une liste en même temps ne défont pas la section", () => {
  const note = "Texte\n\n## Objectifs\n\n- [ ] Un\n- [ ] Deux\n- [ ] Trois\n- [ ] Quatre\n\n## Documents\n\n- [A](A.md)\n- [B](B.md)\n";
  const { objectifs, ressources } = partagerNote(note);
  const deplacer = (rang, nouveau) => (texte) => deplacerElement(texte, "Objectifs", objectifs[rang], () => nouveau);
  const cocher = (rang) => (texte) => modifierElement(texte, "Objectifs", objectifs[rang], { ...objectifs[rang], termine: true });
  const lire = (texte) => partagerNote(texte).objectifs.map((objectif) => objectif.texte);
  const verifier = (attendu, ...modifications) => {
    const ensemble = modifierEnsembleDepuis(note, ...modifications);
    assert.deepEqual(lire(ensemble), attendu);
    const propre = nettoyer(ensemble, "Objectifs");
    assert.deepEqual(lire(propre), attendu, "après le nettoyage");
    assert.equal(nettoyer(propre, "Objectifs"), propre);
    assert.equal(propre.match(/^- \[[ x]\] /gm).length, 4, "ni reste ni doublon");
    assert.match(propre, /\n\n## Documents\n\n- \[A\]/);
  };
  verifier(["Quatre", "Un", "Deux", "Trois"], deplacer(3, 0), deplacer(3, 0));
  verifier(["Quatre", "Un", "Deux", "Trois"], deplacer(3, 0), deplacer(3, 1));
  verifier(["Quatre", "Un", "Deux", "Trois"], deplacer(3, 0), cocher(3));
  verifier(["Un", "Trois", "Deux", "Quatre"], deplacer(1, 2), cocher(1));
  verifier(["Deux", "Trois", "Un", "Quatre"], deplacer(0, 2), cocher(0));
  verifier(["Quatre", "Un", "Deux", "Trois"], deplacer(3, 0), cocher(1));
  const monter = (texte) => deplacerElement(texte, "Ressources", ressources[1], () => 0);
  assert.deepEqual(partagerNote(modifierEnsembleDepuis(note, monter, monter)).ressources, ressources.toReversed());
  assert.equal(nettoyer(note, "Objectifs"), note);
});

test("une ressource rejoint la section qui existe, sous son titre actuel ou ancien", () => {
  const nouveau = { titre: "Plan", adresse: "Plan.md", description: "" };
  assert.equal(ajouterElement("Texte\n", "Ressources", nouveau), "Texte\n\n## Ressources\n\n- [Plan](Plan.md)\n");
  assert.equal(ajouterElement("## Documents\n\n- [A](A.md)\n", "Ressources", nouveau), "## Documents\n\n- [Plan](Plan.md)\n- [A](A.md)\n");
});

test("une ressource ajoutée est en tête, et chaque sorte de ligne se déplace parmi celles de la page", () => {
  const notes = ["Atelier", "Rôles", "Budget (2)", "Jambon"].map((nom) => ({ nom }));
  const note = "Texte\n\n## Ressources\n\n- [Affiche](https://exemple.org/a.pdf) : version 2\n- [Rôles](R%C3%B4les.md)\n\n## Jalons\n\n- [ ] Un\n";
  const lister = (texte) => ajouterNotes(partagerNote(texte).ressources, notes, "Atelier");
  const titres = (texte) => lister(texte).map(({ titre }) => titre);
  assert.deepEqual(titres(note), ["Jambon", "Budget (2)", "Affiche", "Rôles"]);

  const inscrite = inscrireNotes(note, notes, "Atelier");
  assert.deepEqual(titres(inscrite), titres(note), "l'ordre affiché ne change pas");
  assert.equal(inscrireNotes(inscrite, notes, "Atelier"), inscrite, "aucune ligne en double");
  assert.deepEqual(titres(ajouterElement(inscrite, "Ressources", { titre: "Plan", adresse: "https://exemple.org/plan", description: "" })), ["Plan", ...titres(note)]);

  lister(note).forEach((element, rang) => {
    for (const [choisirRang, attendu] of [[(actuel) => actuel + 1, Math.min(rang + 1, 3)], [(actuel) => actuel - 1, Math.max(rang - 1, 0)], [() => 3, 3], [() => 0, 0]]) {
      const ordre = titres(note).toSpliced(rang, 1);
      assert.deepEqual(titres(deplacerElement(inscrite, "Ressources", element, choisirRang)), ordre.toSpliced(attendu, 0, element.titre));
    }
  });
  const deplacee = deplacerElement(inscrite, "Ressources", lister(note)[0], () => 3);
  assert.deepEqual(ajouterNotes(partagerNote(deplacee).ressources, [...notes, { nom: "Nouvelle" }], "Atelier").map(({ titre }) => titre), ["Nouvelle", "Budget (2)", "Affiche", "Rôles", "Jambon"], "un ajout laisse l'ordre choisi");
  assert.equal(partagerNote(inscrireNotes("Texte\n", notes, "Atelier")).ressources.length, 3, "la section est créée");
});
