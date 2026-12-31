// Avis affichés en haut d'une note.
import { t } from "./langue.js";
export const A_RELIRE = t("Cette note a changé ici et sur le serveur pendant que vous étiez hors ligne. Relisez-la.");
export const PROJET_A_RELIRE = t("La note du projet a changé ici et sur le serveur pendant que vous étiez hors ligne. Relisez-la.");
export const decrireCopie = (nom) => t`Votre texte est conservé dans « ${nom} »`;
export const SANS_FORME = t("Cette note est affichée en mode source : sa mise en forme n'a pas pu être lue.");
