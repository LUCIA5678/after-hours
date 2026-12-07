# After Hours

## Project Overview
- **Name**: After Hours
- **Goal**: A top-down horror game. You are trapped in a mall after closing time and must find 3 keycards to unlock the exit gate, while a giant monkey toy with cymbals hunts you.
- **Features**: flashlight with battery, sprinting with stamina, lockers to hide in, a giant cymbal monkey that patrols, searches, and chases, flickering lights, procedural ambient sound, red vignette when it is near.

## URLs
- **Sandbox preview**: served by `wrangler pages dev` on port 3000

## Controls
- WASD / arrow keys: move
- SHIFT: run (uses stamina)
- F: toggle flashlight (uses battery)
- E: hide in a locker / step out of a locker
- Mouse: aim the flashlight
- ENTER: start or restart

## Data Architecture
- No server-side storage. The whole game runs in the browser.
- `src/index.tsx` serves the page shell. `public/static/game.js` holds the map, AI, rendering, and audio. `public/static/style.css` holds the styles.

## Deployment
- **Platform**: Cloudflare Pages (Hono)
- **Status**: Development build running in sandbox
- **Tech Stack**: Hono, Vite, Canvas 2D, Web Audio API

## Not Yet Implemented
- Mobile touch controls
- Multiple levels or a save system
- Sound files (all audio is procedural)

## Recommended Next Steps
- Playtest the monkey's difficulty and tune the detection ranges
- Add a second monkey or more chase variety
- Add touch controls and deploy to production
