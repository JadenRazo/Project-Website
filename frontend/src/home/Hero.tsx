import { memo } from 'react';
import SiteText from '../components/website/SiteText';
import { useSiteContent } from '../lib/site-content';
import picture from './first-picture.json';
import { FLAP, Marbles } from './physics';
import { Balls, Planks, at, useToy, useWayTo } from './parts';
import { startMachines } from './toys';

const world = new Marbles();
const STEPS = [
  ['0 s', 'one stops'],
  ['+39 s', 'a new one starts'],
  ['+69 s', 'it joins in'],
  ['+78 s', 'steady again'],
];
// A grey and a clear picture of 16 pixels. The styles say what they are for.
const TINY = 'data:image/webp;base64,UklGRjAAAABXRUJQVlA4ICQAAABwAQCdASoQABAAA4BaJaACdAFAAAD+7OMRdo/4t+0f3tsQAAA=';

/** The body takes its colour from the page, so a new machine can wear another colour. */
function Machine({ second = false, colour }: { second?: boolean; colour: string }) {
  const number = second ? 2 : 1;
  return (
    <button
      type="button"
      className="mach"
      data-colour={colour}
      style={at(((second ? 435 : 105) - 80) / 5.6)}
      aria-label={`Knock out task ${number}`}
    >
      <span className="body">
        <svg viewBox="0 0 160 212" aria-hidden="true" focusable="false">
          <path className="cable" d="M80-900V10" />
          <path className="leg" d="M30 168h16v110H30zM114 168h16v110h-16z" />
          <path className="c2" d="M62 176h36v22a6 6 0 0 1-6 6H68a6 6 0 0 1-6-6z" />
          <path className="arm" d={second ? 'M144-76 138 6' : 'M16-76 22 6'} />
          <path className="c3" d="M26 14h108l-24 34H50z" />
          <rect className="c1" x="18" y="4" width="124" height="16" rx="8" />
          <rect className="c1" x="8" y="42" width="144" height="142" rx="34" />
          <path
            className="c2"
            d="M8 138v12a34 34 0 0 0 34 34h76a34 34 0 0 0 34-34v-12a34 34 0 0 1-34 30H42A34 34 0 0 1 8 138z"
          />
          <circle className="c3" cx="8" cy="96" r="9" />
          <circle className="c3" cx="152" cy="96" r="9" />
          <rect x="28" y="58" width="104" height="62" rx="22" fill="#fff" />
          <g className="eyes">
            <ellipse cx="60" cy="85" rx="7.5" ry="11" />
            <ellipse cx="100" cy="85" rx="7.5" ry="11" />
          </g>
          <g className="sleep">
            <path d="M50 86q10 9 20 0M90 86q10 9 20 0" />
          </g>
          <g className="ouch">
            <path d="m52 77 16 16m0-16L52 93M92 77l16 16m0-16L92 93" />
          </g>
          <path className="smile" d="M70 103q10 8 20 0" />
          <ellipse className="oh" cx="80" cy="107" rx="6" ry="5" />
          <text x="80" y="153" textAnchor="middle">{`Task ${number}`}</text>
          <g className="warmth">
            <rect x="36" y="133" width="88" height="24" rx="12" />
            <rect className="fill" x="41" y="138" width="78" height="14" rx="7" />
          </g>
        </svg>
      </span>
    </button>
  );
}

/** Drawn once. From then on the toy owns everything inside. */
const MarbleRun = memo(function MarbleRun() {
  return (
    <div className="toy" data-toy="marbles">
      <svg className="back" viewBox="0 0 560 600" aria-hidden="true" focusable="false">
        <circle className="sun" cx="270" cy="300" r="246" />
        <path className="post" d="M270 214V600" />
        <Planks world={world} />
        <circle className="pin" cx="270" cy="214" r="13" />
      </svg>
      <div className="flap" style={{ transform: `rotate(${picture.marbles.side ? FLAP.tilt : -FLAP.tilt}deg)` }}>
        <i />
      </div>
      <Machine colour="blue" />
      <Machine second colour="red" />
      <Balls balls={picture.marbles.balls} wide={560} high={600} />
      <svg className="cloud" viewBox="0 0 280 150" aria-hidden="true" focusable="false">
        <path className="under" d="M52 138a42 42 0 0 1-8-83 62 62 0 0 1 113-22 50 50 0 0 1 74 33 37 37 0 0 1-2 72z" />
        <path className="over" d="M52 126a40 40 0 0 1-6-79 60 60 0 0 1 110-20 48 48 0 0 1 72 34 34 34 0 0 1-4 65z" />
        <rect className="lip" x="116" y="118" width="48" height="24" rx="8" />
        <text x="138" y="92" textAnchor="middle">
          Requests
        </text>
      </svg>
      <div className="ready" aria-hidden="true">
        <img src={TINY} width="16" height="16" alt="" />
        <img src={TINY} width="16" height="16" alt="" />
      </div>
      <i className="ready" />
      <div className="hill" />
      <button type="button" className="pause" data-pause aria-pressed="false" aria-label="Pause the marbles">
        <i />
      </button>
    </div>
  );
});

/** Every word after the first ones gets a line of its own. On small screens two words share a line. */
function Headline() {
  const { headline, accent } = useSiteContent().hero;
  const words = headline.trim().split(/\s+/);
  const first: string[] = [];
  while (words.length > 1 && [...first, words[0]].join(' ').length <= 8) first.push(words.shift()!);
  let count = 0;
  const lines = (list: string[]) =>
    list.map((word, i) => (
      <span key={`${i} ${word}`} className={count++ % 2 ? 'line' : 'line brk'}>
        {word}{' '}
      </span>
    ));
  return (
    <h1 id="hi">
      <span className="words" data-rh="hero.headline">
        {first.length > 0 && `${first.join(' ')} `}
        {lines(words)}
      </span>
      <span className="words" data-rh="hero.accent">
        {lines(accent.trim().split(/\s+/))}
      </span>
    </h1>
  );
}

export default function Hero() {
  const ref = useToy<HTMLElement>(startMachines);
  const wayTo = useWayTo();
  return (
    <section ref={ref} className="hero field" aria-labelledby="hi">
      <div className="wrap in">
        <div className="talk">
          <Headline />
          <p className="lead">
            <SiteText entry="hero" name="description" />
          </p>
          <p className="acts">
            <button type="button" className="btn" data-knock>
              <SiteText entry="hero" name="knockCta" />
            </button>
            <a className="btn plain" href={wayTo('projects', '/projects')}>
              <SiteText entry="hero" name="primaryCta" />
            </a>
          </p>
          <div className="run">
            <ol className="steps">
              {STEPS.map(([time, words]) => (
                <li key={time} className="on">
                  <b>{time}</b> <span>{words}</span>
                </li>
              ))}
            </ol>
            <p className="now" role="status" data-say>
              The two machines share the marbles.
            </p>
          </div>
        </div>
        <MarbleRun />
      </div>
    </section>
  );
}
