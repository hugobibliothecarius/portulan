# Contributing

Bug reports and suggestions are welcome. External code isn't accepted: pull requests are closed without review.

## Reporting an issue

1. In the **Issues** tab, check that the bug or suggestion hasn't already been reported.
2. Click **New issue**, then select **Bug** or **Suggestion**.
3. Fill out the form, then click **Create**.

To find your version of Portulan, click your photo or initials, then click **About**.

> [!WARNING]
> Issues are public. Don't include personal data, note content, invite links, or recovery keys.

Report security vulnerabilities privately, as described in the [Security policy](SECURITY.md).

## Development

To set up the code, follow [Tools](docs/installation.md#tools) and steps 1 to 3 of [Building the installer](docs/installation.md#building-the-installer). You can then run these commands:

| Command | Description |
| --- | --- |
| `npm run application` | Opens the app without installing it |
| `npm test` | Runs the automated tests |
| `npm run verification` | Checks for errors and unused code with ESLint and Knip |
| `npm run installateur` | Builds the app installer |
| `npm run executable` | Builds the server executable |
| `npm run site` | Builds the portulan.org site: home page and invite page |

GitHub runs `npm run verification` and `npm test` on every push to `main`.

> [!CAUTION]
> `npm run application` opens the same notes as the installed app. Close the installed app before you run this command.

## Directories

| Path | Contents |
| --- | --- |
| `src/main/` | App's main process, built on Electron |
| `src/preload/` | Bridge between the pages and the main process |
| `src/renderer/` | App pages |
| `src/shared/` | Code shared by the pages, the app, and the server |
| `src/server/` | Server |
| `site/` | portulan.org site: home page and invite page |
| `installateur/` | Icons and entitlements for the installed app |
| `lecteur-onenote/` | OneNote file reader, written in Rust |
| `tests/` | Automated tests |

## Releases

The steps for a new version are in [Releasing](RELEASING.md).
