# Set up Offline 1v1 on Chess Arena

This file is the setup prompt for the agent that manages the Chess Arena
Cloudflare Worker.

Set up the Offline 1v1 add-on on the existing Chess Arena Cloudflare Worker at
https://chessarena.adipatel03.workers.dev/.

You need access to the Cloudflare account that owns this Worker and permission
to deploy it. If you cannot access the Worker, stop and report that.

Source repo: https://github.com/Arnsgaming8/chess-arena-offline-1v1

This repo is **not** a standalone site. Do not deploy the repo root as a new
site. Only add its bundle file to the existing Chess Arena Worker. Do not
replace `index.html`, `style.css`, `bot.js`, or `script.js` with files from this
repo.

## Steps

1. Pull the code from the repo. Clone it or download the bundle file from
   `main`:

   https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/refs/heads/main/offline1v1.js

2. Check that `offline1v1.js` is 293,687 bytes with SHA-256:
   `cb79182e645d29c9d1676901469978f7b55464bcb543a8470d6832887ef28fa0`

   On Linux:

   ```bash
   curl -fsSL -o offline1v1.js https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/refs/heads/main/offline1v1.js
   wc -c offline1v1.js
   sha256sum offline1v1.js
   ```

   On macOS, run `shasum -a 256 offline1v1.js` in place of `sha256sum offline1v1.js`.

3. Open the Cloudflare Worker project that serves
   https://chessarena.adipatel03.workers.dev/. Find the folder that contains
   `index.html` and `script.js`.

4. Copy `offline1v1.js` into that same folder, next to `script.js`. Do not
   rename it.

5. In `index.html`, add this line before
   `<script src="script.js"></script>`:

   ```html
   <script src="offline1v1.js"></script>
   ```

   For example:

   ```html
   <script src="https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js"></script>
   <script src="bot.js"></script>
   <script src="offline1v1.js"></script>
   <script src="script.js"></script>
   ```

   Keep all other tags and files unchanged. Putting the line before `script.js`
   also makes the bundled `chess.js` fallback work if the cdnjs request fails.

6. Deploy the Worker. Do not change any other site behavior, styles, or files.

7. Verify the deployment:

   - `GET https://chessarena.adipatel03.workers.dev/offline1v1.js` returns 200,
     `Content-Type` JavaScript, and size 293,687 bytes.
   - The live page HTML contains the `offline1v1.js` script tag.
   - The live page loads without errors. A new "Offline 1v1" tab appears in the
     navigation.
   - Existing pages still work (Home, Play, theme switch).

8. Test on two devices on the same Wi-Fi or hotspot:

   - Device A: open Offline 1v1, choose a side, click **Create host code**. A
     QR code appears.
   - Device B: open Offline 1v1, click **Join a game**, then **Scan host QR
     code**. Scan the QR with the camera, OR click **Choose QR image** and pick
     a screenshot of it, OR paste the invite code.
   - Device B shows a reply QR code. Device A scans it, clicks **Choose QR
     image** and picks a screenshot of it, OR pastes the reply code.
   - Both devices enter the chess game. Make moves on both sides and confirm
     they sync.
   - The camera is optional. Two QR steps are required because browsers cannot
     connect offline with only one QR scan.

9. Confirm offline play: load both pages fully first. Then disconnect internet
   access, but keep both devices on the same Wi-Fi or hotspot (for example, a
   hotspot with no mobile data). Pair with QR images or codes and make a move.
   No internet connection is needed during pairing or play.

If anything fails, roll back by removing the script tag and `offline1v1.js`,
then redeploy the previous working Worker. Report the deployment result, the
live URL, and which checks passed or failed.
