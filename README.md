# Chess Arena — Admin Panel, Offline 1v1, Groups + Stockfish

**[Download chess-arena-admin-and-offline-v3.zip](https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/main/chess-arena-admin-and-offline-v3.zip)**

This is the all-in-one zip: Chess Arena with the newer live UI (the "Make every
move count" home page, dark mode, account button, coach cards, new bots), the
admin panel, Offline 1v1, Groups and the Stockfish engine. Upload it to the
existing Chess Arena Worker at https://chessarena.adipatel03.workers.dev/:

1. Open Cloudflare **Workers & Pages**.
2. Open the **chessarena** Worker.
3. Open **Deployments** and choose **Upload static files**.
4. Drop in `chess-arena-admin-and-offline-v3.zip` and select **Deploy**.

## What is in the zip

- All site files are at the top level of the zip: `index.html`, `style.css`,
  `style (2).css`, `bot.js`, `script.js`, `offline1v1.js`, `accounts.js`,
  `admin-addon.js`, `groups.js`, `moderation.js` (old helper file, not loaded now),
  `stockfish-19-lite-single.js`, `stockfish-19-lite-single.wasm` and
  `THIRD_PARTY_NOTICES.txt` (Stockfish GPL license text, not loaded by the page).
- The `admin/` folder holds the admin panel: `admin/index.html`,
  `admin/admin.js`, `admin/admin.css`.
- `index.html` already loads every needed script, so no code edits are needed.

## UI update

`index.html`, `style (2).css`, `bot.js` and `script.js` come from the newer
live site at chessarena.adipatel03.workers.dev (the "Make every move count"
home page, the account button and the coach cards). Those live files did not
have the `#coachCards` box or the CSS for the account button and coach cards,
so the new UI stopped with a script error on the live site. The zip adds those
missing pieces so the new UI works. The zip also keeps the Offline 1v1 and
Groups add-ons and the Groups hook in `script.js`.

When this zip was built, the live Worker had gone back to the older UI files
(the same files as the previous zip). This zip still carries the newer UI
files, so uploading it gives the Worker the newer UI again.

## Stockfish engine

Bot moves, hints, coach feedback and game review are calculated by Stockfish 19
Lite (WebAssembly) in the browser. The two engine files are in the zip next to
`index.html`, so the page loads them from the same Worker and calls no other
service. If the engine cannot load, start or answer in time, the site falls
back to its built-in chess engine for the rest of the page visit.

`stockfishchess.org` is the Stockfish home page. It has desktop and mobile
downloads, not a browser engine file. The browser build used here is Stockfish.js
19 from the Stockfish.js project (GPLv3); see `THIRD_PARTY_NOTICES.md` and the
license text in the zip (`THIRD_PARTY_NOTICES.txt`).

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
