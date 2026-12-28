# Chess Arena — Offline 1v1 add-on

A drop-in add-on for the existing Chess Arena Cloudflare Worker site. It adds an
**Offline 1v1** tab to the site. Two devices on the same Wi-Fi or hotspot pair
with QR codes and play chess over a direct WebRTC data channel. A QR code can be
scanned with a camera or picked from a screenshot image, and copy-and-paste
codes work too, so no camera is required. Pairing and moves go straight between
the two devices: there is no game server, no account, and no internet connection
during pairing or play.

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
2. **Guest:** choose **Join a game**, then **Scan host QR code**. Point the
   camera at the host's QR code, or choose **Choose QR image** and pick a
   screenshot of the host's QR code. Under **No camera? Copy the invite code**,
   the guest can also paste the invite text instead.
3. **Guest:** show the reply QR code. The host can scan it with a camera, choose
   **Scan reply QR** and pick a screenshot of it, or paste the reply text.
4. **Host:** the devices connect directly and the game starts.

**Why two QR codes?** A browser cannot open a direct device-to-device link from
one QR scan alone without a server to carry the reply. Offline pairing needs
the short reply step: host invite → guest scan → guest reply → host scan. Each
scan can use a camera or a shared QR image, so no camera is needed.

The guest plays the other side. Both devices must be on the same Wi-Fi or
hotspot.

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
- To pair without a camera, take a screenshot of the QR code and send it to the
  other device (for example by AirDrop, Quick Share, Bluetooth, or a file
  transfer), then choose **Choose QR image** in the scan window. Full-page
  screenshots also work. The text codes are another camera-free option.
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
- Camera scanning is optional and needs HTTPS (the Cloudflare Worker URL is
  HTTPS) and camera permission. If the camera is blocked or missing, choose a
  QR image or paste the codes instead; the scan window shows the QR image
  button when no camera is available.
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
| `offline1v1.js` | Built drop-in bundle (all four libraries + add-on, about 294 KB). This is the file to copy into the Worker. |
| `src/offline1v1.src.js` | Readable add-on source (UI, styles, pairing, QR camera/image scanner, game logic). |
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
and mobile viewports) against the current live Chess Arena `index.html`,
`style.css`, `bot.js`, and `script.js`, served by the Cloudflare Workers static
assets runtime (`wrangler dev` / workerd). In that runtime, `offline1v1.js` was
served with the JavaScript MIME type and a `CF-Cache-Status` header, and
`wrangler deploy --dry-run` passed on the same static assets folder. Covered:
QR generation and jsQR decoding of the rendered QR images; pairing with QR
images chosen from JPEG screenshots (including full-page screenshots) on a
device with `navigator.mediaDevices` removed, so no camera exists; the live
camera scanner path with a synthetic camera stream (including wrong QR, wrong
code type, non-image file, blank image, and stream stop); copy/paste pairing;
loading the add-on before or after `script.js`; cdnjs blocked with the bundled
`Chess` fallback; zero HTTP requests after load; and pairing plus moves after
the local server was stopped. Also checked: legal/illegal moves, castling,
captures, promotion picker and cancel, undo accept/decline (including an undo
request that arrives while a promotion picker is open), flip, resign,
checkmate, stalemate draw, rematch with color swap, leave/opponent-left (during
a live game and after a finished game, including preserving the result and
hiding rematch), nav-leave guard, dialog focus trap and focus return, existing
site navigation and theme switching, and layout checks from 320 px to 1440 px.

A temporary Worker deployed on Cloudflare's edge, serving the same live site
files plus `offline1v1.js`, also passed an end-to-end test: page load returned
`server: cloudflare`, the bundle was served as JavaScript with the expected
size, pairing worked from QR screenshots without a camera, moves synced both
ways, and both pages made zero HTTP requests after load.

Not verified here: real phones on a real Wi-Fi/hotspot, real camera hardware,
Firefox/Safari, and a deployment into the existing Chess Arena Worker
(`adipatel03`).

**Headless test note:** in a headless container with no mDNS responder, launch
Chromium with `--disable-features=WebRtcHideLocalIpsWithMdns` when testing
pairing so ICE uses the container IP instead of `.local`. This is only a test
environment flag; it is not needed by the add-on or the site.
