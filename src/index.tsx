import { Hono } from 'hono'

const app = new Hono()

app.get('/', (c) => {
  return c.html(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>After Hours</title>
  <link href="/static/style.css" rel="stylesheet" />
</head>
<body>
  <main id="game-stage">
    <canvas id="game" aria-label="After Hours game view"></canvas>
    <section id="overlay" class="overlay">
      <div class="overlay-box">
        <h1 id="overlay-title">AFTER HOURS</h1>
        <p id="overlay-text">The mall closed hours ago. The doors are locked.
Something in the dark is still awake, and it is keeping time.

Find 3 keycards to unlock the exit gate.
Hide in lockers when it gets close. Keep your flashlight charged.

WASD / arrows: move    SHIFT: run    F: flashlight    E: hide / leave locker</p>
        <button id="overlay-btn" type="button">Start</button>
      </div>
    </section>
  </main>
  <script src="/static/game.js"></script>
</body>
</html>`)
})

export default app
