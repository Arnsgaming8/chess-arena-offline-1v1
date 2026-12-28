# Chess Arena — Offline 1v1 add-on

A drop-in add-on for the existing Chess Arena Cloudflare Worker site. It adds an
**Offline 1v1** tab to the site. Two devices on the same Wi-Fi or hotspot pair
with QR codes (or copy-and-paste codes) and play chess over a direct WebRTC data
channel. Pairing and moves go straight between the two devices: there is no game
server, no account, and no internet connection during pairing or play.

This repository is **not** a standalone site. It holds the add-on bundle and its
readable source so another agent can copy one file into the Worker and add one
script tag.

## Add it to the Cloudflare Worker

1. Copy `offline1v1.js` from this repository into the Worker's static assets
   folder, next to `script.js`.
2. In `index.html`, add this line next to the existing scripts. Putting it
   **before** `script.js` is recommended:

   ```html
   <script src="offline1v1.js"></script>
   ```

   Example ending of `index.html`:

   ```html
   <script src="https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js"></script>
   <script src="bot.js"></script>
   <script src="offline1v1.js"></script>
   <script src="script.js"></script>
   ```

3. Deploy the Worker. No other Worker, HTML, or CSS changes are needed.

The bundle defines `Chess` (chess.js 0.10.3). Loading it before `script.js`
means the site's own `if (typeof Chess === "undefined")` check still passes if
the existing cdnjs request fails, so the page keeps working without that CDN.
The tag also works after `script.js`; the two script orders were both tested.

The add-on uses the site's existing `show()` view switching, CSS variables,
`.view`/`.hero`/`.card`/`.cta`/`.ghost`/`.modal`/`.dialog` styles, board styles,
and theme selector. It adds its own `Offline 1v1` nav button, `#v-offline` view,
modals, and `<style id="o1-style">`.

## How to play

Both devices open the Chess Arena page and choose **Offline 1v1**.

1. **Host:** pick White or Black, then choose **Create host code** (or
   **Host as …** in the hero). A QR code and a copyable invite code appear.
2. **Guest:** choose **Join a game**, then **Scan host QR code** or paste the
   invite code under **No camera? Copy the invite code** and continue.
3. **Guest:** show the reply QR code, or open **No camera? Copy the reply code**
   and send that code to the host.
4. **Host:** choose **Scan reply QR** or paste the reply code, then
   **Connect with reply code**.

The devices connect directly and the game starts. The guest plays the other
side. Both devices must be on the same Wi-Fi or hotspot.

### Game controls

- Click/tap a piece, then a highlighted destination. Legal moves, captures,
  castling, en passant, check/checkmate, stalemate, and draw rules are handled by
  chess.js 0.10.3.
- Pawn promotion opens a picker for queen, rook, bishop, or knight. Closing the
  picker without choosing leaves the position unchanged.
- **Undo** asks the opponent to take back your last move. The opponent accepts
  or declines; undo also removes any moves played after it.
- **Flip board** changes only your own view.
- **Move history** shows SAN moves.
- **Resign** asks for confirmation, then ends the game for both players.
- **Play again** appears on the result screen. Both players must agree; a
  rematch starts a fresh game with colors swapped.
- **Leave game**, the nav guard, or switching view asks for confirmation during
  a live game. The other player sees **Opponent left** (or **Connection ended**
  if the link drops), with no winner awarded.
- After a game ends, the result stays on screen if the opponent leaves or the
  link drops. **Play again** is hidden, and the result notes that a rematch is
  not available.
- Dialogs keep keyboard focus inside the open dialog, make the page behind it
  inactive, and return focus to the button that opened the dialog.
- The board uses the existing site's Green, Brown, Blue, Slate, and Rose theme
  colors.
- Out of scope for this core build: clocks, ratings, accounts, coach, spectating.

## How pairing works

- Uses `RTCPeerConnection({ iceServers: [] })` with an ordered, reliable data
  channel. No STUN, TURN, HTTP, or other network service is contacted.
- Each side gathers local ICE candidates before creating its code. The code is
  a compact payload `{ v: 1, t: "offer" | "answer", c?: "w" | "b", s: sdp }`,
  compressed with pako deflate level 9 and encoded as base64url:
  - Host invite: `CA1:O:<base64url>`
  - Guest reply: `CA1:A:<base64url>`
- Codes are about 580–600 characters. Each QR image is generated locally at
  480 px, and the same code is always available as text for copy/paste.
- There is no short numeric code because a short code would need a rendezvous
  server. The QR code and copyable text are the complete pairing exchange.
- Browser caveat: browsers that hide local IP addresses (Chrome/Edge, Safari)
  put `.local` mDNS host candidates in the SDP. Devices on the same Wi-Fi or
  hotspot resolve these through local mDNS. Networks that block multicast/mDNS
  or client-to-client traffic can stop a direct link from opening.
- Pairing is trust-based and not secret: anyone who can see the QR/code before
  pairing could act as the other player. The data channel itself uses WebRTC's
  normal DTLS encryption.

## Requirements and limits

- A current browser with WebRTC data channels (Chrome, Edge, Firefox, Safari)
  on both devices, on the same local network.
- Camera scanning needs HTTPS (the Cloudflare Worker URL is HTTPS) and camera
  permission. If the camera is blocked or missing, copy/paste pairing works
  without it.
- Both devices must load the page first. After the page has loaded, pairing and
  play make zero HTTP requests; the local fixture server was stopped in tests
  before pairing and the full match still ran.
- Leaving or losing the connection ends the game without awarding a win.
- Undo and rematch require both players.
- Clock/rating integration, reconnect/resume, spectators, and multi-game
  sessions are not included.

## Files

| Path | Purpose |
| --- | --- |
| `offline1v1.js` | Built drop-in bundle (all four libraries + add-on, about 289 KB). This is the file to copy into the Worker. |
| `src/offline1v1.src.js` | Readable add-on source (UI, styles, pairing, QR scanner, game logic). |
| `src/vendor/chess.min.js` | chess.js 0.10.3 (BSD-2-Clause) — rules engine and fallback global `Chess`. |
| `src/vendor/qrcode.min.js` | qrcodejs 1.0.0 (MIT) — QR generation. |
| `src/vendor/pako.min.js` | pako 2.1.0 (MIT AND Zlib) — pairing code compression. |
| `src/vendor/jsQR.min.js` | jsQR 1.4.0 (Apache-2.0) — QR scanning. |
| `scripts/build.mjs` | Rebuilds `offline1v1.js` from `src/` (no npm dependencies). |
| `THIRD_PARTY_NOTICES.md` | Library versions, sources, and full license texts. |

Rebuild the bundle after editing `src/offline1v1.src.js`:

```bash
node scripts/build.mjs
```

Node 18 or newer is enough; the build script uses only Node built-ins.

## Verification notes

The add-on was tested locally with two Chromium pages (host and guest, desktop
and mobile viewports) against the real Chess Arena `index.html`, `style.css`,
`bot.js`, and `script.js` with local copies of the site's libraries. The test
fixture stopped its HTTP server after page load. Covered: QR generation and jsQR
decoding of the rendered QR images, QR scanner flow with a synthetic camera
stream (including wrong QR, wrong code type, permission denied, and no-camera
errors), copy/paste pairing, zero HTTP requests after load, legal/illegal moves,
castling, captures, promotion picker and cancel, undo accept/decline (including
an undo request that arrives while a promotion picker is open), flip, resign,
checkmate, stalemate draw, rematch with color swap, leave/opponent-left (during
a live game and after a finished game, including preserving the result and
hiding rematch), nav-leave guard, dialog focus trap and focus return, existing
site navigation and theme switching, loading the add-on before or after
`script.js`, and layout/overflow checks from 320 px to 1440 px.

Not verified here: real phones on a real Wi-Fi/hotspot, real camera hardware,
Firefox/Safari, and an actual Cloudflare Worker deployment.

**Headless test note:** in a headless container with no mDNS responder, launch
Chromium with `--disable-features=WebRtcHideLocalIpsWithMdns` when testing
pairing so ICE uses the container IP instead of `.local`. This is only a test
environment flag; it is not needed by the add-on or the site.
