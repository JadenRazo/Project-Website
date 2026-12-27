// Works out how the marbles lie when the home page opens, and writes it to src/home/first-picture.json.
// Run it again after every change to src/home/physics.ts:  npm run home:first-picture
import { writeFileSync } from 'node:fs';
import { Inbox, Marbles, Sorter } from '../src/home/physics.ts';

const round = (value, places) => +value.toFixed(places);
const settle = (world, seconds) => {
  for (let t = 0; t < seconds; t += 0.05) world.run(0.05);
  return world.balls.filter((ball) => !ball.away);
};
const lying = (ball) => ({
  x: round(ball.x, 1),
  y: round(ball.y, 1),
  r: ball.r,
  a: round(ball.a % (2 * Math.PI), 2),
  kind: ball.kind,
});
const rolling = (ball) => ({
  ...lying(ball),
  vx: round(ball.vx, 1),
  vy: round(ball.vy, 1),
  w: round(ball.w, 2),
  sorted: ball.sorted,
  to: ball.to,
  done: ball.done,
});

// The first toy after nine seconds of running, so nothing jumps when the page wakes up.
const marbles = new Marbles();
const onTheHill = settle(marbles, 9.03).filter((ball) => ball.x > -760);
const sorter = new Sorter();
sorter.load(['white', 'white', 'red', 'white', 'white', 'white']);
const inbox = new Inbox();
inbox.fill();

const picture = {
  marbles: { side: marbles.side, next: round(marbles.next, 2), balls: onTheHill.map(rolling) },
  sorter: settle(sorter, 12).map(lying),
  inbox: inbox.balls.map(lying),
};
writeFileSync(new URL('../src/home/first-picture.json', import.meta.url), `${JSON.stringify(picture, null, 2)}\n`);
console.log(
  `first picture: ${picture.marbles.balls.length} marbles, ${picture.sorter.length} files, ${picture.inbox.length} messages`,
);
