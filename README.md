# After Hours

## Project Overview
- **Name**: After Hours
- **Goal**: A horror game set in a closed mall and the facility under it. On each floor you hack security terminals to open the exit gate, while a giant cymbal-playing monkey toy hunts you.
- **Levels** (7, each generated from a fixed seed and validated for reachability):
  1. The Concourse (9:40 PM, warm theme): mall atrium, 4 terminals, hack 3
  2. The Food Court (10:25 PM, fluorescent theme): mall, 4 terminals, hack 3
  3. The Stockroom (11:50 PM, cold theme): shelf aisles, 4 terminals, hack 3
  4. The Grand Mall (12:30 AM, dusk theme): a bigger mall (72x36) with three fountains and more benches, planters and kiosks, 6 terminals, hack 4
  5. The Parking Garage (2:05 AM, sodium theme): parking bays between driving aisles, pillars and parked cars, 5 terminals on the walls, hack 3
  6. The Office Floor (2:40 AM, office theme): a corridor with offices off both sides, desks, meeting tables and break rooms, 5 terminals, hack 3
  7. The Facility (1:15 AM, emergency theme): rooms joined by corridors, no store fronts, 5 terminals, hack 4. The monkey is slightly slower here (speed 1.22) and hacking is louder (it draws the monkey from 240 px)
- **Features**:
  - First-person raycast view or top-down view (choose on the title screen, toggle with V)
  - Hack objective: hold E beside a terminal for about 2.6 seconds. Hacking makes noise, which can draw the monkey toward you.
  - Store signs with names, lockers to hide in, flashlight with battery, sprinting with stamina
  - Monkey AI: patrols, searches, chases; cymbal clashes warn of its approach
  - Jumpscares: a lunge close-up when it spots you, and a face in the locker door crack
  - Catch sequence: zoom, cymbal crashes, glitch flashes, then "IT FOUND YOU"
  - Procedural ambience and sound effects (no audio files)
  - Audio: all sound goes through a shared reverb bus. A layered drone tightens and turns dissonant as the monkey closes in. Monkey footsteps, clashes and breathing are panned toward where it is. Whispers drift in from the dark when dread builds.
  - Haptics: controller rumble (Gamepad API dual-rumble) and phone vibration for clashes, hacking ticks, pickups, gate opening, spotting, lunges and rising threat. Fails silently where unsupported.
  - Dread: the screen dims and flickers as the monkey approaches, and a lamp near it can die when it spots you
  - Themes per level: each level has its own light tint, lamp colour, sign palette, drone pitch, music scale, floor style and monkey speed
  - Decor: fountains, planters, pillars, kiosks, benches, tables, counters, shelves, lockers, escalators, mannequins
  - Floor styles per level: marble, tile, concrete and metal
  - Store variety: store fronts cycle through shelves, counters, mannequins and tables, and sign colours follow each level's palette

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
- `public/static/js/levels.js`: level definitions, mall, garage, office and facility generators, validation
- `public/static/js/state.js`: shared state, collision, pathfinding, lighting, terminal lookup
- `public/static/js/ai.js`: monkey AI, jumpscare triggers, catch
- `public/static/js/render.js`: top-down renderer, first-person raycaster, HUD, scare and attack screens
- `public/static/js/monkey-art.js`: monkey drawing shared by all views
- `public/static/js/audio.js`: procedural Web Audio (reverb bus, drone and tension, panned sounds)
- `public/static/js/haptics.js`: vibration and gamepad rumble events
- `public/static/style.css`: styles

## Data Architecture
- No server-side storage. The whole game runs in the browser.

## Deployment
- **Platform**: Cloudflare Pages (Hono)
- **Status**: Deployed to Genspark hosting at https://14ce9db2-e7ad-4918-9ce4-3208b42a3418.vip.gensparksite.com (seven levels). Test hook removed for release.
- **Tech Stack**: Hono, Vite, Canvas 2D, Web Audio API

## Not Yet Implemented
- Mobile touch controls
- Save system
- Difficulty settings
- Playtest all seven levels end to end (only the Facility was run through a scripted hack and exit)
- Office and garage realism is stylised: no doors are drawn, and cars are simple shapes
- Audio and haptics are checked in code only; they have not been heard or felt on a device
- Levels share one layout style per generator; per-level layout variety is still limited

## Recommended Next Steps
- Playtest the monkey's chase difficulty across all five levels
- Listen to the audio mix and tune the drone, whisper and stinger levels on real speakers and headphones
- Test haptics on a phone and a gamepad
- Add more visual variety to the Facility (signs, lights, props) and check its first-person look
- Tune first-person lighting and the store sign texture on real displays
- Add touch controls and deploy to production
