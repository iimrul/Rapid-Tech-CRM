import type { Page } from '@playwright/test';

// Does a screen fit? Measured in the browser at a given width, so a test can
// say what is wrong and by how much.

/** Phones from narrow to usual; a tablet upright, small and usual laptops, a desktop. */
export const WIDTHS = { phone: [360, 412], desktop: [768, 1024, 1280, 1440] };

/**
 * What does not fit at this width: the page or its scrolling area wider than
 * the screen, labels under a chart running into each other, and (when
 * `tables` is asked for) a table that has to be slid sideways inside its card.
 * From 768px up the scrolling area is its own box, so the page alone would
 * never show a fault there.
 */
export async function misfits(page: Page, width: number, tables: boolean): Promise<string[]> {
  await page.setViewportSize({ width, height: 900 });
  return page.evaluate(
    ({ width, tables }) => {
      const found: string[] = [];
      const over = (box: Element, name: string) => {
        const by = box.scrollWidth - box.clientWidth;
        if (by > 0) found.push(`at ${width}px ${name} is ${by}px too wide`);
      };
      over(document.documentElement, 'the page');
      const main = document.querySelector('main');
      if (main) over(main, 'the scrolling area');
      if (tables) {
        document.querySelectorAll('.overflow-x-auto').forEach((box) => over(box, 'a table'));
      }
      document.querySelectorAll('[data-axis-labels]').forEach((row) => {
        const shown = [...row.children]
          .map((cell) => cell.firstElementChild ?? cell)
          .filter((label) => getComputedStyle(label).visibility !== 'hidden')
          .map((label) => ({ text: label.textContent, box: label.getBoundingClientRect() }));
        shown.forEach(({ text, box }, at) => {
          const before = shown[at - 1];
          if (before && box.left - before.box.right < 2) {
            found.push(`at ${width}px the labels "${before.text}" and "${text}" run together`);
          }
        });
      });
      return found;
    },
    { width, tables },
  );
}
