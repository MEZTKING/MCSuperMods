/**
 * The UI polish batch's measured checks (ADR 0143 D14; plan B1050): run in the page of any spec
 * against what is on screen now.
 *
 * - **Small text:** every visible text under 12 CSS pixels (computed `font-size`).
 * - **Contrast:** every visible text whose colour against the nearest opaque background behind it
 *   (semi-transparent layers composited on the way up) is under 4.5:1, or 3:1 for large text
 *   (18 px and up, or 14 px bold and up). Text with a picture (`img`, `canvas`, `video` or a
 *   `background-image`) under it before an opaque background is "over a picture": its ratio is
 *   the worse of the layers over black and over white, and it counts apart.
 * - **Focus:** {@link runFocusChecks} presses Tab through the page and, at every stop, compares the
 *   focused element (and its parent and grandparent, for `focus-within` rings) with how it looked
 *   before: an outline, or a changed box shadow or border, counts as a visible focus; a change of
 *   background alone is listed apart.
 * - **Overflow:** the page's horizontal overflow, every area that scrolls sideways, and text cut
 *   by an ellipsis.
 * - **Targets:** buttons, links, tabs, check boxes and the like under 24 by 24 CSS pixels.
 * - **Cut cards:** list items (cards) a sideways-clipping row shows only in part (Home's rails).
 * - **Ids** (D16, B1052): a visible word (in a text node or a text input's value) that reads as an
 *   id: `namespace:path` (`^[a-z0-9_.-]+:[a-z0-9_./-]+$`, with a letter on each side and no `//`,
 *   so times and links do not count) or a `snake_case/path` with a slash (both sides with a
 *   letter, not two short words such as `and/or`), outside a **More options** (`data-more-options`),
 *   a `.monaco-editor`, a `textarea`, `pre` or `code`, and anything under `[data-ids-ok]`.
 * - **Cut text with no tooltip** (D23, B1052): text cut with an ellipsis whose element and its
 *   ancestors carry no `title` and no `Tip` (`data-tip`).
 *
 * With a dialog open (`role="dialog"` or `alertdialog`), the checks but the page's overflow and the
 * focus walk look only inside the top one; the page behind it is dimmed and inert. Text inside an
 * SVG is part of a picture and is not measured.
 *
 * Every list keeps the count and up to {@link EXAMPLE_LIMIT} examples. The page code is a string
 * evaluated in the page, so this module needs no DOM types.
 */

import type { Page } from 'playwright/test';

/** How many examples each list keeps. */
export const EXAMPLE_LIMIT = 20;

/** One example of a failed check. */
export interface UiCheckExample {
  /** The nearest `data-testid` above it, then the element's tag. */
  where: string;
  /** The text (first 60 characters), or the control's accessible name. */
  text: string;
  /** Font size in CSS pixels. */
  size?: number;
  /** Contrast ratio, rounded to two places. */
  ratio?: number;
  /** Width and height in CSS pixels. */
  box?: [number, number];
  /** The colours compared, as `text on background`. */
  colours?: string;
  /** A free note (what changed on focus, how far it scrolls). */
  note?: string;
}

/** A counted list of failures with examples. */
export interface UiCheckList {
  count: number;
  examples: UiCheckExample[];
}

/** What {@link runUiChecks} measures on the page as it is now. */
export interface UiStaticChecks {
  /** The viewport in CSS pixels. */
  viewport: [number, number];
  /** `page`, or the open dialog the checks were limited to (its test id). */
  scope: string;
  /** Visible text elements measured. */
  textElements: number;
  smallText: UiCheckList;
  lowContrast: UiCheckList;
  /** Text over a picture whose worse ratio (over black or over white) fails. */
  overPicture: UiCheckList;
  /** `document.documentElement.scrollWidth - clientWidth`. */
  pageOverflowX: number;
  /** Areas that scroll sideways (their content wider than their box). */
  sidewaysScroll: UiCheckList;
  /** Text cut short with an ellipsis. */
  truncatedText: UiCheckList;
  smallTargets: UiCheckList;
  cutCards: UiCheckList;
  /** Visible words that read as ids (ADR 0143 D16). */
  idText: UiCheckList;
  /** Text cut with an ellipsis that has no `title` or tooltip (ADR 0143 D23). */
  truncatedUntitled: UiCheckList;
  /** The font sizes of visible text, CSS px to the number of elements. */
  fontSizes: Record<string, number>;
}

/** What {@link runFocusChecks} found. */
export interface UiFocusChecks {
  /** Tab stops visited. */
  stops: number;
  /** Whether the walk stopped at the limit before coming round. */
  truncated: boolean;
  /** Stops with no visible change. */
  noFocus: UiCheckList;
  /** Stops whose only change is the background colour. */
  backgroundOnly: UiCheckList;
}

const PAGE_CHECKS = String.raw`(limit, within) => {
  const doc = document;
  const view = { w: window.innerWidth, h: window.innerHeight };
  const canvas = doc.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colourCache = new Map();
  const rgba = (value) => {
    if (colourCache.has(value)) return colourCache.get(value);
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    const out = [d[0], d[1], d[2], d[3] / 255];
    colourCache.set(value, out);
    return out;
  };
  const over = (top, under) => {
    const a = top[3];
    return [
      top[0] * a + under[0] * (1 - a),
      top[1] * a + under[1] * (1 - a),
      top[2] * a + under[2] * (1 - a),
      1,
    ];
  };
  const lum = (c) => {
    const ch = (v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
  };
  const ratio = (a, b) => {
    const la = lum(a);
    const lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const where = (el) => {
    const tagged = el.closest('[data-testid]');
    const tag = el.tagName.toLowerCase();
    return tagged === null ? tag : tagged.getAttribute('data-testid') + (tagged === el ? '' : ' ' + tag);
  };
  const short = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 60);
  const list = () => ({ count: 0, examples: [] });
  const add = (l, ex) => {
    l.count += 1;
    if (l.examples.length < limit) l.examples.push(ex);
  };
  const styleCache = new Map();
  const cs = (el) => {
    let s = styleCache.get(el);
    if (s === undefined) {
      s = getComputedStyle(el);
      styleCache.set(el, s);
    }
    return s;
  };
  /** The part of el's box that is on screen, after every clipping ancestor; null when none. */
  const visibleBox = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    let box = { l: Math.max(r.left, 0), t: Math.max(r.top, 0), r: Math.min(r.right, view.w), b: Math.min(r.bottom, view.h) };
    for (let p = el.parentElement; p !== null && p !== doc.body; p = p.parentElement) {
      const s = cs(p);
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
        const pr = p.getBoundingClientRect();
        if (s.overflowX !== 'visible') { box.l = Math.max(box.l, pr.left); box.r = Math.min(box.r, pr.right); }
        if (s.overflowY !== 'visible') { box.t = Math.max(box.t, pr.top); box.b = Math.min(box.b, pr.bottom); }
      }
      if (box.r - box.l < 1 || box.b - box.t < 1) return null;
    }
    if (box.r - box.l < 1 || box.b - box.t < 1) return null;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return null;
    return box;
  };
  const pictures = [...doc.querySelectorAll('img, canvas, video')]
    .map((p) => ({ p, r: p.getBoundingClientRect() }))
    .filter((x) => x.r.width > 4 && x.r.height > 4);
  const overlaps = (a, r) => a.l < r.right && a.r > r.left && a.t < r.bottom && a.b > r.top;
  const disabled = (el) => el.closest(':disabled, [aria-disabled="true"], [data-disabled]') !== null;

  // Behind everything: the root's background, else the browser's canvas for the scheme.
  const rootBg = rgba(cs(doc.documentElement).backgroundColor);
  const canvasColour = rootBg[3] > 0.99 ? rootBg : doc.documentElement.getAttribute('data-scheme') === 'dark' ? [18, 18, 18, 1] : [255, 255, 255, 1];
  // With a dialog open, only the top dialog counts: the page behind it is dimmed and inert.
  const dialogs = [...doc.querySelectorAll('[role="dialog"], [role="alertdialog"]')].filter((d) => visibleBox(d) !== null);
  const part = within ? doc.querySelector(within) : null;
  const scope = part !== null ? part : dialogs.length > 0 ? dialogs[dialogs.length - 1] : doc.body;
  const scopeName = scope === doc.body ? 'page' : where(scope);
  const smallText = list();
  const lowContrast = list();
  const overPicture = list();
  const truncatedText = list();
  const truncatedUntitled = list();
  const idText = list();
  const idsOk = 'textarea, pre, code, .monaco-editor, [data-more-options], [data-ids-ok]';
  const letter = /[a-z]/;
  const isId = (word) => {
    const w = word.replace(/^[("'\u2018\u201c[]+|[)"'\u2019\u201d\],.;:!?]+$/g, '');
    if (w.includes('//')) return false;
    let m = /^([a-z0-9_.-]+):([a-z0-9_./-]+)$/.exec(w);
    if (m !== null) return letter.test(m[1]) && letter.test(m[2]);
    m = /^([a-z0-9_]+)\/([a-z0-9_./-]+)$/.exec(w);
    if (m === null || !letter.test(m[1]) || !letter.test(m[2])) return false;
    return !(m[1].length <= 3 && m[2].length <= 3);
  };
  const idWords = (el, value) => {
    if (el.closest(idsOk) !== null) return;
    const found = value.split(/\s+/).filter((word) => word !== '' && isId(word));
    if (found.length > 0) add(idText, { where: where(el), text: short(value), note: found.slice(0, 3).join(' ') });
  };
  for (const input of scope.querySelectorAll('input')) {
    const type = (input.getAttribute('type') ?? 'text').toLowerCase();
    if (!['text', 'search', ''].includes(type) || input.value === '') continue;
    if (visibleBox(input) === null) continue;
    idWords(input, input.value);
  }
  const fontSizes = {};
  let textElements = 0;
  const seen = new Set();
  const walker = doc.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.nodeValue === null || node.nodeValue.trim() === '') continue;
    const el = node.parentElement;
    if (el === null || seen.has(el)) continue;
    seen.add(el);
    // Text drawn inside a picture (SVG) is part of the picture.
    if (el.closest('script, style, noscript, template, title, svg') !== null) continue;
    const box = visibleBox(el);
    if (box === null) continue;
    const s = cs(el);
    textElements += 1;
    const size = parseFloat(s.fontSize);
    const key = String(Math.round(size * 10) / 10);
    fontSizes[key] = (fontSizes[key] ?? 0) + 1;
    const text = short(el.textContent ?? '');
    if (size < 11.95) add(smallText, { where: where(el), text, size });
    if (s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
      add(truncatedText, { where: where(el), text, size });
      if (el.closest('[title], [data-tip]') === null) add(truncatedUntitled, { where: where(el), text, size });
    }
    idWords(el, node.nodeValue);
    if (disabled(el)) continue;
    // Colours: the text's, its opacity, then the layers behind it up to an opaque one.
    let fg = rgba(s.color);
    let opacity = 1;
    for (let p = el; p !== null; p = p.parentElement) opacity *= parseFloat(cs(p).opacity) || 0;
    if (opacity <= 0.01) continue;
    const layers = [];
    let base = null;
    let picture = false;
    let baseEl = null;
    for (let p = el; p !== null; p = p.parentElement) {
      const ps = cs(p);
      if (ps.backgroundImage !== 'none' && ps.backgroundImage !== '') { picture = true; break; }
      const bg = rgba(ps.backgroundColor);
      if (bg[3] >= 0.995) { base = bg; baseEl = p; break; }
      if (bg[3] > 0.005) layers.push(bg);
    }
    const r = el.getBoundingClientRect();
    if (!picture) {
      for (const x of pictures) {
        if (x.p === el || el.contains(x.p) || x.p.contains(el)) continue;
        if (!overlaps(box, x.r)) continue;
        // A picture painted under the text: inside the opaque layer that is behind the text.
        if (baseEl === null || baseEl.contains(x.p)) {
          // A picture beside the text inside the same box does not count; only one that covers
          // the text's middle.
          const cx = (r.left + r.right) / 2;
          const cy = (r.top + r.bottom) / 2;
          if (cx >= x.r.left && cx <= x.r.right && cy >= x.r.top && cy <= x.r.bottom) { picture = true; break; }
        }
      }
    }
    const bold = parseInt(s.fontWeight, 10) >= 700;
    const large = size >= 17.95 || (bold && size >= 13.95);
    const need = large ? 3 : 4.5;
    const fgA = [fg[0], fg[1], fg[2], fg[3] * opacity];
    const compose = (under) => {
      let c = under;
      for (let i = layers.length - 1; i >= 0; i -= 1) c = over(layers[i], c);
      return c;
    };
    if (picture) {
      const worst = Math.min(
        ratio(over(fgA, compose([0, 0, 0, 1])), compose([0, 0, 0, 1])),
        ratio(over(fgA, compose([255, 255, 255, 1])), compose([255, 255, 255, 1])),
      );
      if (worst < need) add(overPicture, { where: where(el), text, size, ratio: Math.round(worst * 100) / 100, colours: hex(fg) + ' over a picture' + (layers.length > 0 ? ' with a ' + layers.map((l) => hex(l) + '/' + l[3].toFixed(2)).join(' + ') + ' layer' : '') });
      continue;
    }
    const bgc = compose(base ?? canvasColour);
    const value = ratio(over(fgA, bgc), bgc);
    if (value < need) add(lowContrast, { where: where(el), text, size, ratio: Math.round(value * 100) / 100, colours: hex(fg) + (fgA[3] < 0.99 ? '/' + fgA[3].toFixed(2) : '') + ' on ' + hex(bgc) });
  }

  // Overflow.
  const root = doc.documentElement;
  const pageOverflowX = Math.max(0, root.scrollWidth - root.clientWidth, doc.body.scrollWidth - doc.body.clientWidth);
  const sidewaysScroll = list();
  const cutCards = list();
  for (const el of scope.querySelectorAll('*')) {
    const s = cs(el);
    if (s.overflowX === 'visible' || s.overflowX === 'clip') continue;
    if (el.scrollWidth <= el.clientWidth + 1 || el.clientWidth < 40) continue;
    if (visibleBox(el) === null) continue;
    if (s.overflowX === 'auto' || s.overflowX === 'scroll') {
      add(sidewaysScroll, { where: where(el), text: short(el.getAttribute('aria-label') ?? ''), box: [Math.round(el.clientWidth), Math.round(el.scrollWidth)], note: 'content ' + Math.round(el.scrollWidth) + ' px in ' + Math.round(el.clientWidth) + ' px' });
    }
    // Cards (list items) the row shows in part.
    const er = el.getBoundingClientRect();
    const items = el.tagName === 'UL' || el.tagName === 'OL' ? [...el.children] : [...el.querySelectorAll(':scope > ul > li, :scope > ol > li, :scope > li')];
    for (const li of items) {
      const lr = li.getBoundingClientRect();
      if (lr.width < 40) continue;
      const inside = Math.min(lr.right, er.right) - Math.max(lr.left, er.left);
      if (inside > 1 && inside < lr.width - 1) {
        add(cutCards, { where: where(li), text: short(li.textContent ?? ''), box: [Math.round(lr.width), Math.round(lr.height)], note: Math.round(inside) + ' of ' + Math.round(lr.width) + ' px shown' });
      }
    }
  }

  // Targets.
  const smallTargets = list();
  const targets = scope.querySelectorAll('button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [role="radio"], input[type="checkbox"], input[type="radio"], select, summary');
  for (const el of targets) {
    const box = visibleBox(el);
    if (box === null) continue;
    // Links inside running text are exempt (WCAG 2.5.8).
    if (el.tagName === 'A' && el.closest('p, li') !== null && (el.closest('p, li').textContent ?? '').length > (el.textContent ?? '').length + 10) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 23.95 || r.height < 23.95) {
      add(smallTargets, { where: where(el), text: short(el.getAttribute('aria-label') ?? el.textContent ?? ''), box: [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10] });
    }
  }

  return { viewport: [view.w, view.h], scope: scopeName, textElements, smallText, lowContrast, overPicture, pageOverflowX, sidewaysScroll, truncatedText, smallTargets, cutCards, idText, truncatedUntitled, fontSizes };
}`;

/**
 * Runs the static checks (all but focus) on the page as it is now; `within` (a CSS selector)
 * limits them to one part of the page (the Studio's editor area, B1058), with `limit` examples a
 * list. A part that is not there checks the whole page or the open dialog as usual.
 */
export async function runUiChecks(
  page: Page,
  within?: string,
  limit = EXAMPLE_LIMIT,
): Promise<UiStaticChecks> {
  return (await page.evaluate(
    `(${PAGE_CHECKS})(${limit}, ${JSON.stringify(within ?? null)})`,
  )) as UiStaticChecks;
}

const FOCUS_BASELINE = `() => {
  const base = new Map();
  const snap = (el) => {
    const s = getComputedStyle(el);
    return {
      outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor : 'none',
      shadow: s.boxShadow,
      border: s.borderTopColor + ' ' + s.borderRightColor + ' ' + s.borderBottomColor + ' ' + s.borderLeftColor + ' ' + s.borderTopWidth,
      bg: s.backgroundColor,
    };
  };
  const focusables = document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]');
  for (const el of focusables) {
    for (let p = el, i = 0; p !== null && i < 3; p = p.parentElement, i += 1) {
      if (!base.has(p)) base.set(p, snap(p));
    }
  }
  window.__msmUiFocusBase = { base, snap };
  return focusables.length;
}`;

const FOCUS_STEP = String.raw`() => {
  const el = document.activeElement;
  if (el === null || el === document.body || el === document.documentElement) return { kind: 'body' };
  const store = window.__msmUiFocusBase;
  const r = el.getBoundingClientRect();
  const tagged = el.closest('[data-testid]');
  const where = tagged === null ? el.tagName.toLowerCase() : tagged.getAttribute('data-testid') + (tagged === el ? '' : ' ' + el.tagName.toLowerCase());
  const text = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (r.width < 2 || r.height < 2) return { kind: 'hidden', where, text, id: where + '|' + text };
  let shown = null;
  let bgOnly = false;
  for (let p = el, i = 0; p !== null && i < 3; p = p.parentElement, i += 1) {
    const now = store.snap(p);
    const before = store.base.get(p);
    if (i === 0 && now.outline !== 'none') { shown = 'outline ' + now.outline; break; }
    if (before !== undefined) {
      if (now.outline !== before.outline && now.outline !== 'none') { shown = 'outline on ancestor ' + i; break; }
      if (now.shadow !== before.shadow && now.shadow !== 'none') { shown = 'box shadow' + (i > 0 ? ' on ancestor ' + i : ''); break; }
      if (i === 0 && now.border !== before.border) { shown = 'border'; break; }
      if (i === 0 && now.bg !== before.bg) bgOnly = true;
    } else if (i === 0 && (now.shadow !== 'none')) { shown = 'box shadow (no baseline)'; break; }
  }
  return { kind: shown === null ? (bgOnly ? 'bg' : 'none') : 'ok', where, text, id: where + '|' + text + '|' + Math.round(r.left) + ',' + Math.round(r.top), box: [Math.round(r.width), Math.round(r.height)], note: shown ?? undefined };
}`;

interface FocusStep {
  kind: 'body' | 'hidden' | 'ok' | 'none' | 'bg';
  where?: string;
  text?: string;
  id?: string;
  box?: [number, number];
  note?: string;
}

/**
 * Presses Tab up to `maxStops` times from the page's start (focus taken off first) and checks each
 * stop for a visible focus indicator. Leaves the focus where the walk ended, so take the
 * screenshot before. Stops early when the focus comes round to the first stop or stays put (a
 * code editor keeps Tab).
 */
export async function runFocusChecks(page: Page, maxStops = 150): Promise<UiFocusChecks> {
  await page.evaluate(`(${FOCUS_BASELINE})()`);
  await page.evaluate(`(() => { const a = document.activeElement; if (a && a.blur) a.blur(); })()`);
  const noFocus: UiCheckList = { count: 0, examples: [] };
  const backgroundOnly: UiCheckList = { count: 0, examples: [] };
  const seen = new Set<string>();
  let first: string | undefined;
  let previous: string | undefined;
  let stops = 0;
  let truncated = true;
  for (let i = 0; i < maxStops; i += 1) {
    await page.keyboard.press('Tab');
    const step = (await page.evaluate(`(${FOCUS_STEP})()`)) as FocusStep;
    if (step.kind === 'body') continue;
    const id = step.id ?? '';
    if (id === previous || (first !== undefined && id === first)) {
      truncated = false;
      break;
    }
    previous = id;
    first ??= id;
    if (seen.has(id)) continue;
    seen.add(id);
    stops += 1;
    if (step.kind === 'hidden') continue;
    const example: UiCheckExample = {
      where: step.where ?? '',
      text: step.text ?? '',
      ...(step.box === undefined ? {} : { box: step.box }),
    };
    if (step.kind === 'none') {
      noFocus.count += 1;
      if (noFocus.examples.length < EXAMPLE_LIMIT) noFocus.examples.push(example);
    } else if (step.kind === 'bg') {
      backgroundOnly.count += 1;
      if (backgroundOnly.examples.length < EXAMPLE_LIMIT) backgroundOnly.examples.push(example);
    }
  }
  await page.evaluate(
    `(() => { const a = document.activeElement; if (a && a.blur) a.blur(); delete window.__msmUiFocusBase; })()`,
  );
  return { stops, truncated, noFocus, backgroundOnly };
}
