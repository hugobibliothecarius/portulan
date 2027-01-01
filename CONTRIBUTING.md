# Contributing

English | [Français](docs/fr/CONTRIBUTING.md)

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

### Setting up the code

1. Install Node.js from the Node.js page [Download Node.js](https://nodejs.org/en/download). Select version 26 or later.
2. Install Git from the Git page [Installing Git](https://git-scm.com/book/en/v2/Getting-Started-Installing-Git).
3. In a terminal, clone the repository, then install the dependencies:

   ```bash
   git clone https://github.com/portulan-org/portulan.git
   cd portulan
   npm ci
   ```

To get the latest code later, type `git pull`, then `npm ci`, in the `portulan` directory.

### Commands

| Command | Description |
| --- | --- |
| `npm run application` | Opens the app without installing it |
| `npm test` | Runs the automated tests |
| `npm run verification` | Checks for errors and unused code with ESLint and Knip |
| `npm run installateur` | Builds the app installer |
| `npm run executable` | Builds the server executable |
| `npm run site` | Builds the portulan.org site: home page and invite page |

GitHub runs `npm run verification` and `npm test` on every push to `main`.

Build the macOS installer on a Mac and the Windows installer on Windows. The server executable runs on the operating system it was built on. An app built from the code doesn't get automatic updates. The files are created in the `installateurs` and `executables` directories.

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
