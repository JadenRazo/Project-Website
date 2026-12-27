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
  { width = 1440, height = 900, answer, ...more } = {},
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
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const contact = request.url().endsWith("/api/v1/contact");
    if (contact) sent.push(request.postDataJSON());
    return route.fulfill({
      status: (contact && answer?.()) || 200,
      contentType: "application/json",
      body: "{}",
    });
  });
  await page.goto(base + path);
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
    let status = 503;
    const { page, errors, sent, close } = await open("/", {
      answer: () => status,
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
    status = 200;
    await send.click();
    await page.getByText("Message sent").waitFor();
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
