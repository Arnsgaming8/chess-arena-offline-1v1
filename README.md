# Chess Arena — Admin Panel, Offline 1v1 + Groups

**[Download chess-arena-admin-and-offline-v3.zip](https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/main/chess-arena-admin-and-offline-v3.zip)**

This is the all-in-one zip: the current Chess Arena site with the chess pieces
design, the admin panel, Offline 1v1 and Groups. Upload it to the existing
Chess Arena Worker at https://chessarena.adipatel03.workers.dev/:

1. Open Cloudflare **Workers & Pages**.
2. Open the **chessarena** Worker.
3. Open **Deployments** and choose **Upload static files**.
4. Drop in `chess-arena-admin-and-offline-v3.zip` and select **Deploy**.

## What is in the zip

- All site files are at the top level of the zip: `index.html`, `style.css`,
  `style (2).css`, `bot.js`, `script.js`, `offline1v1.js`, `accounts.js`,
  `admin-addon.js`, `groups.js`, `moderation.js` (old helper file, not loaded now).
- The `admin/` folder holds the admin panel: `admin/index.html`,
  `admin/admin.js`, `admin/admin.css`.
- `index.html` already loads every needed script, so no code edits are needed.

## Admin panel

Open https://chessarena.adipatel03.workers.dev/admin/ after deploying. The
panel opens for Chess Arena admin accounts. Log in on Chess Arena with an admin
account first. Accounts, groups, bans, badges and the site notice use the Chess
Arena API Worker and its database, so they need internet.

## Offline 1v1

The **Offline 1v1** tab plays between two devices on the same Wi-Fi or hotspot.
The host side is picked at random, and the guest gets the other side. Both
devices need internet only to open the page from Cloudflare. After both devices
have the page open, pairing and play need no internet. No account and no game
server are needed to play. When signed in, Offline 1v1 results count for Groups.

Live site: https://chessarena.adipatel03.workers.dev/
