// The shell's browser check, second part: the bar, its panel,
// the skip link, the theme control and the walk of every route. See shell.check.mjs.
import { join } from 'node:path';
import {
  ADMIN,
  STAFF,
  THEME_KEY,
  WIDTHS,
  expect,
  follow,
  load,
  notes,
  openAs,
  out,
  settles,
  sideways,
  visit,
} from './shell.check.kit.mjs';

// ---- the shell at ten widths, with a name of four parts ----
/** Boxes of everything shown in the bar, the open panel and the footer. */
const shellBoxes = () =>
  [
    ...document.querySelectorAll(
      '.bar .mark, .bar .nav a, .bar .bar-end button, .pop .who, .pop a, .pop button, footer p',
    ),
  ]
    .filter((element) => element.getClientRects().length > 0)
    .map((element) => {
      const { left, right, top, bottom, width, height } =
        element.getBoundingClientRect();
      const words = (element.getAttribute('aria-label') ?? element.textContent)
        .trim()
        .replace(/\s+/g, ' ');
      const target = element.matches('a, button') && !element.matches('.mark');
      return {
        words,
        left,
        right,
        top,
        bottom,
        width,
        height,
        target,
        inPanel: !!element.closest('.pop'),
      };
    });

export async function checkWidths(theme) {
  const { context, page } = await openAs(ADMIN, theme, 1440);
  await load(page);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    const at = `${theme}: at ${width}`;
    const compact = width <= 1239;
    const opener = page.locator(compact ? '.menu-btn' : '.user-btn');
    expect(
      await opener.isVisible(),
      `${at} the ${compact ? 'Menu' : 'account'} button is not shown`,
    );
    expect(
      !(await page.locator(compact ? '.user-btn' : '.menu-btn').isVisible()),
      `${at} both panel buttons are shown`,
    );
    expect(
      (await page.locator('.bar .nav').first().isVisible()) === !compact,
      `${at} the navigation is ${compact ? 'still in the bar' : 'missing from the bar'}`,
    );
    expect(
      await page.locator('app-theme-toggle button').isVisible(),
      `${at} the theme control is not shown`,
    );

    const least = width <= 720 ? 44 : 24;
    const skip = await page.locator('a.skip').evaluate((link) => {
      link.focus();
      const { left, right, top, width, height } = link.getBoundingClientRect();
      link.blur();
      return { left, right, top, width, height };
    });
    expect(
      skip.width >= least && skip.height >= least,
      `${at} the skip link is ${Math.round(skip.width)} by ${Math.round(skip.height)}, under ${least}`,
    );
    expect(
      skip.left >= 0 && skip.top >= 0 && skip.right <= width,
      `${at} the skip link leaves the window when it has focus`,
    );

    await opener.click();
    await page.waitForTimeout(220);
    const boxes = await page.evaluate(shellBoxes);
    for (const box of boxes) {
      expect(
        box.left >= -0.5 && box.right <= width + 0.5,
        `${at} "${box.words}" leaves the window (${Math.round(box.left)} to ${Math.round(box.right)})`,
      );
      if (box.target) {
        expect(
          box.width >= least && box.height >= least,
          `${at} "${box.words}" is ${Math.round(box.width)} by ${Math.round(box.height)}, under ${least}`,
        );
      }
    }
    // Nothing overlaps: the bar's own items among themselves, and the panel's among themselves.
    for (const group of [
      boxes.filter((box) => !box.inPanel),
      boxes.filter((box) => box.inPanel),
    ]) {
      group.forEach((one, index) =>
        group.slice(index + 1).forEach((other) => {
          const apart =
            one.right <= other.left + 0.5 ||
            other.right <= one.left + 0.5 ||
            one.bottom <= other.top + 0.5 ||
            other.bottom <= one.top + 0.5;
          expect(apart, `${at} "${one.words}" and "${other.words}" overlap`);
        }),
      );
    }
    const panel = await page.locator('.pop').innerText();
    expect(
      panel.includes(ADMIN.displayName),
      `${at} the name cannot be read in full in the panel`,
    );
    expect(
      panel.includes('Sign out'),
      `${at} Sign out cannot be reached`,
    );
    if (compact) {
      for (const destination of [
        'Dashboard',
        'Surveys',
        'Cycles',
        'People',
        'My surveys',
      ]) {
        expect(
          await page
            .locator('.pop nav')
            .getByRole('link', { name: destination, exact: true })
            .isVisible(),
          `${at} ${destination} cannot be reached`,
        );
      }
    }
    expect(!(await sideways(page)), `${at} the page scrolls sideways`);
    const bar = await page.evaluate(() => {
      const header = document.querySelector('header.bar');
      return {
        position: getComputedStyle(header).position,
        strip: header.scrollWidth > header.clientWidth,
      };
    });
    expect(
      bar.position === 'relative' && !bar.strip,
      `${at} the bar is ${bar.position}${bar.strip ? ' and scrolls sideways': ''}`,
    );
    if (width === 1440 || width === 390 || width === 320 || width === 1024) {
      await page.screenshot({
        path: join(out, `shell-panel-${theme}-${width}.png`),
      });
    }
    await page.keyboard.press('Escape');
    if (width === 1440 || width === 390) {
      await page.mouse.move(width / 2, 600);
      await page.screenshot({
        path: join(out, `shell-${theme}-${width}.png`),
        fullPage: true,
      });
    }
  }
  await context.close();
}

// ---- the skip link, and focus after a move to another page --------
export async function checkSkipLinkAndFocus(theme) {
  const { context, page } = await openAs(ADMIN, theme, 1440);
  await load(page);
  const start = page.url();
  await page.keyboard.press('Tab');
  const first = await page.evaluate(() => {
    const element = document.activeElement;
    const { top, left } = element.getBoundingClientRect();
    return { words: element.textContent.trim(), shown: top >= 0 && left >= 0 };
  });
  expect(
    first.words === 'Skip to main content' && first.shown,
    `${theme}: the first stop is "${first.words}"${first.shown ? '': ', and it is not shown'}`,
  );
  await page.screenshot({
    path: join(out, `skip-link-${theme}.png`),
    clip: { x: 0, y: 0, width: 1440, height: 120 },
  });
  await page.keyboard.press('Enter');
  expect(
    (await page.evaluate(() => document.activeElement.id)) === 'main',
    `${theme}: the skip link did not move focus to the main content`,
  );
  expect(
    page.url() === start,
    `${theme}: the skip link loaded ${page.url()}`,
  );

  await page.evaluate(() => scrollTo(0, 200));
  await follow(
    page,
    page.getByRole('link', { name: 'Cycles', exact: true }),
    '/admin/cycles',
  );
  const after = await page.evaluate(() => ({
    focus: document.activeElement.id,
    top: scrollY,
  }));
  expect(
    after.focus === 'main' && after.top === 0,
    `${theme}: after a move focus is on "${after.focus}" and the page is ${after.top} down`,
  );
  await context.close();
}

// ---- Menu, with real focus ---------------------------------------------
const panelIsClosed = () => document.querySelector('.pop')?.hidden !== false;
const panelIsOpen = () => document.querySelector('.pop')?.hidden === false;
const focusIsOn = (selector) =>
  document.activeElement?.matches(selector) ?? false;

export async function checkMenu(theme) {
  const { context, page } = await openAs(ADMIN, theme, 390);
  await load(page);
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const panel = page.locator('.pop');
  const opens = async (button, what) => {
    await button.click();
    await settles(
      page,
      panelIsOpen,
      undefined,
      `${theme}: ${what} did not open the panel`,
    );
    expect(
      (await button.getAttribute('aria-expanded')) === 'true',
      `${theme}: ${what} does not report itself expanded`,
    );
  };
  const closesWithFocusOn = async (selector, how) => {
    await settles(
      page,
      panelIsClosed,
      undefined,
      `${theme}: the panel did not close on ${how}`,
    );
    await settles(
      page,
      focusIsOn,
      selector,
      `${theme}: focus did not return to its button after ${how}`,
    );
  };

  expect(
    (await menu.getAttribute('aria-expanded')) === 'false' &&
      !(await panel.isVisible()),
    `${theme}: the panel is open before Menu is pressed`,
  );
  await opens(menu, 'Menu');
  const current = await panel.locator('[aria-current="page"]').allInnerTexts();
  expect(
    current.join() === 'My surveys',
    `${theme}: the panel marks "${current.join()}" as current on My surveys`,
  );

  // Tab from the button reaches the first destination: ordinary links, not a menu of items.
  await page.keyboard.press('Tab');
  expect(
    (await page.evaluate(() => document.activeElement.textContent.trim())) ===
      'Dashboard',
    `${theme}: Tab from Menu does not reach the first destination`,
  );
  await page.keyboard.press('Escape');
  await closesWithFocusOn('.menu-btn', 'Escape');
  expect(
    (await menu.getAttribute('aria-expanded')) === 'false',
    `${theme}: Menu still reports itself expanded`,
  );

  await opens(menu, 'Menu');
  await page.mouse.click(195, 800);
  await closesWithFocusOn('.menu-btn', 'a press outside');

  await opens(menu, 'Menu');
  await panel.getByRole('link', { name: 'My surveys', exact: true }).click();
  await closesWithFocusOn('.menu-btn', 'the choice of the page already shown');

  await opens(menu, 'Menu');
  await follow(
    page,
    panel.getByRole('link', { name: 'People', exact: true }),
    '/admin/users',
  );
  expect(
    new URL(page.url()).pathname === '/admin/users',
    `${theme}: People in the panel led to ${page.url()}`,
  );
  await closesWithFocusOn('#main', 'a move to another page');

  // Crossing 1239 with the panel open closes it.
  await page.setViewportSize({ width: 1239, height: 900 });
  await opens(menu, 'Menu at 1239');
  await page.setViewportSize({ width: 1240, height: 900 });
  await closesWithFocusOn('.user-btn', 'the window crossing 1239');

  // At 1240 and above the account button opens the same panel.
  const account = page.locator('.user-btn');
  await opens(account, 'the account button');
  await page.keyboard.press('Escape');
  await closesWithFocusOn('.user-btn', 'Escape at 1240');

  // Signing out leaves the bar of a person who is not signed in.
  await opens(account, 'the account button');
  await panel.getByRole('button', { name: 'Sign out', exact: true }).click();
  await settles(
    page,
    () =>
      document.querySelectorAll('.bar button').length === 1 &&
      document.querySelectorAll('.bar nav, .bar .pop').length === 0,
    undefined,
    `${theme}: the signed-out bar holds more than the mark, the name and the theme control`,
  );
  await page.screenshot({
    path: join(out, `signed-out-bar-${theme}.png`),
    clip: { x: 0, y: 0, width: 1240, height: 120 },
  });
  await context.close();
}

// ---- the theme control in a real browser -----------------------
const themeIs = (theme) =>
  document.documentElement.getAttribute('data-theme') === theme;

export async function checkThemeControl(theme) {
  const other = theme === 'dark' ? 'light' : 'dark';
  const { context, page } = await openAs(STAFF, theme, 1440);
  await load(page);
  const paper = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const toggle = page.locator('app-theme-toggle button');

  await settles(
    page,
    themeIs,
    theme,
    `${theme}: the page does not follow the device`,
  );
  const before = await paper();
  expect(
    (await toggle.getAttribute('aria-label')) === `Switch to ${other} theme`,
    `${theme}: the control is named "${await toggle.getAttribute('aria-label')}"`,
  );
  // its icon is a drawing from the sprite the root mounts, not a character of a font.
  const drawn = await toggle.evaluate((button) => {
    const symbol = document.querySelector(
      button.querySelector('use')?.getAttribute('href') ?? '#none',
    );
    return (
      symbol?.tagName === 'symbol' &&
      button.querySelector('svg').getBoundingClientRect().width === 20
    );
  });
  expect(
    drawn,
    `${theme}: the theme control's icon is not drawn from the sprite`,
  );
  await toggle.hover();
  await page.waitForTimeout(600);
  expect(
    (await page
      .locator('[role="tooltip"]')
      .innerText()
      .catch(() => '')) === `Switch to ${other} theme`,
    `${theme}: the theme control shows no tooltip with its name`,
  );
  await page.screenshot({
    path: join(out, `theme-tooltip-${theme}.png`),
    clip: { x: 1040, y: 0, width: 400, height: 120 },
  });

  await toggle.click();
  expect(
    (await page.evaluate(themeIs, other)) && (await paper()) !== before,
    `${theme}: the control did not switch the theme at once`,
  );
  await settles(
    page,
    (name) =>
      document
        .querySelector('app-theme-toggle button')
        .getAttribute('aria-label') === name,
    `Switch to ${theme} theme`,
    `${theme}: the control was not renamed`,
  );
  // The pointer is still on the control, so its tooltip is still showing: it must say
  // what the control would do now, not what it has just done.
  await settles(
    page,
    (name) =>
      document.querySelector('app-theme-toggle [role="tooltip"]')
        ?.textContent === name,
    `Switch to ${theme} theme`,
    `${theme}: after a press the tooltip still names the theme just left`,
  );
  await page.screenshot({
    path: join(out, `theme-tooltip-after-press-${theme}.png`),
    clip: { x: 1040, y: 0, width: 400, height: 120 },
  });
  await page.reload({ waitUntil: 'networkidle' });
  expect(
    await page.evaluate(themeIs, other),
    `${theme}: the choice did not survive a reload`,
  );

  await page.locator('.user-btn').click();
  await page
    .getByRole('button', { name: 'Match my device', exact: true })
    .click();
  expect(
    await page.evaluate(themeIs, theme),
    `${theme}: Match my device did not return to the device's theme`,
  );
  expect(
    (await page.evaluate((key) => localStorage.getItem(key), THEME_KEY)) ===
      'device',
    `${theme}: device was not stored as the choice`,
  );

  await page.emulateMedia({ colorScheme: other });
  await settles(
    page,
    themeIs,
    other,
    `${theme}: the page did not follow a change of the device's setting`,
  );
  await context.close();
}

// ---- every item leads to a page, and the old routes still render
const ITEMS = [
  ['Dashboard', '/admin'],
  ['Surveys', '/admin/surveys'],
  ['Cycles', '/admin/cycles'],
  ['People', '/admin/users'],
  ['My surveys', '/survey'],
];

/**
 * The first build's icons are characters of its icon font, which the compatibility layer
 * serves from the product. A name whose drawing is wider than the icon's own size has
 * not been turned into an icon: it is being read as a word.
 */
const iconsReadAsWords = () =>
  [...document.querySelectorAll('.material-icons-outlined')]
    .filter((icon) => icon.getClientRects().length > 0)
    .filter((icon) => {
      const drawing = document.createRange();
      drawing.selectNodeContents(icon);
      return (
        drawing.getBoundingClientRect().width >
        1.5 * parseFloat(getComputedStyle(icon).fontSize)
      );
    })
    .map((icon) => icon.textContent.trim());

export const wordsInsteadOfIcons = new Set();

async function rendered(page, what, theme) {
  const state = await page.evaluate(() => ({
    words: document.querySelector('main').innerText.trim().length,
    title: document.title,
  }));
  expect(
    state.words > 0,
    `${theme}: ${what} renders nothing in the main region`,
  );
  (await page.evaluate(iconsReadAsWords)).forEach((name) =>
    wordsInsteadOfIcons.add(name),
  );
  return state;
}

export async function checkRoutes(theme) {
  const { context, page } = await openAs(ADMIN, theme, 1440);
  const refused = new Set();
  page.on('response', (response) => {
    if (response.status() >= 400)
      refused.add(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  await load(page);

  // The first build's icon font is served by the product and draws an icon it holds.
  const icon = await page.evaluate(async () => {
    await document.fonts.load("24px 'Material Icons Outlined'");
    const probe = document.createElement('span');
    probe.className = 'material-icons-outlined';
    probe.textContent = 'star_outline';
    document.body.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return {
      loaded: document.fonts.check("24px 'Material Icons Outlined'"),
      width,
    };
  });
  expect(
    icon.loaded && icon.width === 24,
    `${theme}: the first build's icon font is not drawing: star_outline is ${icon.width} wide`,
  );

  // Each navigation item, followed in turn. The bar shows these and no
  // other, so that no item can be added without being walked.
  const shown = await page.locator('.bar .nav a').allInnerTexts();
  expect(
    shown.join() === ITEMS.map(([item]) => item).join(),
    `${theme}: the bar shows ${shown.join(', ')}, and the check walks ${ITEMS.map(([item]) => item).join(', ')}`,
  );
  for (const [item, path] of ITEMS) {
    await follow(
      page,
      page.locator('.bar .nav').getByRole('link', { name: item, exact: true }),
      path,
    );
    const state = await rendered(page, item, theme);
    const current = await page
      .locator('.bar .nav a[aria-current="page"]')
      .allInnerTexts();
    expect(
      new URL(page.url()).pathname === path,
      `${theme}: ${item} led to ${page.url()}`,
    );
    expect(
      current.join() === item,
      `${theme}: on ${item} the current item is "${current.join()}"`,
    );
    expect(
      state.title === `${item} | Orbit 360`,
      `${theme}: the title on ${item} is "${state.title}"`,
    );
    await page.mouse.move(720, 700);
    await page.screenshot({
      path: join(
        out,
        `route-${item.toLowerCase().replace(' ', '-')}-${theme}.png`,
      ),
      fullPage: true,
    });
  }

  // The pages no item leads to, reached as a followed link reaches them. The pages of
  // one record (a survey's editor, a cycle's assignments and reports, the response form)
  // are not walked: the check answers the API itself and has no record to open, and
  // each of those pages is rebuilt with its feature and checked there.
  const deeper = [
    ['/admin/settings', 'Settings'],
    ['/admin/reports', 'Reports'],
    ['/admin/surveys/new', 'New survey'],
    ['/admin/cycles/new', 'New cycle'],
  ];
  for (const [path, what] of deeper) {
    await visit(page, path);
    expect(
      new URL(page.url()).pathname === path,
      `${theme}: ${what} at ${path} was replaced by ${page.url()}`,
    );
    await rendered(page, what, theme);
    await page.screenshot({
      path: join(
        out,
        `route-${what.toLowerCase().replace(/[^a-z]+/g, '-')}-${theme}.png`,
      ),
      fullPage: true,
    });
  }
  if (refused.size)
    notes.push(`${theme}: the API refused ${[...refused].join('; ')}`);

  // After the walk the browser holds the theme key or nothing.
  await page.locator('app-theme-toggle button').click();
  const kept = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: sessionStorage.length,
  }));
  expect(
    kept.local.every((key) => key === 'orbit360.theme') && kept.session === 0,
    `${theme}: the browser holds ${JSON.stringify(kept)} after the walk`,
  );
  await context.close();
}
