# THE HUNT: Mentalist Edition (PWA)

Node + Express + Socket.io server that also serves the installable web app.

## Deploy on Render
1. Push this folder to a GitHub repo.
2. Render dashboard: New > Blueprint > select the repo (render.yaml is detected). Or New > Web Service with build `npm install` and start `npm start`.
3. Open the Render URL on every phone, then Add to Home Screen.

## Play
Host creates a game, shares the 4-letter code, taps "Print envelope kit", prints and hides the 4 envelopes, then starts the game (min 4, max 12 players).

## Replace the placeholder logo
Logo art lives in `public/hero.jpg` (welcome screen) and `public/icon-*.png` (app icons).

## Notes
Game state is in memory: a restart or redeploy ends active games. Free tier sleeps when idle.
