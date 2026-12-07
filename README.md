# After Hours

## Project Overview
- **Name**: After Hours
- **Goal**: A horror game set in a closed mall. Each floor you must find keycards to unlock the exit gate, while a giant cymbal-playing monkey toy hunts you.
- **Levels**: The Concourse (9:40 PM), The Food Court (10:25 PM), The Stockroom (11:50 PM). Layouts are generated from fixed seeds and checked so every keycard, battery and the exit gate can be reached on foot.
- **Features**:
  - First-person raycast view or top-down view (choose on the title screen, toggle with V)
  - Store signs with names, lockers to hide in, flashlight with battery, sprinting with stamina
  - Monkey AI: patrols, searches, chases; cymbal clashes warn of its approach
  - Jumpscares: a lunge close-up when it spots you, and a face in the locker door crack
  - Catch sequence: zoom, cymbal crashes, glitch flashes, then "IT FOUND YOU"
  - Procedural ambience and sound effects (no audio files)

## URLs
- **Sandbox preview**: served by `wrangler pages dev` on port 3000

## Controls
- WASD / arrow keys: move (first person: A/D turn, W/S forward/back)
- SHIFT: run (uses stamina)
- F: toggle flashlight (uses battery)
- E: hide in a locker / step out of a locker
- V: switch first-person / top-down view
- Mouse: top-down aims the flashlight; first person uses mouse look after clicking the view
- ENTER: confirm buttons

## Code Layout
- `src/index.tsx`: serves the page shell
- `public/static/js/main.js`: game flow, input, level loading, frame loop
- `public/static/js/levels.js`: level definitions and procedural mall generator with validation
- `public/static/js/state.js`: shared state, collision, pathfinding, lighting
- `public/static/js/ai.js`: monkey AI, jumpscare triggers, catch
- `public/static/js/render.js`: top-down renderer, first-person raycaster, HUD, scare and attack screens
- `public/static/js/monkey-art.js`: monkey drawing shared by all views
- `public/static/js/audio.js`: procedural Web Audio
- `public/static/style.css`: styles
- `?debug` URL parameter exposes `window.__AH` for testing

## Data Architecture
- No server-side storage. The whole game runs in the browser.

## Deployment
- **Platform**: Cloudflare Pages (Hono)
- **Status**: Development build running in sandbox; not yet deployed
- **Tech Stack**: Hono, Vite, Canvas 2D, Web Audio API

## Not Yet Implemented
- Mobile touch controls
- Save system
- Difficulty settings

## Recommended Next Steps
- Playtest the monkey's chase difficulty across the three levels
- Tune first-person lighting and the store sign texture on real displays
- Add touch controls and deploy to production
