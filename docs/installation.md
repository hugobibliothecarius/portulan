# Installation

To set up Portulan, install the app, install Tailscale if you need it, then join or create a group.

## Requirements

| Item | Requirement |
| --- | --- |
| Operating system | macOS 13 (Ventura) or later, or Windows 10 or later |
| Tools | Node.js 26 or later, and Git |
| Network | Tailscale, if you use Portulan on more than one device |

In these guides, a device is a computer. Portulan doesn't run on phones or tablets.

There's no Linux app. However, a [dedicated server](server.md) can run on Linux.

## App

Portulan is installed from a single file, the installer. You build this file on your computer from Portulan's code. Build the macOS installer on a Mac and the Windows installer on Windows.

### Tools

1. Install Node.js from the Node.js page [Download Node.js](https://nodejs.org/en/download). Select version 26 or later.
2. Install Git from the Git page [Installing Git](https://git-scm.com/book/en/v2/Getting-Started-Installing-Git).

### Building the installer

Type the following commands in a terminal, a window where you give your computer written instructions. Press `Enter` after each line, then wait for the command to finish before you type the next one.

1. Open a terminal:
   - On macOS, open the Terminal app, in the `Utilities` folder of your `Applications` folder.
   - On Windows, open the Start menu, type `cmd`, then open **Command Prompt**.
2. Clone the repository, the directory that contains Portulan's code, to your computer:

   ```bash
   git clone https://github.com/portulan-org/portulan.git
   ```

3. Open the `portulan` directory, then install the dependencies, the external code that Portulan uses:

   ```bash
   cd portulan
   npm ci
   ```

4. Build the installer:

   ```bash
   npm run installateur
   ```

Keep the `portulan` directory. You'll need it for [updates](usage.md#app-updates).

### Installing the app

The installer is in the `installateurs` directory, inside the `portulan` directory:

- On macOS, open the `.dmg` file, then drag Portulan to the `Applications` folder.
- On Windows, open the `.exe` file.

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
