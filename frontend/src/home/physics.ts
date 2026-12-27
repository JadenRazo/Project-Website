// The marble physics. No page code in here, so the build can run it too and draw the first picture from it.
const STEP = 1 / 240;

export type Kind = 'white' | 'blue' | 'red' | 'yellow' | 'green' | 'pink' | 'violet' | 'sky';
export interface Wall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  on: boolean;
  plank?: [number, number, number, number];
}
export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Angle and turning speed. */
  a: number;
  w: number;
  kind: Kind;
  /** Where it was one step ago. */
  ox?: number;
  oy?: number;
  oa?: number;
  /** Where it was at the last look for movement. */
  lx?: number;
  ly?: number;
  /** Seconds it still spends inside a machine. */
  away?: number;
  to?: number;
  sorted?: boolean;
  done?: boolean;
  seen?: boolean;
  out?: boolean;
  landed?: boolean;
  solved?: boolean;
}

/* Hands out the time between two pictures. Some browsers round their clock to a whole millisecond, and at 180 pictures a second
   a marble would tremble with it. So this counts in pictures of even length and follows the real clock slowly. */
export class Beat {
  private size = 0;
  private owed = 0;
  private last: number | null = null;
  stop() {
    this.last = null;
    this.owed = 0;
  }
  next(now: number) {
    const gap = this.last === null ? 0 : now - this.last;
    this.last = now;
    if (gap <= 0) return 0;
    const many = Math.max(1, Math.round(gap / this.size));
    if (Math.abs(gap - many * this.size) > this.size * 0.3 || !this.size) {
      this.size = gap;
      const all = gap + this.owed;
      this.owed = 0;
      return all;
    }
    this.size += (gap / many - this.size) * 0.05;
    this.owed += gap - many * this.size;
    const pay = this.owed * 0.1;
    this.owed -= pay;
    return many * this.size + pay;
  }
}
export class World {
  walls: Wall[] = [];
  balls: Ball[] = [];
  time = 0;
  /** Seconds without movement. */
  rest = 0;
  drag = 0;
  grip = 0.93;
  /** What happens on every step, before the marbles move. */
  step?(dt: number): void;
  private left = 0;
  private awake = 0;
  private look = 0;
  private readonly gravity: number;
  private readonly bounce: number;
  constructor({ gravity = 1500, bounce = 0.3 } = {}) {
    this.gravity = gravity;
    this.bounce = bounce;
  }
  /** Nothing is left to show. */
  get dry() {
    return false;
  }
  wall(x1: number, y1: number, x2: number, y2: number, on = true) {
    const wall: Wall = { x1, y1, x2, y2, on };
    this.walls.push(wall);
    return wall;
  }
  /* A wall that is also drawn as a plank. The plank lies on the far side of the wall, so marbles touch its edge.
     `side` 1: below or right of the wall. */
  show(x1: number, y1: number, x2: number, y2: number, side = 1) {
    const wall = this.wall(x1, y1, x2, y2),
      long = Math.hypot(x2 - x1, y2 - y1);
    let nx = -(y2 - y1) / long,
      ny = (x2 - x1) / long;
    if (Math.abs(ny) > 0.3 ? ny < 0 : nx < 0) {
      nx = -nx;
      ny = -ny;
    }
    const off = 7 * side;
    wall.plank = [x1 + nx * off, y1 + ny * off, x2 + nx * off, y2 + ny * off];
    return wall;
  }
  drop(x: number, y: number, more: Partial<Ball> = {}) {
    const ball: Ball = { x, y, vx: 0, vy: 0, r: 13, a: 0, w: 0, kind: 'white', ...more };
    this.balls.push(ball);
    return ball;
  }
  // Forgets the marbles that are gone. Runs on every step, so it only builds a new list when one really leaves.
  keep(stays: (ball: Ball) => boolean) {
    for (const b of this.balls)
      if (!stays(b)) {
        this.balls = this.balls.filter(stays);
        return;
      }
  }
  /* The world moves in 240 even steps a second, and a screen shows 60, 120 or 180 pictures. `part` says how far the picture lies
     between the last two steps, and every marble remembers where it was one step ago (ox, oy, oa). Without this a screen shows
     one step, one step, two steps, and rolling looks rough however fast the computer is. */
  get part() {
    return this.left / STEP;
  }
  run(seconds: number) {
    this.left += Math.min(seconds, 0.05);
    while (this.left >= STEP) {
      this.left -= STEP;
      this.time += STEP;
      this.step?.(STEP);
      this.move(STEP);
    }
  }
  private move(dt: number) {
    const { balls, walls, bounce } = this;
    for (const b of balls) {
      b.ox = b.x;
      b.oy = b.y;
      b.oa = b.a;
      if (b.away) continue;
      b.vy += this.gravity * dt;
      // Never more than its own size in one step, or it could jump through a wall.
      const most = (b.r * 0.9) / dt,
        fast = b.vx * b.vx + b.vy * b.vy;
      if (fast > most * most) {
        const slower = most / Math.sqrt(fast);
        b.vx *= slower;
        b.vy *= slower;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.w * dt;
    }
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.away) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.away) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          near = a.r + b.r,
          d2 = dx * dx + dy * dy;
        if (d2 >= near * near || d2 === 0) continue;
        const d = Math.sqrt(d2),
          nx = dx / d,
          ny = dy / d,
          push = (near - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (speed < 0) {
          const k = (-(1 + (speed < -60 ? bounce : 0)) * speed) / 2;
          a.vx -= nx * k;
          a.vy -= ny * k;
          b.vx += nx * k;
          b.vy += ny * k;
        }
      }
    }
    for (const b of balls) {
      if (b.away) continue;
      for (const s of walls) {
        if (!s.on) continue;
        const ex = s.x2 - s.x1,
          ey = s.y2 - s.y1,
          t = Math.max(0, Math.min(1, ((b.x - s.x1) * ex + (b.y - s.y1) * ey) / (ex * ex + ey * ey))),
          dx = b.x - s.x1 - ex * t,
          dy = b.y - s.y1 - ey * t,
          d2 = dx * dx + dy * dy;
        if (d2 >= b.r * b.r || d2 === 0) continue;
        const d = Math.sqrt(d2),
          nx = dx / d,
          ny = dy / d;
        b.x += nx * (b.r - d);
        b.y += ny * (b.r - d);
        const speed = b.vx * nx + b.vy * ny;
        if (speed < 0) {
          const k = -(1 + (speed < -60 ? bounce : 0)) * speed;
          b.vx += nx * k;
          b.vy += ny * k;
        }
        b.w = (b.vy * nx - b.vx * ny) / b.r;
      }
      if (this.drag) {
        b.vx *= 1 - this.drag * dt;
        b.vy *= 1 - this.drag * dt;
        if (b.vx * b.vx + b.vy * b.vy < 1600) {
          b.vx *= this.grip;
          b.vy *= this.grip;
        }
      }
    }
    this.calm(dt);
  }
  // Asleep when nothing has travelled for a moment. A pile trembles a little, so this looks at the way, not at the speed.
  protected calm(dt: number) {
    this.awake += dt;
    this.look += dt;
    if (this.look < 0.25) return;
    let moved = false;
    for (const b of this.balls) {
      if (b.away || Math.abs(b.x - (b.lx ?? -99)) + Math.abs(b.y - (b.ly ?? -99)) > 1.4) moved = true;
      b.lx = b.x;
      b.ly = b.y;
    }
    this.rest = moved && this.awake < 11 ? 0 : this.rest + this.look;
    this.look = 0;
  }
  wake() {
    this.rest = 0;
    this.awake = 0;
    this.look = 0;
  }
}

/* The first toy. A cloud drops marbles, a switch shares them between two machines, and both send them down the hill.
   Units: 560 wide, 600 high, x may go below 0 because the hill runs on to the left edge of the page. */
export const HILL = 0.055;
const hillAt = (x: number) => 545 + (530 - x) * HILL;
export const FLAP = { x: 270, y: 214, half: 46, tilt: 26 };
const MACHINES = [105, 435];
export interface MarblesTell {
  tilt?(side: number): void;
  in?(machine: number): void;
  out?(machine: number): void;
}
export class Marbles extends World {
  side = 0;
  /** Seconds until the next marble drops. */
  next = 0.1;
  /** Marbles left of this have rolled off the page. */
  edge = -900;
  kinds: [Kind, Kind] = ['blue', 'red'];
  pouring = true;
  private readonly alive: [boolean, boolean] = [true, true];
  private readonly flap: Wall;
  private readonly tell: MarblesTell;
  constructor(tell: MarblesTell = {}) {
    super({ gravity: 1500, bounce: 0.24 });
    this.tell = tell;
    this.wall(-2400, hillAt(-2400), 532, hillAt(532));
    this.show(526, hillAt(526) - 4, 526, 512);
    this.flap = this.wall(0, 0, 0, 0);
    this.tilt(0);
    for (const m of [(x: number) => x, (x: number) => 540 - x]) {
      this.show(m(276), 263, m(388), 300);
      this.wall(m(492), 236, m(486), 320);
      this.wall(m(384), 318, m(414), 350);
      this.wall(m(486), 318, m(456), 350);
    }
  }
  tilt(side: number) {
    this.side = side;
    const s = side ? 1 : -1,
      a = (FLAP.tilt * Math.PI) / 180,
      dx = Math.cos(a) * FLAP.half,
      dy = Math.sin(a) * FLAP.half;
    Object.assign(this.flap, { x1: FLAP.x - dx, y1: FLAP.y - s * dy, x2: FLAP.x + dx, y2: FLAP.y + s * dy });
    this.tell.tilt?.(side);
  }
  override get dry() {
    return !this.pouring && !this.balls.length;
  }
  private onFlap() {
    return this.balls.some((b) => !b.sorted && !b.away && b.y > 150);
  }
  private settleFlap() {
    const want = this.alive[1 - this.side] ? 1 - this.side : this.side;
    if (want !== this.side) this.tilt(want);
  }
  stop(i: number) {
    this.alive[i] = false;
    if (this.side === i && !this.onFlap()) this.tilt(1 - i);
  }
  join(i: number) {
    this.alive[i] = true;
  }
  empty(i: number) {
    return !this.balls.some((b) => !b.done && (b.sorted ? b.to === i : this.side === i && b.y > 150));
  }
  override step(dt: number) {
    if (this.pouring && (this.next -= dt) <= 0) {
      this.next = 0.56;
      this.drop(FLAP.x + (this.side ? 3 : -3), 112, { vy: 60, a: this.time * 40 });
    }
    for (const b of this.balls) {
      if (b.away) {
        if ((b.away -= dt) <= 0) {
          b.away = 0;
          const to = b.to ?? 0;
          b.x = MACHINES[to];
          b.y = 508;
          b.vx = -130;
          b.vy = 40;
          b.kind = this.kinds[to];
          b.done = true;
          this.tell.out?.(to);
        }
        continue;
      }
      if (!b.sorted && b.y > 246) {
        b.sorted = true;
        b.to = b.x > FLAP.x ? 1 : 0;
        if (b.to === this.side || !this.alive[this.side]) this.settleFlap();
      }
      if (!b.done && b.y > 342 && Math.abs(b.x - MACHINES[b.to ?? 0]) < 40) {
        b.away = 0.42;
        this.tell.in?.(b.to ?? 0);
      }
    }
    this.keep(this.onPage);
  }
  private readonly onPage = (b: Ball) => b.x > this.edge && b.y < 1400;
}

/* llm-lint: files come out of the folder one by one and roll under the scanner.
   The one that does not belong falls through the door. */
export interface SorterTell {
  scan?(ball: Ball): void;
  out?(): void;
  land?(ball: Ball): void;
}
export class Sorter extends World {
  private readonly door: Wall;
  private readonly tell: SorterTell;
  /** Seconds until the door closes, the files still in the folder, and seconds until the next one. */
  private shut = 0;
  private queue: Kind[] = [];
  private gap = 0;
  constructor(tell: SorterTell = {}) {
    super({ gravity: 1300, bounce: 0.2 });
    this.tell = tell;
    this.show(12, 76.2, 192, 91.7);
    this.door = this.wall(196, 92, 256, 97.2);
    this.show(260, 97.5, 366, 106.6);
    this.wall(176, 168, 182, 234);
    this.wall(276, 168, 270, 234);
    this.wall(182, 234, 270, 234);
    this.wall(352, 168, 358, 234);
    this.wall(468, 168, 468, 234);
    this.wall(358, 234, 468, 234);
  }
  load(kinds: Kind[]) {
    this.balls = [];
    this.queue = [...kinds];
    this.gap = 0;
    this.door.on = true;
    this.shut = 0;
  }
  override step(dt: number) {
    if (this.queue.length && (this.gap -= dt) <= 0) {
      this.gap = 0.78;
      this.drop(30, 64.5, { kind: this.queue.shift(), vx: 70 });
    }
    if (this.shut > 0 && (this.shut -= dt) <= 0) this.door.on = true;
    for (const b of this.balls) {
      if (!b.seen && b.x > 150) {
        b.seen = true;
        this.tell.scan?.(b);
      }
      if (b.kind === 'red' && !b.out && b.x > 216) {
        b.out = true;
        this.door.on = false;
        this.shut = 0.34;
        b.vx *= 0.35;
        this.tell.out?.();
      }
      if (b.vx > 150) b.vx = 150;
      if (!b.landed && b.y > 172 && b.vy < 60) {
        b.landed = true;
        this.tell.land?.(b);
      }
    }
  }
  protected override calm(dt: number) {
    super.calm(dt);
    if (this.queue.length) this.rest = 0;
  }
}

/* TicketHacker: three ways in, one queue. All of them roll down one track, turn at the wall and line up.
   The first one leaves when it is solved. */
const inBox = (b: Ball) => b.y < 330 && (b.x < 452 || b.y < 186);
/** Where a message leaves its pipe. */
const MOUTH = 40;
export interface InboxTell {
  open?(): void;
  shut?(): void;
}
export class Inbox extends World {
  private readonly gate: Wall;
  private readonly tell: InboxTell;
  private ask = false;
  /** Messages still inside the pipes. They wait here while nobody looks, because the world stands still then. */
  private readonly queue: { x: number; kind: Kind; after: number; out?: () => void }[] = [];
  private waited = 0;
  constructor(tell: InboxTell = {}) {
    super({ gravity: 1300, bounce: 0.22 });
    this.tell = tell;
    this.drag = 0.25;
    this.grip = 0.99;
    this.show(456, 100, 76, 150);
    this.show(456, 72, 456, 100);
    this.show(24, 112, 24, 214, -1);
    this.show(24, 214, 392, 252);
    this.wall(392, 252, 480, 261);
    this.gate = this.wall(392, 196, 392, 252);
  }
  /** Messages on the track and in the pipes. */
  get many() {
    return this.balls.length + this.queue.length;
  }
  /** `after`: the seconds between this message and the one before it. `out` runs when it leaves the pipe. */
  send(x: number, kind: Kind, after = 0, out?: () => void) {
    this.queue.push({ x, kind, after, out });
  }
  // One at a time, and only when the mouth of the pipe is free. Two marbles in one place would push each other away.
  private next(dt: number) {
    const [first] = this.queue;
    this.waited += dt;
    if (!first || this.waited < first.after) return;
    if (this.balls.some((b) => Math.hypot(b.x - first.x, b.y - MOUTH) < 28)) return;
    this.queue.shift();
    this.waited = 0;
    this.drop(first.x, MOUTH, { kind: first.kind, vy: 40, r: 14 });
    first.out?.();
  }
  protected override calm(dt: number) {
    super.calm(dt);
    if (this.queue.length) this.rest = 0;
  }
  private waiting() {
    return this.balls.filter((b) => b.x < 392 && b.y > 186);
  }
  solve() {
    if (!this.waiting().length) return false;
    this.ask = true;
    return true;
  }
  // The seven that are there when the page opens. The build uses this for the first picture.
  fill() {
    const first: [number, Kind][] = [
      [80, 'blue'],
      [400, 'violet'],
      [240, 'yellow'],
      [240, 'yellow'],
      [80, 'blue'],
      [400, 'violet'],
    ];
    for (const [x, kind] of first) {
      this.send(x, kind);
      this.settle(0.6);
    }
    this.settle(6);
  }
  settle(seconds: number) {
    for (let t = 0; t < seconds; t += 0.05) this.run(0.05);
  }
  override step(dt: number) {
    this.next(dt);
    if (!this.gate.on) {
      const b = this.balls.find((one) => one.x > 394 && one.y > 186 && !one.solved);
      if (b) {
        b.solved = true;
        b.vx = Math.max(b.vx, 90);
        this.gate.on = true;
        this.tell.shut?.();
      }
    } else if (this.ask || this.waiting().length > 6) {
      this.ask = false;
      this.gate.on = false;
      this.tell.open?.();
    }
    this.keep(inBox);
  }
}
