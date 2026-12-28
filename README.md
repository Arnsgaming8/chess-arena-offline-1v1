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

1. Pull the code from the repo. Clone it:

   ```bash
   git clone https://github.com/Arnsgaming8/chess-arena-offline-1v1.git
   ```

   Or download only the bundle from `main`:

   ```bash
   curl -fsSL -o offline1v1.js https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/refs/heads/main/offline1v1.js
   ```

2. Check that `offline1v1.js` is 293,687 bytes with SHA-256
   `cb79182e645d29c9d1676901469978f7b55464bcb543a8470d6832887ef28fa0`:

   ```bash
   wc -c offline1v1.js
   sha256sum offline1v1.js
   ```

   If you cloned the repo, run these in the repo root. On macOS, use
   `shasum -a 256 offline1v1.js` in place of `sha256sum offline1v1.js`.

3. Open the Cloudflare Worker project that serves
   https://chessarena.adipatel03.workers.dev/. Find the folder that contains
   `index.html` and `script.js`. If the Worker's files are not in a local folder,
   use the place where its `index.html` and `script.js` are stored or edited.

4. Copy `offline1v1.js` into the same place as `script.js`. Do not rename it.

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

7. Verify the deployment. These checks must pass:

   ```bash
   curl -fsS -D - -o /dev/null https://chessarena.adipatel03.workers.dev/offline1v1.js
   curl -fsS -o /tmp/live-offline1v1.js https://chessarena.adipatel03.workers.dev/offline1v1.js
   wc -c /tmp/live-offline1v1.js
   sha256sum /tmp/live-offline1v1.js
   curl -fsS https://chessarena.adipatel03.workers.dev/ | grep -n -B1 -A1 'offline1v1.js'
   ```

   - The first command shows status `200` and
     `content-type: text/javascript`.
   - `/tmp/live-offline1v1.js` is 293,687 bytes, and its SHA-256 matches
     `cb79182e645d29c9d1676901469978f7b55464bcb543a8470d6832887ef28fa0`.
     On macOS, use `shasum -a 256 /tmp/live-offline1v1.js`.
   - The last command shows the new script tag just before `script.js`.
   - In a browser, load https://chessarena.adipatel03.workers.dev/ with the
     developer console open. The page loads without errors, and a new
     "Offline 1v1" tab appears in the navigation.
   - Existing pages still work (Home, Play, theme switch).

8. Test on two devices on the same Wi-Fi or hotspot:

   - Device A: open Offline 1v1, choose a side, click **Create host code**. A
     QR code appears.
   - Device B: open Offline 1v1 and click **Join a game**. Then do one of
     these:
     - Camera: click **Scan host QR code**, allow camera access, and point the
       camera at Device A's QR code.
     - Image: click **Scan host QR code**, click **Choose QR image**, and pick
       a screenshot of Device A's QR code.
     - Text: paste the invite code into the Join a game box and click
       **Continue with pasted code**. Device A can get the invite code from
       **No camera? Copy the invite code** → **Copy invite code**.
   - Device B now shows a reply QR code under **Send your reply**. Device A
     does one of these:
     - Camera: click **Scan reply QR** and point the camera at Device B's reply
       QR code.
     - Image: click **Scan reply QR**, click **Choose QR image**, and pick a
       screenshot of Device B's reply QR code.
     - Text: paste the reply code into the "Or paste the reply code" box and
       click **Connect with reply code**. Device B can get the reply code from
       **No camera? Copy the reply code** → **Copy reply code**.
   - Both devices enter the chess game. Make moves on both sides and confirm
     they sync.
   - The camera is optional. Two QR steps are required because browsers cannot
     connect offline with only one QR scan.

9. Confirm offline play: load both pages fully first. Then disconnect internet
   access, but keep both devices on the same Wi-Fi or hotspot (for example, a
   hotspot with no mobile data). Pair with QR images, codes, or the camera and
   make a move. No internet connection is needed during pairing or play.

If anything fails, roll back by removing the script tag and `offline1v1.js`,
then redeploy the previous working Worker. Report the deployment result, the
live URL, and which checks passed or failed. If two devices are not available
for step 8, say so in the report.

## For maintainers

Edit `src/offline1v1.src.js`, then run `node scripts/build.mjs` to rebuild
`offline1v1.js`. If the bundle changes, update the byte size and SHA-256 in
step 2 and step 7. `THIRD_PARTY_NOTICES.md` lists the bundled libraries and
their licenses.
