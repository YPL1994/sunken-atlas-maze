// Entry point: canvas, keyboard and mouse, the frame loop, and the staged
// screenshot scenes (?shot=cover|sonar|gate|win) that play the real rules
// forward along real paths so each frame is a moment of an actual run.
import { VIEW } from './config.js';
import { DrownedAtlas, SCREEN } from './game.js';
import { boardGeometry, drawGame } from './render.js';
import { DIRS, findPath } from './maze.js';
import { seedFromQuery } from './random.js';
import { isMuted, setMuted, sound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const game = new DrownedAtlas(seedFromQuery());
const held = new Set();
let paused = false;

const KEY_DIRS = {
  ArrowUp: DIRS[0], KeyW: DIRS[0],
  ArrowRight: DIRS[1], KeyD: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowLeft: DIRS[3], KeyA: DIRS[3],
};

function advance() {
  sound.unlock();
  if (game.screen === SCREEN.TITLE || game.screen === SCREEN.WIN) game.startRun();
  else if (game.screen === SCREEN.CHAPTER) game.nextChapter();
  else if (game.screen === SCREEN.DROWNED) {
    game.score = 0;
    game.loadChapter(game.chapterIndex);
    game.screen = SCREEN.PLAY;
  }
}

window.addEventListener('keydown', (event) => {
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    held.add(event.code);
    game.queue = [];
    game.tryStep(KEY_DIRS[event.code]);
  } else if (event.code === 'Space') {
    event.preventDefault();
    sound.unlock();
    game.sonarPing();
  } else if (event.code === 'Enter') {
    advance();
  } else if (event.code === 'KeyP' && game.screen === SCREEN.PLAY) {
    paused = !paused;
    game.say(paused ? 'Paused — the tide politely waits. P to resume.' : 'Back to the stacks.', 2);
  } else if (event.code === 'KeyR') {
    game.startRun();
  } else if (event.code === 'KeyM') {
    setMuted(!isMuted());
    game.say(isMuted() ? 'Sound off.' : 'Sound on — drips and brass.', 1.6);
  }
});
window.addEventListener('keyup', (event) => held.delete(event.code));

function boardCell(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (VIEW.width / rect.width);
  const py = (event.clientY - rect.top) * (VIEW.height / rect.height);
  const geo = boardGeometry(game);
  const x = Math.floor((px - geo.x) / geo.cell);
  const y = Math.floor((py - geo.y) / geo.cell);
  if (x < 0 || y < 0 || x >= game.maze.cols || y >= game.maze.rows) return null;
  return { x, y };
}

canvas.addEventListener('click', (event) => {
  sound.unlock();
  if (game.screen !== SCREEN.PLAY) { advance(); return; }
  const cell = boardCell(event);
  if (cell) game.walkTo(cell);
});
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  const cell = boardCell(event);
  if (cell) game.toggleChalk(cell.x, cell.y);
});

/** Walk the archivist along real open paths, inking the chart as a run would. */
function stageWalk(targets, fraction = 1) {
  for (const target of targets) {
    const path = findPath(game.maze, game.player, target);
    const upto = Math.floor(path.length * fraction);
    for (const cell of path.slice(0, upto)) {
      game.player.x = cell.x; game.player.y = cell.y;
      game.player.px = cell.x; game.player.py = cell.y;
      game.steps += 1;
      if (game.trail) game.trail.push({ x: cell.x, y: cell.y });
      game.reveal(cell.x, cell.y);
    }
  }
}

function stageShot(name) {
  game.screen = SCREEN.PLAY;
  if (name === 'cover') {
    game.lanternBoost = 999;
    stageWalk([game.seals[0]], 1);
    game.seals[0].taken = true;
    stageWalk([game.seals[1]], 1);
    game.seals[1].taken = true;
    stageWalk([game.seals[2]], 0.72);
    stageWalk([game.exit], 0.38);
    if (game.wardens[0]) {
      const nearPath = findPath(game.maze, game.player, game.exit);
      const spot = nearPath[Math.min(4, nearPath.length - 1)] || game.exit;
      game.wardens[0].x = spot.x; game.wardens[0].y = spot.y;
      game.wardens[0].px = spot.x; game.wardens[0].py = spot.y;
      game.reveal(spot.x, spot.y);
    }
    game.elapsed = 48; game.tideLeft = 102; game.score = 890;
    game.say('Two seals recovered — but the Tide Warden hunts your lantern!', 999);
  } else if (name === 'sonar') {
    game.loadChapter(1);
    game.screen = SCREEN.PLAY;
    game.lanternBoost = 999;
    stageWalk([game.seals[0]], 1);
    game.seals[0].taken = true;
    stageWalk([game.seals[3]], 1);
    game.seals[3].taken = true;
    stageWalk([game.seals[1]], 1);
    game.seals[1].taken = true;
    stageWalk([game.seals[2]], 0.78);
    game.elapsed = 71; game.tideLeft = 104; game.score = 1180;
    game.floodPhase = 1;
    game.pings = 2;
    game.pingUntil = game.clock + 2.4;
    game.say('Sonar shell cracked — the stacks ring clear for a breath.', 999);
  } else if (name === 'gate') {
    game.loadChapter(2);
    game.screen = SCREEN.PLAY;
    for (const seal of game.seals) {
      stageWalk([seal], 1);
      seal.taken = true;
    }
    stageWalk([game.exit], 0.78);
    game.elapsed = 132; game.tideLeft = 73; game.score = 2260;
    game.say('Last seal turns — the tide gate grinds OPEN. Follow the brass beacon!', 999);
  } else if (name === 'win') {
    game.loadChapter(2);
    for (const seal of game.seals) { stageWalk([seal], 1); seal.taken = true; }
    stageWalk([game.exit], 1);
    game.totalScore = 5840; game.score = 0; game.totalSteps = 612; game.totalTime = 402;
    game.screen = SCREEN.WIN;
  } else if (name === 'title') {
    stageWalk([game.seals[0]], 0.5);
    game.screen = SCREEN.TITLE;
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused && !shot) {
    game.update(dt);
    if (game.screen === SCREEN.PLAY && !game.moving && held.size) {
      const code = [...held].pop();
      game.tryStep(KEY_DIRS[code]);
    }
  } else if (shot) {
    game.clock += dt; // keep lantern light and water alive in staged scenes
  }
  drawGame(ctx, game);
  const status = document.getElementById('status');
  if (status) {
    status.textContent = `${game.chapter.name}. Seals left ${game.sealsLeft}. `
      + `Chart ${game.chartPercent} percent. Tide ${Math.ceil(game.tideLeft)} seconds.`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
