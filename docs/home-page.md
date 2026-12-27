# Home page

The home page is one long marble run. Each part of it is a small machine that
shows what the text beside it says: four tasks that catch a knocked out one, a
bridge that stays open while its deck changes, a scale of 730 marbles, a sorter
with a red file, a tray that never tips, and a heap that sorts itself. The
machines are illustrations. Every claim about a project is in the text and is
backed by its repository or its film on `/projects`.

## Where things are

| Part | Place |
| --- | --- |
| Page, in the order of the sections | `frontend/src/home/Home.tsx`, `Hero.tsx`, `Projects.tsx`, `Approach.tsx`, `Contact.tsx` |
| How marbles move | `frontend/src/home/physics.ts` (no DOM, runs in Node) |
| What a machine does on the page | `frontend/src/home/toys.ts`, drawn through `stage.ts` |
| Styles, day and night | `frontend/src/home/home.css`, `look.ts` |
| Words | `raizhost/content.json`, declared in `raizhost/content-map.json` |

## How it is delivered

One `index.html` answers every address. `npm run build` renders the home page
into it, so the page is complete without JavaScript, and React takes it over
afterwards. A short script in the head removes the home page again on every
other address and opens the site's normal app there. The two never share a page:
moving between them loads the document anew. The build stops when a style of the
other pages, the 3D library or the animation library would reach the home page.

The opening picture is calculated once. After a change to `physics.ts`, run
`npm run home:first-picture` in `frontend/`, or the marbles jump when the page
wakes up.

## Rules for the machines

- Only `transform` and `opacity` change while something moves.
- A machine runs only while it is in view and the tab is open.
- Reduced motion shows the finished state and still answers every button.
- Marbles are kept: when the window changes its width, the pit at the end
  empties and fills again at the new size.
- Every machine that does something works with the keyboard and says its result in
  words. The pit at the bottom is only for play and is hidden from screen readers.

## Inside raizhost.com

raizhost.com can open this page inside a card, so its visitors can use the machines
there. `frontend/src/home/guest.ts` tells that page when this one is awake and opens
links in a new tab. Such a page opens by day and is not counted as a visit. Which
sites may do this is decided by the `frame-ancestors` header in CloudFront.

## Editing

The owner's editor runs the same page in its preview. Texts update while typing,
and sections can be moved or taken out. The font, text width and spacing from the
design settings apply here; the colours apply to the other pages only, because
the home page has its own two palettes.

## Checks

```sh
# In frontend/, after `npm run build`:
npm run preview -- --host 127.0.0.1 --port 4190
# In scripts/project-media/:
node verify-home.mjs                  # Chromium
ENGINE=webkit node verify-home.mjs    # Safari's engine
ENGINE=firefox node verify-home.mjs
node verify-home.mjs marbles          # only the checks with this word
```

They cover nine widths, the page without JavaScript and before it is awake,
another page whose script does not arrive, marbles that stay in the pit through
four window changes, the machines, the form with a failed and a good answer, day
and night, and accessibility. The pull request workflow runs them in Chromium. Even movement on a fast screen still needs a real browser window.
