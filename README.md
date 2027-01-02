# Chess Arena — Online 1v1, Offline 1v1, Groups, Admin Panel + Stockfish

**[Download chess-arena-v7.zip](https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/main/chess-arena-v7.zip)**

This is the all-in-one zip: Chess Arena with the new live UI (the "Make every
move count" home page, the new Chess.com-style theme, History, Tournaments,
Stats, Puzzles, the Coaches tab with coach cards and the chessarena Worker's
own bots and coaches), the admin panel, **Online 1v1**, **Offline 1v1**, Groups
and the Stockfish engine.
Upload it to the existing Chess Arena Worker at
https://chessarena.adipatel03.workers.dev/:

1. Open Cloudflare **Workers & Pages**.
2. Open the **chessarena** Worker.
3. Open **Deployments** and choose **Upload static files**.
4. Drop in `chess-arena-v7.zip` and select **Deploy**.

## What is in the zip

- All site files are at the top level of the zip: `index.html`,
  `chesscom.css` (the new live site theme), `addons.css` (Chess Arena add-on
  styles, loaded after the theme), `style.css` (the old shared styles, used
  only by `admin/index.html`), `bot.js`, `script.js`, `offline1v1.js`,
  `accounts.js`, `admin-addon.js`, `groups.js`, `role-icons.js`,
  `moderation.js` (old helper file, not loaded now),
  `stockfish-19-lite-single.js`, `stockfish-19-lite-single.wasm` and
  `THIRD_PARTY_NOTICES.txt` (Stockfish GPL license text, not loaded by the
  page).
- The `assets/bots/` folder holds the 11 bot and coach portraits from the
  chessarena Worker (`dev.svg`, `jasmin.svg`, `vayu.svg`, `nova.svg`,
  `teo.svg`, `fries.svg`, `oz.svg`, `gir.svg`, `coach-magnus.svg`,
  `magnus.svg`, `vasu.svg`). The other 10 bots use the Worker's piece-symbol
  marks. The Play, Coaches, Challenges and game screens use these portraits;
  the Tournaments list uses piece-symbol marks for all entrants. Keep this
  folder next to `index.html`.
- The `admin/` folder holds the admin panel: `admin/index.html`,
  `admin/admin.js`, `admin/admin.css`.
- `index.html` already loads every needed script, so no code edits are needed.

## Online 1v1

The **Play** tab has two online buttons next to the normal bot and same-device
options:

- **Find an online opponent** pairs you with another player who picked the same
  time control. Each player gets a random colour (White moves first).
- **Create a private invite** shows a link and QR code. The other player opens
  the link to join. The host plays White and picks the time control.

Both players must be online during an online game. Moves, clock times, resign,
time-out, draw, checkmate and rematch go through the Chess Arena lobby Worker at
`https://chess-arena-lobby.arnavjug-04f.workers.dev` (WebSocket `/ws`, health
check `/health`). The Worker uses one Durable Object (`GAME_LOBBY`) to pair
players, enforce turn order and relay moves. The browser checks that each move
is legal. "Play again" works after a finished online game; colours swap for the
new game. The Worker source is in the repository at
`src/lobby-worker.src.js`; the zip only contains the site files.

`index.html` sets `window.CHESS_ARENA_BACKEND` to that lobby Worker. Do not
point it at the static site Worker: the site Worker has no game server and no
`GAME_LOBBY` binding. The live site on 1 January 2027 pointed online play at
`https://chessarena.adipattel03.workers.dev` (a misspelled host that does not
exist), so it showed this alert:

> Could not connect to the Cloudflare Worker. Confirm it is deployed and its
> GAME_LOBBY binding is set.

v7 points `CHESS_ARENA_BACKEND` at the lobby Worker instead. It also checks the
lobby health first: if the game server cannot be reached or answers with an
error, the page shows a clear message and stops before it tries the WebSocket.
If the lobby Worker is up but `GAME_LOBBY` is missing, the page says so.

## Same-device play

In **Play**, choose **Two players · Same device** (or **Play a Friend** on the
home page) to play with someone on the same screen. In this mode, the White
pieces face the White player and the Black pieces face the Black player. The
**Flip board** button changes which side is at the bottom, and the pieces turn
with their side. Bot, online and Offline 1v1 games do not flip pieces.

## Offline 1v1

The **Offline 1v1** tab is still there and plays between two devices on the same
Wi-Fi or hotspot. The host side is picked at random, and the guest gets the
other side. Both devices need internet only to open the page from Cloudflare.
After both devices have the page open, pairing and play need no internet. No
account and no game server are needed to play. When signed in, Offline 1v1
results count for Groups.

## UI update

`index.html`, `chesscom.css`, `bot.js`, `assets/bots/` and `script.js` start
from the live site at chessarena.adipatel03.workers.dev. `chesscom.css` stays
as on the live site; the zip's own rules (shared add-on names, role badges,
same-device piece rotation and the mate-strike fix for rotated pieces) are in
`addons.css`, which loads after it. The live UI (January 2027): the "Make
every move count" home page with quick actions, the new Chess.com-style dark
theme, the new tabs History, Ratings, Challenges, Tournaments, Stats, Puzzles,
Coaches and Practice, the challenge showcase with a starting-position board,
the coach cards with a Play Coach button, the mate-in-one puzzle, game history
for guests too, review of saved games, the arena title ladder and the bot
portraits.

The zip uses the Worker's roster, chat lines and icons:

- The **Play** page shows the Worker's 13 opponents in rating order: `dev`,
  `Lyra`, `Tara`, `Rook`, `Milo`, `Imani`, `Knight`, `Arden`, `Atlas`,
  `Hikaru Nakamura`, `GM Vasu`, `Magnus` and `GM Orion`, plus **Two players ·
  Same device**. The **Coaches** page shows the Worker's 8 coaches: Coach
  Jasmin, Coach Vayu, Coach Nova, Coach Teo, Coach Oz, Coach Fries, Coach Gir
  and Coach Magnus. The **Challenges** page has 21 cards (one per bot and
  coach), and the **Tournaments** page seeds the top 8 opponents by rating.
- The Worker's `bot.js` has no Stockfish values. The zip's `bot.js` keeps the
  Worker's roster, names, roles, chat lines and ratings, and adds `skill` to
  every bot and `think` to every coach so Stockfish plays at the right level.
- The zip also keeps the Online 1v1 wiring, the Offline 1v1 and Groups
  add-ons, the Groups hook in `script.js`, the role badges from
  `role-icons.js`, the signed-in account button styles and the admin ratings
  bridge. Online games send an end-of-game signal for rematch and award a win
  if the opponent disconnects.

The live site changes often. If its UI or roster changes again, these files
need another update.

## Stockfish engine

The opponent's moves in bot games, coach games and tournament games are
calculated by Stockfish 19 Lite (WebAssembly) in the browser. Every bot also
sets Stockfish's **Skill Level**. The coaches use: Coach Jasmin 0, Coach Vayu
3, Coach Nova 6, Coach Teo 9, Coach Oz 12, Coach Fries 14, Coach Gir 17 and
Coach Magnus 20. Stronger coaches use a higher level. Each coach also sets a
think time in `bot.js`: Coach Jasmin 200 ms, Coach Vayu 350 ms, Coach Nova
550 ms, Coach Teo 800 ms, Coach Oz 1.1 s, Coach Fries 1.4 s, Coach Gir 1.9 s
and Coach Magnus 2.5 s. Weaker coaches think for less time and stronger coaches
think for more time. For coaches Stockfish gets `go movetime <think time>`, so
the coach searches for its own time before it moves. The other bots on the Play
page follow the same Elo-to-skill ladder: a bot's Elo sits between the two
nearest coach Elo values, the skill is interpolated between those coaches,
rounded and kept in 0-20. The Play page bots use their Elo values from the
Worker's `bot.js`: bots at 600 Elo or less get skill 0, bots at 2804 Elo or
more get skill 20, and the bots in between follow the ladder (for example,
`dev` 400 gets 0, `Milo` 1500 gets 7 and `Hikaru Nakamura` 2792 gets 19).
Every bot must set a skill in `bot.js`; the build check fails if one is
missing or does not match the ladder, and the runtime fallback for a missing
skill is 20 (full strength). The build check also fails if a coach has no
think time, if a coach's skill or think time does not rise with coach
strength, or if the roster does not match the Worker's 21 bots. It also fails
if one of the 11 portrait files in `assets/bots/` is missing.
Stockfish only calculates moves: the game screen, move history, hints, coach
feedback, game review and every other part of a game are the site code and UI.
Hints, coach feedback and game review still use the site's built-in chess
engine, as on the live site. The two engine files are in the zip next to
`index.html`, so the page loads them from the same Worker; the engine makes no
other network call. If the engine cannot load or start, or if it stops
answering, the opponent's move falls back to the built-in chess engine. That
fallback is a quick, capped search and does not use the opponent's Stockfish
Skill Level; reload the page to try Stockfish again.

`stockfishchess.org` is the Stockfish home page. It has desktop and mobile
downloads, not a browser engine file. The browser build used here is Stockfish.js
19 from the Stockfish.js project (GPLv3); see `THIRD_PARTY_NOTICES.md` and the
license text in the zip (`THIRD_PARTY_NOTICES.txt`).

## Admin panel

Open https://chessarena.adipatel03.workers.dev/admin/ after deploying. The
panel opens for Chess Arena admin accounts. Log in on Chess Arena with an admin
account first. Accounts, groups, bans, badges, ratings and the site notice use
the Chess Arena API Worker and its database, so they need internet. Role badges
show a small line icon and the role name next to the player's name in games and
friend lists; the admin panel uses the same icons from `role-icons.js`.

### Changing player ratings

The **Ratings** tab in the admin panel changes the Bullet, Blitz, Rapid and
Daily ratings of players:

- **One player** — type a username or 16-character player ID, or use **Find** to
  search accounts and pick one.
- **A Chess Arena group** — pick a group; every member with a Chess Arena
  account and a player ID gets the change.
- **Several players** — enter usernames or player IDs, one per line.

Pick the time controls, then **Set to** a value or **Add or subtract** points
(use a minus sign). Ratings stay between 0 and 5000. Changes save to the players'
accounts in Neon right away through `POST /api/admin/ratings`; the panel finds
accounts with `GET /api/admin/players?q=`. The Worker stores a rating revision
(`ratingRev`) on the account, so a browser copy from before the change cannot
overwrite the new ratings when the player syncs. An open Chess Arena page picks
up the new rating within about a minute, and the next login always shows it.
Every rating change is saved in the `rating_history` table with the admin who
made it, the time, the target, the time controls and each account's earlier
and new ratings. The **Rating change history** card in the Ratings tab loads
`GET /api/admin/ratings/history`, so every admin on any browser sees the same
list. **Undo** on a change calls `POST /api/admin/ratings/undo`: it puts the
recorded earlier ratings back for the accounts in that change, raises their
rating revision again, and marks the change as undone with the admin's name
and the time. The Worker creates the `rating_history` table itself on first
use. Only accounts made on Chess Arena are changed. The API Worker source is
`worker/chess-arena-api.js`; the deployed `chess-arena-api` Worker runs that
file (the same file is in the `chess-arena-admin` repository).

## Local preview and build

The project root has `package.json` and `wrangler.jsonc`. Wrangler serves the
static site from the `site/` folder as a Cloudflare Worker with static assets.
Run `npm install` once, then `npm run build` to rebuild `offline1v1.js`, the
site files and `chess-arena-v7.zip`, and `npm run dev` to preview the site with
Wrangler. The zip is still the file to upload to the `chessarena` Worker.

Live site: https://chessarena.adipatel03.workers.dev/
