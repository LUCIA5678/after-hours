# After Hours

## Project Overview
- **Name**: After Hours
- **Goal**: A horror game set in a closed mall and the facility under it. On each floor you hack security terminals to open the exit gate, while a giant cymbal-playing monkey toy hunts you.
- **Levels** (5, each generated from a fixed seed and validated for reachability):
  1. The Concourse (9:40 PM): mall atrium, 4 terminals, hack 3
  2. The Food Court (10:25 PM): mall, 4 terminals, hack 3
  3. The Stockroom (11:50 PM): shelf aisles, 4 terminals, hack 3
  4. The Grand Mall (12:30 AM): a bigger mall (72x36) with three fountains and more benches, planters and kiosks, 6 terminals, hack 4
  5. The Facility (1:15 AM): rooms joined by corridors, no store fronts, 5 terminals, hack 4
- **Features**:
  - First-person raycast view or top-down view (choose on the title screen, toggle with V)
  - Hack objective: hold E beside a terminal for about 2.6 seconds. Hacking makes noise, which can draw the monkey toward you.
  - Store signs with names, lockers to hide in, flashlight with battery, sprinting with stamina
  - Monkey AI: patrols, searches, chases; cymbal clashes warn of its approach
  - Jumpscares: a lunge close-up when it spots you, and a face in the locker door crack
  - Catch sequence: zoom, cymbal crashes, glitch flashes, then "IT FOUND YOU"
  - Procedural ambience and sound effects (no audio files)
  - Decor: fountains, planters, pillars, kiosks, benches, tables, counters, shelves, lockers, escalators, mannequins
  - Floor styles per level: marble, tile, concrete and metal

## URLs
- **Sandbox preview**: served by `wrangler pages dev` on port 3000

## Controls
- WASD / arrow keys: move (first person: A/D turn, W/S forward/back)
- SHIFT: run (uses stamina)
- HOLD E beside a terminal: hack it (stand still while it fills)
- F: toggle flashlight (uses battery)
- E: hide in a locker / step out of a locker
- V: switch first-person / top-down view
- Mouse: top-down aims the flashlight; first person uses mouse look after clicking the view
- ENTER: confirm buttons

## Code Layout
- `src/index.tsx`: serves the page shell
- `public/static/js/main.js`: game flow, input, hacking, level loading, frame loop
- `public/static/js/levels.js`: level definitions, mall and facility generators, validation
- `public/static/js/state.js`: shared state, collision, pathfinding, lighting, terminal lookup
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
- Playtest of all five levels end to end (only the Facility was run through a scripted hack and exit)

## Recommended Next Steps
- Playtest the monkey's chase difficulty across all five levels
- Add more visual variety to the Facility (signs, lights, props) and check its first-person look
- Tune first-person lighting and the store sign texture on real displays
- Add touch controls and deploy to production
