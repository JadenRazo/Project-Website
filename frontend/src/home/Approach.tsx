import type { ReactNode } from 'react';
import SiteText from '../components/website/SiteText';
import { useSiteContent } from '../lib/site-content';
import { Go, Slope } from './parts';

const GITHUB = 'https://github.com/JadenRazo';

const PLAN = (
  <>
    <rect className="a" x="10" y="4" width="70" height="92" rx="14" />
    <path className="wl thin" d="M26 28h38M26 46h38M26 64h18" />
    <circle className="b" cx="74" cy="76" r="24" />
    <path className="il" d="m63 77 8 8 14-16" />
  </>
);
const SAFE = (
  <>
    <path className="a" d="M52 6 94 20v30c0 26-18 40-42 48C28 90 10 76 10 50V20z" />
    <path className="wl" d="m32 50 15 15 27-30" />
  </>
);
const MATH = (
  <>
    <rect className="a" x="4" y="8" width="96" height="88" rx="20" />
    {Array.from({ length: 12 }, (_, i) => (
      <circle
        key={i}
        className={i === 10 ? 'b' : 'w'}
        cx={22 + (i % 4) * 20}
        cy={30 + Math.floor(i / 4) * 22}
        r="7.5"
      />
    ))}
  </>
);
const COST = (
  <g transform="translate(-5.3 -13.9) scale(1.22)">
    <path className="a" d="M22 92 32 40h40l10 52z" />
    <path className="ring" d="M40 40V28a12 12 0 0 1 24 0v12" />
    <path className="wl" d="M60 58c-3-5-17-5-17 2 0 8 18 5 18 13 0 7-15 7-18 1M52 51v33" />
  </g>
);

const RULES: { entry: string; art: ReactNode; look: string; href: string }[] = [
  { entry: 'principle-1', art: PLAN, look: 'violet', href: `${GITHUB}/sre-landing-zone` },
  { entry: 'principle-2', art: SAFE, look: 'green', href: `${GITHUB}/llm-lint/releases` },
  { entry: 'principle-3', art: MATH, look: 'red', href: `${GITHUB}/sre-reference-app/blob/main/docs/slos.md` },
  {
    entry: 'principle-4',
    art: COST,
    look: 'blue cost',
    href: `${GITHUB}/CloudCostMCP/blob/main/docs/incidents/2026-08-pricing-drift.md`,
  },
];

export default function Approach() {
  const { href } = useSiteContent()['home-writing'];
  return (
    <section className="field approach down" id="services" aria-labelledby="ap-title">
      <Slope left kinds={['green', 'white', 'blue']} />
      <div className="wrap">
        <h2 id="ap-title">
          <SiteText entry="services-home" name="title" />
        </h2>
        <div className="four">
          {RULES.map((rule) => (
            <div key={rule.entry} className={`rule ${rule.look}`}>
              <svg viewBox="0 0 104 104" aria-hidden="true" focusable="false">
                {rule.art}
              </svg>
              <div>
                <h3>
                  <SiteText entry={rule.entry} name="title" />
                </h3>
                <p>
                  <SiteText entry={rule.entry} name="description" />
                </p>
                <Go href={rule.href} entry={rule.entry} name="proof" />
              </div>
            </div>
          ))}
        </div>
        <div className="writing" id="writing">
          <h2>
            <SiteText entry="home-writing" name="heading" />
          </h2>
          <a className="post" href={href}>
            <b>
              <SiteText entry="home-writing" name="title" />
            </b>
            <small>
              <SiteText entry="home-writing" name="date" />
            </small>
          </a>
        </div>
      </div>
    </section>
  );
}
