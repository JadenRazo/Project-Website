// Checks the built home page: complete without JavaScript, taken over by React without a fault, and toys that keep
// their marbles whatever happens to the window. Start `npm run preview -- --host 127.0.0.1 --port 4190` in frontend/
// first. ENGINE=webkit or ENGINE=firefox runs the same checks in the other browsers.
import assert from "node:assert/strict";

const engines = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const { default: AxeBuilder } = await import(
  process.env.AXE_MODULE || "@axe-core/playwright"
);
const engine = process.env.ENGINE || "chromium";
const base = process.env.PREVIEW_URL || "http://127.0.0.1:4190";
const browser = await engines[engine].launch({
  args:
    engine === "chromium" ? ["--no-sandbox", "--disable-dev-shm-usage"] : [],
});

/** Opens the page with a made-up backend and collects every error. */
async function open(
  path,
  { width = 1440, height = 900, answer, before, waitUntil, ...more } = {},
) {
  const context = await browser.newContext({
    viewport: { width, height },
    ...more,
  });
  const page = await context.newPage();
  const errors = [];
  const sent = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    // The other pages report their made-up backend, and that is not the question here.
    if (
      message.type() === "error" &&
      new URL(page.url()).pathname === "/" &&
      !/status of 5\d\d/.test(message.text())
    )
      errors.push(message.text());
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const contact = request.url().endsWith("/api/v1/contact");
    if (contact) sent.push(request.postDataJSON());
    const { status = 200, body = {}, wait } = (contact && answer?.()) || {};
    if (wait) await wait;
    return route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
  if (before) await before(page);
  await page.goto(base + path, { waitUntil });
  return { page, errors, sent, close: () => context.close() };
}
const toEnd = (page) =>
  page.evaluate(() =>
    scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
const pit = (page) =>
  page.evaluate(() => {
    const box = document
      .querySelector("[data-toy=pit]")
      .getBoundingClientRect();
    const foot = document.querySelector(".foot").getBoundingClientRect();
    const marbles = [...document.querySelectorAll("[data-toy=pit] .balls .m")]
      .filter((marble) => marble.style.visibility !== "hidden")
      .map((marble) => {
        // A turned square is wider than the round marble in it, so this looks from the middle.
        const { left, top, width, height } = marble.getBoundingClientRect();
        return [left + width / 2, top + height / 2, marble.offsetWidth / 2];
      });
    return {
      inside: marbles.filter(
        ([x, y, r]) =>
          y + r <= box.bottom + 4 &&
          x - r >= box.left - 4 &&
          x + r <= box.right + 4,
      ).length,
      all: marbles.length,
      belowTheFooter:
        document.documentElement.scrollHeight -
        Math.round(foot.bottom + scrollY),
    };
  });

/** Every marble has left the pipe, and none has gone missing. */
async function full(page) {
  const many = await page.evaluate(() =>
    Math.round(
      Math.min(
        60,
        Math.max(26, document.querySelector("[data-toy=pit]").clientWidth / 22),
      ),
    ),
  );
  await toEnd(page);
  await page.waitForFunction(
    (many) =>
      [...document.querySelectorAll("[data-toy=pit] .balls .m")].filter(
        (marble) => marble.style.visibility !== "hidden",
      ).length === many,
    many,
    { timeout: 30000 },
  );
  await page.waitForTimeout(1500);
  await toEnd(page);
  const now = await pit(page);
  const { width } = page.viewportSize();
  assert.deepEqual(
    [now.inside, now.all],
    [many, many],
    `${width}: ${JSON.stringify(now)}`,
  );
  assert.ok(now.belowTheFooter <= 1, `${width}: ${JSON.stringify(now)}`);
}

const checks = {
  async "every width fits, and the icons keep their size"() {
    const { page, errors, close } = await open("/", {
      reducedMotion: "reduce",
    });
    for (const width of [320, 375, 430, 700, 768, 999, 1024, 1440, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      // Safari lays the page out a moment after the window has changed. A page that is really too wide stays so.
      await page
        .waitForFunction(
          (width) => document.documentElement.scrollWidth === width,
          width,
          { timeout: 3000 },
        )
        .catch(() => {});
      const found = await page.evaluate(() => ({
        wide: document.documentElement.scrollWidth,
        icons: [...document.querySelectorAll(".rule > svg")].map((icon) => {
          const { width, height } = icon.getBoundingClientRect();
          return [Math.round(width), Math.round(height)];
        }),
        cut: [...document.querySelectorAll(".top a, .top button")]
          .filter((item) => {
            const { left, right, width } = item.getBoundingClientRect();
            return width && (left < 0 || right > innerWidth);
          })
          .map((item) => item.textContent),
      }));
      assert.equal(found.wide, width, `${width}: the page scrolls sideways`);
      assert.deepEqual(found.cut, [], `${width}: the header is cut off`);
      assert.equal(found.icons.length, 4);
      for (const [wide, high] of found.icons)
        assert.ok(
          wide <= 120 && Math.abs(wide - high) < 2,
          `${width}: an icon is ${wide} x ${high}`,
        );
    }
    assert.deepEqual(errors, []);
    await close();
  },

  async "the page is complete without JavaScript"() {
    const { page, close } = await open("/", {
      javaScriptEnabled: false,
      width: 390,
    });
    const words = await page.locator("main").innerText();
    for (const name of [
      "SRE Reference App",
      "RaizHost",
      "CloudCostMCP",
      "llm-lint",
      "SRE Landing Zone",
      "TicketHacker",
      "contact@jadenrazo.dev",
    ])
      assert.ok(words.includes(name), `${name} is missing`);
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(
      await page.evaluate(() => document.fonts.check("700 20px Archivo")),
      true,
    );
    await close();
  },

  async "marbles stay in the pit when the window changes"() {
    const { page, errors, close } = await open("/", { width: 1440 });
    await full(page);
    for (const [width, height] of [
      [720, 900],
      [390, 844],
      [844, 390],
      [1200, 800],
    ]) {
      // A window that is pulled passes many widths on its way.
      const { width: from } = page.viewportSize();
      for (let step = 1; step <= 6; step++)
        await page.setViewportSize({
          width: Math.round(from + ((width - from) * step) / 6),
          height,
        });
      await full(page);
    }
    assert.deepEqual(errors, []);
    await close();
  },

  async "a knocked out machine comes back"() {
    const { page, errors, close } = await open("/");
    await page.getByRole("button", { name: "Knock out task 1" }).click();
    await page.waitForFunction(
      () => document.querySelectorAll(".steps .on").length === 1,
    );
    await page.waitForFunction(
      () =>
        /Steady again/.test(document.querySelector("[data-say]").textContent),
      {},
      { timeout: 15000 },
    );
    assert.equal(await page.locator(".steps .on").count(), 4);
    assert.equal(
      await page.getByRole("button", { name: "Knock out task 3" }).count(),
      1,
    );
    assert.deepEqual(errors, []);
    await close();
  },

  async "the scan finds the error when the file has fallen, not before"() {
    const { page, errors, close } = await open("/");
    await page.locator("[data-toy=sorter]").scrollIntoViewIfNeeded();
    await page.waitForFunction(() =>
      /file 1 of 6/.test(
        document.querySelector("[data-line=count]").textContent,
      ),
    );
    assert.equal(await page.locator("[data-line=err].wait").count(), 1);
    await page.waitForFunction(
      () => !document.querySelector("[data-line=err].wait"),
      {},
      { timeout: 15000 },
    );
    const red = await page.evaluate(() => {
      const bin = document.querySelector(".bin").getBoundingClientRect();
      const file = document
        .querySelector("[data-toy=sorter] .m.red")
        .getBoundingClientRect();
      return file.left > bin.left - 6 && file.right < bin.right + 6;
    });
    assert.ok(red, "the red file is not in the bin");
    await page.waitForFunction(
      () => !document.querySelector("[data-line=sum].wait"),
      {},
      { timeout: 15000 },
    );
    await page.locator(".bin").click();
    assert.equal(
      await page
        .getByRole("button", { name: "Explain" })
        .getAttribute("aria-pressed"),
      "true",
    );
    assert.deepEqual(errors, []);
    await close();
  },

  async "the form sends, and keeps the words when that fails"() {
    let reply = { status: 503 };
    const { page, errors, sent, close } = await open("/", {
      answer: () => reply,
      reducedMotion: "reduce",
    });
    const send = page.getByRole("button", { name: "Send message" });
    await send.click();
    assert.equal(sent.length, 0, "an empty form was sent");
    await page.getByLabel("Name").fill("Ada");
    await page.getByLabel("Email").fill("ada@example.com");
    await page.getByRole("textbox", { name: "Message" }).fill("Hello");
    await send.click();
    await page.getByText("That did not work.").waitFor();
    assert.equal(
      await page.getByRole("textbox", { name: "Message" }).inputValue(),
      "Hello",
    );
    // An answer that says no is a no, whatever its number.
    reply = { body: { success: false } };
    await send.click();
    await page.getByText("That did not work.").waitFor();
    assert.equal(
      await page.getByRole("textbox", { name: "Message" }).inputValue(),
      "Hello",
    );
    // While the message is on its way, nothing can be added that would get lost.
    let arrive;
    reply = {
      body: { success: true },
      wait: new Promise((done) => (arrive = done)),
    };
    await send.click();
    await page.waitForFunction(
      () => document.querySelector("textarea[name=message]").readOnly,
    );
    // The button says it is busy, so the test has to insist.
    await send.click({ force: true });
    arrive();
    await page.getByText("Message sent").waitFor();
    assert.equal(sent.length, 3, "the message went out twice");
    assert.equal(
      await page.getByRole("textbox", { name: "Message" }).inputValue(),
      "",
    );
    assert.deepEqual(sent.at(-1), {
      name: "Ada",
      email: "ada@example.com",
      subject: "",
      message: "Hello",
      website: "",
    });
    assert.deepEqual(errors, []);
    await close();
  },

  async "words typed before the page is awake are kept, and stay out of the address"() {
    let wake;
    const asleep = new Promise((done) => (wake = done));
    const { page, errors, close } = await open("/", {
      reducedMotion: "reduce",
      before: (page) =>
        page.route("**/assets/start-*.js", async (route) => {
          await asleep;
          await route.continue();
        }),
      waitUntil: "commit",
    });
    const name = page.getByLabel("Name");
    await name.fill("Ada");
    assert.equal(
      await page.getByRole("button", { name: "Send message" }).isDisabled(),
      true,
    );
    await name.press("Enter");
    wake();
    await page.waitForFunction(
      () => !document.querySelector("form button").disabled,
    );
    await page.getByRole("textbox", { name: "Message" }).fill("Hello");
    assert.equal(await name.inputValue(), "Ada");
    assert.equal(new URL(page.url()).search, "");
    assert.deepEqual(errors, []);
    await close();
  },

  async "messages wait in their pipes while nobody looks, and never pile up"() {
    const { page, errors, close } = await open("/");
    const inbox = page.locator("[data-toy=inbox]");
    const outside = () =>
      page.evaluate(() => {
        const toy = document.querySelector("[data-toy=inbox]");
        const box = toy.getBoundingClientRect();
        const middles = [...toy.querySelectorAll(".balls .m")]
          .filter((marble) => marble.style.visibility !== "hidden")
          .map((marble) => {
            const { left, top, width, height } = marble.getBoundingClientRect();
            return [left + width / 2 - box.left, top + height / 2 - box.top];
          });
        return {
          all: middles.length,
          lost: middles.filter(
            ([x, y]) => x < 0 || y > box.height || x > box.width,
          ),
        };
      });
    await inbox.scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () => document.querySelector("[data-toy=inbox] .balls .m"),
      {},
      { timeout: 15000 },
    );
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(3500);
    await inbox.scrollIntoViewIfNeeded();
    await page.waitForTimeout(5000);
    let now = await outside();
    assert.ok(now.all >= 6, JSON.stringify(now));
    assert.deepEqual(now.lost, []);
    // And somebody who presses a pipe as fast as they can.
    await page.evaluate(() => {
      const [pipe] = document.querySelectorAll("[data-toy=inbox] [data-send]");
      for (let i = 0; i < 14; i++) pipe.click();
    });
    await page.waitForTimeout(4000);
    now = await outside();
    assert.deepEqual(now.lost, []);
    assert.deepEqual(errors, []);
    await close();
  },

  async "a shaken tray keeps its marbles, with and without movement"() {
    await Promise.all(
      ["no-preference", "reduce"].map(async (reducedMotion) => {
        const { page, errors, close } = await open("/", {
          width: 390,
          height: 844,
          reducedMotion,
        });
        const shake = page.locator("[data-shake]");
        await shake.scrollIntoViewIfNeeded();
        await page.waitForTimeout(1000);
        const rooms = () =>
          page.evaluate(() =>
            [...document.querySelectorAll("[data-toy=tray] [data-kind]")].map(
              (room) => {
                const box = room.querySelector("b").getBoundingClientRect();
                return [
                  ...document.querySelectorAll("[data-toy=tray] .balls .m"),
                ].filter((marble) => {
                  const { left, top, width, height } =
                    marble.getBoundingClientRect();
                  const x = left + width / 2;
                  const y = top + height / 2;
                  return (
                    x > box.left &&
                    x < box.right &&
                    y > box.top &&
                    y < box.bottom
                  );
                }).length;
              },
            ),
          );
        const before = await rooms();
        await shake.evaluate((button) => {
          for (let i = 0; i < 10; i++) button.click();
        });
        await page
          .getByText("still in its own room")
          .waitFor({ state: "attached" });
        await page.waitForTimeout(3000);
        assert.ok(before.every(Boolean), before.join());
        assert.deepEqual(await rooms(), before, reducedMotion);
        assert.deepEqual(errors, []);
        await close();
      }),
    );
  },

  async "another page says so when its script does not arrive"() {
    const lost = await open("/projects", {
      before: (page) =>
        page.route("**/assets/startApp-*.js", (route) => route.abort()),
    });
    await lost.page.getByText("This page did not load.").waitFor();
    assert.equal(
      await lost.page.getByRole("link", { name: "open the home page" }).count(),
      1,
    );
    await lost.close();
    // A slash at the end is the same page.
    const { page, close } = await open("/projects/");
    await page.locator(".film-card").first().waitFor();
    assert.equal(await page.locator("#home-style").count(), 0);
    await close();
  },

  async "day and night hold on the other pages, and the pages do not mix"() {
    const { page, errors, close } = await open("/", { colorScheme: "light" });
    await page
      .getByRole("button", { name: "Switch between day and night" })
      .click();
    assert.equal(await page.locator("html").getAttribute("data-look"), "dark");
    await page.goto(`${base}/about`);
    await page.locator("#main-content h1, #main-content h2").first().waitFor();
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    assert.equal(await page.locator("#home-style, .hero, .pit").count(), 0);
    await page.goto(base);
    assert.equal(await page.locator("html").getAttribute("data-look"), "dark");
    assert.deepEqual(errors, []);
    await close();
  },

  async "nothing stands in the way of a screen reader or the keyboard"() {
    for (const [width, colorScheme] of [
      [390, "light"],
      [1440, "dark"],
    ]) {
      const { page, close } = await open("/", {
        width,
        colorScheme,
        reducedMotion: "reduce",
      });
      await page.waitForLoadState("networkidle");
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      assert.deepEqual(
        violations.map(({ id, nodes }) => [
          id,
          nodes.map(({ target }) => target),
        ]),
        [],
        `${width} ${colorScheme}`,
      );
      await page.keyboard.press("Tab");
      assert.equal(
        await page.evaluate(() => document.activeElement.textContent),
        "Skip to the work",
      );
      await close();
    }
  },
  async "a guest in a card says it is awake, opens by day and keeps links out of the frame"() {
    const counted = [];
    const { page, errors, close } = await open("/card", {
      colorScheme: "dark",
      before: async (page) => {
        page.on("request", (request) => {
          if (request.url().includes("/visitor/")) counted.push(request.url());
        });
        await page.route("**/card", (route) =>
          route.fulfill({
            contentType: "text/html",
            body: `<script>addEventListener("message", (event) => { document.title = event.data; });</script>
              <iframe src="${base}/" style="width:1200px;height:800px"></iframe>`,
          }),
        );
      },
    });
    await page.waitForFunction(() => document.title === "home:awake");
    const guest = page.frames().find((frame) => frame !== page.mainFrame());
    assert.equal(
      await guest.evaluate(() => document.documentElement.dataset.look),
      "light",
    );
    await guest.locator('.btn[href="#projects"]').click();
    const [tab] = await Promise.all([
      page.context().waitForEvent("page"),
      guest.locator('a[href="/about"]').first().click(),
    ]);
    assert.equal(new URL(tab.url() === "about:blank" ? base + "/about" : tab.url()).pathname, "/about");
    assert.equal(page.context().pages().length, 2, "a link inside the page opened a tab");
    assert.equal(new URL(guest.url()).pathname, "/");
    await page.waitForTimeout(4500);
    assert.deepEqual(counted, []);
    assert.deepEqual(errors, []);
    await close();
  },
};

const only = process.argv.slice(2);
let failed = 0;
await Promise.all(
  Object.entries(checks)
    .filter(
      ([name]) => !only.length || only.some((word) => name.includes(word)),
    )
    .map(async ([name, check]) => {
      try {
        await check();
        console.log(`ok    ${name}`);
      } catch (error) {
        failed++;
        console.log(`FAIL  ${name}\n      ${error.message}`);
      }
    }),
);
await browser.close();
if (failed) process.exitCode = 1;
