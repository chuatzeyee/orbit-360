// The gallery's browser check, second part: each component,
// driven as a person would drive it, with a real keyboard, a real pointer and a real
// finger. See gallery.check.mjs.
import {
  TOUCH_PHONE,
  active,
  activeField,
  capture,
  click,
  expect,
  open,
  press,
  settle,
} from './gallery.check.kit.mjs';

/** Arrow keys move a choice within one rating group and never into the next. */
async function ratings(page, label) {
  const groups = page.locator('[data-demo="stars"] [role="radiogroup"]');
  const second = () => groups.nth(1).locator('input:checked').getAttribute('value');
  const secondBefore = await second();
  await groups.nth(0).locator('input').first().focus();
  for (let n = 0; n < 12; n++) await press(page, 'ArrowRight');
  const stillInside = await page.evaluate(
    () => document.activeElement?.closest('[role="radiogroup"]') === document.querySelector('[data-demo="stars"] [role="radiogroup"]'),
  );
  expect(stillInside, `${label}: arrow keys left the group of stars they began in`);
  expect((await second()) === secondBefore, `${label}: arrow keys in one group of stars changed the next`);
  const caption = await page.locator('[data-demo="stars"] .cap').first().textContent();
  expect(!caption.includes('Not rated yet'), `${label}: an arrow key did not record a star`);

  // The numbered scale: one line where each key can be 24 wide, otherwise rows of five.
  const rows = (selector) =>
    page.locator(`${selector} .scale label`).evaluateAll((keys) => {
      const tops = keys.map((key) => Math.round(key.getBoundingClientRect().top));
      const narrowest = Math.min(...keys.map((key) => key.getBoundingClientRect().width));
      return { rows: new Set(tops).size, firstRow: tops.filter((top) => top === tops[0]).length, narrowest };
    });
  const wide = await rows('[data-demo="scales"] .demo:first-child');
  const tight = await rows('[data-demo="scale-tight"]');
  expect(wide.rows === 1, `${label}: ten keys in a wide frame are not on one line`);
  expect(tight.rows === 2 && tight.firstRow === 5, `${label}: ten keys in a narrow frame are not in rows of five`);
  expect(wide.narrowest >= 24 && tight.narrowest >= 24, `${label}: a key of the scale is under 24 pixels wide`);

  // The slider: focus that passes through records nothing, and neither does a press of
  // another button of the pointer; the first key press records a value, the lowest
  // included, and so does a first press of the pointer at the lowest end.
  const slider = page.locator('[data-demo="sliders"] app-slider').first();
  const reads = async (which) => (await which.locator('.cap').textContent()).trim();
  const figure = async (which) => (await which.locator('.slider-figure').textContent()).trim();
  await slider.locator('input').focus();
  await press(page, 'Tab');
  expect((await reads(slider)) === 'Not rated yet', `${label}: focus alone gave the slider a value`);
  for (const button of ['right', 'middle']) {
    await slider.locator('input').click({ button, position: { x: 120, y: 12 } });
    await settle(page);
    expect((await reads(slider)) === 'Not rated yet', `${label}: a press of the ${button} button gave the slider a value: "${await reads(slider)}"`);
  }
  await press(page, 'Escape'); // the menu that the right button opens
  // A drag across the page that only ends on the slider, as when a sentence is selected.
  const track = await slider.locator('input').boundingBox();
  await page.mouse.move(track.x + 60, track.y - 30);
  await page.mouse.down();
  await page.mouse.move(track.x + 200, track.y + track.height / 2, { steps: 6 });
  await page.mouse.up();
  await settle(page);
  expect((await reads(slider)) === 'Not rated yet', `${label}: a press that began elsewhere and ended on the slider gave it a value: "${await reads(slider)}"`);
  await slider.locator('input').focus();
  await press(page, 'ArrowLeft');
  expect((await figure(slider)) === '1', `${label}: a first key press at the lowest end did not record the lowest value`);

  const fromNought = page.locator('[data-demo="sliders"] app-slider').nth(2);
  expect((await reads(fromNought)) === 'Answer needed', `${label}: the slider that needs an answer reads "${await reads(fromNought)}"`);
  await fromNought.locator('input').click({ position: { x: 2, y: 12 } });
  await settle(page);
  expect((await figure(fromNought)) === '0', `${label}: a first press of the pointer at the lowest end did not record the lowest value`);
}

/** Tabs answer Left, Right, Home and End, and one tab is in the tab order. */
async function tabs(page, label) {
  const tab = page.locator('[data-demo="tabs"] [role="tab"]');
  const selected = () => tab.evaluateAll((all) => all.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
  await tab.first().focus();
  for (const [key, want] of [['ArrowRight', 1], ['End', 2], ['ArrowRight', 0], ['ArrowLeft', 2], ['Home', 0]]) {
    await press(page, key);
    expect((await selected()) === want, `${label}: ${key} did not select tab ${want + 1}`);
    expect(await tab.nth(want).evaluate((t) => t === document.activeElement), `${label}: ${key} did not move focus to tab ${want + 1}`);
  }
  const shown = await page.locator('[data-demo="tabs"] [role="tabpanel"]').evaluateAll((panels) => panels.filter((p) => p.offsetParent !== null).length);
  expect(shown === 1, `${label}: ${shown} tab panels are visible, not one`);
}

/** A tooltip shows on focus and after 400 ms of hover, stays while pointed at, and closes on Escape. */
async function tooltip(page, label) {
  const host = page.locator('[data-demo="tooltip"]');
  const bubble = host.locator('[role="tooltip"]');
  await host.focus();
  expect((await bubble.count()) === 1, `${label}: no tooltip on focus`);
  await capture(page.locator('[data-demo="buttons"]'), `tooltip-${label.replace('/', '-')}`);
  await press(page, 'Escape');
  expect((await bubble.count()) === 0, `${label}: Escape did not close the tooltip`);
  expect(await host.evaluate((el) => el === document.activeElement), `${label}: Escape moved focus off the tooltip's button`);
  await host.blur();
  await host.hover();
  await page.waitForTimeout(250);
  expect((await bubble.count()) === 0, `${label}: the tooltip showed before 400 ms of hover`);
  await page.waitForTimeout(300);
  expect((await bubble.count()) === 1, `${label}: no tooltip after 400 ms of hover`);
  const box = await bubble.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
  await page.waitForTimeout(200);
  expect((await bubble.count()) === 1, `${label}: the tooltip closed while the pointer was on it`);
  expect(box.x >= 0 && box.x + box.width <= page.viewportSize().width, `${label}: the tooltip leaves the window`);
  await page.mouse.move(2, 2);
  await settle(page);
  expect((await bubble.count()) === 0, `${label}: the tooltip stayed after the pointer left`);
}

/** The dialog keeps Tab inside, closes on Escape, refuses while busy and returns focus. */
async function dialogs(page, label) {
  const insideOpenDialog = () =>
    page.evaluate(() => {
      const dialog = document.querySelector('dialog[open]');
      const el = document.activeElement;
      return !!dialog && dialog.matches(':modal') && (el === document.body || dialog.contains(el));
    });
  const opener = page.locator('[data-demo="open-dialog"]');
  const isOpen = () => page.locator('dialog[open]').count();
  const focusOnOpener = (which) => which.evaluate((el) => el === document.activeElement);

  await opener.focus();
  await press(page, 'Enter');
  expect((await isOpen()) === 1, `${label}: the dialog did not open`);
  expect((await active(page)) === 'Submit feedback', `${label}: focus did not start on the confirming button`);
  const named = await page.evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    return document.getElementById(dialog.getAttribute('aria-labelledby'))?.textContent.trim();
  });
  expect(named === 'Submit feedback for four reviewees?', `${label}: the dialog is not named by its title`);
  for (let n = 0; n < 7; n++) {
    await press(page, 'Tab');
    expect(await insideOpenDialog(), `${label}: Tab left the open dialog`);
  }
  const behind = await page.evaluate(() => {
    const button = document.querySelector('[data-demo="busy-toggle"]');
    button.focus();
    return document.activeElement === button;
  });
  expect(!behind, `${label}: the page behind the dialog can still be reached`);
  await capture(page, `dialog-${label.replace('/', '-')}`);
  await press(page, 'Escape');
  expect((await isOpen()) === 0, `${label}: Escape did not close the dialog`);
  expect(await focusOnOpener(opener), `${label}: focus did not return to the control that opened the dialog`);

  // While its request is in flight the dialog stays open, whatever is pressed.
  await press(page, 'Enter');
  await press(page, 'Enter');
  expect((await page.locator('dialog[open] [aria-busy="true"]').count()) === 1, `${label}: the confirming button is not busy`);
  expect(await page.locator('dialog[open] .modal-actions .btn.quiet').isDisabled(), `${label}: while the request is in flight the way back looks as if it could be taken`);
  await press(page, 'Escape');
  await press(page, 'Escape');
  expect((await isOpen()) === 1, `${label}: Escape closed a dialog that was busy`);
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 5000 });
  expect(await focusOnOpener(opener), `${label}: focus did not return after the confirmed action`);
  const toast = page.locator('.toast[role="status"]');
  expect((await toast.count()) === 1, `${label}: no confirmation toast, announced politely, after the action`);

  // An action that destroys something: focus starts on the way back; a press on the
  // scrim closes this one, because nothing typed would be lost.
  const destructive = page.locator('[data-demo="open-destructive"]');
  await destructive.focus();
  await press(page, 'Enter');
  expect((await active(page)) === 'Keep the draft', `${label}: focus did not start on the way back of a destructive dialog`);
  await capture(page, `dialog-destructive-${label.replace('/', '-')}`);
  await page.mouse.click(6, 6);
  await settle(page);
  expect((await isOpen()) === 0, `${label}: a press on the scrim did not close the dialog that allows it`);
  expect(await focusOnOpener(destructive), `${label}: focus did not return after a press on the scrim`);

  // A dialog that holds a form: focus starts on its first field, a press on the scrim
  // would lose what was typed and so does nothing, and a failure is shown inside.
  const withField = page.locator('[data-demo="open-input"]');
  await withField.focus();
  await press(page, 'Enter');
  expect((await activeField(page)) === 'Name of the file', `${label}: a dialog that holds a form did not start on its first field`);
  await page.mouse.click(6, 6);
  await settle(page);
  expect((await isOpen()) === 1, `${label}: a press on the scrim closed a dialog that holds a field`);
  await click(page.locator('dialog[open] .modal-actions .btn.primary'));
  expect((await page.locator('dialog[open] [role="alert"]').count()) === 1 && (await isOpen()) === 1, `${label}: a failed action is not shown inside the dialog, with the dialog still open`);
  await capture(page, `dialog-form-${label.replace('/', '-')}`);
  await click(page.locator('dialog[open] .modal-actions .btn.quiet'));
  expect((await isOpen()) === 0 && (await focusOnOpener(withField)), `${label}: the way back did not close the dialog that holds a form and return focus`);
  await mustBeAnswered(page, label);
}

/** The dialog that must be answered: no way back, no Escape, no press outside, until its action succeeds. */
async function mustBeAnswered(page, label) {
  const dialog = page.locator('dialog[open]');
  const opener = page.locator('[data-demo="open-signed-out"]');
  await opener.focus();
  await press(page, 'Enter');
  expect((await activeField(page)) === 'Username', `${label}: the dialog that must be answered did not start on its first field`);
  const buttons = await dialog.locator('button').allInnerTexts();
  expect(buttons.join() === 'Sign in again', `${label}: the dialog that must be answered offers "${buttons.join('", "')}"`);
  for (let n = 0; n < 3; n++) await press(page, 'Escape');
  await page.mouse.click(6, 6);
  await settle(page);
  expect((await dialog.count()) === 1, `${label}: Escape or a press outside closed the dialog that must be answered`);
  if ((await dialog.count()) === 0) return;
  const behind = await page.evaluate(() => {
    const button = document.querySelector('[data-demo="open-signed-out"]');
    button.focus();
    return document.activeElement === button;
  });
  expect(!behind, `${label}: the page behind the dialog that must be answered can still be reached`);

  // A refused sign-in is stated inside, and the username is still in its field.
  await dialog.getByLabel('Username').fill('tanwl');
  await click(dialog.getByRole('button', { name: 'Sign in again' }));
  expect((await dialog.locator('[role="alert"]').count()) === 1, `${label}: a refused sign-in is not stated inside the dialog`);
  expect((await dialog.getByLabel('Username').inputValue()) === 'tanwl', `${label}: the username was lost when the sign-in was refused`);
  const box = await dialog.boundingBox();
  const { width, height } = page.viewportSize();
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${label}: the dialog that must be answered leaves the window`);
  await capture(page, `dialog-must-answer-${label.replace('/', '-')}`);
  await dialog.getByLabel('Password').fill('any password');
  await click(dialog.getByRole('button', { name: 'Sign in again' }));
  expect((await dialog.count()) === 0, `${label}: the dialog that must be answered did not close when its action succeeded`);
  expect(await opener.evaluate((el) => el === document.activeElement), `${label}: focus did not return after the dialog that must be answered`);
}

/** A failure toast is announced at once and stays until closed; three at most. */
async function toasts(page, label) {
  for (let n = 0; n < 4; n++) await click(page.locator('[data-demo="toast-fail"]'));
  const failures = page.locator('.toast[role="alert"]');
  expect((await page.locator('.toast').count()) === 3, `${label}: more than three toasts are shown`);
  await capture(page, `toast-failure-${label.replace('/', '-')}`);
  const close = failures.first().getByRole('button', { name: 'Close' });
  expect((await close.count()) === 1, `${label}: a failure toast has no button named "Close"`);
  while ((await failures.count()) > 0) await click(failures.first().getByRole('button', { name: 'Close' }));
  expect((await page.locator('.toast[role="alert"]').count()) === 0, `${label}: a failure toast did not close`);
}

/** Buttons: busy keeps the label and the width and ignores a press; unavailable says what is missing. */
async function buttons(page, label) {
  const busy = page.locator('[data-demo="busy-button"]');
  const before = await busy.boundingBox();
  await click(page.locator('[data-demo="busy-toggle"]'));
  const during = await busy.boundingBox();
  expect(Math.abs(before.width - during.width) < 0.5, `${label}: a busy button changed width from ${before.width} to ${during.width}`);
  expect((await busy.textContent()).trim() === 'Start export', `${label}: a busy button lost its label`);
  await click(busy);
  await click(busy);
  expect((await page.locator('[data-demo="busy-presses"]').textContent()).includes(' 0 '), `${label}: a busy button was activated again`);
  await click(page.locator('[data-demo="busy-toggle"]'));

  const unavailable = page.locator('[data-demo="unavailable"]');
  await unavailable.focus();
  expect(await unavailable.evaluate((el) => el === document.activeElement), `${label}: an unavailable button cannot be focused`);
  await press(page, 'Enter');
  expect((await page.locator('[data-demo="unavailable-missing"]').count()) === 1, `${label}: pressing an unavailable button did not show what is missing`);

  const unnamed = await page.locator('main .icon-btn:not([aria-label])').count();
  expect(unnamed === 0, `${label}: ${unnamed} icon-only buttons have no name`);
}

/** Fields: the error summary takes focus and leads to each field; the text area grows. */
async function fields(page, label) {
  const demo = page.locator('[data-demo="summary"]');
  expect((await demo.locator('[aria-invalid="true"]').count()) === 0, `${label}: a field is in error before the person tried to move on`);
  await click(demo.locator('[data-demo="summary-continue"]'));
  expect(await page.evaluate(() => document.activeElement?.classList.contains('alert-title')), `${label}: the error summary's title did not take focus`);
  expect((await demo.locator('app-error-summary a').count()) === 3, `${label}: the error summary does not list the three errors as links`);
  await demo.locator('app-error-summary a').first().focus();
  await press(page, 'Enter');
  const onField = await page.evaluate(() => document.activeElement?.matches('[data-demo="summary"] input[aria-invalid="true"]'));
  expect(onField, `${label}: a link of the error summary did not move focus to its field`);
  // The third error is a rating left unanswered: its link leads to the first star.
  const rating = demo.locator('[data-demo="summary-rating"]');
  expect((await rating.locator('.cap').textContent()).trim() === 'Answer needed', `${label}: a required rating left unanswered does not read "Answer needed"`);
  await demo.locator('app-error-summary a').nth(2).focus();
  await press(page, 'Enter');
  const onStar = await rating.locator('input[type="radio"]').first().evaluate((star) => star === document.activeElement);
  expect(onStar, `${label}: a link of the error summary did not move focus to the rating left unanswered`);
  expect(page.url().endsWith('/dev/components'), `${label}: a link of the error summary left the page`);
  await capture(demo, `error-summary-${label.replace('/', '-')}`);

  const area = page.locator('[data-demo="textarea"] textarea');
  const before = (await area.boundingBox()).height;
  await area.fill(Array.from({ length: 14 }, (_, line) => `Line ${line + 1} of a long comment.`).join('\n'));
  await settle(page);
  const after = await area.evaluate((el) => ({ height: el.clientHeight, scroll: el.scrollHeight, width: el.getBoundingClientRect().width }));
  expect(after.height > before, `${label}: the text area did not grow with what was written`);
  expect(after.scroll <= after.height + 1, `${label}: the text area has a scrollbar of its own`);
  expect(after.width <= 42 * 16 + 1, `${label}: the text area is wider than its reading measure (${after.width}px)`);
  const count = (await page.locator('[data-demo="textarea"] .field-count').textContent()).trim();
  expect(count === '84 words', `${label}: the count of words reads "${count}"`);
}

/**
 * Plain radio buttons, a checkbox and a select. Each group of radios is a fieldset with
 * a legend and a name no other group has, so a choice in one never changes another and
 * the arrow keys stay inside it; and a change of value sends nothing and opens no page.
 */
async function choices(page, label, requests) {
  const groups = await page.locator('[data-demo="radios"] fieldset.choices').evaluateAll((sets) =>
    sets.map((set) => ({
      legend: set.querySelector(':scope > legend')?.textContent.trim() ?? '',
      names: [...new Set([...set.querySelectorAll('input[type="radio"]')].map((radio) => radio.name))],
    })),
  );
  expect(groups.length === 5 && groups.every((group) => group.legend), `${label}: a group of radio buttons is not a fieldset with a legend`);
  const names = groups.flatMap((group) => group.names);
  expect(names.length === groups.length && names.every(Boolean) && new Set(names).size === names.length, `${label}: groups of radio buttons do not each have one name of their own: ${names.join(', ')}`);

  const chosen = () =>
    page.locator('[data-demo="radios"] fieldset.choices').evaluateAll((sets) =>
      sets.map((set) => [...set.querySelectorAll('input[type="radio"]')].findIndex((radio) => radio.checked)),
    );
  const sent = requests.length;
  const address = page.url();
  const first = page.locator('[data-demo="radios"] fieldset.choices').first();
  await first.locator('input:checked').focus();
  for (let n = 0; n < 5; n++) await press(page, 'ArrowDown');
  const inside = await first.evaluate((set) => set.contains(document.activeElement));
  expect(inside, `${label}: arrow keys left the group of radio buttons they began in`);
  expect((await chosen()).join() === '1,-1,0,-1,0', `${label}: arrow keys in one group of radio buttons changed another: ${await chosen()}`);
  await click(page.locator('[data-demo="radios"] fieldset.choices').nth(1).locator('label').nth(2));
  expect((await chosen()).join() === '1,2,0,-1,0', `${label}: a choice in one group of radio buttons changed another: ${await chosen()}`);
  await click(page.locator('[data-demo="checkboxes"] label.check').first());
  await page.locator('[data-demo="selects"] select').first().selectOption({ index: 1 });
  await settle(page);
  expect(requests.length === sent, `${label}: changing a radio button, a checkbox or a select sent ${requests.length - sent} request(s)`);
  expect(page.url() === address, `${label}: changing a radio button, a checkbox or a select opened ${page.url()}`);
}

/** After a second a line of text says what is loading; it is not a live region inside a busy one. */
async function skeletons(page, label) {
  await page.locator('[data-demo="skeleton"] .skel-text').first().waitFor({ timeout: 3000 }).catch(() => undefined);
  const lines = await page.locator('main .skel-text').allInnerTexts();
  expect(lines.includes('Loading the report') && lines.includes('Loading your surveys'), `${label}: a placeholder does not say what is loading after a second: ${lines.join(' | ')}`);
  const live = await page.locator('[aria-busy="true"] [role="status"], [aria-busy="true"] [role="alert"], [aria-busy="true"] [aria-live]').count();
  expect(live === 0, `${label}: ${live} live region(s) stand inside a busy region, where they may never speak`);
  // A page header that has no heading to give yet shows the placeholder, never an empty heading.
  const nothing = page.locator('[data-demo="page-header-nothing"]');
  expect((await nothing.locator('h1').count()) === 0 && (await nothing.locator('.skel').count()) > 0, `${label}: a page header with no heading to give does not show the placeholder`);
  expect((await page.locator('main h1:empty').count()) === 0, `${label}: a main heading is empty`);
}

/** Table columns go by priority from the width of the table's own frame. */
async function tables(page, label) {
  const shown = (selector) => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().width > 0);
  expect(await shown('[data-demo="table"] .col-2'), `${label}: a second-priority column is hidden in a wide frame`);
  expect(!(await shown('[data-demo="table"] .sub')), `${label}: the line under the name shows in a wide frame`);
  expect(!(await shown('[data-demo="table-narrow"] .col-2')), `${label}: a second-priority column shows under 600 pixels`);
  expect(!(await shown('[data-demo="table-narrow"] .col-3')), `${label}: a third-priority column shows under 440 pixels`);
  expect(await shown('[data-demo="table-narrow"] .sub'), `${label}: no line under the name says what the hidden columns said`);
  const tied = await page.locator('[data-demo="table"] thead th:not([scope="col"])').count();
  expect(tied === 0, `${label}: ${tied} head cells are not tied to their columns`);
}

/** The drawn colours are the tokens, and names in any script are shown unaltered. */
async function colours(page, label) {
  const wrong = await page.evaluate(() => {
    const probe = (property, value) => {
      const span = document.body.appendChild(document.createElement('span'));
      span.style[property] = value;
      const colour = getComputedStyle(span)[property];
      span.remove();
      return colour;
    };
    const found = [];
    for (const who of [1, 2, 3, 4]) {
      const star = document.querySelector(`[data-demo="stars-who"] [data-who="${who}"] label:has(input:checked) svg`);
      if (getComputedStyle(star).fill !== probe('color', `var(--who-${who})`)) found.push(`star of reviewee ${who}`);
    }
    for (const disc of document.querySelectorAll('[data-demo="avatars"] .disc[data-who]')) {
      const who = disc.getAttribute('data-who');
      const style = getComputedStyle(disc);
      if (style.color !== probe('color', 'var(--ink)')) found.push(`initials of reviewee ${who} are not in ink`);
      if (style.backgroundColor !== probe('color', `var(--who-${who}-wash)`)) found.push(`wash of reviewee ${who}`);
    }
    const state = document.querySelector('[data-demo="status"] app-status');
    if (getComputedStyle(state).backgroundColor !== probe('backgroundColor', 'transparent')) found.push('a status has a pill behind it');
    return found;
  });
  expect(!wrong.length, `${label}: drawn colours are not the tokens: ${wrong.join(' | ')}`);
  const text = await page.locator('main').textContent();
  for (const name of ['陈伟玲', 'தமிழ்செல்வன் ராஜேந்திரன்', 'Zoë Müller-Štěpánek', 'Sable Amity van Rowan']) {
    expect(text.includes(name), `${label}: the name ${name} is not shown as recorded`);
  }
}

// ---- 5. The controls the direction specifies and does not draw,
// captured for review. The tooltip, the failure toast and the destructive
// dialog are captured where they are driven, above. -------------------------------------
const NOT_DRAWN = ['checkboxes', 'radios', 'switches', 'sliders', 'selects', 'skeleton', 'inputs', 'table', 'stepper', 'tabs', 'meters'];

export async function driven(theme) {
  const { context, page, label, requests } = await open(theme, 1280);
  for (const name of NOT_DRAWN) await capture(page.locator(`[data-demo="${name}"]`), `${name}-${theme}`);
  await ratings(page, label);
  await capture(page.locator('[data-demo="stars"]'), `stars-focus-${theme}`);
  await page.locator('[data-demo="scales"] input:checked').first().focus();
  await press(page, 'ArrowRight');
  await capture(page.locator('[data-demo="scales"]'), `scale-focus-${theme}`);
  await tabs(page, label);
  await tooltip(page, label);
  await buttons(page, label);
  await fields(page, label);
  await choices(page, label, requests);
  await skeletons(page, label);
  await tables(page, label);
  await colours(page, label);
  await dialogs(page, label);
  await toasts(page, label);
  await context.close();
}

// ---- 6. A phone used by touch alone ---------------------------------
// On a touch screen the browser moves a slider's thumb to where a finger lands, even
// when the finger goes on to scroll the page. Such a touch must leave no answer behind.

/** A finger put down on the middle of the slider and moved as told, through the browser's own touch input. */
async function touch(page, client, slider, moves) {
  await slider.locator('input').evaluate((input) => input.scrollIntoView({ block: 'center' }));
  const box = await slider.locator('input').boundingBox();
  const x = box.x + box.width * 0.6;
  const y = box.y + box.height / 2;
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (const [dx, dy] of moves) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] });
    await page.waitForTimeout(16);
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
}

export async function byTouch(theme) {
  const { context, page, label } = await open(theme, TOUCH_PHONE.viewport.width, { ...TOUCH_PHONE, colorScheme: theme });
  const client = await context.newCDPSession(page);
  const slider = page.locator('[data-demo="sliders"] app-slider').first();
  const state = () =>
    slider.evaluate((host) => ({
      caption: host.querySelector('.cap').textContent.trim(),
      figure: host.querySelector('.slider-figure').textContent.trim(),
      thumb: host.querySelector('input').value,
      scrolled: scrollY,
    }));
  await slider.locator('input').evaluate((input) => input.scrollIntoView({ block: 'center' }));
  const before = await state();

  await touch(page, client, slider, Array.from({ length: 12 }, (_, step) => [0, -15 * (step + 1)]));
  const afterScroll = await state();
  expect(afterScroll.scrolled > before.scrolled + 100, `${label}: the touch did not scroll the page, so the check proves nothing`);
  expect(
    afterScroll.caption === 'Not rated yet' && afterScroll.figure === '' && afterScroll.thumb === '1',
    `${label}: a touch that scrolled the page left a rating behind: "${afterScroll.caption}", thumb at ${afterScroll.thumb}`,
  );

  await touch(page, client, slider, []);
  const afterTap = await state();
  expect(
    afterTap.figure !== '' && afterTap.figure === afterTap.thumb && afterTap.caption.startsWith(afterTap.figure),
    `${label}: a tap on the slider did not record where it landed: "${afterTap.caption}", thumb at ${afterTap.thumb}`,
  );

  await touch(page, client, slider, Array.from({ length: 12 }, (_, step) => [0, -15 * (step + 1)]));
  const afterSecondScroll = await state();
  expect(
    afterSecondScroll.caption === afterTap.caption && afterSecondScroll.thumb === afterTap.thumb,
    `${label}: a touch that scrolled the page changed the answer from "${afterTap.caption}" to "${afterSecondScroll.caption}"`,
  );
  await capture(slider, `slider-touch-${theme}`);

  // The dialog that must be answered can be read and used whole at a phone's width.
  await mustBeAnswered(page, label);
  await context.close();
}

