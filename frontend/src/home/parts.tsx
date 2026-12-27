import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import SiteText from '../components/website/SiteText';
import { useSiteContent } from '../lib/site-content';
import type { Kind, Marbles } from './physics';
import { startSlope, type Toy } from './toys';

/** Wakes a toy as soon as its part of the page is there, and stops it when the part goes away. */
export function useToy<T extends HTMLElement>(start: Toy) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!ref.current) return;
    const end = new AbortController();
    start(ref.current, end.signal);
    return () => end.abort();
  }, [start]);
  return ref;
}

export type Part = 'about' | 'projects' | 'services' | 'contact';

/** The link to a part of this page, or `instead` when the owner has taken that part out. */
export function useWayTo() {
  const sections = useSiteContent()['website-sections'];
  return (part: Part, instead: string) =>
    sections.some((one) => one.pageId === 'home' && !one.hidden && one.component === `authored:${part}`)
      ? `#${part}`
      : instead;
}

/** A link the owner can rename. */
export function Go({ href, entry, name }: { href: string; entry: string; name: string }) {
  return (
    <a className="go" href={href}>
      <SiteText entry={entry} name={name} />
    </a>
  );
}

/** The coloured edge between two parts of the page. Marbles roll down it once. */
export function Slope({ left = false, kinds }: { left?: boolean; kinds: Kind[] }) {
  const ref = useToy<HTMLDivElement>(startSlope);
  return (
    <div ref={ref} className={left ? 'roll left' : 'roll'} data-left={left ? '' : undefined} aria-hidden="true">
      {kinds.map((kind) => (
        <i key={kind} className={`m ${kind}`} />
      ))}
    </div>
  );
}

export interface Lying {
  x: number;
  y: number;
  r: number;
  a: number;
  kind: string;
}

/** The marbles of the first picture, before a toy takes over the layer. They are plain HTML, because React must not keep
    count of marbles that a toy puts in and takes out. */
export function Balls({ balls, wide, high }: { balls: Lying[]; wide: number; high: number }) {
  const part = (value: number, of: number) => `${+((value / of) * 100).toFixed(2)}%`;
  const html = balls
    .map(
      ({ x, y, r, a, kind }) =>
        `<i class="m ${kind}" style="left:${part(x - r, wide)};top:${part(y - r, high)};width:${part(r * 2, wide)};transform:rotate(${a}rad)"></i>`,
    )
    .join('');
  return <div className="balls" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Planks are drawn from the walls the marbles really touch, so the two can never drift apart. */
export function Planks({ world }: { world: Pick<Marbles, 'walls'> }) {
  const lines = world.walls.flatMap(({ plank }) => {
    if (!plank) return [];
    const [x1, y1, x2, y2] = plank.map((value) => +value.toFixed(1));
    return `M${x1} ${y1}L${x2} ${y2}`;
  });
  return <path className="plank" d={lines.join('')} />;
}

export function Tabs({ label, items }: { label: string; items: [name: string, body: ReactNode][] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="tabs">
      <div className="tablist" role="group" aria-label={label}>
        {items.map(([name], i) => (
          <button key={name} type="button" aria-pressed={i === open} data-tab={i} onClick={() => setOpen(i)}>
            {name}
          </button>
        ))}
      </div>
      {items.map(([name, body], i) => (
        <div key={name} className="pane" hidden={i !== open}>
          {body}
        </div>
      ))}
    </div>
  );
}

export const at = (left: number): CSSProperties => ({ left: `${+left.toFixed(2)}%` });
