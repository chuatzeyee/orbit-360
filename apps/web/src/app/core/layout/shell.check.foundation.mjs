// The shell's browser check, first part: what the global
// styles and the start-up script give every page. See shell.check.mjs.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOUNDARIES,
  STAFF,
  THEME_KEY,
  base,
  browser,
  colourOf,
  expect,
  load,
  openAs,
  origin,
  sideways,
  webSrc,
} from './shell.check.kit.mjs';

// ---- the start-up script alone sets the theme ---------------------
// Light is the default whatever the device says; "device" follows it.
export async function checkThemeBeforeFirstPaint() {
  const cases = [
    { stored: 'dark', device: 'light', expected: 'dark' },
    { stored: 'light', device: 'dark', expected: 'light' },
    { stored: null, device: 'dark', expected: 'light' },
    { stored: null, device: 'light', expected: 'light' },
    { stored: 'device', device: 'dark', expected: 'dark' },
    { stored: 'device', device: 'light', expected: 'light' },
    { stored: 'sepia', device: 'dark', expected: 'light' },
  ];
  for (const { stored, device, expected } of cases) {
    const context = await browser.newContext({ colorScheme: device });
    const page = await context.newPage();
    if (stored) {
      await page.addInitScript(
        ([key, value]) => localStorage.setItem(key, value),
        [THEME_KEY, stored],
      );
    }
    // The application's own scripts are held back: whatever sets the theme is theme-init.js.
    await page.route('**/*', (route) => {
      const request = route.request();
      const isScript = request.resourceType() === 'script';
      return isScript && !request.url().endsWith('/theme-init.js')
        ? route.abort()
        : route.continue();
    });
    await page.goto(base + '/', { waitUntil: 'load' });
    const seen = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      scheme: getComputedStyle(document.documentElement).colorScheme,
      started: document.querySelector('app-root')?.childElementCount ?? 0,
      inlineScripts: [...document.scripts].filter((script) => !script.src)
        .length,
    }));
    const what = `stored ${stored}, device ${device}`;
    expect(
      seen.started === 0,
      `${what}: the application started, so the check proves nothing`,
    );
    expect(
      seen.theme === expected,
      `${what}: data-theme is ${seen.theme}, expected ${expected}`,
    );
    expect(
      seen.scheme === expected,
      `${what}: color-scheme is ${seen.scheme}, expected ${expected}`,
    );
    expect(
      seen.inlineScripts === 0,
      `the entry page holds ${seen.inlineScripts} inline script(s)`,
    );
    await context.close();
  }
}

// ---- the two typefaces, Google Sans and Fraunces ----------------
export async function checkFonts(theme) {
  const { context, page } = await openAs(STAFF, theme, 1440);
  await load(page);
  const fonts = await page.evaluate(() => {
    const faces = [];
    for (const sheet of document.styleSheets) {
      for (const rule of sheet.cssRules) {
        if (rule instanceof CSSFontFaceRule) {
          faces.push({
            family: rule.style
              .getPropertyValue('font-family')
              .replace(/['"]/g, ''),
            display: rule.style.getPropertyValue('font-display'),
            src: rule.style.getPropertyValue('src'),
          });
        }
      }
    }
    return {
      faces,
      body: document.fonts.check("16px 'Google Sans Variable'"),
      display: document.fonts.check("100 40px 'Fraunces'"),
      bodyFamily: getComputedStyle(document.body).fontFamily,
      mark: getComputedStyle(document.querySelector('.mark')).fontFamily,
    };
  });
  expect(
    fonts.body && fonts.display,
    `${theme}: a typeface did not load (Google Sans ${fonts.body}, Fraunces ${fonts.display})`,
  );
  expect(
    /^"?Google Sans Variable/.test(fonts.bodyFamily),
    `${theme}: body text is set in ${fonts.bodyFamily}`,
  );
  expect(
    /^"?Fraunces/.test(fonts.mark),
    `${theme}: the wordmark is set in ${fonts.mark}`,
  );
  for (const family of ['Google Sans Variable', 'Fraunces']) {
    const face = fonts.faces.find((candidate) => candidate.family === family);
    expect(
      face?.display === 'swap',
      `${family} does not declare font-display: swap`,
    );
    expect(
      face && !/https?:/.test(face.src.replace(origin, '')),
      `${family} is loaded from another site`,
    );
  }
  await context.close();

  // With the font files held back, text is still shown, in a face of the device.
  const held = await openAs(STAFF, theme, 1440, { holdsBack: true });
  await held.page.route('**/*.woff2', (route) => route.abort());
  await held.page.goto(base + '/', { waitUntil: 'networkidle' });
  const shown = await held.page.evaluate(() => {
    const mark = document.querySelector('.mark').getBoundingClientRect();
    return {
      width: mark.width,
      loaded: document.fonts.check("16px 'Google Sans Variable'"),
    };
  });
  expect(
    !shown.loaded,
    `${theme}: the fonts were not held back, so the check proves nothing`,
  );
  expect(
    shown.width > 60,
    `${theme}: text is not shown while the typefaces are missing`,
  );
  await held.context.close();
}

// ---- base styles and type roles, as the browser computes them -----------
export async function checkBase(theme) {
  const { context, page } = await openAs(STAFF, theme, 1440);
  await load(page);
  await page.evaluate(() => {
    document
      .querySelector('main')
      .insertAdjacentHTML(
        'afterbegin',
        '<h1 class="headline" id="check-headline">Two things need your feedback.</h1><button id="check-button">A native button</button>',
      );
  });
  const size = (selector) =>
    page.evaluate((target) => {
      const style = getComputedStyle(document.querySelector(target));
      return `${parseFloat(style.fontSize)} on ${Math.round(parseFloat(style.lineHeight))}`;
    }, selector);

  expect(
    (await size('body')) === '15 on 23',
    `${theme}: body text is ${await size('body')}, expected 15 on 23`,
  );
  expect(
    (await size('#check-headline')) === '48 on 50',
    `${theme}: the headline at 1440 is ${await size('#check-headline')}, expected 48 on 50`,
  );
  await page.setViewportSize({ width: 390, height: 900 });
  expect(
    (await size('#check-headline')) === '32 on 35',
    `${theme}: the headline at 390 is ${await size('#check-headline')}, expected 32 on 35`,
  );
  await page.setViewportSize({ width: 1440, height: 900 });

  // a focused control shows a ring of 2 pixels in --focus, 2 pixels outside it.
  await page.keyboard.press('Tab');
  await page.locator('#check-button').focus();
  const ring = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('#check-button'));
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      offset: style.outlineOffset,
      colour: style.outlineColor,
    };
  });
  const focus = await colourOf(page, '--focus');
  expect(
    ring.style === 'solid' &&
      ring.width === '2px' &&
      ring.offset === '2px' &&
      ring.colour === focus,
    `${theme}: the focus ring is ${JSON.stringify(ring)}, expected 2px solid ${focus}, offset 2px`,
  );

  // the root size follows the reader, and scrollbars are the platform's.
  const sheet = await (
    await page.request.get(
      await page
        .locator('link[rel="stylesheet"]')
        .first()
        .evaluate((link) => link.href),
    )
  ).text();
  expect(
    /html\s*\{[^}]*font-size:\s*100%/.test(sheet),
    'the root font size is not 100 per cent',
  );
  expect(
    !/scrollbar/.test(sheet),
    'the global styles restyle the scrollbar',
  );
  expect(
    !/@import|https?:\/\//.test(sheet.replace(/\/\*[\s\S]*?\*\//g, '')),
    'the global styles name another site',
  );
  await context.close();
}

// ---- the page pattern on both sides of each boundary --------------------
const FRAGMENT = `
  <div id="check-pattern">
    <div class="row r3" id="check-r3"><div class="m">Margin</div><div class="c">Measure</div><div class="a">Aside</div></div>
    <div class="row" id="check-r2"><div class="m">Margin</div><div class="c">Measure</div></div>
    <div class="row ruled"><div class="m">Margin</div><div class="c span">Measure across the aside</div></div>
  </div>`;

export async function checkPagePattern(theme) {
  const { context, page } = await openAs(STAFF, theme, 1440);
  await load(page);
  await page.evaluate((html) => {
    const main = document.querySelector('main');
    main.replaceChildren();
    main.insertAdjacentHTML('afterbegin', html);
  }, FRAGMENT);

  for (const width of [320, ...BOUNDARIES, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const box = await page.evaluate(() => {
      const rect = (selector) =>
        document.querySelector(selector).getBoundingClientRect().toJSON();
      const main = document.querySelector('main');
      return {
        m: rect('#check-r3 > .m'),
        c: rect('#check-r3 > .c'),
        a: rect('#check-r3 > .a'),
        m2: rect('#check-r2 > .m'),
        c2: rect('#check-r2 > .c'),
        pad: parseFloat(getComputedStyle(main).paddingLeft),
        content:
          main.clientWidth - 2 * parseFloat(getComputedStyle(main).paddingLeft),
      };
    });
    const at = `${theme}: at ${width}`;
    const beside = (left, right) =>
      left.right <= right.left + 0.5 && Math.abs(left.top - right.top) < 1;
    const above = (upper, lower) => upper.bottom <= lower.top + 0.5;

    expect(!(await sideways(page)), `${at} the page scrolls sideways`);
    const pad =
      width > 1400 ? 48 : width > 1239 ? 40 : width > 899 ? 32 : width > 720 ? 24 : 16;
    expect(box.pad === pad, `${at} the page padding is ${box.pad}, expected ${pad}`);
    expect(
      box.content <= 1280,
      `${at} the content is ${box.content} wide, more than the page's greatest width`,
    );
    // The left margin column went with "Fair copy": locators sit
    // above their content at every width.
    expect(above(box.m, box.c), `${at} the locators are not above their content`);
    expect(above(box.m2, box.c2), `${at} a row of two is not locators above content`);
    if (width >= 900) {
      const aside = width > 1400 ? 340 : 320;
      expect(beside(box.c, box.a), `${at} the aside is not beside the content`);
      expect(
        Math.round(box.a.width) === aside,
        `${at} the aside is ${box.a.width} wide, expected ${aside}`,
      );
    } else {
      expect(above(box.c, box.a), `${at} the row is not one column: locators, content, aside`);
    }
  }
  await context.close();
}

// ---- every first-build token still in use has its alias ----------------
export function checkCompatibilityLayer() {
  const used = new Set();
  const read = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) read(path);
      else if (/\.(ts|html|scss)$/.test(entry.name))
        (readFileSync(path, 'utf8').match(/--sl-[a-z-]+/g) ?? []).forEach(
          (name) => used.add(name),
        );
    }
  };
  read(join(webSrc, 'app'));
  const layer = readFileSync(join(webSrc, 'styles/_compat.scss'), 'utf8');
  const defined = new Set(
    (layer.match(/^\s*--sl-[a-z-]+(?=:)/gm) ?? []).map((name) => name.trim()),
  );
  const missing = [...used].filter((name) => !defined.has(name));
  expect(
    missing.length === 0,
    `first-build tokens in use with no alias: ${missing.join(', ')}`,
  );
  expect(
    !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(layer),
    'the compatibility layer holds a colour value',
  );
}
