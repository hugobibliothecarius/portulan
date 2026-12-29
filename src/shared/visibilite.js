// Accès des membres de l'équipe aux notes auxquelles ils ne participent pas. Le propriétaire de l'équipe choisit un niveau pour chaque type de note, dans equipe.json.
// Chaque note conserve le niveau que son auteur a accepté : celui du type, à sa création, puis celui que son auteur confirme. Le plus fermé des deux s'applique.
// Un accès plus ouvert attend donc la confirmation de chaque auteur, et un accès plus fermé vaut aussitôt pour toutes les notes.
// « invisible » : rien. « titre » : son titre et ses champs de base. « note » : toute la note, en lecture. « ecriture » : toute la note, dont les membres modifient aussi le contenu. Son titre, ses accès et sa suppression demeurent à son responsable.
export const INVISIBLE = "invisible";
export const TITRE = "titre";
export const NOTE = "note";
export const ECRITURE = "ecriture";
export const NIVEAUX = [INVISIBLE, TITRE, NOTE, ECRITURE];
export const estLisible = (niveau) => niveau === NOTE || niveau === ECRITURE; // le texte au complet

// Niveaux au départ : ceux que Portulan avait avant ce réglage.
// « groupe » : les notes du groupe, que tous les membres modifient au départ. Ce niveau vaut pour les notes des autres : la personne qui a créé une note, et le propriétaire du groupe, conservent leurs droits.
const DEPART = { groupe: ECRITURE, journal: INVISIBLE, projets: TITRE, mandats: TITRE, contacts: INVISIBLE, idees: INVISIBLE, ressources: INVISIBLE };
export const TYPES = Object.keys(DEPART);

// Tous les types ont les mêmes niveaux.
export const estNiveau = (type, niveau) => TYPES.includes(type) && NIVEAUX.includes(niveau);

// Niveau de chaque type. Une valeur absente ou inconnue est remplacée par celle du départ.
export const completerNiveaux = (niveaux = {}) => Object.fromEntries(TYPES.map((type) => [type, estNiveau(type, niveaux?.[type]) ? niveaux[type] : DEPART[type]]));

// Niveau qui s'applique à une note : le plus fermé de ceux qu'on lui donne.
export const limiterNiveau = (...niveaux) => NIVEAUX[Math.min(...niveaux.map((niveau) => NIVEAUX.indexOf(niveau)))];

// Niveau accepté pour un projet ou un mandat de l'équipe. Une fiche créée avant ce réglage n'en contient pas.
export const lireNiveau = ({ visibilite }) => (NIVEAUX.includes(visibilite) ? visibilite : TITRE);
