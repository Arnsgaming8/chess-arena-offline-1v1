# Chess Arena Offline 1v1

**[Download chess-arena-offline-v2.zip](https://raw.githubusercontent.com/Arnsgaming8/chess-arena-offline-1v1/main/chess-arena-offline-v2.zip)**

Upload the zip to the existing Chess Arena Worker at
https://chessarena.adipatel03.workers.dev/:

1. Open Cloudflare **Workers & Pages**.
2. Open the **chessarena** Worker.
3. Open **Deployments** and choose **Upload static files**.
4. Drop in `chess-arena-offline-v2.zip` and select **Deploy**.

The host side is picked at random, and the guest gets the other side.

Both devices must be on the same Wi-Fi or hotspot. Internet is needed to open
the page from Cloudflare. After both devices have the page open, pairing and
play need no internet. No accounts and no game server are used.

The zip has all five site files at the top level. `index.html` already loads
`offline1v1.js`, so no code edits are needed.

Live site: https://chessarena.adipatel03.workers.dev/
