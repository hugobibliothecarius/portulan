# Releasing

English | [Français](docs/fr/RELEASING.md)

GitHub builds a Portulan release from a tag, then the project maintainer publishes it by hand.

## Overview

A release contains ten files:

| Files | Purpose |
| --- | --- |
| `Portulan-X.Y.Z-mac-arm64.dmg`, `Portulan-X.Y.Z-win.exe` | Installing the app |
| `Portulan-X.Y.Z-mac-arm64.zip`, two `.blockmap` files, `latest-mac.yml`, `latest.yml` | Updating from the app |
| `portulan-serveur-X.Y.Z-mac-arm64`, `portulan-serveur-X.Y.Z-linux-x64`, `portulan-serveur-X.Y.Z-win-x64.exe` | Dedicated server |

The macOS and Windows files are signed. A published release is immutable: its tag and files can no longer change.

In the commands, `X.Y.Z` is the version number, such as `0.1.0`.

## Requirements

- You can write to the repository and approve signatures.
- Git, Node.js, and GitHub's `gh` tool are installed on your computer, and `gh` is signed in to your account.
- Your copy of the repository is on the `main` branch, up to date, with no uncommitted changes.
- No open security alert blocks the release, according to the [Security policy](SECURITY.md#handling-alerts).

## Signed test

This test builds the signed files without publishing anything. It shows that the Apple and Microsoft signatures work before you create the tag.

1. Run both workflows:

   ```bash
   gh workflow run build-installers.yml --ref main -f sign=true
   gh workflow run build-server.yml --ref main -f sign=true
   ```

2. In the repository's **Actions** tab, open each run. Click **Review deployments**, select `signature`, then click **Approve and deploy**.
3. When both runs have succeeded, download `installer-macOS` and `installer-Windows` at the bottom of the Build installers page.
4. Install them on a Mac and on Windows, then check that Portulan opens.

## Preparation

1. Add the version's section at the top of `CHANGELOG.md`, in English, and of `docs/fr/CHANGELOG.md`, in French. In both files, the heading contains the release date: `## X.Y.Z (YYYY-MM-DD)`. The release page shows the English notes, with a link to the French notes.
2. Change the version number in `package.json` and `package-lock.json`:

   ```bash
   npm version X.Y.Z --no-git-tag-version
   ```

3. Create the commit, then push it:

   ```bash
   git add CHANGELOG.md docs/fr/CHANGELOG.md package.json package-lock.json
   git commit -m "Prepare version X.Y.Z"
   git push origin main
   ```

4. In the **Actions** tab, check that the tests for this commit passed.

## Creating the draft

1. Create the tag, then push it. Pushing it starts the tests, the signatures, and the draft:

   ```bash
   git tag -a vX.Y.Z -m "Version X.Y.Z"
   git push origin vX.Y.Z
   ```

2. In the **Actions** tab, open the Release run, then approve the signatures, as in the signed test.
3. Check that the Test macOS server job succeeded. The draft is created even if this job fails. If it does, test the draft's file on a Mac with Apple silicon before you publish.

If a job stops because GitHub has no machine available, click **Re-run failed jobs** within three days. After that, GitHub deletes the files already built.

## Publishing

1. Open the draft:

   ```bash
   gh release view vX.Y.Z --web
   ```

2. Read the notes again and check that all ten files are there.
3. Publish the release:

   ```bash
   gh release edit vX.Y.Z --draft=false --latest
   ```

4. Check that the release is immutable and that its attestation is valid:

   ```bash
   gh release verify vX.Y.Z
   ```

5. Open an earlier version of Portulan, install the update it offers, then check the number in **About**.

If the site has changed, publish it with the command `gh workflow run deploy-site.yml --ref main`.

## Fixing a release

You can delete a draft. The files of a published release can no longer change: publish a new release with a higher number. Only the text of the notes can be edited.

## How it works

The `release.yml` workflow has four steps, and a failure prevents the draft from being created:

1. Preparation checks that the tag has the form `vX.Y.Z`, that its number matches `package.json`, that its commit is in `main`, and that `CHANGELOG.md` and `docs/fr/CHANGELOG.md` contain dated notes.
2. The automated tests run.
3. `build-installers.yml` and `build-server.yml` build and sign the files, verify the signatures, and add an attestation. An attestation is proof that GitHub built the file from this code.
4. The draft is created if all ten expected files are there.

After the release is published, a final job checks that it is immutable.
