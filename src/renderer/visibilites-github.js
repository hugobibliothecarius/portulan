// Visibilité d'un dépôt GitHub, dans l'ordre d'affichage. Les clés sont celles de github.js.
import { t } from "../shared/langue.js";
export const VISIBILITES = { prive: t("Privé"), public: t("Public") };
export const listerVisibilites = () => Object.entries(VISIBILITES).map(([valeur, titre]) => ({ valeur, titre }));
