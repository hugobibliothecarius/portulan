# Installation

To install Portulan, install the app, set up Tailscale if you need it, then create or join a group.

## Requirements

| Item | Requirement |
| --- | --- |
| Operating system | Mac with Apple silicon running macOS 13 (Ventura) or later, or computer running Windows 10 or later |
| Network | Tailscale, if you use Portulan on more than one device |

In these guides, a device is a computer. Portulan doesn't run on mobile devices.

There's no Linux app. However, a [dedicated server](server.md) can run on Linux.

## App

Portulan is installed from a single file, the installer. It's on the [Releases](https://github.com/portulan-org/portulan/releases/latest) page of the GitHub repository. You need only one file from this page. The others are for the [dedicated server](server.md) and automatic updates.

### macOS

1. Download the file whose name ends with `mac-arm64.dmg`.
2. Open the file, then drag Portulan to the `Applications` folder.
3. Open Portulan from the `Applications` folder.

### Windows

1. Download the file whose name starts with `Portulan-` and ends with `win.exe`.
2. Open the file. Windows may show the “Windows protected your PC” window, because it doesn't know this app well yet.
3. If this window appears, click **More info**, then read the “Publisher” line:
   - If it contains the name “Hugo Bernier”, click **Run anyway**.
   - If it contains another name, click **Don't run**, then delete the file.

### Verifying the signature

The installers are signed in the name of Hugo Bernier. The signature shows who created the file and proves that it hasn't been modified since. This check is optional.

On macOS, after the installation, type these two commands in the Terminal app:

```bash
spctl --assess --type execute --verbose /Applications/Portulan.app
codesign --display --verbose=2 /Applications/Portulan.app
```

The first one shows `accepted` and `source=Notarized Developer ID`. The second one shows an `Authority=Developer ID Application` line that contains the name `HUGO BERNIER`.

On Windows, before you open the file, right-click the installer, then click **Properties**. The **Digital Signatures** tab contains the name “Hugo Bernier”.

If the result is different, don't open Portulan, delete the file, and report the problem as described in the [Security policy](../SECURITY.md).

### Building from the code

You can also build the installer from the code, as described in [Contributing](../CONTRIBUTING.md#setting-up-the-code).

## Tailscale

Tailscale is a separate app. It creates a private network between your devices, even when they're in different places. If you use Portulan on more than one device, install Tailscale on the computer that runs the server and on every device that connects to it.

You don't need Tailscale if:

- You use Portulan on a single device.
- Your server already has another encrypted address.

### Invited member's devices

You use your own Tailscale account. The group owner sends you two links: a server share link for Tailscale and an invite link for Portulan.

1. Install Tailscale from the Tailscale page [Download](https://tailscale.com/download).
2. Sign in to your Tailscale account, or create one.
3. Open the server share link, then accept the share.
4. On your other devices, install Tailscale and sign in to the same account.

### Computer that runs the server

If you're creating the group, your server needs an address so that other devices can find it. Follow [Setting up Tailscale](server.md#setting-up-tailscale).

To give a member access to the server, follow [Giving a member access](server.md#giving-a-member-access).

### Your other devices

1. Install Tailscale from the Tailscale page [Download](https://tailscale.com/download).
2. Sign in to the same Tailscale account as on the server.

## First group

Before you create or join a group, read [Security](security.md) to learn where your notes are stored, who can read them, and what you need to protect.

When you first open Portulan, you have three options:

- **Join group**: You received an invite. Follow [Joining a group](usage.md#joining-a-group).
- **Create group**: You're starting a new group, just for yourself or with other members. Follow [Creating a group](usage.md#creating-a-group).
- **Recover group**: You own a group and lost your device or server. Follow [Recovering a group](usage.md#recovering-a-group).

## Second device

Install Portulan on your second device, along with Tailscale if you need it. Then link the device to your profile by following [Adding a device](usage.md#adding-a-device).
