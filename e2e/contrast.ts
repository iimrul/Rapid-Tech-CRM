import type { Page } from '@playwright/test';

/** A piece of text that does not stand out enough from what is behind it. */
export type FaintText = {
  text: string;
  /** The text's colour and what is behind it, as "rgb(r, g, b)". */
  color: string;
  on: string;
  /** Their contrast: 1 (the same colour) to 21 (black on white). */
  ratio: number;
  /** The element, as "tag.class class…", to find it by. */
  where: string;
};

/**
 * Every piece of text on the page that is too faint to read comfortably: a
 * contrast under 4.5 to 1 with what is behind it, or under 3 to 1 for large
 * text (the WCAG AA limits).
 *
 * "What is behind it" is worked out as the browser paints it: the element's
 * own background and those of the elements around it, see-through ones mixed
 * with what they sit on. A colour wash counts as each of its colours, and the
 * worst one decides. What is typed in a form field counts, and so does the
 * grey hint in an empty one. Text that is dimmed on purpose (a switched-off
 * button) is left out, and so is text only a screen reader gets.
 *
 * `knownPairs` names colour pairs ("rgb(…) on rgb(…)") to leave out: ones
 * that are already known and are reported somewhere else.
 */
export function unreadableText(page: Page, knownPairs: readonly string[] = []): Promise<FaintText[]> {
  return page.evaluate((leaveOut) => {
    type Rgb = [number, number, number];
    type Rgba = [number, number, number, number];

    // Colours come back from the browser in several notations (Tailwind's
    // mixed colours as "oklab(…)"), so each is painted on one pixel and read.
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const pixel = canvas.getContext('2d', { willReadFrequently: true });
    if (!pixel) throw new Error('This browser has no 2D canvas.');
    const known = new Map<string, Rgba>();
    const read = (css: string): Rgba => {
      let colour = known.get(css);
      if (!colour) {
        pixel.clearRect(0, 0, 1, 1);
        pixel.fillStyle = 'rgba(0, 0, 0, 0)';
        pixel.fillStyle = css;
        pixel.fillRect(0, 0, 1, 1);
        const [red, green, blue, alpha] = pixel.getImageData(0, 0, 1, 1).data;
        colour = [red, green, blue, alpha / 255];
        known.set(css, colour);
      }
      return colour;
    };

    const over = (top: Rgba, under: Rgb): Rgb => [
      top[0] * top[3] + under[0] * (1 - top[3]),
      top[1] * top[3] + under[1] * (1 - top[3]),
      top[2] * top[3] + under[2] * (1 - top[3]),
    ];
    const luminance = (colour: Rgb): number => {
      const [red, green, blue] = colour.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const contrast = (one: Rgb, other: Rgb): number => {
      const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    };
    const show = (colour: Rgb): string => `rgb(${colour.map((channel) => Math.round(channel)).join(', ')})`;

    /** What can be behind an element's text: one colour, or one per colour of a wash. */
    function behind(element: Element): Rgb[] {
      // From the text outwards: each layer is one colour, or a wash's colours.
      const layers: Rgba[][] = [];
      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        // An element's picture is painted over its plain colour.
        const wash = style.backgroundImage.includes('gradient(')
          ? (style.backgroundImage.match(/(?:rgba?|oklab|oklch|lab|lch|color)\([^()]*\)|#[0-9a-f]{3,8}\b/gi) ?? [])
          : [];
        if (wash.length > 0) {
          const stops = wash.map(read);
          layers.push(stops);
          if (stops.every((stop) => stop[3] >= 0.999)) break;
        }
        const colour = read(style.backgroundColor);
        if (colour[3] > 0) layers.push([colour]);
        if (colour[3] >= 0.999) break;
      }
      let under: Rgb[] = [[255, 255, 255]];
      for (const layer of layers.reverse()) {
        const mixed = layer.flatMap((top) => under.map((below) => over(top, below)));
        under = [...new Map(mixed.map((colour) => [show(colour), colour])).values()];
      }
      return under;
    }

    /** Dimmed on purpose, itself or through something around it. */
    function dimmed(element: Element): boolean {
      for (let node: Element | null = element; node; node = node.parentElement) {
        if (Number(getComputedStyle(node).opacity) < 1) return true;
      }
      return false;
    }

    /** The text an element shows itself, and the colour it is written in. */
    function written(element: Element): { text: string; color: string } | null {
      const style = getComputedStyle(element);
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        if (element instanceof HTMLInputElement && ['checkbox', 'radio', 'file', 'hidden', 'range', 'color'].includes(element.type)) {
          return null;
        }
        if (element.value !== '') return { text: element.value, color: style.color };
        if (element.placeholder !== '') {
          return { text: element.placeholder, color: getComputedStyle(element, '::placeholder').color };
        }
        return null;
      }
      if (element instanceof HTMLSelectElement) {
        const chosen = element.selectedOptions[0]?.textContent ?? '';
        return chosen.trim() === '' ? null : { text: chosen, color: style.color };
      }
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? '')
        .join(' ');
      return text.trim() === '' ? null : { text, color: style.color };
    }

    const faint: FaintText[] = [];
    const seen = new Set<string>(leaveOut);
    for (const element of document.body.querySelectorAll('*')) {
      if (['OPTION', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(element.tagName)) continue;
      const shown = written(element);
      if (!shown) continue;
      const text = shown.text.replace(/\s+/g, ' ').trim();
      if (!element.checkVisibility({ visibilityProperty: true })) continue;
      const box = element.getBoundingClientRect();
      // Text for screen readers only is clipped to a single pixel.
      if (box.width <= 1 || box.height <= 1) continue;
      if (dimmed(element)) continue;

      const style = getComputedStyle(element);
      const ink = read(shown.color);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const worst = behind(element)
        .map((backdrop) => ({ backdrop, drawn: over(ink, backdrop) }))
        .map(({ backdrop, drawn }) => ({ backdrop, drawn, ratio: contrast(drawn, backdrop) }))
        .sort((a, b) => a.ratio - b.ratio)[0];
      if (!worst || worst.ratio >= (large ? 3 : 4.5)) continue;

      // One example of each colour pair is enough to find and fix it.
      const pair = `${show(worst.drawn)} on ${show(worst.backdrop)}`;
      if (seen.has(pair)) continue;
      seen.add(pair);
      faint.push({
        text: text.slice(0, 40),
        color: show(worst.drawn),
        on: show(worst.backdrop),
        ratio: Math.round(worst.ratio * 100) / 100,
        where: `${element.tagName.toLowerCase()}.${String(element.getAttribute('class') ?? '').slice(0, 90)}`,
      });
    }
    return faint;
  }, knownPairs);
}
