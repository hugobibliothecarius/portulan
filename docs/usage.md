# Usage

English | [Français](fr/utilisation.md)

Use Portulan to organize your notes and projects, and share some of them with a group.

## Overview

### Key terms

| Term | Definition |
| --- | --- |
| Group | People who share notes. A group can have a single member. |
| Owner | Person who created the group or was put in charge of it. |
| Admin | Member who can also invite members and change group settings. |
| Server | Program that syncs shared notes to members. |
| Workspace | Category of notes, shown in a tab. |
| Metadata | Information about a note, such as its status or due date. Each piece of information is stored in a field. |

### Built-in workspaces

A new group has six workspaces:

| Workspace | Contents |
| --- | --- |
| Journal | Logbooks, meetings, and events |
| Projects | Projects, with their participants and notes |
| Areas | Ongoing responsibilities and related projects |
| Resources | Documents and URLs |
| Ideas | Ideas to keep or develop |
| Contacts | People and organizations |

The group can [add its own workspaces](#workspaces).

At first, projects and areas have no status, due date, or priority. The owner and admins [add the fields](#workspace-metadata) the group needs.

### Menus

There are two menus at the top of the window:

- The group name opens the group menu, which includes the group settings.
- Your photo or initials open the menu for your settings, the trash, and imports.

### Where your notes are stored

Notes you share are on your device and on the group's server. Your other notes stay on your device, unless you turn on [sync](#sync-between-your-devices) for them.

Each note is a Markdown file (`.md`), an open text format that other apps can read. The files are in the `Portulan/[Group name]` folder of your user folder.

## Notes

### Creating a note

Click **+** at the top of the window, then select the type of note. To create a note from the keyboard, press `Ctrl+N` on Windows or `Cmd+N` on macOS.

You can view and change the other shortcuts in the Keyboard shortcuts section of your settings.

### Formatting

To format text, right-click in the note. The commands are in three menus:

- **Format**: bold, italic, strikethrough, and highlight.
- **Paragraph**: headings, bulleted lists, numbered lists, and task lists.
- **Insert**: table, callout, code block, footnote, and divider.

To add a link to a web page or another note, press `Ctrl+K` on Windows or `Cmd+K` on macOS.

### Search

To search all your notes, open the **Edit** menu, then click **Search all notes**. On Windows, first click the menu button (`☰`) in the upper-left corner of the window.

### Comments and notifications

To comment on a passage, select it, right-click it, then click **Comment**. Type `@` in the comment to mention someone with access to the note.

You can also comment on a note that you don't share. If you share it later, only you can see the comments from before you shared it.

Click the bell at the top of the window to open your notifications.

### Exporting to PDF

1. In a list, right-click the note, then click **Export**.
2. Select **Include metadata** if you need it, then click **Export**.
3. Choose where to save the file.

### History

Portulan keeps previous versions of a note for 12 months. To view them, click the note's gear icon, then open the History section.

Each version has its own comments. If you restore a version, more recent comments are removed from the note. They stay in the history, with the version they were written on.

If you share the note, only you can see its versions from before you shared it. People with access to the note can see later versions, including text that has since been removed.

### Deleting a note

Portulan moves deleted notes to the trash. You have 90 days to restore them. To open the trash, click your photo or initials.

## Sharing

### Access levels

The access level determines what other members see in a workspace:

| Level | Effect |
| --- | --- |
| None | Members can't see the note. |
| Metadata only | Members can see the title and other metadata, such as a project's status. |
| View | Members can view the note and its versions, and comment on it. |
| Edit | Members can view the note and its versions, comment on it, and edit its content. |

The owner sets the level for each workspace in the Workspaces section of the group settings. A more open level applies to your notes only after you confirm it. A more restrictive level applies immediately.

In a new group, the level is “Metadata only” for projects and areas, and “None” for Journal, Resources, Ideas, and Contacts.

### Access to a note

You can also give specific members access to a note or project:

1. In the note, click the gear icon.
2. In the Access section, click **Add**.
3. Select the member and their role: a viewer can view and comment, and an editor can also edit the content.

### Sync between your devices

Sync stores your notes on the group's server, so you can access them from your other devices. It doesn't share them with the group. The versions and comments of these notes are synced too.

In the Devices section of your settings, select the notes to sync for each workspace.

## Groups

You can have several groups. Their notes, members, and servers are separate. To switch groups, click the group name at the top, then select the other group.

### Joining a group

You need the invite link that the owner or an admin sent you.

1. If the group uses Tailscale, connect your device first, as described in [Invited member's devices](installation.md#invited-members-devices).
2. Copy the invite link you received.
3. When you first open Portulan, click **Join group**. If you already have a group, click its name at the top, click **Add group**, then click **Join**.
4. Paste the link in **Invite link**.
5. Check your name in **Display name**, then click **Join**. Group members will see your name and email.

### Adding a device

You can use Portulan on several devices with the same profile.

1. Install Portulan on the new device. If the group uses Tailscale, sign in to the same Tailscale account as on your first device.
2. On the first device, click your photo or initials, then click **Settings**.
3. In the Devices section, click **Add**, then click **Copy link**. The link is valid for 15 minutes.
4. On the new device, click **Join group**, then paste the link.

If you lose a device, remove it in the same section. It then no longer has access to the group.

A device's access expires if you don't use it for 90 days while using another device. The device you used last and the one that runs the group's server keep their access.

If you no longer have a device linked to your profile, ask the group owner for a link:

1. In the Members section of the group settings, the owner clicks **···** at the end of your row, then clicks **Add device**.
2. They click **Copy link** and send you the link, which is valid for 24 hours.
3. On your device, click **Join group**, then paste the link.

> [!WARNING]
> This link gives access to all your notes on the server. In your settings, the Devices section shows which devices the owner added.

### Leaving or deleting a group

These commands are in the Leave or delete section of the group settings.

- **Leave**: You lose access to shared notes. Your other notes stay in their folder. If you're the owner, assign another owner first.
- **Delete**: The owner deletes the group. Portulan shows the consequences and asks for confirmation. On a dedicated server, notes, access, and backups are permanently erased. If the server is on your device, remove the other members first.

## Managing a group

The owner manages the group. Admins can also invite members and change workspaces.

### Creating a group

1. When you first open Portulan, click **Create group**. If you already have a group, click its name at the top, click **Add group**, then click **Create**.
2. Enter the group name, your name, and your email.
3. Select the group language. Portulan uses it for note properties and folder names. You can't change it later.
4. Select the server location:
   - **This device**: The server runs in the app and stops when you close Portulan, unless you turn on [Background](#running-the-server-in-the-background). Choose this option if you use Portulan on your own, on one device.
   - **Dedicated server**: The server runs around the clock on another computer. Paste the link you created when you [installed the server](server.md#installation).
5. Click **Create**.
6. Save the recovery key somewhere other than this device, select the checkbox to confirm, then click **Done**.

> [!IMPORTANT]
> The recovery key is a series of 32 letters and numbers. It opens the group's encrypted backups. If you lose both the key and the device, you can't open these backups.

### Inviting a member

The owner and admins can invite members. Portulan doesn't send any email: you send the link yourself.

1. In the group name menu, click **Settings**.
2. In the Members section, click **Invite**.
3. Enter the person's name and email, then click **Invite**. Portulan copies the link to the clipboard.
4. Send the link to the person.

The link is valid for 7 days and works only once.

> [!NOTE]
> If the server is on your device and has no remote access, Portulan asks you to [choose an access type](server.md#choosing-access-in-the-app) first. For a virtual private network, also [give access to the server](server.md#giving-a-member-access) in Tailscale, then paste the link generated by Tailscale in the invite window.

### Workspaces

The owner and admins can add, rename, move, and delete workspaces. Members create notes in them. For example, a workspace can hold the group's procedures.

> [!IMPORTANT]
> Before you add a workspace, update the server and all of the group's devices.

1. In the Workspaces section of the group settings, click **Add**.
2. Enter the workspace name in **Name**.
3. Select what other members can see in **Default access level**, then click **Add**. You can change this level later in the same section.
4. To add fields, such as a status or a date, click the workspace name, then click **Add** next to “Metadata”.

Each workspace's **···** menu contains the other commands:

- **Edit**: Opens the workspace page, which contains its name, access level, and fields. If you change the name, the tab and the notes folder take the new name. Document folders already created in OneDrive or iCloud Drive keep the old one.
- **Move**: Changes the order of the tabs.
- **Delete**: Removes the workspace without deleting its notes. The tab stays for members who still have notes in it. A custom workspace with no notes is permanently deleted, along with its fields. The Journal can't be deleted.

To bring back a deleted workspace that contains notes, or a workspace that comes with Portulan, click **Add**, then select the workspace.

### Workspace metadata

On a workspace's page, the owner and admins can add, rename, move, and delete fields, including the ones that come with Portulan. Click a field name to open its page, which contains its name, type, and values. To go back to the list, click the workspace name at the top of the page.

Before you change the fields for Journal, Resources, Ideas, or Contacts, update the server and all of the group's devices.

Fields appear in the same order in the Metadata section of your notes. The list for a custom workspace shows its first four fields.

A dropdown field has a list of values:

- To add a value, click **Add** next to “Values”.
- To change a name or description, click the text. Press `Enter` to save or `Esc` to cancel.
- To change a status's effect, click the effect shown.
- To move or delete a value, open its **···** menu. Priorities can't be moved, and only the last one can be deleted, because notes store their number.

Each change applies immediately to the whole group.

Deleting a field or value doesn't change any notes: the values stay in the files. To add a built-in field, such as “Status” or “Due date”, click **Add**, then select the field. The Journal's “Date” field can't be deleted.

### Group profile

A profile is a file that contains workspaces, fields, statuses, priorities, and access levels. It contains no notes or members. Use it to give another group the same settings.

1. In the Workspaces section of the first group's settings, click **Export**.
2. In the same section of the other group, click **Import**, then select the file.
3. Check the changes shown, including any workspaces to delete, then click **Import**.

### Running the server in the background

A server created on your device can keep running when the Portulan window is closed. Members can then still access the group.

1. In the General section of the group settings, click the value in the Background row, then select **Enabled**. From then on, Portulan opens when you sign in, without a window.
2. To stop the device from going to sleep automatically while it's plugged in, select **Enabled** in the Keep awake row.

The Portulan icon appears in the system tray on Windows, or in the menu bar on macOS. Windows may put it with the hidden icons: to keep it visible, drag it to the system tray. Its menu has two actions:

- A group's name opens that group in the window. Opening Portulan from the Start menu or the Dock also shows the window.
- **Stop the server** quits Portulan. Members can't access the group until you open Portulan again.

The server also stops when the device is turned off or asleep. Closing a laptop's lid puts it to sleep. For access around the clock, use a [dedicated server](server.md).

### Moving the server

The owner can move the server from their device to a dedicated server, or the other way around. Members stay in the group.

1. For a dedicated server, [install it](server.md#installation), then copy its link.
2. In the General section of the group settings, click the value in the Hosting row, then select the new hosting option.
3. Paste the link, if asked, then click **Move**.

After you move to a dedicated server, leave Portulan open on your device so that it can send the new URL to members. After you move back to your device, choose a remote access type in the Access row to give members access again.

### Recovering a group

The owner can recover their group after losing their device or the server. Their old devices then no longer have access to the group.

1. When you first open Portulan, click **Recover group**. If you already have a group, click its name at the top, click **Add group**, then click **Recover**.
2. Select what to recover from:
   - **Backup**: Portulan sets up the group's server on this device from the `.zip` file you select.
   - **Dedicated server**: Portulan restores your access to the server from its URL.
3. Enter the recovery key, then click **Recover**.

## Importing

Importing copies notes from another app into Portulan.

### Markdown notes folder

The import creates a note in Portulan for each note you select. It doesn't change the folder.

1. If your notes have attachments, first turn on OneDrive in the Connected apps section of your settings. Portulan copies the attachments there.

   On a Mac, then click OneDrive. If a URL row is shown, click **Find**, then click **Allow** in the system window. Portulan reads your OneDrive URL from the folder shown.
2. Click your photo or initials, then click **Markdown import**.
3. Click **Select folder**, then select your notes folder.
4. Check each note's workspace. Portulan suggests one based on the folder name. To change it, use the menu in the Workspace column. For several notes, select them, then click **Apply workspace**.
5. Check the metadata. A property is a piece of information written at the start of a note, such as a date. Click the number of metadata fields to show, under the note, each property and the Portulan field that receives it. If you change this choice, it applies to every note in the folder that has the property.
6. Select the notes, then click **Import**.

The “Not imported” column lists what isn't shown in Portulan.

A subfolder of `Projets` or `Mandats` becomes a project or an area. Its notes become linked resources.

If the group uses the “Focus” field, a project or area without a focus gets yours. You can find it in the Members section of the group settings.

If you import the same folder again, Portulan shows only new or changed notes. It doesn't replace a note that you've also changed in Portulan.

If Portulan closes during an import, select the same folder again. Portulan finishes processing the notes it already imported. The other notes are still in the “To import” list.

Portulan imports one-on-one meetings into the Journal, with no access for group members.

### OneNote files

The import uses OneNote's `.one` backup files. It doesn't change these files.

1. Click your photo or initials, then click **OneNote import**.
2. Click **Select files**, then select the `.one` files.
3. Check each page's workspace and fill in the fields listed in the “Incomplete” column.
4. Select the pages, then click **Import**. Import projects and areas one at a time, because Portulan opens a form for each one.

## Settings

To open your settings, click your photo or initials, then click **Settings**.

### Appearance

The Appearance section contains the language, theme, font, text size, and date format.

The first time you open Portulan, it's in English. To change the language, click the globe icon (**Language**) in the upper-right corner of the window. Portulan then reopens in the language you select. Each member chooses their own, even in a shared group. It doesn't change the group language, which is set when the group is created. A change in settings takes effect the next time you open Portulan.

The date format applies to every date shown. Your note files keep the `YYYY-MM-DD` format.

### Connected apps

The Connected apps section connects Portulan to other apps on your device:

| App | Effect |
| --- | --- |
| OneDrive or iCloud Drive | Portulan creates a document folder for a note. |
| Things | Portulan creates a project in Things, on macOS. |
| GitHub | Portulan creates a project's code directory and GitHub repository. GitHub's `gh` tool must be installed and signed in to your account. |

Turn an app on or off directly in the list. Click its name to open its page, which contains its other settings, such as the location of document folders or a GitHub repository's visibility.

## Backup

A backup is a copy of your notes that you can use after a loss or failure.

Portulan creates a backup every day your notes change and keeps the last 30.

| Backup | Contents | Folder |
| --- | --- | --- |
| Device | Notes on the device, without their versions or comments | `Portulan` folder of your user folder |
| Server | Shared notes and group access. If the group has a recovery key, also members' synced notes | [Dedicated server's directory](server.md#file-locations), or the folder of the device that runs the server |

Device backup is on from the start. To move it or turn it off, open the Backup section of your settings.

> [!TIP]
> If a backup is on the same drive as your notes, you lose both when the drive fails. Choose an external drive or a folder synced to a cloud service, such as OneDrive or iCloud Drive.

The owner of a group with a dedicated server can also copy the server backup to their device. In the group settings, open the Backup section, then go to “Backup copy”.

## App updates

Portulan checks for a new version every 4 hours and shows a notice when one is available.

1. In the notice, click **Update**. You can keep working during the download.
2. Click **Restart**. If you quit the app instead, the new version is installed at that point.

To see your version and get the same update, click your photo or initials, then click **About**.

If you built the app from the code, you won't get this notice. For the steps, see [Contributing](../CONTRIBUTING.md#setting-up-the-code).
