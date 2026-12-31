# Dedicated server

A dedicated server syncs a group's shared notes around the clock, even when the owner closes Portulan on their device.

## Overview

To install and update a dedicated server, you need an administrator account on the computer and you'll type commands in a terminal. Only one person in the group needs to do this.

If you use Portulan on your own, or if members work only when your device is on, you don't need a dedicated server. The server can run in the app instead. In that case, only the [Server address](#server-address) section applies to you.

## How it works

The server is a single executable file that contains everything it needs. Install it on a computer that stays on, running macOS or Linux with systemd. It becomes a service: it starts with the computer, without a window, under its own system account.

The server accepts connections only from its own computer, on port 4321. A port is a number that identifies each service on a computer. Your other devices need an [encrypted address](#server-address) to reach the server.

## Installation

A terminal is a window where you give your computer written instructions. On macOS, it's the Terminal app, in the `Utilities` folder of your `Applications` folder. Press `Enter` after each command.

1. On the [Releases](https://github.com/portulan-org/portulan/releases/latest) page, download the file whose name starts with `portulan-serveur-` and ends with:
   - `mac-arm64` for a Mac with Apple silicon.
   - `linux-x64` for Linux, on a computer with a 64-bit Intel or AMD processor.
2. Copy the file to the server, then rename it `portulan-serveur`.
3. On the server, open a terminal in the file's directory, then make the file executable:

   ```bash
   chmod +x portulan-serveur
   ```

4. Install the service. This also copies the `portulan-serveur` command to the system:

   ```bash
   sudo ./portulan-serveur install
   ```

   `sudo` runs the command with administrator privileges. When the terminal asks for it, type your computer account password. The password isn't shown as you type.

5. Connect an encrypted address to port 4321, as described in [Server address](#server-address).
6. Create the server link. Replace the example address with yours, using `wss://` instead of `https://`:

   ```bash
   sudo portulan-serveur link wss://server.example.ts.net
   ```

7. In Portulan, click **Create group**, select **Dedicated server**, then paste the link. The link is valid for 7 days.

### Verifying the file

This check is optional. It proves that the file is the one from the Releases page. It's useful on Linux, where the file has no system signature. GitHub's `gh` tool must be installed and signed in to your account. Before you rename the file, type this command with the version number and the file name:

```bash
gh release verify-asset v0.1.0 portulan-serveur-0.1.0-linux-x64 --repo portulan-org/portulan
```

## Server address

The server address lets your devices reach the group. It's encrypted and starts with `https://` or `wss://`.

Tailscale provides this address, whether the server is dedicated or runs in the app. To find out which devices need Tailscale, see [Tailscale](installation.md#tailscale) in the installation guide.

If your server already has another encrypted address, you can use it. However, this guide recommends a private network, such as Tailscale's, over an address that's reachable from the internet. The address can't include a path after the domain name. For example: `https://server.example.org`.

### Setting up Tailscale

Only the devices on your private network and the accounts you share the server with can reach the address that Tailscale provides. You don't need to open any ports on your router.

1. Install Tailscale on the server, then sign in to your account. Get the files from the Tailscale page [Download](https://tailscale.com/download).
2. On a Mac, turn on the `tailscale` command: in Tailscale's **Settings**, find the command line (CLI) section, click **Show me how**, then click **Install Now**.
3. Connect the address to the server's port:

   ```bash
   sudo tailscale serve --bg 4321
   ```

   If Tailscale gives you a web page, open it to turn on HTTPS. Tailscale keeps this configuration after the computer restarts.
4. Show the address, such as `https://server.example.ts.net`:

   ```bash
   tailscale serve status
   ```

If the server runs in the app, replace 4321 with the port shown in the Server section of the group settings. On Windows, type the command without `sudo`. Then enter the address in **Public URL**, in the same section.

> [!WARNING]
> Turning on HTTPS adds the computer's name to a public log. First remove any personal or confidential information from that name.

> [!NOTE]
> On a Mac, the Tailscale app runs only while a user is logged in. After a restart, log in on the server. Source: Tailscale, [Three ways to run Tailscale on macOS](https://tailscale.com/docs/concepts/macos-variants).

> [!NOTE]
> Tailscale's free plan is for noncommercial use only, with up to 6 users. Source: Tailscale, [Pricing](https://tailscale.com/pricing).

### Key expiry

Tailscale gives each device a key that authorizes it on your private network. By default, the key expires after 180 days. The device then loses its connection until you sign in again. To prevent this, turn off key expiry on the server:

1. Open the Machines page of the [Tailscale admin console](https://login.tailscale.com/admin/machines).
2. Open the server's **···** menu, then click **Disable Key Expiry**.

Source: Tailscale, [Key expiry](https://tailscale.com/docs/features/access-control/key-expiry).

### Giving a member access

A member who has their own Tailscale account needs a share. It gives them access to the server only, not to your other devices.

1. On the Machines page of the Tailscale admin console, open the server's **···** menu, then click **Share**.
2. In the **Copy invite link** tab, click **Copy share link**.
3. Send the link to the member. An unused link is valid for 30 days.

The member follows [Invited member's devices](installation.md#invited-members-devices). This link doesn't replace the Portulan invite.

## Updates

An update replaces the executable and keeps the group's data, access, and backups. The owner and admins get a notice in Portulan when the server version is older than the app version.

1. Download the new file, copy it to the server, and make it executable, as described in steps 1 to 3 of [Installation](#installation).
2. Run the installation from the new file:

   ```bash
   sudo ./portulan-serveur install
   ```

The server restarts during the installation. If a group has a short name, add `--group short-name` to the command.

## File locations

| Contents | macOS | Linux |
| --- | --- | --- |
| Data | `/usr/local/var/portulan` | `/var/lib/portulan` |
| Backups | `/usr/local/var/backups/portulan` | `/var/backups/portulan` |
| Log | `/usr/local/var/log/portulan/portulan.log` | `journalctl -u portulan` |

On macOS, a log larger than 5 MB is copied to `portulan.log.ancien`, then cleared. On Linux, the system limits the size of the log.

## Built-in protections

The server has the following protections:

- After 20 denied access requests or 20 rejected invite codes in 10 minutes, the server blocks the device's address for up to 10 minutes.
- A member with valid access isn't blocked, even if they use the same address.
- Content sent by an unknown person isn't read, except for an invite or the creation of a group.
- A connection to notes without valid access is closed after 15 seconds, or as soon as it exceeds 1 MB.
- A message larger than 16 MB closes the connection.
- Websites can't open connections to notes.

The server doesn't encrypt stored notes. Disk encryption protects them in case of theft: FileVault on macOS, LUKS on Linux, BitLocker on Windows. The installation shows a warning if the disk isn't encrypted. The owner can also see the disk's status in the Server section of the group settings.

For the responsibilities of the person who manages the server and the known limitations, see [Security](security.md#responsibilities).

## Backup

The server creates a backup every day its data changes and keeps the last 30. It encrypts them if the group has a recovery key. Without a key, anyone with access to the file can read the backup.

To store backups on another drive, first create the directory, then specify it when you install or update the server:

```bash
sudo ./portulan-serveur install --backup /path/to/directory
```

On Linux, choose a directory outside `/home`, `/root`, `/run/user`, `/tmp`, and `/var/tmp`, because the server can't access them.

To recover a server from a backup, install the executable on a server with no data. The command asks for the recovery key:

```bash
sudo ./portulan-serveur install --restore /path/to/backup.zip
```

## Multiple groups

One computer can host servers for several groups. Each group has its own service, data, and port, starting at 4322. Choose a short name of up to 20 characters that starts with a letter and contains only unaccented lowercase letters, numbers, and hyphens:

```bash
sudo ./portulan-serveur install --group short-name
```

Commands for this group then start with `portulan-serveur-short-name`.

Each group also has its own address. With Tailscale, choose another port for the address and specify the group's port:

```bash
sudo tailscale serve --bg --https=8443 4322
```

The group's address then ends with this port. For example: `https://server.example.ts.net:8443`.

## Owner access

If you're the owner and you've lost both your devices and your recovery key, you can use a link to get back into the group. This link is valid for 15 minutes and replaces your other devices:

```bash
sudo portulan-serveur link --owner
```

Paste the link in **Join group**.

## Licenses

This command shows the license for Portulan and those for the components in the executable:

```bash
portulan-serveur licenses
```

## Uninstalling

Uninstalling removes the service and the executable. Data and backups stay on the server.

```bash
sudo portulan-serveur uninstall
```
