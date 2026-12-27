import { Beat, type Ball, type Kind, type World } from './physics';

export const POP = 'cubic-bezier(.3, 1.7, .5, 1)';
export const OUT = 'cubic-bezier(.2, .8, .2, 1)';

export const find = <T extends Element = HTMLElement>(query: string, from: ParentNode) => from.querySelector<T>(query)!;
export const findAll = <T extends Element = HTMLElement>(query: string, from: ParentNode) => [
  ...from.querySelectorAll<T>(query),
];
export const prefersCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Calls back whenever the element comes into view or leaves it. */
export function onView(
  target: Element,
  signal: AbortSignal,
  tell: (seen: boolean) => void,
  options?: IntersectionObserverInit,
) {
  const observer = new IntersectionObserver((list) => tell(list[list.length - 1].isIntersecting), options);
  observer.observe(target);
  signal.addEventListener('abort', () => observer.disconnect());
}

/** Calls back once, the first time the element comes into view. */
export function onFirstView(target: Element, signal: AbortSignal, tell: () => void, threshold: number) {
  const observer = new IntersectionObserver(
    (list) => {
      if (!list.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      tell();
    },
    { threshold },
  );
  observer.observe(target);
  signal.addEventListener('abort', () => observer.disconnect());
}

/** Calls back when the element has a new size. */
export function onResize(target: Element, signal: AbortSignal, tell: () => void) {
  const observer = new ResizeObserver(tell);
  observer.observe(target);
  signal.addEventListener('abort', () => observer.disconnect());
}

/** One marble on the page. It is used again when its marble has gone. */
interface Dot {
  node: HTMLElement;
  kind: Kind | '';
  at: string;
  wide: number;
  /** The last picture it was part of. */
  turn: number;
}

interface StageOptions {
  /** The world's own width. 0 means the world counts in page pixels. */
  wide?: number;
  /** Stops drawing when every marble has come to rest. */
  sleeps?: boolean;
}

/** Shows a world inside a box, and only draws while the box is in view. */
export class Stage {
  /** Page pixels for one unit of the world. */
  scale = 1;
  held = false;
  private readonly box: HTMLElement;
  private readonly world: World;
  private readonly wide: number;
  private readonly sleeps: boolean;
  private readonly layer: HTMLElement;
  private readonly calm = prefersCalm();
  private readonly beat = new Beat();
  private readonly dots = new Map<Ball, Dot>();
  private readonly spare: Dot[] = [];
  private seen = false;
  private frame = 0;
  private turn = 0;

  constructor(box: HTMLElement, world: World, signal: AbortSignal, { wide = 0, sleeps = true }: StageOptions = {}) {
    this.box = box;
    this.world = world;
    this.wide = wide;
    this.sleeps = sleeps;
    this.layer = find('.balls', box);
    this.size();
    onResize(box, signal, () => {
      this.size();
      this.draw();
    });
    onView(box, signal, (seen) => {
      this.seen = seen;
      if (seen) this.go();
      else this.halt();
    });
    signal.addEventListener('abort', () => this.halt());
  }

  /** Takes away the marbles that were drawn for the first picture. */
  clear() {
    this.layer.textContent = '';
    this.dots.clear();
    this.spare.length = 0;
  }

  go() {
    if (this.frame || !this.seen || this.calm || this.held) return;
    this.beat.stop();
    this.frame = requestAnimationFrame(this.tick);
  }

  halt() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  draw() {
    const { scale, dots, spare, world } = this;
    const { balls, part } = world;
    const turn = ++this.turn;
    for (const ball of balls) {
      let dot = dots.get(ball);
      if (!dot) {
        dot = spare.pop() ?? this.add();
        dots.set(ball, dot);
      }
      dot.turn = turn;
      if (dot.kind !== ball.kind) {
        dot.kind = ball.kind;
        dot.node.className = `m ${ball.kind}`;
      }
      const wide = ball.r * 2 * scale;
      if (dot.wide !== wide) {
        dot.wide = wide;
        dot.node.style.width = dot.node.style.height = `${wide}px`;
      }
      const visibility = ball.away ? 'hidden' : '';
      if (dot.node.style.visibility !== visibility) dot.node.style.visibility = visibility;
      if (ball.away) continue;
      // The picture lies between the last two steps of the world.
      const { ox = ball.x, oy = ball.y, oa = ball.a } = ball;
      const x = (ox + (ball.x - ox) * part - ball.r) * scale;
      const y = (oy + (ball.y - oy) * part - ball.r) * scale;
      const angle = oa + (ball.a - oa) * part;
      const at = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${angle.toFixed(3)}rad)`;
      if (dot.at !== at) dot.node.style.transform = dot.at = at;
    }
    if (dots.size === balls.length) return;
    for (const [ball, dot] of dots) {
      if (dot.turn === turn) continue;
      dots.delete(ball);
      // Back to the top of the box: a marble that fell far down would keep the page long.
      dot.node.style.visibility = 'hidden';
      dot.node.style.transform = dot.at = '';
      spare.push(dot);
    }
  }

  private add(): Dot {
    const node = document.createElement('i');
    this.layer.append(node);
    return { node, kind: '', at: '', wide: 0, turn: 0 };
  }

  private size() {
    this.scale = this.wide ? this.box.clientWidth / this.wide : 1;
  }

  private readonly tick = (now: number) => {
    this.world.run(this.beat.next(now) / 1000);
    this.draw();
    if ((this.sleeps && this.world.rest > 0.4) || this.world.dry) {
      this.frame = 0;
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
  };
}
