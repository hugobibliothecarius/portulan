// Règles de « npm run verification ». Elles signalent des erreurs que les tests ne voient pas. Elles ne changent rien à la mise en forme.
import globals from "globals";

const PAGES = ["src/renderer/**", "site/**"];
// Limites entre les dossiers de src : chaque liste nomme ce qu'un dossier ne peut pas importer.
const interdire = (files, message, ...group) => ({ files, rules: { "no-restricted-imports": ["error", { patterns: [{ group, message }] }] } });

export default [
  { ignores: ["**/assemblage/", "site/publication/", "donnees/", "executables/", "installateurs/"] },
  {
    files: ["**/*.js", "**/*.cjs"],
    linterOptions: { noInlineConfig: true }, // un commentaire ne peut pas désactiver une règle
    rules: {
      "no-undef": "error", // nom qui n'existe pas
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
      "no-const-assign": "error",
      "no-dupe-args": "error",
      "no-dupe-else-if": "error",
      "no-dupe-keys": "error",
      "no-duplicate-case": "error",
      "no-fallthrough": "error",
      "no-func-assign": "error",
      "no-import-assign": "error",
      "no-self-assign": "error",
      "no-unreachable": "error",
      "no-unsafe-finally": "error",
      "no-unsafe-negation": "error",
      "no-debugger": "error",
      "no-else-return": "error",
      "no-empty": "error", // un bloc vide dit pourquoi il l'est
      "no-lonely-if": "error",
      "no-unneeded-ternary": "error",
      "no-useless-assignment": "error",
      "no-useless-catch": "error",
      "no-useless-return": "error",
      "preserve-caught-error": "error", // une erreur relancée conserve sa cause
      "use-isnan": "error",
      "valid-typeof": "error",
    },
  },
  { files: ["src/main/**", "src/server/**", "tests/**", "*.js"], languageOptions: { globals: globals.node } },
  { files: ["src/preload/**"], languageOptions: { sourceType: "commonjs", globals: { ...globals.node, ...globals.browser } } },
  { files: PAGES, languageOptions: { globals: globals.browser } },
  { files: ["src/shared/**"], languageOptions: { globals: globals["shared-node-browser"] } },
  { files: ["src/shared/adresses.js"], languageOptions: { globals: { window: "readonly" } } }, // deux de ses fonctions ne servent qu'aux pages
  interdire(PAGES, "Une page n'a accès ni à Node.js, ni à Electron, ni au serveur : passer par le pont.", "node:*", "electron", "**/main/**", "**/server/**", "**/preload/**"),
  interdire(["src/shared/**"], "Un module partagé ne dépend que d'autres modules partagés.", "node:*", "electron", "**/main/**", "**/server/**", "**/preload/**", "**/renderer/**"),
  interdire(["src/server/**"], "Le serveur est distribué sans l'application.", "electron", "**/main/**", "**/preload/**", "**/renderer/**"),
];
