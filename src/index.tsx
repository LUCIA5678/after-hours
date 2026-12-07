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
        <p id="overlay-text"></p>
        <div id="pov-choice" class="pov-choice">
          <p class="pov-label">CHOOSE YOUR VIEW</p>
          <div class="pov-buttons">
            <button id="pov-first" type="button" class="pov-btn selected" aria-pressed="true">FIRST PERSON</button>
            <button id="pov-top" type="button" class="pov-btn" aria-pressed="false">TOP-DOWN</button>
          </div>
        </div>
        <button id="overlay-btn" type="button">Start</button>
      </div>
    </section>
  </main>
  <script type="module" src="/static/js/main.js"></script>
</body>
</html>`)
})

export default app
