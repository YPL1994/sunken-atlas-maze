// The run itself: charting the archive cell by cell while the tide clock runs.
// Fog hides everything past your lantern; the chart remembers where you have
// been. Brass seals unlock the tide gate, currents and floodwater tax a route.
import { CHAPTERS, SCORE } from './config.js';
import { makeRng } from './random.js';
import { DIRS, canStep, carveMaze, distanceMap, findPath, furnishChapter, key } from './maze.js';
import { sound } from './audio.js';

export const SCREEN = { TITLE: 'title', PLAY: 'play', CHAPTER: 'chapter', DROWNED: 'drowned', WIN: 'win' };

export class DrownedAtlas {
  constructor(seed) {
    this.seed = seed;
    this.screen = SCREEN.TITLE;
    this.totalScore = 0;
    this.totalSteps = 0;
    this.totalTime = 0;
    this.message = '';
    this.messageUntil = 0;
    this.clock = 0;
    this.loadChapter(0, true);
  }

  loadChapter(index, fresh = false) {
    this.chapterIndex = index;
    this.chapter = CHAPTERS[index];
    const rng = makeRng(this.seed + index * 7919);
    this.maze = carveMaze(this.chapter.cols, this.chapter.rows, rng, this.chapter.braid);
    const placed = furnishChapter(this.maze, this.chapter, rng, this.seed + index);
    this.start = placed.start;
    this.exit = placed.exit;
    this.seals = placed.seals.map((seal) => ({ ...seal, taken: false }));
    this.lanterns = placed.lanterns.map((item) => ({ ...item, taken: false }));
    this.shells = placed.shells.map((item) => ({ ...item, taken: false }));
    this.currents = placed.currents;
    this.lowCells = placed.lowCells;
    this.player = { x: this.start.x, y: this.start.y, px: this.start.x, py: this.start.y, facing: 'east' };
    this.moving = null;
    this.queue = [];
    this.explored = new Set();
    this.trail = [{ x: this.start.x, y: this.start.y }];
    this.chalk = new Set();
    this.steps = 0;
    this.elapsed = 0;
    this.tideLeft = this.chapter.tideSeconds;
    this.floodPhase = 0; // 0 dry, rises to 1 while low cells are under water
    // Tide wardens: hooded guardians that patrol the stacks and hunt by
    // lantern light. Caught = the tide takes 12 seconds off your clock.
    const distFromStart = distanceMap(this.maze, this.start);
    const farCells = [...this.maze.cells]
      .filter((c) => (distFromStart.get(key(c.x, c.y)) || 0) > 14
        && !(c.x === this.exit.x && c.y === this.exit.y))
      .sort((a, b) => (distFromStart.get(key(b.x, b.y)) || 0)
        - (distFromStart.get(key(a.x, a.y)) || 0));
    this.wardens = [];
    for (let i = 0; i < (this.chapter.wardens || 0); i += 1) {
      const spawn = farCells[Math.floor(farCells.length * (0.25 + i * 0.4))] || this.exit;
      this.wardens.push({ x: spawn.x, y: spawn.y, px: spawn.x, py: spawn.y,
        spawn: { x: spawn.x, y: spawn.y }, timer: 0.6 + i * 0.4, waypoint: i });
    }
    this.pings = this.chapter.pings;
    this.pingUntil = 0;
    this.lanternBoost = 0;
    this.score = fresh ? 0 : this.score;
    this.reveal(this.player.x, this.player.y);
    this.say(`${this.chapter.name} — ${this.chapter.blurb}`, 4.5);
  }

  get sealsLeft() { return this.seals.filter((seal) => !seal.taken).length; }
  get gateOpen() { return this.sealsLeft === 0; }
  get chartPercent() {
    return Math.round((100 * this.explored.size) / (this.maze.cols * this.maze.rows));
  }
  get sight() { return this.chapter.sight + (this.lanternBoost > 0 ? 1.3 : 0); }
  get flooded() { return this.floodPhase > 0.55; }

  say(text, seconds = 3) {
    this.message = text;
    this.messageUntil = this.clock + seconds;
  }

  startRun() {
    this.totalScore = 0;
    this.totalSteps = 0;
    this.totalTime = 0;
    this.score = 0;
    this.loadChapter(0, true);
    this.screen = SCREEN.PLAY;
  }

  reveal(x, y) {
    const radius = Math.ceil(this.sight);
    for (let cy = y - radius; cy <= y + radius; cy += 1) {
      for (let cx = x - radius; cx <= x + radius; cx += 1) {
        if (cx < 0 || cy < 0 || cx >= this.maze.cols || cy >= this.maze.rows) continue;
        const d = Math.hypot(cx - x, cy - y);
        if (d <= this.sight) {
          const k = key(cx, cy);
          if (!this.explored.has(k)) {
            this.explored.add(k);
            if (this.screen === SCREEN.PLAY) this.score += SCORE.chartCell;
          }
        }
      }
    }
  }

  isVisible(x, y) {
    const d = Math.hypot(x - this.player.px, y - this.player.py);
    if (d <= this.sight) return true;
    if (this.clock < this.pingUntil && d <= 6.5) return true;
    return false;
  }

  tryStep(dir) {
    if (this.screen !== SCREEN.PLAY || this.moving) return false;
    this.player.facing = dir.name;
    if (!canStep(this.maze, this.player.x, this.player.y, dir)) {
      sound.bump();
      this.bumpAt = this.clock;
      return false;
    }
    const from = { x: this.player.x, y: this.player.y };
    const to = { x: from.x + dir.dx, y: from.y + dir.dy };
    const wet = this.flooded && this.lowCells.has(key(to.x, to.y));
    this.moving = { from, to, t: 0, duration: wet ? 0.30 : 0.16, wet };
    this.steps += 1;
    this.totalSteps += 1;
    this.score = Math.max(0, this.score - SCORE.stepCost);
    sound.step(wet);
    return true;
  }

  walkTo(goal) {
    if (this.screen !== SCREEN.PLAY) return;
    const path = findPath(this.maze, this.player, goal);
    if (!path.length) return;
    this.queue = path;
    this.say('Course inked — following your chart. Any key takes the helm back.', 2);
  }

  toggleChalk(x, y) {
    const k = key(x, y);
    if (!this.explored.has(k)) return;
    if (this.chalk.has(k)) this.chalk.delete(k); else this.chalk.add(k);
    sound.chalk();
  }

  sonarPing() {
    if (this.screen !== SCREEN.PLAY || this.pings <= 0) return;
    this.pings -= 1;
    this.pingUntil = this.clock + 3.2;
    sound.ping();
    this.say(`Sonar shell cracked — the stacks ring clear for a breath. ${this.pings} left.`, 2.6);
  }

  arrive(cell) {
    this.player.x = cell.x;
    this.player.y = cell.y;
    this.trail.push({ x: cell.x, y: cell.y });
    this.reveal(cell.x, cell.y);
    for (const seal of this.seals) {
      if (!seal.taken && seal.x === cell.x && seal.y === cell.y) {
        seal.taken = true;
        this.score += SCORE.seal;
        sound.seal();
        this.say(this.gateOpen
          ? 'Last seal turns — the tide gate grinds OPEN. Follow the brass beacon!'
          : `Brass seal recovered. ${this.sealsLeft} still lost in the stacks.`, 3.4);
        if (this.gateOpen) sound.gateOpen();
      }
    }
    for (const lantern of this.lanterns) {
      if (!lantern.taken && lantern.x === cell.x && lantern.y === cell.y) {
        lantern.taken = true;
        this.lanternBoost = 25;
        this.tideLeft += 12;
        this.score += SCORE.lantern;
        sound.lantern();
        this.say('Whale-oil lantern: wider light, and the tide waits 12 seconds.', 3);
        this.reveal(cell.x, cell.y);
      }
    }
    for (const shell of this.shells) {
      if (!shell.taken && shell.x === cell.x && shell.y === cell.y) {
        shell.taken = true;
        this.pings += 1;
        sound.shell();
        this.say('Sonar shell pocketed. Press SPACE to ping through the walls.', 3);
      }
    }
    const current = this.currents.find((c) => c.x === cell.x && c.y === cell.y);
    if (current && canStep(this.maze, cell.x, cell.y, current.dir)) {
      sound.current();
      this.say('A current grabs your coat and shoves you down the aisle!', 2.2);
      this.queue = [];
      setTimeout(() => this.tryStep(current.dir), 60);
    }
    if (cell.x === this.exit.x && cell.y === this.exit.y) {
      if (this.gateOpen) this.finishChapter();
      else this.say(`The tide gate is sealed by ${this.sealsLeft} brass lock${this.sealsLeft > 1 ? 's' : ''}. Chart the dead ends.`, 3);
    }
  }

  finishChapter() {
    const bonus = SCORE.chapter + Math.round(this.tideLeft) * SCORE.secondLeft;
    this.score += bonus;
    this.totalScore += this.score;
    this.totalTime += this.elapsed;
    this.chapterBonus = bonus;
    if (this.chapterIndex >= CHAPTERS.length - 1) {
      this.screen = SCREEN.WIN;
      sound.win();
    } else {
      this.screen = SCREEN.CHAPTER;
      sound.chapter();
    }
  }

  nextChapter() {
    this.score = 0;
    this.loadChapter(this.chapterIndex + 1);
    this.screen = SCREEN.PLAY;
  }

  update(dt) {
    this.clock += dt;
    sound.ambient(dt);
    if (this.screen !== SCREEN.PLAY) return;
    this.elapsed += dt;
    this.tideLeft -= dt;
    if (this.lanternBoost > 0) this.lanternBoost -= dt;
    // Flood cycle: low aisles drown for the last third of each cycle.
    const cycle = (this.elapsed % this.chapter.floodEvery) / this.chapter.floodEvery;
    const target = cycle > 0.66 ? 1 : 0;
    this.floodPhase += Math.sign(target - this.floodPhase) * Math.min(Math.abs(target - this.floodPhase), dt * 0.8);
    if (this.tideLeft <= 0) {
      this.tideLeft = 0;
      this.screen = SCREEN.DROWNED;
      sound.drowned();
      return;
    }
    this.updateWardens(dt);
    if (this.moving) {
      this.moving.t += dt / this.moving.duration;
      const t = Math.min(1, this.moving.t);
      const ease = t * t * (3 - 2 * t);
      this.player.px = this.moving.from.x + (this.moving.to.x - this.moving.from.x) * ease;
      this.player.py = this.moving.from.y + (this.moving.to.y - this.moving.from.y) * ease;
      if (t >= 1) {
        const arrived = this.moving.to;
        this.moving = null;
        this.player.px = arrived.x;
        this.player.py = arrived.y;
        this.arrive(arrived);
      }
    } else if (this.queue.length) {
      const next = this.queue.shift();
      const dir = DIRS.find((d) => this.player.x + d.dx === next.x && this.player.y + d.dy === next.y);
      if (dir && !this.tryStep(dir)) this.queue = [];
    }
  }

  updateWardens(dt) {
    for (const warden of this.wardens) {
      warden.px += (warden.x - warden.px) * Math.min(1, dt * 6);
      warden.py += (warden.y - warden.py) * Math.min(1, dt * 6);
      warden.timer -= dt;
      if (warden.timer > 0) continue;
      warden.timer = 0.85;
      const distToPlayer = Math.abs(warden.x - this.player.x)
        + Math.abs(warden.y - this.player.y);
      let goal;
      if (distToPlayer <= 8) {
        goal = this.player; // hunting by your lantern light
      } else {
        const spots = [...this.seals.filter((s) => !s.taken), this.exit, this.start];
        goal = spots[warden.waypoint % spots.length];
        if (warden.x === goal.x && warden.y === goal.y) warden.waypoint += 1;
      }
      const path = findPath(this.maze, warden, goal);
      if (path.length) { warden.x = path[0].x; warden.y = path[0].y; }
      if (warden.x === this.player.x && warden.y === this.player.y) {
        this.tideLeft = Math.max(1, this.tideLeft - 12);
        this.score = Math.max(0, this.score - 150);
        sound.bump();
        this.say('The Tide Warden catches your coat — the tide takes 12 seconds!', 3.2);
        warden.x = warden.spawn.x; warden.y = warden.spawn.y;
        warden.px = warden.x; warden.py = warden.y;
      }
    }
  }

  compassTarget() {
    const goal = this.gateOpen
      ? this.exit
      : this.seals.filter((seal) => !seal.taken)
        .sort((a, b) => (Math.abs(a.x - this.player.x) + Math.abs(a.y - this.player.y))
          - (Math.abs(b.x - this.player.x) + Math.abs(b.y - this.player.y)))[0];
    if (!goal) return null;
    const path = findPath(this.maze, this.player, goal);
    return { goal, steps: path.length, bearing: Math.atan2(goal.y - this.player.y, goal.x - this.player.x) };
  }
}
