import { expect, test, type Locator, type Page } from '@playwright/test';
import { shown } from './helpers';

const COMPONENTS = [
  'Panel',
  'Card',
  'PillButton',
  'IconButton',
  'Avatar',
  'Badge',
  'Tabs',
  'ListCard',
  'Fields',
  'Menu',
  'Dialog',
  'ConfirmDialog',
  'EmptyState',
  'ListDetail',
  'StageBar',
];

test('the showcase renders every shared component', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/ui-kit');
  for (const name of COMPONENTS) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  // The Rapid Tech look's own pieces: the pale-blue button and the badge tones.
  await expect(page.getByRole('button', { name: 'Soft', exact: true })).toBeVisible();
  for (const tone of ['Brand', 'Good', 'Attention']) {
    await expect(page.getByText(tone, { exact: true })).toBeVisible();
  }

  await page.screenshot({
    path: `test-results/ui-kit-${testInfo.project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test('ListDetail shows list and detail side by side, or one at a time on a phone', async ({
  page,
}, testInfo) => {
  await page.goto('/ui-kit');
  const phone = testInfo.project.name === 'phone';

  // Nothing chosen: a phone shows the list alone.
  const idle = page.getByTestId('list-detail-idle');
  await expect(idle.getByText('Sample list')).toBeVisible();
  await expect(idle.getByText('Choose a sample')).toBeVisible({ visible: !phone });
  await expect(idle.getByRole('link', { name: 'All samples' })).toBeHidden();

  // A record chosen: a phone shows the detail alone, under the back link.
  const chosen = page.getByTestId('list-detail-chosen');
  await expect(chosen.getByText('Sample detail')).toBeVisible();
  await expect(chosen.getByText('Sample list')).toBeVisible({ visible: !phone });
  await expect(chosen.getByRole('link', { name: 'All samples' })).toBeVisible({ visible: phone });
});

test('the star on a required field is not read out as part of its name', async ({ page }) => {
  await page.goto('/ui-kit');
  const field = page.getByRole('textbox', { name: 'Name', exact: true });
  await expect(field).toHaveValue('Northwind Traders');
  await expect(field).toHaveAttribute('required', '');
});

test('the chart pieces show their figures without a pointer', async ({ page }) => {
  await page.goto('/ui-kit');

  // Two kinds of column: a legend names them both.
  const money = page.getByRole('figure', { name: /Invoiced and received/ });
  await expect(money.getByRole('listitem')).toHaveText(['Invoiced', 'Received']);
  // The exact figures are in a table, for whoever cannot point or cannot see.
  const table = money.getByRole('table', { name: 'Invoiced and received' });
  await expect(table).toBeHidden();
  await money.getByText('Show the figures').click();
  const december = table.getByRole('row', { name: /Dec/ });
  await expect(december.getByRole('cell')).toHaveText(['1,500.00', '1,900.00']);
  await expect(table.getByRole('columnheader')).toHaveText(['Invoiced', 'Received']);

  // One kind of column needs no legend: its title says what it is.
  const weeks = page.getByRole('figure', { name: /Tasks finished/ });
  await expect(weeks.getByRole('list')).toHaveCount(0);

  const none = page.getByRole('figure', { name: /A chart with nothing in it/ });
  await expect(none).toContainText('Nothing in this period yet.');
  await expect(none.getByText('Show the figures')).toHaveCount(0);

  const kinds = page.getByRole('listitem').filter({ hasText: 'Websites & software' });
  await expect(kinds).toContainText('4');

  // The chip shows the size of the change, and says it in full to a screen reader.
  const received = page
    .locator('div')
    .filter({ has: page.getByText('Received this month', { exact: true }) })
    .last();
  await expect(received.getByText('8%', { exact: true })).toBeVisible();
  await expect(received).toContainText('8% less than the same days of last month');
  await expect(
    page.getByRole('link', {
      name: /Tasks finished this month 12\s+12% more than the same days of last month/,
    }),
  ).toBeVisible();
  const invoiced = page
    .locator('div')
    .filter({ has: page.getByText('Invoiced this month', { exact: true }) })
    .last();
  await expect(invoiced.getByText('Same', { exact: true })).toBeVisible();
  await expect(invoiced).toContainText('the same as the same days of last month');
});

test('a chart draws one bubble for each task, and a smaller one for a part', async ({ page }) => {
  await page.goto('/ui-kit');
  const weeks = page.getByRole('figure', { name: /Tasks finished/ }).locator('[data-column]');
  await expect(weeks).toHaveCount(12);
  const drawn = await weeks.evaluateAll((columns) =>
    columns.map((column) => column.querySelectorAll('circle').length),
  );
  expect(drawn).toEqual([2, 4, 3, 7, 5, 0, 6, 4, 9, 5, 3, 4]);

  // December at 250.00 a bubble: 1,500.00 invoiced is six, 1,900.00 received is seven and a part.
  const december = page
    .getByRole('figure', { name: /Invoiced and received/ })
    .locator('[data-column]')
    .last()
    .locator('svg');
  const widths = await december.evaluateAll((kinds) =>
    kinds.map((kind) =>
      [...kind.querySelectorAll('circle')].map((bubble) => bubble.getBoundingClientRect().width),
    ),
  );
  expect(widths.map((kind) => kind.length)).toEqual([6, 8]);
  for (const width of widths[0]) expect(width).toBeGreaterThan(8);
  const received = widths[1];
  expect(received[7]).toBeLessThan(received[6] * 0.8);

  // The two kinds differ by more than their colour: what was only invoiced is outlined.
  const outline = (kind: number) =>
    december
      .nth(kind)
      .locator('circle')
      .first()
      .evaluate((bubble) => getComputedStyle(bubble).stroke);
  expect(await outline(0)).not.toBe('none');
  expect(await outline(1)).toBe('none');
});

test('a chart says what one bubble stands for, unless that is simply one', async ({ page }) => {
  await page.goto('/ui-kit');
  const key = (chart: RegExp) => page.getByRole('figure', { name: chart }).getByText(/1 bubble =/);
  await expect(key(/Invoiced and received/)).toHaveText('1 bubble = 250');
  // Twenty-nine leads would be a column of fifteen at two a bubble: too tall, so five.
  await expect(key(/Leads added/)).toHaveText('1 bubble = 5');
  await expect(key(/Tasks finished/)).toHaveCount(0);
  await expect(key(/A chart with nothing in it/)).toHaveCount(0);
});

// What two of the sample money chart's months say when they are read.
const AUGUST = /^Invoiced\s*2,400\.00\s*Received\s*1,800\.00$/;
const OCTOBER = /^Invoiced\s*0\.00\s*Received\s*600\.00$/;

test('pointing at a column, or tapping it, shows its exact figures', async ({ page }, testInfo) => {
  const phone = testInfo.project.name === 'phone';
  await page.goto('/ui-kit');
  const chart = page.getByRole('figure', { name: /Invoiced and received/ });
  const plot = chart.getByRole('slider', { name: 'Invoiced and received' });
  const columns = chart.locator('[data-column]');
  const reading = chart.locator('[data-reading]');
  await expect(columns).toHaveCount(6);
  await expect(reading).toHaveCount(0);

  /** At the top of the chart, above the month's own bubbles: its whole height counts. */
  const pointAt = async (month: number) => {
    const box = await plot.boundingBox();
    if (!box) throw new Error('The chart is not on the screen.');
    const position = { x: (box.width * (month + 0.5)) / 6, y: 4 };
    if (phone) await plot.tap({ position });
    else await plot.hover({ position });
  };
  const strength = (month: number) =>
    columns.nth(month).evaluate((column) => Number(getComputedStyle(column).opacity));

  // Just after the page opens, the chart may not be listening yet.
  await expect(async () => {
    await page.mouse.move(0, 0);
    await pointAt(5);
    await expect(reading).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(reading).toHaveText(/^Invoiced\s*1,500\.00\s*Received\s*1,900\.00$/);
  // Its place on the scale is written there, and the other months step back.
  await expect(chart.getByText('1.9K', { exact: true })).toBeVisible();
  await expect.poll(() => strength(0)).toBeLessThan(0.5);
  await expect.poll(() => strength(5)).toBe(1);

  // Nothing was invoiced in October, and it says that too.
  await pointAt(3);
  await expect(reading).toHaveText(OCTOBER);
  await expect.poll(() => strength(3)).toBe(1);

  // One chart at a time: the next one's figures take the place of this one's.
  const next = page.getByRole('slider', { name: 'Leads added' });
  if (phone) await next.tap();
  else await next.hover();
  await expect(page.getByRole('figure', { name: /Leads added/ }).locator('[data-reading]')).toBeVisible();
  await expect(reading).toHaveCount(0);
  await pointAt(3);
  await expect(page.locator('[data-reading]')).toHaveCount(1);
  await expect(reading).toHaveText(OCTOBER);

  if (phone) await page.getByRole('heading', { name: 'Charts', exact: true }).tap();
  else await page.mouse.move(0, 0);
  await expect(reading).toHaveCount(0);
  await expect.poll(() => strength(0)).toBe(1);
});

/** The sample money chart, scrolled into view and listening, with nothing picked. */
async function moneyChart(page: Page) {
  await page.goto('/ui-kit');
  const chart = page.getByRole('figure', { name: /Invoiced and received/ });
  const plot = chart.getByRole('slider');
  const reading = chart.locator('[data-reading]');
  await expect(async () => {
    await plot.press('End');
    await expect(reading).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await plot.press('Escape');
  await plot.blur();
  await expect(reading).toHaveCount(0);
  return { plot, reading };
}

type Place = { x: number; y: number };

/** A place on the screen: in the middle of a month's column, halfway up the chart. */
async function placeOf(plot: Locator, month: number): Promise<Place> {
  const box = await plot.boundingBox();
  if (!box) throw new Error('The chart is not on the screen.');
  return { x: box.x + (box.width * (month + 0.5)) / 6, y: box.y + box.height / 2 };
}

/** Fingers on the phone's screen, moved bit by bit and no faster than it redraws, as real ones are. */
async function fingers(page: Page) {
  const screen = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at: Place[]) =>
    screen.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: at.map((place, id) => ({ ...place, id })),
    });
  return {
    down: (at: Place[]) => touch('touchStart', at),
    move: async (from: Place[], to: Place[]) => {
      for (let step = 1; step <= 8; step += 1) {
        const part = (one: number, other: number) => one + ((other - one) * step) / 8;
        await touch(
          'touchMove',
          from.map(({ x, y }, id) => ({ x: part(x, to[id].x), y: part(y, to[id].y) })),
        );
        await page.evaluate(() => new Promise((next) => requestAnimationFrame(next)));
      }
    },
    up: () => touch('touchEnd', []),
  };
}

test('a finger that slides or zooms the page leaves a chart alone', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'Only a phone has fingers on it.');
  const { plot, reading } = await moneyChart(page);
  const finger = await fingers(page);
  // Counts every time a chart shows its figures, however briefly.
  await page.evaluate(() => {
    document.body.dataset.shown = '0';
    new MutationObserver((changes) => {
      const cards = changes
        .flatMap(({ addedNodes }) => [...addedNodes])
        .filter((node) => node instanceof Element && node.matches('[data-reading]'));
      document.body.dataset.shown = String(Number(document.body.dataset.shown) + cards.length);
    }).observe(document.body, { childList: true, subtree: true });
  });
  // Up or down, and as a hand does it: a little to the side first. A short slide
  // would only fold the browser's own bar in or out, as on a real phone.
  const slidePage = async (by: number) => {
    const before = await page.evaluate(() => window.scrollY);
    const from = await placeOf(plot, 1);
    const aside = { x: from.x + 10, y: from.y + 2 };
    await finger.down([from]);
    await finger.move([from], [aside]);
    await finger.move([aside], [{ x: aside.x, y: from.y + by }]);
    await finger.up();
    await expect
      .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - before))
      .toBeGreaterThan(50);
  };

  await slidePage(240);
  await expect(page.locator('body')).toHaveAttribute('data-shown', '0');

  // Nor does it take away what a tap has picked.
  const october = await placeOf(plot, 3);
  await page.touchscreen.tap(october.x, october.y);
  await expect(reading).toHaveText(OCTOBER);
  await slidePage(-240);
  await expect(reading).toHaveText(OCTOBER);

  // Two fingers moving apart enlarge the page, on a chart as anywhere else.
  const { x, y } = await placeOf(plot, 2);
  const apart = (by: number) => [{ x: x - by, y }, { x: x + by, y }];
  await finger.down(apart(20));
  await finger.move(apart(20), apart(90));
  await finger.up();
  await expect.poll(() => page.evaluate(() => window.visualViewport?.scale)).toBeGreaterThan(1.5);
  await expect(reading).toHaveText(OCTOBER);
  await expect(page.locator('body')).toHaveAttribute('data-shown', '1');
});

test('a finger sliding along a chart reads one column after another', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'Only a phone has fingers on it.');
  const { plot, reading } = await moneyChart(page);
  const finger = await fingers(page);
  const [july, august, october] = [
    await placeOf(plot, 0),
    await placeOf(plot, 1),
    await placeOf(plot, 3),
  ];

  await finger.down([july]);
  await finger.move([july], [august]);
  await expect(reading).toHaveText(AUGUST);
  await finger.move([august], [october]);
  await expect(reading).toHaveText(OCTOBER);
  // It stays when the finger is lifted, until the next tap somewhere else.
  await finger.up();
  await expect(reading).toHaveText(OCTOBER);
  await page.getByRole('heading', { name: 'Charts', exact: true }).tap();
  await expect(reading).toHaveCount(0);
});

test('a column picked with a stylus stays when the stylus is taken away', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'One size is enough.');
  const { plot, reading } = await moneyChart(page);
  const screen = await page.context().newCDPSession(page);
  const pen = (type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', at: Place) =>
    screen.send('Input.dispatchMouseEvent', {
      type,
      ...at,
      pointerType: 'pen',
      ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }),
    });
  const tap = async (at: Place) => {
    await pen('mouseMoved', at);
    await pen('mousePressed', at);
    await pen('mouseReleased', at);
  };

  await tap(await placeOf(plot, 1));
  await expect(reading).toHaveText(AUGUST);
  await pen('mouseMoved', { x: 1, y: 1 });
  await expect(reading).toHaveText(AUGUST);
  await tap({ x: 1, y: 1 });
  await expect(reading).toHaveCount(0);
});

test('a mouse passing over a chart does not lose the place of the arrow keys', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'A phone has no mouse.');
  const { plot, reading } = await moneyChart(page);
  await page.getByText('Show the figures').first().focus();
  await page.keyboard.press('Shift+Tab');
  await expect(plot).toBeFocused();
  await page.keyboard.press('Home');
  const { x, y } = await placeOf(plot, 3);
  await page.mouse.move(x, y);
  await expect(reading).toHaveText(OCTOBER);
  await page.mouse.move(0, 0);
  // The keys go on from the column that is shown.
  await expect(reading).toHaveText(OCTOBER);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(reading).toHaveText(AUGUST);

  // What a click picked goes with the mouse, and the keys start at the latest month.
  await plot.blur();
  await page.mouse.click(x, y);
  await expect(reading).toHaveText(OCTOBER);
  await page.mouse.move(0, 0);
  await expect(reading).toHaveCount(0);
  await page.keyboard.press('ArrowLeft');
  await expect(plot).toHaveAttribute('aria-valuenow', '5');
  await expect(reading).toBeVisible();
});

test('reading one column leaves the rest of the chart readable', async ({ page }, testInfo) => {
  await page.goto('/ui-kit');
  const money = page.getByRole('figure', { name: /Invoiced and received/ });
  const plot = money.getByRole('slider');
  const legend = money.getByRole('list');
  const written = (text: string) => shown(money.getByText(text, { exact: true }));
  await expect(written('2K')).toHaveCount(1);
  await expect(async () => {
    await plot.press('End');
    await expect(money.locator('[data-reading]')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });

  // December's 1.9K is written on the scale all but where 2K was, which makes way for it.
  await expect(written('1.9K')).toHaveCount(1);
  await expect(written('2K')).toHaveCount(0);
  await expect(written('1K')).toHaveCount(1);
  // On a phone the figures stand where the legend was, and say themselves which kind is which.
  if (testInfo.project.name === 'phone') await expect(legend).toBeHidden();
  else await expect(legend).toBeVisible();
  await plot.press('Escape');
  await expect(written('2K')).toHaveCount(1);
  await expect(legend).toBeVisible();

  // What is written over the tallest and the latest week does not fade with their bubbles.
  const weeks = page.getByRole('figure', { name: /Tasks finished/ });
  await weeks.getByRole('slider').press('Home');
  await expect(weeks.locator('[data-reading]')).toBeVisible();
  for (const figure of ['9', '4']) {
    const faded = await shown(weeks.getByText(figure, { exact: true })).evaluate((text) => {
      let strength = 1;
      for (let node: Element | null = text; node; node = node.parentElement) {
        strength *= Number(getComputedStyle(node).opacity);
      }
      return strength < 1;
    });
    expect(faded, `the ${figure} over its column`).toBe(false);
  }
});

test('the arrow keys read a chart column by column', async ({ page }) => {
  await page.goto('/ui-kit');
  const chart = page.getByRole('figure', { name: /Invoiced and received/ });
  const plot = chart.getByRole('slider', { name: 'Invoiced and received' });
  const reading = chart.locator('[data-reading]');
  const december = 'Dec: Invoiced 1,500.00, Received 1,900.00';
  // A screen reader is told the latest month before any key is pressed.
  await expect(plot).toHaveAttribute('aria-valuetext', december);

  // One step back from the table under the chart.
  await expect(async () => {
    await chart.getByText('Show the figures').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(reading).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(plot).toBeFocused();
  await expect(plot).toHaveCSS('outline-style', 'solid');
  await expect(reading).toContainText('1,900.00');

  const july = 'Jul: Invoiced 1,200.00, Received 900.00';
  for (const [key, says] of [
    ['ArrowLeft', 'Nov: Invoiced 3,000.00, Received 1,500.00'],
    ['Home', july],
    // There is nothing before the first month, nor after the last.
    ['ArrowLeft', july],
    ['ArrowRight', 'Aug: Invoiced 2,400.00, Received 1,800.00'],
    ['End', december],
    ['ArrowRight', december],
  ]) {
    await page.keyboard.press(key);
    await expect(plot).toHaveAttribute('aria-valuetext', says);
  }

  await page.keyboard.press('Escape');
  await expect(reading).toHaveCount(0);
});
