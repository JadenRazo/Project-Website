import picture from './first-picture.json';
import { FLAP, HILL, Inbox, Marbles, Sorter, World, type Ball, type Kind } from './physics';
import { OUT, POP, Stage, find, findAll, onFirstView, onResize, onView, prefersCalm } from './stage';

/** Wakes one part of the page. The signal ends it when the part is taken away. */
export type Toy = (root: HTMLElement, signal: AbortSignal) => void;

/** Sent to the contact section when a message went out. */
export const JUMP = 'marbles:jump';

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/* 1. Knock one out. The times are the ones from the real run, twelve times faster. */
const FASTER = 12;
const COLOURS: Kind[] = ['violet', 'green', 'pink', 'red', 'blue'];
const NAP = 50_000;

export const startMachines: Toy = (root, signal) => {
  const toy = find('[data-toy=marbles]', root);
  const run = find('.run', root);
  const say = find('[data-say]', root);
  const steps = findAll('.steps li', root);
  const flap = find('.flap', toy);
  const slots = findAll('.mach', toy);
  const bodies = slots.map((slot) => find('.body', slot));
  const pause = find('[data-pause]', toy);
  const narrow = matchMedia('(max-width: 999px)');
  let busy = false;
  let names = 2;
  let last = 0;
  let nap = 0;
  // The clock of the run stands still while the visitor holds everything.
  let held = 0;
  let since = 0;
  let frozen: Animation[] = [];
  const clock = () => (since || performance.now()) - held;

  const wobble = (machine: number, squash: string) =>
    bodies[machine].animate({ transform: ['scale(1)', squash, 'scale(1)'] }, { duration: 260, easing: OUT });
  const world = new Marbles({
    tilt: (side) => {
      flap.style.transform = `rotate(${side ? FLAP.tilt : -FLAP.tilt}deg)`;
    },
    in: (machine) => wobble(machine, 'scale(1.05, .94)'),
    out: (machine) => wobble(machine, 'scale(.96, 1.05)'),
  });
  world.next = picture.marbles.next;
  world.tilt(picture.marbles.side);
  world.balls = picture.marbles.balls.map((ball) => ({ ...ball }) as Ball);
  const stage = new Stage(toy, world, signal, { wide: 560, sleeps: false });
  const edge = () => {
    world.edge = -toy.getBoundingClientRect().left / stage.scale - 30;
  };
  edge();
  addEventListener('resize', edge, { signal });
  stage.clear();
  stage.draw();

  // Nobody has touched it for a while: the cloud stops, and the computer can rest.
  const awake = () => {
    clearTimeout(nap);
    if (!world.pouring && !busy) say.textContent = 'The two machines share the marbles.';
    world.pouring = true;
    nap = window.setTimeout(() => {
      if (busy) return;
      world.pouring = false;
      say.textContent = 'The cloud is taking a break. Knock one out to wake it up.';
    }, NAP);
  };
  onView(toy, signal, (seen) => {
    if (!seen || stage.held) return;
    awake();
    stage.go();
  });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (stage.held) return;
      if (document.hidden) clearTimeout(nap);
      else {
        awake();
        stage.go();
      }
    },
    { signal },
  );
  signal.addEventListener('abort', () => clearTimeout(nap));

  const hold = (on: boolean) => {
    if (on === stage.held) return;
    stage.held = on;
    pause.setAttribute('aria-pressed', String(on));
    if (on) {
      since = performance.now();
      clearTimeout(nap);
      stage.halt();
      // Only what is moving now. A finished movement would start again from the beginning.
      frozen = toy.getAnimations({ subtree: true }).filter((one) => one.playState === 'running');
      frozen.forEach((one) => one.pause());
    } else {
      held += performance.now() - since;
      since = 0;
      frozen.forEach((one) => one.play());
      frozen = [];
      awake();
      stage.go();
    }
  };
  const step = (reached: number, words: string) => {
    steps.forEach((item, i) => item.classList.toggle('on', i <= reached));
    say.textContent = words;
  };

  const knockOut = async (i: number) => {
    if (busy && since) return hold(false);
    if (busy) {
      say.textContent = 'One at a time, please. The real run stopped one, too.';
      bodies[i].animate({ transform: ['rotate(0)', 'rotate(-3deg)', 'rotate(3deg)', 'rotate(0)'] }, { duration: 300 });
      return;
    }
    busy = true;
    last = i;
    hold(false);
    awake();
    stage.go();
    const start = clock();
    const until = async (second: number) => {
      const end = start + (second / FASTER) * 1000;
      while (clock() < end) {
        await wait(since ? 60 : Math.min(60, end - clock()));
        // The part was taken off the page: the run ends here, wherever it is.
        signal.throwIfAborted();
      }
    };
    const slot = slots[i];
    const body = bodies[i];
    const mate = slots[1 - i];
    const calm = prefersCalm();
    const walks = narrow.matches;
    toy.dataset.busy = '';
    world.stop(i);
    step(0, 'Down it goes. The other one takes every marble.');
    slot.dataset.mood = 'hit';
    mate.dataset.mood = 'busy';
    if (walks) run.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
    if (!calm) {
      body.animate(
        {
          transform: [
            'scale(1)',
            'scale(1.12, .8)',
            'scale(.96, 1.06) rotate(-4deg)',
            'rotate(5deg)',
            'rotate(-3deg)',
            'rotate(0)',
          ],
        },
        { duration: 520, easing: OUT },
      );
    }

    await until(9);
    // It finishes the marbles it already has.
    while (!calm && (since || (!world.empty(i) && clock() - start < 2300))) {
      await wait(40);
      signal.throwIfAborted();
    }
    const way = i ? 1 : -1;
    const drop = slot.animate(
      calm
        ? { opacity: [1, 0] }
        : {
            transform: [
              'none',
              `translate(${5 * way}%, -5%) rotate(${12 * way}deg)`,
              `translate(${34 * way}%, 150%) rotate(${96 * way}deg)`,
            ],
            offset: [0, 0.24, 1],
            easing: ['cubic-bezier(.3, .7, .4, 1)', 'cubic-bezier(.55, .05, .9, .7)', 'linear'],
          },
      { duration: calm ? 200 : 900, fill: 'forwards' },
    );

    await until(39);
    names += 1;
    const worn = [mate.dataset.colour, slot.dataset.colour];
    const colour = COLOURS.map((_, n) => COLOURS[(names - 3 + n) % COLOURS.length]).find((one) => !worn.includes(one))!;
    slot.dataset.colour = colour;
    world.kinds[i] = colour;
    find<SVGTextElement>('text', slot).textContent = `Task ${names}`;
    slot.setAttribute('aria-label', `Knock out task ${names}`);
    slot.dataset.mood = 'asleep';
    drop.cancel();
    step(1, 'A replacement arrives. It has to warm up first.');
    if (calm) slot.animate({ opacity: [0, 1] }, { duration: 200 });
    else if (walks) {
      const box = slot.getBoundingClientRect();
      const far = i ? innerWidth - box.left : -box.right;
      slot.animate(
        { transform: [`translate(${far}px, ${-far * HILL}px)`, 'none'] },
        { duration: 940, easing: 'cubic-bezier(.4, .3, .4, 1)' },
      );
      body.animate(
        { transform: [-6, 6, -6, 6, -5, 3, 0].map((degrees) => `rotate(${degrees}deg)`) },
        { duration: 940 },
      );
    } else {
      slot.classList.add('hung');
      slot.animate(
        { transform: ['translateY(-330%)', 'translateY(0)'] },
        { duration: 800, easing: 'cubic-bezier(.25, .9, .35, 1.06)' },
      );
    }

    await until(51);
    if (slot.classList.contains('hung')) {
      find<SVGPathElement>('.cable', slot).animate(
        { transform: ['none', 'translateY(-760px)'] },
        { duration: 300, easing: 'cubic-bezier(.5, 0, .9, .6)' },
      ).onfinish = () => slot.classList.remove('hung');
    }
    slot.classList.add('warm');

    await until(69);
    slot.classList.remove('warm');
    world.join(i);
    slot.dataset.mood = '';
    mate.dataset.mood = '';
    step(2, 'It joins in, and the machines share the marbles again.');
    if (!calm) {
      body.animate(
        { transform: ['scale(1)', 'scale(.9, 1.14)', 'scale(1.06, .94)', 'scale(1)'] },
        { duration: 480, easing: OUT },
      );
    }

    await until(78);
    step(3, 'Steady again, 78 seconds after the stop.');
    if (!calm) {
      slots.forEach((one) =>
        one.animate(
          { transform: ['translateY(0)', 'translateY(-7%)', 'translateY(0)'] },
          { duration: 420, easing: OUT },
        ),
      );
    }
    busy = false;
    delete toy.dataset.busy;
    awake();
  };
  const start = (i: number) =>
    knockOut(i).catch((error) => {
      if (!signal.aborted) throw error;
    });
  slots.forEach((slot, i) => slot.addEventListener('click', () => void start(i), { signal }));
  find('[data-knock]', root).addEventListener('click', () => void start(1 - last), { signal });
  pause.addEventListener('click', () => hold(!stage.held), { signal });
};

/* 2. Marbles roll down the edge between two colours, once, when the edge comes into view. */
export const startSlope: Toy = (slope, signal) => {
  if (prefersCalm()) return;
  const observer = new IntersectionObserver(
    (list) => {
      if (!list.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      const wide = slope.clientWidth;
      const left = 'left' in slope.dataset;
      findAll('.m', slope).forEach((marble, i) => {
        const size = marble.offsetWidth;
        const turn = ((wide + size * 2) / (size / 2)) * (left ? -1 : 1);
        const from = left ? wide + size : -size;
        const to = left ? -size : wide + size;
        marble.animate(
          { transform: [`translateX(${from}px) rotate(0rad)`, `translateX(${to}px) rotate(${turn}rad)`] },
          {
            duration: 1500 + wide * 1.1,
            delay: i * 330,
            easing: 'cubic-bezier(.45, .1, .8, .75)',
            // Afterwards they go back to their hidden place. Held at the end, they would stand in the
            // middle of the slope as soon as the window grows.
            fill: 'backwards',
          },
        );
      });
    },
    { rootMargin: '0px 0px -18% 0px' },
  );
  observer.observe(slope);
  signal.addEventListener('abort', () => observer.disconnect());
};

/* 3. Save, preview, publish. */
export const startRail: Toy = (root, signal) => {
  const rail = find('[data-rail]', root);
  const marble = find('.m', rail);
  const stops = findAll<HTMLButtonElement>('button', rail);
  const site = find('[data-site]', root);
  const tag = find('[data-site-tag]', root);
  const say = find('[data-rail-say]', root);
  const calm = prefersCalm();
  let at = stops.length - 1;
  let rolling: Animation | null = null;
  let show: number[] = [];

  const land = (stop: number, quick: boolean) => {
    at = stop;
    stops.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === stop));
      button.classList.toggle('on', i <= stop);
    });
    site.dataset.site = String(stop);
    tag.textContent = stops[stop].dataset.text ?? '';
    if (quick || calm) return;
    tag.animate({ transform: ['scale(.7)', 'scale(1)'] }, { duration: 360, easing: POP });
    if (stop === stops.length - 1) {
      site.animate(
        { transform: ['scale(1)', 'scale(1.025) rotate(-.5deg)', 'scale(1)'] },
        { duration: 480, easing: OUT },
      );
    }
  };
  const roll = (stop: number, quick = false) => {
    const radius = marble.offsetWidth / 2;
    const dot = find('i', stops[stop]).getBoundingClientRect();
    const x = dot.left + dot.width / 2 - rail.getBoundingClientRect().left - radius;
    // It starts from where it is on the screen now, also in the middle of a roll.
    const now = new DOMMatrixReadOnly(getComputedStyle(marble).transform);
    const angle = Math.atan2(now.b, now.a);
    const turned = angle + (x - now.e) / radius;
    if (rolling) rolling.onfinish = null;
    rolling?.cancel();
    rolling = null;
    marble.style.transform = `translateX(${x}px) rotate(${turned}rad)`;
    if (quick || calm) return land(stop, quick);
    rolling = marble.animate(
      {
        transform: [`translateX(${now.e}px) rotate(${angle}rad)`, `translateX(${x}px) rotate(${turned}rad)`],
      },
      { duration: 260 + Math.abs(x - now.e) * 1.1, easing: 'cubic-bezier(.4, 0, .3, 1)' },
    );
    rolling.onfinish = () => {
      rolling = null;
      land(stop, false);
    };
  };
  stops.forEach((button, i) =>
    button.addEventListener(
      'click',
      () => {
        show.forEach(clearTimeout);
        roll(i);
        say.textContent = button.dataset.text ?? '';
      },
      { signal },
    ),
  );
  roll(at, true);
  onResize(rail, signal, () => roll(at, true));
  if (calm) return;
  onFirstView(
    rail,
    signal,
    () => {
      roll(0, true);
      show = [window.setTimeout(roll, 500, 1), window.setTimeout(roll, 1700, 2)];
    },
    0.9,
  );
};

/* 4. The scale: take a weight off and the price follows. */
export const startScale: Toy = (root, signal) => {
  const scale = find('[data-scale]', root);
  const sum = find('[data-sum]', scale);
  const say = find('[data-sum-say]', scale);
  const blocks = findAll('.block', scale);
  const lies = (block: HTMLElement) => block.getAttribute('aria-pressed') === 'true';
  const cents = (block: HTMLElement) => Number(block.dataset.cents);
  const everything = blocks.reduce((total, block) => total + cents(block), 0);
  const words = (server: boolean, guess: boolean) => {
    if (server && guess) return 'a month, with the guess';
    if (server) return 'a month, without the guess';
    return guess ? 'a month, only the guess' : 'nothing on the scale';
  };
  blocks.forEach((block) =>
    block.addEventListener(
      'click',
      () => {
        block.setAttribute('aria-pressed', String(!lies(block)));
        const load = blocks.filter(lies).reduce((total, one) => total + cents(one), 0);
        scale.style.setProperty('--load', String(load / everything));
        sum.textContent = `$${(load / 100).toFixed(2)}`;
        say.textContent = words(lies(blocks[0]), lies(blocks[1]));
      },
      { signal },
    ),
  );
};

/* 5. The sorter. The answer comes back when it is true: the error when the red file has landed,
   the sum after the last one. */
const FILES: Kind[] = ['white', 'white', 'red', 'white', 'white', 'white'];

export const startSorter: Toy = (root, signal) => {
  const toy = find('[data-toy=sorter]', root);
  const lamp = find('.lamp', toy);
  const door = find('.door', toy);
  const bin = find('.bin', toy);
  const say = find('[data-scan-say]', root);
  const line = (name: string) => find(`[data-line=${name}]`, root);
  const tab = (i: number) => findAll('[data-tab]', root)[i].click();
  const found = 'One error: .cursorrules is tracked and does not belong.';
  const whole = line('count').textContent;
  const calm = prefersCalm();
  let seen = 0;
  let landed = 0;
  let light = 0;

  const show = (part: HTMLElement, on: boolean) => {
    const waited = part.classList.contains('wait');
    part.classList.toggle('wait', !on);
    if (on && waited && !calm) {
      part.animate({ opacity: [0, 1], transform: ['translateX(-10px)', 'none'] }, { duration: 260, easing: OUT });
    }
  };
  const world = new Sorter({
    scan: (file) => {
      seen += 1;
      line('count').textContent = `scanning file ${seen} of ${FILES.length}`;
      lamp.dataset.on = file.kind === 'red' ? 'bad' : 'good';
      clearTimeout(light);
      light = window.setTimeout(() => lamp.removeAttribute('data-on'), 420);
    },
    out: () => {
      door.classList.add('open');
      setTimeout(() => door.classList.remove('open'), 320);
    },
    land: (file) => {
      landed += 1;
      if (file.kind === 'red') {
        show(line('err'), true);
        say.textContent = found;
        bin.animate({ transform: ['none', 'translateY(6%) scale(1.04, .94)', 'none'] }, { duration: 360, easing: OUT });
      }
      if (landed === FILES.length) {
        line('count').textContent = whole;
        show(line('sum'), true);
      }
    },
  });
  const stage = new Stage(toy, world, signal, { wide: 480 });
  const reset = () => {
    seen = 0;
    landed = 0;
    line('count').textContent = `scanning file 0 of ${FILES.length}`;
    show(line('err'), false);
    show(line('sum'), false);
  };
  const scan = () => {
    tab(0);
    say.textContent = '';
    if (calm) {
      ['count', 'err', 'sum'].forEach((name, i) =>
        line(name).animate({ opacity: [0, 1] }, { duration: 180, delay: i * 180, fill: 'backwards' }),
      );
      say.textContent = found;
      return;
    }
    reset();
    world.load(FILES);
    world.wake();
    stage.go();
  };
  if (!calm) {
    stage.clear();
    reset();
    onFirstView(toy, signal, () => !seen && scan(), 0.7);
  }
  findAll('[data-scan]', toy).forEach((button) => button.addEventListener('click', scan, { signal }));
  bin.addEventListener('click', () => tab(1), { signal });
};

/* 6. The tray. Shake it as hard as you like. */
export const startTray: Toy = (root, signal) => {
  const tray = find('[data-toy=tray]', root);
  const rooms = findAll('.room', tray);
  const calm = prefersCalm();
  const world = new World({ gravity: 1500, bounce: 0.55 });
  world.drag = 0.35;
  const stage = new Stage(tray, world, signal);

  const build = () => {
    const box = tray.getBoundingClientRect();
    world.walls = [];
    world.balls = [];
    for (const room of rooms) {
      const { left, top, width: w, height: h } = find('b', room).getBoundingClientRect();
      const x = left - box.left;
      const y = top - box.top;
      world.wall(x, y, x + w, y);
      world.wall(x, y + h, x + w, y + h);
      world.wall(x, y, x, y + h);
      world.wall(x + w, y, x + w, y + h);
      // Round corners, as drawn.
      const c = Math.min(22, h / 4);
      const arc = [0, 30, 60, 90].map((degrees) => {
        const angle = (degrees * Math.PI) / 180;
        return [Math.sin(angle) * c, Math.cos(angle) * c];
      });
      for (const right of [-1, 1]) {
        for (const down of [-1, 1]) {
          const cx = right < 0 ? x + c : x + w - c;
          const cy = down < 0 ? y + c : y + h - c;
          for (let i = 1; i < arc.length; i++) {
            const [[ax, ay], [bx, by]] = [arc[i - 1], arc[i]];
            world.wall(cx + right * ax, cy + down * ay, cx + right * bx, cy + down * by);
          }
        }
      }
      const size = Math.max(11, Math.min(17, w / 12));
      const gap = size * 2.12;
      const row = w - size * 2 - 4;
      const many = Math.min(8, Math.floor((w - 4) / gap) + 1);
      for (let i = 0; i < many; i++) {
        world.drop(x + size + 2 + ((i * gap) % row), y + h - size - Math.floor((i * gap) / row) * size * 2, {
          r: size,
          kind: room.dataset.kind as Kind,
          a: i,
        });
      }
    }
    stage.draw();
    world.wake();
  };
  const shake = (hard: number) => {
    // The new speed replaces the old one. Added up, many quick shakes would become one wild one.
    for (const ball of world.balls) {
      ball.vx = (Math.random() * 2 - 1) * 520 * hard;
      ball.vy = -(380 + Math.random() * 420) * hard;
    }
    world.wake();
    if (calm) {
      // Without the movement: how they lie afterwards.
      for (let t = 0; t < 4; t += 0.05) world.run(0.05);
      stage.draw();
      return;
    }
    stage.go();
    tray.animate(
      {
        transform: [
          'none',
          'translate(-7px, 3px) rotate(-.6deg)',
          'translate(7px, -4px) rotate(.6deg)',
          'translate(-4px, 2px) rotate(-.3deg)',
          'none',
        ],
      },
      { duration: 460 },
    );
  };
  tray.classList.add('awake');
  build();
  let wide = tray.clientWidth;
  onResize(tray, signal, () => {
    if (tray.clientWidth === wide) return;
    wide = tray.clientWidth;
    build();
    stage.go();
  });
  find('[data-shake]', root).addEventListener(
    'click',
    () => {
      shake(1);
      find('[data-shake-say]', root).textContent = 'Shaken. Every marble is still in its own room.';
    },
    { signal },
  );
  if (!calm) onFirstView(tray, signal, () => shake(0.7), 0.8);
};

/* 7. Three ways in, one queue. Press a pipe to send a message, press Solved to finish the first one. */
export const startInbox: Toy = (root, signal) => {
  const toy = find('[data-toy=inbox]', root);
  const ways = findAll('[data-send]', toy);
  const stop = find('.stop', toy);
  const solved = find('[data-solve]', toy);
  const say = find('[data-inbox-say]', root);
  const calm = prefersCalm();
  const world = new Inbox({
    open: () => stop.classList.add('open'),
    shut: () => {
      setTimeout(() => stop.classList.remove('open'), 90);
      if (calm) return;
      solved.animate(
        { transform: ['none', 'translateY(5%) scale(1.04, .95)', 'none'] },
        { duration: 280, easing: OUT },
      );
    },
  });
  const stage = new Stage(toy, world, signal, { wide: 480 });
  const nudge = (button: HTMLElement, by: number) => {
    if (calm) return;
    find('span', button).animate(
      { transform: ['none', `translateY(${by}px)`, 'none'] },
      { duration: 240, easing: OUT },
    );
  };
  const move = () => {
    if (calm) {
      world.settle(5);
      stage.draw();
    } else {
      world.wake();
      stage.go();
    }
  };
  const send = (way: HTMLElement, after = 0) => {
    const { many } = world;
    if (many < 16)
      world.send(Number(way.dataset.send) + (many % 3) - 1, way.dataset.kind as Kind, after, () => nudge(way, 5));
    else nudge(way, 5);
    move();
  };
  stage.clear();
  if (calm) {
    world.fill();
    stage.draw();
  }
  ways.forEach((way) =>
    way.addEventListener(
      'click',
      () => {
        send(way);
        say.textContent = `${way.textContent}: a message joins the queue.`;
      },
      { signal },
    ),
  );
  solved.addEventListener(
    'click',
    () => {
      if (world.solve()) {
        move();
        say.textContent = 'The first one is solved.';
      } else {
        nudge(solved, 3);
        say.textContent = 'Nothing is waiting. Send a message first.';
      }
    },
    { signal },
  );
  if (calm) return;
  onFirstView(toy, signal, () => [1, 2, 0, 1, 2, 0, 1].forEach((way) => send(ways[way], 0.42)), 0.6);
};

/* 8. The pit at the end. Push the marbles around. */
const PIT: Kind[] = ['blue', 'red', 'yellow', 'green', 'pink', 'violet', 'white', 'sky'];
const SIZES = [34, 26, 30, 20, 23];

export const startPit: Toy = (root, signal) => {
  if (prefersCalm()) return;
  const pit = find('[data-toy=pit]', root);
  const pipe = find('.pipe', pit);
  const world = new World({ gravity: 1600, bounce: 0.32 });
  world.drag = 0.25;
  const stage = new Stage(pit, world, signal);
  let full = false;
  let seen = false;
  let wide = pit.clientWidth;
  let settled = 0;

  // They come out of the pipe on the right, one after the other, the big ones first.
  const fill = () => {
    full = true;
    const w = pit.clientWidth;
    const h = pit.clientHeight;
    const high = pipe.offsetHeight;
    world.walls = [];
    world.wall(-40, h, w + 40, h);
    world.wall(0, -2000, 0, h);
    world.wall(w, -2000, w, h);
    world.wall(w - pipe.offsetWidth, high, w, high);
    const many = Math.round(Math.min(60, Math.max(26, w / 22)));
    const size = (high / 2 - 3) / SIZES[0];
    const inside = (ball: Ball) => ball.y < h + 200;
    let sent = 0;
    let gap = 0;
    world.step = (dt) => {
      world.keep(inside);
      if (sent >= many || (gap -= dt) > 0) return;
      const r = SIZES[sent % SIZES.length] * size;
      gap = Math.max(0.06, r / 430);
      world.drop(w - r - 4, high - r - 2, {
        r,
        vx: -Math.min(1500, 420 + w * 0.7) * (0.24 + ((sent * 0.618034) % 1) * 0.7),
        vy: -40,
        kind: PIT[(sent * 5 + (sent >> 3)) % PIT.length],
        a: sent,
      });
      sent++;
      world.wake();
    };
    stage.clear();
    world.wake();
    stage.go();
  };
  onView(
    pit,
    signal,
    (now) => {
      seen = now;
      if (seen && !full) fill();
    },
    { threshold: 0.35 },
  );
  /* The number of marbles, their size and the floor all belong to one width. Squeezed into another one,
     they would push each other through the floor. So the pit empties, and fills again for the new width
     once the window has stopped changing. */
  onResize(pit, signal, () => {
    if (pit.clientWidth === wide) return;
    wide = pit.clientWidth;
    if (!full) return;
    world.balls = [];
    world.step = undefined;
    stage.draw();
    clearTimeout(settled);
    settled = window.setTimeout(() => {
      full = false;
      if (seen) fill();
    }, 180);
  });
  signal.addEventListener('abort', () => clearTimeout(settled));

  let px = 0;
  let py = 0;
  const limit = (way: number) => Math.max(-60, Math.min(60, way));
  pit.addEventListener(
    'pointermove',
    (event) => {
      const box = pit.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const dx = limit(x - px);
      const dy = limit(y - py);
      px = x;
      py = y;
      let hit = false;
      for (const ball of world.balls) {
        if (Math.hypot(ball.x - x, ball.y - y) >= ball.r + 26) continue;
        ball.vx += dx * 9;
        ball.vy += dy * 9 - 30;
        hit = true;
      }
      if (!hit) return;
      world.wake();
      stage.go();
    },
    { signal },
  );
  root.addEventListener(
    JUMP,
    () => {
      for (const ball of world.balls) {
        ball.vy = -450 - Math.random() * 550;
        ball.vx = Math.random() * 300 - 150;
      }
      world.wake();
      stage.go();
    },
    { signal },
  );
};
