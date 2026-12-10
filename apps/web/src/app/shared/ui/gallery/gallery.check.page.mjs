// The gallery's browser check, first part: what is measured on
// the whole page. Sizes, contrast and overflow at each width; the walk by Tab; movement;
// and the walk by Tab with toasts standing. See gallery.check.mjs.
import {
  COMPACT,
  PHONE,
  WIDTHS,
  capture,
  captures,
  click,
  expect,
  open,
  out,
  press,
  settle,
  tally,
} from './gallery.check.kit.mjs';

// ---- 1. Measured on the rendered page at each width -----------------------------------
// No sideways scroll; every target at least 24 by 24, and 44 by 44 at 720 and below;
// every piece of text at 4.5:1, or 3:1 when large; no text under 13 pixels except
// initials, and 16 in a field; the label of a row button on one line.
function measure(least) {
  const found = { overflow: 0, small: [], contrast: [], tiny: [], wrapped: [], targets: 0, texts: 0 };
  const main = document.querySelector('main');
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  };
  const named = (el) =>
    (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 32);

  found.overflow = document.documentElement.scrollWidth - window.innerWidth;

  // Targets. A radio button or a checkbox is measured by its label; a control that is
  // disabled is not a target; a link inside a sentence is exempt (WCAG 2.5.8).
  for (const el of main.querySelectorAll('a, button, select, textarea, input')) {
    if (el.disabled || el.matches('p a, .alert a')) continue;
    const box = el.matches('input[type=radio], input[type=checkbox]') ? el.closest('label') : el;
    if (!box || !visible(box)) continue;
    const { width, height } = box.getBoundingClientRect();
    found.targets++;
    if (width < least - 0.5 || height < least - 0.5) {
      found.small.push(`${named(el)} ${Math.round(width)}x${Math.round(height)}`);
    }
  }

  // A row button keeps its label on one line: in a table cell "E-mail" once broke at its hyphen.
  for (const el of main.querySelectorAll('.btn.sm')) {
    const lines = new Set();
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
      const words = document.createRange();
      words.selectNodeContents(node);
      for (const box of words.getClientRects()) if (box.width > 1) lines.add(Math.round(box.top));
    }
    if (visible(el) && lines.size > 1) found.wrapped.push(named(el));
  }

  // Text contrast against the nearest opaque background, and text size.
  const channel = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = ([r, g, b]) =>
    0.2126 * channel(r / 255) + 0.7152 * channel(g / 255) + 0.0722 * channel(b / 255);
  const parse = (colour) => {
    const parts = colour.match(/[\d.]+/g)?.map(Number);
    return !parts || (parts.length > 3 && parts[3] === 0) ? null : parts.slice(0, 3);
  };
  const behind = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const colour = parse(getComputedStyle(e).backgroundColor);
      if (colour) return colour;
    }
    return [255, 255, 255];
  };
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.textContent.trim() || seen.has(el) || !visible(el) || el.closest('.vh, option')) continue;
    seen.add(el);
    const style = getComputedStyle(el);
    const ink = parse(style.color);
    if (!ink) continue;
    const [light, dark] = [luminance(ink), luminance(behind(el))].sort((a, b) => b - a);
    const ratio = (light + 0.05) / (dark + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const said = node.textContent.trim().slice(0, 28);
    found.texts++;
    if (ratio < (large ? 3 : 4.5)) found.contrast.push(`"${said}" ${ratio.toFixed(2)} at ${size}px`);
    if (size < 13 && !el.closest('.disc, .av')) found.tiny.push(`"${said}" at ${size}px`);
  }
  for (const el of main.querySelectorAll('input:not([type=radio], [type=checkbox], [type=range]), textarea, select')) {
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (visible(el) && size < 16) found.tiny.push(`a field at ${size}px`);
  }
  return found;
}

export async function measured(theme) {
  for (const width of WIDTHS) {
    const { context, page, label } = await open(theme, width);
    const found = await page.evaluate(measure, width <= PHONE ? 44 : 24);
    tally.targets += found.targets;
    tally.texts += found.texts;
    expect(found.overflow <= 0, `${label}: the page scrolls sideways by ${found.overflow}px`);
    const list = (items) => [...new Set(items)].join(' | ');
    expect(!found.small.length, `${label}: targets too small: ${list(found.small)}`);
    expect(!found.contrast.length, `${label}: text contrast: ${list(found.contrast)}`);
    expect(!found.tiny.length, `${label}: text too small: ${list(found.tiny)}`);
    expect(!found.wrapped.length, `${label}: the label of a row button is on two lines: ${list(found.wrapped)}`);
    // The stepper is a numbered list, and one select at 1239 and below.
    const stepper = await page.locator('[data-demo="stepper"]').evaluate((demo) => ({
      list: demo.querySelector('ol').offsetParent !== null,
      select: demo.querySelector('select').offsetParent !== null,
    }));
    expect(stepper.select === width <= COMPACT && stepper.list === width > COMPACT, `${label}: the stepper shows the wrong one of its list and its select`);
    await capture(page, `gallery-${theme}-${width}`);
    if (width <= COMPACT) await stepperSelect(page, label);
    await context.close();
  }
}

/** The one control names the current step, and a step asked for once the screen has moved to it. */
async function stepperSelect(page, label) {
  const select = page.locator('[data-demo="stepper"] select');
  const named = () => select.evaluate((control) => control.selectedOptions[0].textContent.trim());
  const current = () =>
    page.locator('[data-demo="stepper"] [aria-current="step"] .step-name').evaluate((name) => name.textContent.trim());
  expect((await named()) === `3 of 4: ${await current()}`, `${label}: the stepper's select names "${await named()}", not the current step`);
  await select.selectOption({ index: 3 });
  await settle(page);
  expect(
    (await named()) === '4 of 4: Review' && (await current()) === 'Review',
    `${label}: after a move the stepper's select names "${await named()}" and the current step is "${await current()}"`,
  );
}

// ---- 2. By keyboard: every control is reached by Tab, in reading order, and shows a
// ring of at least 2 pixels in the focus colour, which is no reviewee colour
// -----------------------------------------------------------------

/** What Tab should reach inside main: one stop for each control or group of radios. */
function expectedStops() {
  const main = document.querySelector('main');
  const visible = (el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
  const stops = new Set();
  for (const el of main.querySelectorAll('a[href], button, input, select, textarea, [tabindex="0"]')) {
    if (el.disabled || el.tabIndex < 0 || !visible(el)) continue;
    stops.add(el.matches('input[type=radio]') ? `radio group ${el.name}` : el);
  }
  window.__stops = stops;
  return stops.size;
}

/** The control that now has focus: its ring, and whether it follows the one before. */
function focusedStop() {
  const el = document.activeElement;
  const main = document.querySelector('main');
  if (!el || el === document.body || !main.contains(el) || el === main) return null;
  const probe = (value) => {
    const span = document.body.appendChild(document.createElement('span'));
    span.style.color = value;
    const colour = getComputedStyle(span).color;
    span.remove();
    return colour;
  };
  // On a star or a key the ring is drawn on the label, round the mark.
  const ringed = el.matches('.stars input, .scale input') ? el.closest('label') : el;
  const style = getComputedStyle(ringed);
  const before = window.__last;
  window.__last = el;
  window.__stops?.delete(el.matches('input[type=radio]') ? `radio group ${el.name}` : el);
  return {
    name: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40),
    ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
    inFocusColour: style.outlineColor === probe('var(--focus)'),
    outside: parseFloat(style.outlineOffset) >= 1,
    isRevieweeColour: [1, 2, 3, 4, 5].some((who) => probe(`var(--who-${who})`) === style.outlineColor),
    inOrder: !before || !!(before.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),
  };
}

export async function walked(theme) {
  const { context, page, label } = await open(theme, 1280);
  const expected = await page.evaluate(expectedStops);
  await page.locator('main').focus();
  let outside = 0;
  for (let n = 0; n < expected + 40 && outside < 3; n++) {
    await press(page, 'Tab');
    const stop = await page.evaluate(focusedStop);
    if (!stop) {
      outside++;
      continue;
    }
    tally.stops++;
    expect(stop.ring, `${label}: no focus ring of 2 pixels on "${stop.name}"`);
    expect(stop.inFocusColour, `${label}: the ring on "${stop.name}" is not in the focus colour`);
    expect(stop.outside, `${label}: the ring on "${stop.name}" is not outside the control`);
    expect(!stop.isRevieweeColour, `${label}: the ring on "${stop.name}" is a reviewee colour`);
    expect(stop.inOrder, `${label}: Tab reached "${stop.name}" out of reading order`);
  }
  const missed = await page.evaluate(() =>
    [...window.__stops].map((stop) =>
      typeof stop === 'string' ? stop : (stop.getAttribute('aria-label') || stop.textContent || stop.tagName).trim().slice(0, 40),
    ),
  );
  expect(!missed.length, `${label}: Tab never reached: ${missed.join(' | ')}`);
  await context.close();
}

// ---- 4. Movement ----------------------------------------------------
// Nothing but the spinner of a busy control repeats, and placeholders are still. When the
// device asks for reduced motion nothing animates at all, and every function still works.
export async function motion(theme) {
  const moving = () =>
    document.getAnimations().map((animation) => ({
      name: animation.animationName ?? 'transition',
      endless: animation.effect?.getComputedTiming().iterations === Infinity,
      skeleton: !!animation.effect?.target?.closest?.('.skel, .skeleton'),
    }));

  const usual = await open(theme, 1280);
  const seen = await usual.page.evaluate(moving);
  expect(seen.every((a) => !a.endless || a.name === 'spin'), `${usual.label}: something other than a spinner moves without end`);
  expect(seen.every((a) => !a.skeleton), `${usual.label}: a loading placeholder moves`);
  await usual.context.close();

  const reduced = await open(theme, 1280, { reducedMotion: 'reduce' });
  const still = await reduced.page.evaluate(moving);
  expect(still.length === 0, `${reduced.label}: ${still.length} animations run under reduced motion`);
  const ring = await reduced.page.locator('.av-arc').nth(2).evaluate((arc) => getComputedStyle(arc).strokeDasharray);
  expect(ring.startsWith('50'), `${reduced.label}: a completion ring is not drawn at its value at once (${ring})`);
  await click(reduced.page.locator('[data-demo="stars"] label').nth(2));
  const caption = await reduced.page.locator('[data-demo="stars"] .cap').first().textContent();
  expect(caption.includes('Sometimes'), `${reduced.label}: a star cannot be chosen under reduced motion`);
  await reduced.context.close();
}

// ---- 5. Toasts stay in place while the page scrolls, so nothing that has focus may lie
// under them, not even its ring ---------------------------------

/** Where focus is, and whether it lies under the stack of toasts. */
function focusBesideToasts() {
  const RING = 4;
  const el = document.activeElement;
  const main = document.querySelector('main');
  if (!el || el === document.body) return { where: 'nowhere' };
  if (el.closest('.toasts')) return { where: 'toast' };
  if (el === main || !main.contains(el)) return { where: 'outside' };
  const marked = el.matches('input[type=radio], input[type=checkbox]') ? (el.closest('label') ?? el) : el;
  const box = marked.getBoundingClientRect();
  const stack = document.querySelector('.toasts').getBoundingClientRect();
  return {
    where: 'main',
    name: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40),
    under:
      box.right + RING > stack.left &&
      box.left - RING < stack.right &&
      box.bottom + RING > stack.top &&
      box.top - RING < stack.bottom,
  };
}

export async function besideToasts(theme) {
  for (const width of [390, 1280]) {
    const { context, page, label } = await open(theme, width);
    const fail = page.locator('[data-demo="toast-fail"]');
    for (let n = 0; n < 3; n++) await click(fail);

    // The button that raised them has focus where the stack now stands, and is brought clear.
    const raised = await page.evaluate(focusBesideToasts);
    expect(raised.where === 'main' && !raised.under, `${label}: the button that raised three toasts lies under them`);
    const path = `${out}/toasts-beside-focus-${theme}-${width}.png`;
    await page.screenshot({ path });
    captures.push(path);

    // The main region takes focus after a move to another page. It is not a control, and
    // the page stays at its top.
    const moved = await page.evaluate(() => {
      scrollTo(0, 0);
      document.querySelector('main').focus({ preventScroll: true });
      return scrollY;
    });
    expect(moved === 0, `${label}: with toasts standing, focus on the main region moved the page ${moved}px down`);
    let stops = 0;
    for (let n = 0; n < 400; n++) {
      await press(page, 'Tab');
      const stop = await page.evaluate(focusBesideToasts);
      if (stop.where === 'toast') break;
      if (stop.where !== 'main') continue;
      stops++;
      expect(!stop.under, `${label}: with three toasts standing, "${stop.name}" takes focus under them`);
    }
    tally.stopsBesideToasts += stops;
    expect(stops > 50, `${label}: the walk with toasts standing reached only ${stops} controls, so it proves little`);

    // The foot of the page can be brought clear as well, and nothing scrolls sideways.
    const foot = await page.evaluate(() => {
      scrollTo(0, document.documentElement.scrollHeight);
      return {
        footer: document.querySelector('footer').getBoundingClientRect().bottom,
        stack: document.querySelector('.toasts').getBoundingClientRect().top,
        sideways: document.documentElement.scrollWidth - innerWidth,
      };
    });
    expect(foot.footer <= foot.stack, `${label}: at the foot of the page the footer lies under the toasts`);
    expect(foot.sideways <= 0, `${label}: with toasts standing the page scrolls sideways by ${foot.sideways}px`);

    // When the last toast is closed the room is given back.
    const close = page.locator('.toast').first().getByRole('button', { name: 'Close' });
    while ((await page.locator('.toast').count()) > 0) await click(close);
    const room = await page.evaluate(() => ({
      kept: document.documentElement.style.getPropertyValue('--toasts-h'),
      outlet: document.querySelector('app-toast-container').getBoundingClientRect().height,
    }));
    expect(room.kept === '' && room.outlet === 0, `${label}: room is still kept for toasts that have gone`);
    await context.close();
  }
}
