import { memo } from 'react';
import SiteText from '../components/website/SiteText';
import picture from './first-picture.json';
import ticketContext from './img/ticket-context.webp';
import ticketInbox from './img/ticket-inbox.webp';
import ticketResolved from './img/ticket-resolved.webp';
import raizhost from './img/raizhost.webp';
import { Balls, Go, Planks, Slope, Tabs, at, useToy } from './parts';
import { Inbox, Sorter } from './physics';
import { startInbox, startRail, startScale, startSorter, startTray } from './toys';

const GITHUB = 'https://github.com/JadenRazo';
const sorter = new Sorter();
const inbox = new Inbox();

const Rail = memo(function Rail() {
  const stops = [
    ['Save', 'Only the owner sees this'],
    ['Preview', 'On a separate address'],
    ['Publish', 'Everyone sees this'],
  ];
  return (
    <div className="rail" data-rail>
      <i className="m yellow" aria-hidden="true" />
      {stops.map(([name, words], i) => (
        <button key={name} type="button" className="on" aria-pressed={i === 2} data-text={words}>
          <i />
          {name}
        </button>
      ))}
    </div>
  );
});

const SitePicture = memo(function SitePicture() {
  return (
    <figure className="site" data-site="2">
      <span className="tag" data-site-tag>
        Everyone sees this
      </span>
      <img
        src={raizhost}
        width="1280"
        height="800"
        alt="The home page of raizhost.com"
        loading="lazy"
        decoding="async"
      />
    </figure>
  );
});

function RaizHost() {
  const ref = useToy<HTMLElement>(startRail);
  return (
    <article ref={ref} className="host" id="raizhost">
      <div className="say">
        <h3>
          <SiteText entry="home-raizhost" name="title" />
        </h3>
        <p>
          <SiteText entry="home-raizhost" name="description" />
        </p>
        <p>
          <SiteText entry="home-raizhost" name="details" />
        </p>
        <p className="links">
          <Go href="https://raizhost.com" entry="home-raizhost" name="siteLink" />
          <Go href="https://status.raizhost.com" entry="home-raizhost" name="statusLink" />
        </p>
      </div>
      <div className="show">
        <Rail />
        <SitePicture />
        <p className="sr" role="status" data-rail-say />
      </div>
    </article>
  );
}

const Scale = memo(function Scale() {
  const ticks = Array.from({ length: 9 }, (_, i) => {
    const angle = Math.PI * (1 - (i + 0.5) / 9);
    const point = (far: number) =>
      `${(100 + far * Math.cos(angle)).toFixed(1)} ${(100 - far * Math.sin(angle)).toFixed(1)}`;
    return `M${point(78)}L${point(88)}`;
  });
  return (
    <div className="scale" data-scale>
      <div className="blocks">
        <button type="button" className="block b1" aria-pressed="true" data-cents="1518">
          <b>$15.18</b>
          <span>Server</span>
        </button>
        <button type="button" className="block b2" aria-pressed="true" data-cents="900">
          <b>$9.00</b>
          <span>Traffic guess</span>
        </button>
      </div>
      <div className="stem" />
      <div className="plate" />
      <div className="base">
        <svg className="dial" viewBox="0 0 200 104" aria-hidden="true" focusable="false">
          <path className="face" d="M4 100a96 96 0 0 1 192 0z" />
          <path className="tick" d={ticks.join('')} />
        </svg>
        <i className="needle" />
        <p role="status" aria-atomic="true">
          <b data-sum>$24.18</b> <span data-sum-say>a month, with the guess</span>
        </p>
      </div>
    </div>
  );
});

function CloudCostMcp() {
  const ref = useToy<HTMLElement>(startScale);
  return (
    <article ref={ref} className="half pinkf" id="cost">
      <div className="pad">
        <Scale />
        <div className="say">
          <h3>
            <SiteText entry="home-cloudcostmcp" name="title" />
          </h3>
          <p>
            <SiteText entry="home-cloudcostmcp" name="description" />
          </p>
          <p className="note">
            <SiteText entry="home-cloudcostmcp" name="note" />
          </p>
          <p className="links">
            <Go href={`${GITHUB}/CloudCostMCP`} entry="home-cloudcostmcp" name="sourceLink" />
            <Go
              href={`${GITHUB}/CloudCostMCP/blob/main/docs/incidents/2026-08-pricing-drift.md`}
              entry="home-cloudcostmcp"
              name="recordLink"
            />
          </p>
        </div>
      </div>
    </article>
  );
}

const SorterToy = memo(function SorterToy() {
  return (
    <div className="toy2 sorter" data-toy="sorter">
      <svg className="back" viewBox="0 0 480 290" aria-hidden="true" focusable="false">
        <Planks world={sorter} />
        <path className="chute" d="M176 168h100l-6 90h-88zM352 168h116v90H358z" />
      </svg>
      <Balls balls={picture.sorter} wide={480} high={290} />
      <svg className="front" viewBox="0 0 480 290" aria-hidden="true" focusable="false">
        <path
          className="arch"
          d="M112 92V40a24 24 0 0 1 24-24h28a24 24 0 0 1 24 24v58h-16V48a14 14 0 0 0-14-14h-16a14 14 0 0 0-14 14v46z"
        />
      </svg>
      <i className="lamp" />
      <i className="door" />
      <button type="button" className="folder" data-scan aria-label="Files: scan them">
        <span>Files</span>
      </button>
      <button type="button" className="box bin" aria-label="Does not belong. Show why">
        <span>Does not belong</span>
      </button>
      <div className="box good">
        <span>Your repository</span>
      </div>
      <button type="button" className="box again" data-scan>
        <span>Scan again</span>
      </button>
    </div>
  );
});

function Terminal({ command, children }: { command: string; children: string }) {
  return (
    <pre className="term">
      <code>
        <span className="p">{`$ ${command}`}</span>
        {`\n${children}`}
      </code>
    </pre>
  );
}

/* The answers can come one by one: the count with the scanner, the error with the red marble, the sum with the last file. */
const ScanOutput = memo(function ScanOutput() {
  return (
    <>
      <pre className="term">
        <code>
          <span className="p">$ llm-lint scan .</span>
          {'\n'}
          <span data-line="count">llm-lint 0.5.0 scanned 6 files + 0 commits in 1ms</span>
          {'\n\n'}
          <span data-line="err">
            <em>✗ LLM006 error</em>
            {'    .cursorrules / .cursor/ tracked\n   └─ .cursorrules'}
          </span>
          {'\n\n'}
          <span data-line="sum">1 findings (1 errors, 0 warnings, 0 info)</span>
        </code>
      </pre>
      <p className="sr" role="status" data-scan-say />
    </>
  );
});

function LlmLint() {
  const ref = useToy<HTMLElement>(startSorter);
  return (
    <article ref={ref} className="half bluef" id="lint">
      <div className="pad">
        <SorterToy />
        <div className="say">
          <h3>
            <SiteText entry="home-llm-lint" name="title" />
          </h3>
          <p>
            <SiteText entry="home-llm-lint" name="description" />
          </p>
          <Tabs
            label="llm-lint output"
            items={[
              ['Scan', <ScanOutput key="scan" />],
              [
                'Explain',
                <Terminal key="explain" command="llm-lint rules show LLM006">
                  Cursor editor rules are developer-environment specific and shouldn't ship in production repos.
                </Terminal>,
              ],
              [
                'Preview the fix',
                <Terminal key="fix" command="llm-lint scan . --fix-preview --fix-git-history none">
                  would fix: 1 files changed, 0 lines removed, 0 commit messages cleaned, 0 commit lines removed, 3
                  .gitignore entries added, 1 index entries untracked
                </Terminal>,
              ],
            ]}
          />
          <p className="note">
            <SiteText entry="home-llm-lint" name="note" />
          </p>
          <p className="links">
            <Go href={`${GITHUB}/llm-lint`} entry="home-llm-lint" name="sourceLink" />
            <Go href="https://www.npmjs.com/package/@jadenrazo/llm-lint" entry="home-llm-lint" name="packageLink" />
          </p>
        </div>
      </div>
    </article>
  );
}

const ROOMS = [
  ['Management', 'violet'],
  ['Log archive', 'yellow'],
  ['Audit and security', 'red'],
  ['Development', 'green'],
  ['Production', 'blue'],
];

function LandingZone() {
  const ref = useToy<HTMLElement>(startTray);
  return (
    <section ref={ref} className="field zone down" id="zone" aria-labelledby="zone-title">
      <Slope left kinds={['red', 'yellow', 'white']} />
      <div className="wrap">
        <div className="zone-top">
          <h3 id="zone-title">
            <SiteText entry="home-landing-zone" name="title" />
            <br />
            <SiteText entry="home-landing-zone" name="accent" />
          </h3>
          <div className="say">
            <p>
              <b>
                <SiteText entry="home-landing-zone" name="name" />
              </b>{' '}
              <SiteText entry="home-landing-zone" name="description" />
            </p>
            <p className="links">
              <button type="button" className="btn" data-shake>
                <SiteText entry="home-landing-zone" name="shakeCta" />
              </button>
              <Go href={`${GITHUB}/sre-landing-zone`} entry="home-landing-zone" name="sourceLink" />
            </p>
          </div>
        </div>
        <div className="tray" data-toy="tray">
          <ul>
            {ROOMS.map(([name, kind], i) => (
              <li key={name} className="room" data-kind={kind}>
                <b>
                  {[0, 1, 2, 3].map((n) => (
                    <i key={n} className={`m ${kind}`} />
                  ))}
                </b>
                <strong>{name}</strong>
                <span>
                  <SiteText entry="home-landing-zone" name={`room${i + 1}`} />
                </span>
              </li>
            ))}
          </ul>
          <Balls balls={[]} wide={1} high={1} />
        </div>
        <p className="sr" role="status" data-shake-say />
      </div>
    </section>
  );
}

const InboxToy = memo(function InboxToy() {
  const ways: [string, number, string][] = [
    ['Chat', 80, 'blue'],
    ['Email', 240, 'yellow'],
    ['Discord', 400, 'violet'],
  ];
  return (
    <div className="toy2 inbox" data-toy="inbox">
      <svg className="back" viewBox="0 0 480 290" aria-hidden="true" focusable="false">
        <Planks world={inbox} />
      </svg>
      <i className="stop" />
      <Balls balls={picture.inbox} wide={480} high={290} />
      {ways.map(([name, x, kind]) => (
        <button key={name} type="button" className={`way ${kind}`} style={at(x / 4.8)} data-send={x} data-kind={kind}>
          <span>{name}</span>
        </button>
      ))}
      <button type="button" className="box solve" data-solve aria-label="Solved: take the next message off the queue">
        <span>Solved</span>
      </button>
    </div>
  );
});

function Screen({ src, alt }: { src: string; alt: string }) {
  return <img src={src} width="1280" height="820" alt={alt} loading="lazy" decoding="async" />;
}

function TicketHacker() {
  const ref = useToy<HTMLElement>(startInbox);
  return (
    <section ref={ref} className="field ticket up" id="ticket" aria-labelledby="ticket-title">
      <Slope kinds={['white', 'violet', 'yellow']} />
      <div className="wrap two">
        <div>
          <h3 id="ticket-title">
            <SiteText entry="home-tickethacker" name="title" />
          </h3>
          <p className="big">
            <SiteText entry="home-tickethacker" name="description" />
          </p>
          <InboxToy />
          <p className="sr" role="status" data-inbox-say />
          <p className="links">
            <Go href={`${GITHUB}/TicketHacker`} entry="home-tickethacker" name="sourceLink" />
          </p>
        </div>
        <div className="screens">
          <Tabs
            label="TicketHacker screens"
            items={[
              [
                'Inbox',
                <Screen
                  key="inbox"
                  src={ticketInbox}
                  alt="A list of sample tickets with status, priority and assignee"
                />,
              ],
              [
                'One ticket',
                <Screen key="context" src={ticketContext} alt="A sample conversation opened beside the list" />,
              ],
              [
                'Solved',
                <Screen key="resolved" src={ticketResolved} alt="The same sample ticket marked as resolved" />,
              ],
            ]}
          />
          <p className="note">
            <SiteText entry="home-tickethacker" name="note" />
          </p>
        </div>
      </div>
    </section>
  );
}

export default function Projects() {
  return (
    <>
      <section className="field work" id="projects" aria-labelledby="work-title">
        <div className="wrap">
          <div className="intro">
            <h2 id="work-title">
              <SiteText entry="home-projects" name="title" />
            </h2>
            <p>
              <SiteText entry="home-projects" name="intro" />
            </p>
          </div>
          <RaizHost />
        </div>
      </section>
      <section className="duo" aria-label="Two tools">
        <Slope kinds={['red', 'white', 'blue']} />
        <CloudCostMcp />
        <LlmLint />
      </section>
      <LandingZone />
      <TicketHacker />
    </>
  );
}
