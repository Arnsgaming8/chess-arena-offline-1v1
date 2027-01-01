# Chess Arena — Online 1v1, Offline 1v1, Groups, Admin Panel + Stockfish

**[Download chess-arena-v5.zip](https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/main/chess-arena-v5.zip)**

This is the all-in-one zip: Chess Arena with the newer live UI (the "Make every
move count" home page, the Coaches tab with the coach roster and coach tips,
animated pieces and the updated bots), the admin panel, **Online 1v1**, **Offline
1v1**, Groups and the Stockfish engine.
Upload it to the existing Chess Arena Worker at
https://chessarena.adipatel03.workers.dev/:

1. Open Cloudflare **Workers & Pages**.
2. Open the **chessarena** Worker.
3. Open **Deployments** and choose **Upload static files**.
4. Drop in `chess-arena-v5.zip` and select **Deploy**.

## What is in the zip

- All site files are at the top level of the zip: `index.html`, `style.css`,
  `style (2).css`, `bot.js`, `script.js`, `offline1v1.js`, `accounts.js`,
  `admin-addon.js`, `groups.js`, `role-icons.js`, `moderation.js` (old helper
  file, not loaded now), `stockfish-19-lite-single.js`,
  `stockfish-19-lite-single.wasm` and
  `THIRD_PARTY_NOTICES.txt` (Stockfish GPL license text, not loaded by the page).
- The `avatars/` folder holds 193 SVG icons: one for each Play page bot
  (Engine bots use numbered chip icons) and one for each of the 8 coaches.
  They are drawn in a flat-vector style like the Chess.com bot icons and are
  not copied from Chess.com. The Play page and the Coaches page use them. Keep
  this folder next to `index.html`. All person icons use a detailed portrait
  style: shaped eyes with lids and brows, a shaded nose and jaw, lips, hair
  with highlights, beards, and shaded shirts. The other coaches (Jasmin, Vayu,
  Nova, Teo, Oz, Fries and Gir) are fictional characters, so their icons are
  original drawings. Coach Magnus is Magnus Carlsen, a real player. His coach
  icon and the Top Players Magnus Carlsen icon follow his look in photos on
  Wikimedia Commons: `Magnus Carlsen in 2025.jpg` by Miroslav.vajdic (CC BY
  4.0, https://commons.wikimedia.org/wiki/File:Magnus_Carlsen_in_2025.jpg) and
  `Magnus Carlsen in 2023.jpg` by Frans Peeters (CC BY-SA 4.0,
  https://commons.wikimedia.org/wiki/File:Magnus_Carlsen_in_2023.jpg). The
  icons of the real people on the Play page (Top Players, Personalities and
  Athletes bots such as Hikaru, Vishy, Judit Polgar, Danny, Agadmator and
  Christian Pulisic) are based on their general look in public photos. In
  January 2027 each of these icons was put side by side with a real photo and
  changed where a trait did not match. `PHOTO_CHECK.md` lists the photos used,
  the traits checked and the fixes; one person (Luison) had no usable photo.
  These are flat-vector portraits, not exact likenesses. Fictional bots are
  original drawings. The icons contain no photo pixels; photos were only used
  as drawing reference.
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

## Same-device play

In **Play**, choose **Two players · Same device** to play with someone on the same
screen. In this mode, the White pieces face the White player and the Black
pieces face the Black player. The **Flip board** button changes which side is at
the bottom, and the pieces turn with their side. Bot, online and Offline 1v1
games do not flip pieces.

## Offline 1v1

The **Offline 1v1** tab is still there and plays between two devices on the same
Wi-Fi or hotspot. The host side is picked at random, and the guest gets the
other side. Both devices need internet only to open the page from Cloudflare.
After both devices have the page open, pairing and play need no internet. No
account and no game server are needed to play. When signed in, Offline 1v1
results count for Groups.

## UI update

`index.html`, `style (2).css`, `bot.js` and `script.js` start from the live site
at chessarena.adipatel03.workers.dev (UI tag `roster-motion-1`: the "Make every
move count" home page, the Coaches tab with the coach roster, coach tips and
animated pieces). The zip adds Online 1v1 wiring, the Offline 1v1 and Groups
add-ons, the Groups hook in `script.js`, the signed-in account button styles and
the Stockfish engine, and the Play page roster is now the Chess.com bots. The
Play page shows those bots in 13 groups (Endgame Heroes, Best of 2026, New to
Chess, Beginner, Intermediate, Advanced, Master, Adaptive, Athletes, Top
Players, Personalities, Visualization, Engine). Use the group chips to switch
groups; Creators and Musicians are not included. The Coaches page uses the same
pick-a-card selection as the Play page, with the coach portraits and a lesson
card for the picked coach. Inside a bot game the page
keeps the original live UI; the only change there is that Stockfish picks the
opponent's moves. Online games also send an end-of-game signal for rematch and
award a win if the opponent disconnects. The live site changes often. If its UI
changes again, these files need another update.

## Stockfish engine

The opponent's moves in bot games are calculated by Stockfish 19 Lite
(WebAssembly) in the browser. Every bot also sets Stockfish's **Skill Level**.
The coaches use: Coach Jasmin 0, Coach Vayu 3, Coach Nova 6, Coach Teo 9,
Coach Oz 12, Coach Fries 14, Coach Gir 17 and Coach Magnus 20. Stronger coaches
use a higher level. Each coach also sets a think time in `bot.js`: Coach Jasmin
200 ms, Coach Vayu 350 ms, Coach Nova 550 ms, Coach Teo 800 ms, Coach Oz 1.1 s,
Coach Fries 1.4 s, Coach Gir 1.9 s and Coach Magnus 2.5 s. Weaker coaches think
for less time and stronger coaches think for more time. For coaches Stockfish
gets `go movetime <think time>`, so the coach searches for its own time before
it moves. The other bots on the Play page follow the same Elo-to-skill ladder:
a bot's Elo sits between the two nearest coach Elo values, the skill is
interpolated between those coaches, rounded and kept in 0-20. The Play page bots
use their Chess.com ratings: bots at 600 Elo or less get skill 0, bots at 2804
Elo or more get skill 20, and the bots in between follow the ladder. Every bot
must set a skill in `bot.js`; the build check fails if one is missing or does
not match the ladder, and the runtime fallback for a missing skill is 20 (full
strength). The build check also fails if a coach has no think time, if a coach's
skill or think time does not rise with coach strength, if a Play page bot is in
the Creators or Musicians group, or if any bot or coach icon file in `avatars/`
is missing. Stockfish only calculates moves: the game screen, move history,
hints, coach feedback, game review and every other part of a game are the
original live site code and UI. Hints, coach feedback and game review still use
the site's built-in chess engine, as on the live site. The two engine files are
in the zip next to `index.html`, so the page loads them from the same Worker;
the engine makes no other network call. If the engine cannot load or start, or
if it stops answering, the opponent's move falls back to the built-in chess
engine. That fallback is a quick, capped search and does not use the opponent's
Stockfish Skill Level; reload the page to try Stockfish again.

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
friend lists; the admin panel uses the same icons from `role-icons.js`. Bot and
coach icons in `avatars/` are generated by `scripts/make-bot-avatars.mjs`
(head-and-shoulders portraits).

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

Live site: https://chessarena.adipatel03.workers.dev/
