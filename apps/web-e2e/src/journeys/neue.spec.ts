import type { Locator, Page } from '@playwright/test';
import {
  expect,
  signInAs,
  storedState,
  test,
  type Answered,
} from '../support/site';

/**
 * The whole report, a reel opened from the summary by View Report, walked by keyboard from its first page to its
 * last: once for a report with every group shown and once for one whose peers
 * and direct reports are both not shown. The fixture fails either when the console reports an error
 * or a request leaves the site.
 */

const CYCLE = 'Spring feedback round';

async function openReport(page: Page, person: string): Promise<void> {
  await signInAs(page, person);
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: /^(My reports|Reports)$/ })
    .click();
  await page
    .locator('article')
    .filter({ hasText: CYCLE })
    .getByRole('link', { name: 'Open report' })
    .click();
  await expect(
    page.getByRole('main').getByRole('heading', { level: 1, name: person }),
  ).toBeVisible();
}

const viewReport = (page: Page): Locator =>
  page
    .getByRole('main')
    .getByRole('button', { name: 'View Report' })
    .first();
const stage = (page: Page): Locator => page.locator('dialog.nv-stage[open]');
const chrome = (page: Page): Locator => stage(page).locator('.nv-chrome--live');
const scene = (page: Page): Locator => stage(page).locator('section.nv-scene');

/** The stage at rest on a page: one scene mounted, the position said, and nothing still moving. */
async function atRest(page: Page, number: number): Promise<string> {
  await expect(chrome(page).locator('.nv-pos__n b')).toHaveText(String(number));
  await expect(scene(page)).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (animation) =>
                animation.playState === 'running' &&
                (animation.effect as KeyframeEffect | null)?.target?.closest(
                  'dialog.nv-stage',
                ),
            ).length,
      ),
    )
    .toBe(0);
  return (await scene(page).getAttribute('data-key')) ?? '';
}

interface PageRead {
  readonly key: string;
  /** Everything the page says. */
  readonly text: string;
  /** Every figure the page prints. */
  readonly figures: readonly string[];
  /** What the page says and draws for the peers, and for the direct reports. */
  readonly peers: readonly GroupLine[];
  readonly directReports: readonly GroupLine[];
}

interface GroupLine {
  readonly text: string;
  readonly marks: number;
}

/** The two anonymous groups, with the name each goes by on a page. */
const ANONYMOUS = [
  { type: 'PEER', name: 'Peers', lines: 'peers' },
  { type: 'DIRECT_REPORT', name: 'Direct reports', lines: 'directReports' },
] as const;

async function readPage(page: Page, key: string): Promise<PageRead> {
  return scene(page).evaluate((section, read) => {
    const said = (el: Element): string =>
      (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const linesOf = (group: string) =>
      Array.from(section.querySelectorAll(`[data-group="${group}"]`), (el) => ({
        text: said(el),
        marks: el.querySelectorAll('.nv-bar__at, .nv-ticks i, .nv-orbit__t')
          .length,
      }));
    return {
      key: read,
      text: said(section),
      figures: Array.from(section.querySelectorAll('.nv-num'), (el) =>
        said(el.querySelector('[data-count]') ?? el),
      ),
      peers: linesOf('PEER'),
      directReports: linesOf('DIRECT_REPORT'),
    };
  }, key);
}

/** Opens the report from the summary and walks every page to the last by the right arrow. */
async function walk(page: Page): Promise<readonly PageRead[]> {
  await viewReport(page).click();
  await expect(stage(page)).toBeVisible();
  // The strip is drawn once the takeover has handed over to the first page.
  const read: PageRead[] = [await readPage(page, await atRest(page, 1))];
  const pages = await chrome(page).locator('.nv-tick').count();
  for (let number = 2; number <= pages; number += 1) {
    await page.keyboard.press('ArrowRight');
    read.push(await readPage(page, await atRest(page, number)));
  }
  return read;
}

/** Every string anywhere in a value. */
function stringsIn(value: unknown, found: string[] = []): string[] {
  if (typeof value === 'string') {
    found.push(value);
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((inner) => stringsIn(inner, found));
  }
  return found;
}

const reportOf = (answers: readonly Answered[]): Answered => {
  const report = [...answers]
    .reverse()
    .find((answer) =>
      /^\/reports\/cycles\/[^/]+\/ratees\/[^/]+$/.test(answer.path),
    );
  if (!report) {
    throw new Error('The page never read the report.');
  }
  return report;
};

test('View Report opens the full report, which walks by keyboard, plays, lists its pages and closes', async ({
  page,
}) => {
  await openReport(page, 'Tomasz Vale');

  await test.step('the page is a summary of what was released, with one way into the whole report', async () => {
    const main = page.getByRole('main');
    await expect(main.locator('[data-figure="overall"]')).toContainText(
      /\d\.\d/,
    );
    await expect(main.locator('[data-group="PEER"]')).toContainText(
      /\d+ responses?/,
    );
    await expect(main.locator('[data-section]').first()).toBeVisible();
    // Under the name, and once more at the foot beside the way to paper.
    await expect(main.getByRole('button', { name: 'View Report' })).toHaveCount(
      2,
    );
    await expect(main.getByRole('radiogroup')).toHaveCount(0);
    await expect(page.locator('dialog.nv-stage')).toHaveCount(0);
  });

  const read = await walk(page);

  await test.step('fifteen pages in the order of the deck, the cover naming the person', async () => {
    expect(read.map((entry) => entry.key)).toEqual([
      'cover',
      'how-to-read',
      'overall',
      'section-1',
      'section-2',
      'section-3',
      'section-4',
      'section-5',
      'standouts',
      'comments-1',
      'comments-2',
      'comments-3',
      'comments-4',
      'comments-5',
      'closing',
    ]);
    expect(read[0].text).toContain('Tomasz Vale');
    for (const entry of read) {
      expect(entry.text.length, entry.key).toBeGreaterThan(20);
    }
    expect(read[3].text).toContain('Communication');
    expect(read[3].peers.length).toBeGreaterThan(0);
    expect(read[3].peers.every((line) => /\d\.\d/.test(line.text))).toBe(true);
    expect(read.at(-1)?.text).toContain('Copyright');
    expect(page.url()).toContain('view=report&page=closing');
    await expect(chrome(page).locator('[data-act="go"]')).toHaveText('Restart');
  });

  await test.step('Home and End go to either end, the left arrow back a page', async () => {
    await page.keyboard.press('Home');
    expect(await atRest(page, 1)).toBe('cover');
    await page.keyboard.press('End');
    expect(await atRest(page, 15)).toBe('closing');
    await page.keyboard.press('ArrowLeft');
    expect(await atRest(page, 14)).toBe('comments-5');
  });

  await test.step('P plays the story from a page that holds, and P pauses it', async () => {
    await page.keyboard.press('Home');
    await atRest(page, 1);
    const play = chrome(page).locator('[data-act="play"]');
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('p');
    await expect(play).toHaveAttribute('aria-pressed', 'true');
    // Left to itself the story goes on to the next page.
    await expect(chrome(page).locator('.nv-pos__n b')).toHaveText('2', {
      timeout: 20_000,
    });
    await page.keyboard.press('p');
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await atRest(page, 2);
  });

  await test.step('Play is there on every page but the last, where the story ends', async () => {
    await chrome(page).locator('.nv-tick[data-i="5"]').click();
    expect(await atRest(page, 6)).toBe('section-3');
    const play = chrome(page).locator('[data-act="play"]');
    await expect(play).toBeVisible();
    await page.keyboard.press('p');
    await expect(play).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('p');
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('End');
    expect(await atRest(page, 15)).toBe('closing');
    await expect(play).toHaveCount(0);
    await page.keyboard.press('Home');
    await atRest(page, 1);
  });

  await test.step('Pages lists the deck and jumps to a section; Escape closes the menu alone', async () => {
    await chrome(page).locator('[data-act="pages"]').click();
    const menu = stage(page).locator('.nv-pages');
    await expect(menu).toBeVisible();
    await menu
      .locator('li button', { hasText: 'Getting things done' })
      .first()
      .click();
    expect(await atRest(page, 6)).toBe('section-3');
    await chrome(page).locator('[data-act="pages"]').click();
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole('button', { name: 'Print or save as PDF' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(stage(page)).toBeVisible();
  });

  await test.step('a row of the overall picture opens its section', async () => {
    await chrome(page).locator('.nv-tick[data-i="2"]').click();
    expect(await atRest(page, 3)).toBe('overall');
    await scene(page).getByRole('button', { name: 'Open Growth' }).click();
    expect(await atRest(page, 7)).toBe('section-4');
  });

  await test.step('Escape closes the report onto the summary, with the focus back on View Report', async () => {
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.nv-stage')).toHaveCount(0);
    expect(page.url()).not.toContain('view=');
    await expect(viewReport(page)).toBeFocused();
    await expect(
      page.getByRole('main').locator('[data-figure="overall"]'),
    ).toBeVisible();
  });

  await test.step('from the summary the report still prints, a sheet a page', async () => {
    const main = page.getByRole('main');
    await expect(
      main.getByRole('button', { name: 'Print or save as PDF' }),
    ).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    const sheets = page.locator('body > .nv-print .nv-sheet');
    await expect(sheets).toHaveCount(15);
    await expect(main).toBeHidden();
    await expect(page.locator('body > .nv-print')).toHaveAttribute('inert', '');
    await page.emulateMedia({ media: null });
    await expect(sheets).toHaveCount(0);
  });
});

test('the report shows each group that is not shown as that, and nothing of it anywhere', async ({
  page,
  watch,
}) => {
  await openReport(page, 'Mei Tanaka-Wells');

  // What her peers and her direct reports gave, as the demonstration stores it: none of it may reach a page.
  interface Stored {
    readonly users: readonly { id: string; displayName: string }[];
    readonly cycles: readonly { id: string; name: string }[];
    readonly assignments: readonly {
      id: string;
      cycleId: string;
      rateeId: string;
      raterGroupType: string;
    }[];
    readonly responses: readonly {
      assignmentId: string;
      textValue: string | null;
    }[];
  }
  const stored = await storedState<Stored>(page);
  const mei = stored.users.find(
    (user) => user.displayName === 'Mei Tanaka-Wells',
  );
  const cycle = stored.cycles.find((entry) => entry.name === CYCLE);
  const hidden = new Set<string>(ANONYMOUS.map((group) => group.type));
  const hers = stored.assignments.filter(
    (assignment) =>
      assignment.rateeId === mei?.id && assignment.cycleId === cycle?.id,
  );
  // Her peers answered, too few of them; nobody was asked as a direct report. Both groups read the same on a page.
  const fromPeers = new Set(
    hers
      .filter((assignment) => hidden.has(assignment.raterGroupType))
      .map((assignment) => assignment.id),
  );
  const about = new Set(
    hers
      .filter((assignment) => !hidden.has(assignment.raterGroupType))
      .map((assignment) => assignment.id),
  );
  const wordsOf = (from: ReadonlySet<string>): string[] =>
    stored.responses
      .filter((response) => from.has(response.assignmentId))
      .flatMap((response) => (response.textValue ? [response.textValue] : []));
  // Only the sentences of the groups that are not shown are looked for: one a shown
  // rater also wrote would be on a page by right.
  const shownWords = new Set(wordsOf(about));
  const peerWords = wordsOf(fromPeers).filter(
    (words) => !shownWords.has(words),
  );
  expect(fromPeers.size).toBeGreaterThan(0);
  expect(peerWords.length).toBeGreaterThan(0);

  const sent = reportOf(watch.answers);
  const sentStrings = new Set(stringsIn(sent.body));
  for (const words of peerWords) {
    expect(sent.text).not.toContain(words);
  }

  await test.step('the summary names each group as not shown, with the reason and no count or figure', async () => {
    const main = page.getByRole('main');
    for (const group of ANONYMOUS) {
      const line = main.locator(`[data-group="${group.type}"]`);
      await expect(line).toHaveAttribute('data-state', 'NOT_SHOWN');
      await expect(line).toContainText('Not shown');
      expect(await line.innerText()).not.toMatch(/\d/);
    }
    const said = await main.innerText();
    for (const words of peerWords) {
      expect(said).not.toContain(words);
    }
    const figures = said.match(/\b\d\.\d\b/g) ?? [];
    expect(figures.length).toBeGreaterThan(0);
    expect(figures.filter((figure) => !sentStrings.has(figure))).toEqual([]);
  });

  const read = await walk(page);
  expect(read).toHaveLength(15);

  await test.step('the cover and the page on how to read say the group is not shown, with no count', async () => {
    await page.keyboard.press('Home');
    await atRest(page, 1);
    for (const group of ANONYMOUS) {
      const ring = scene(page).locator(
        `.nv-orbit__ring[data-group="${group.type}"]`,
      );
      await expect(ring).toHaveAttribute('data-state', 'withheld');
      await expect(ring.locator('.nv-orbit__t')).toHaveCount(0);
    }
    // The count in the middle is of the two groups that are shown, one response each.
    await expect(scene(page).locator('.nv-orbit__hub .nv-num')).toHaveText(
      /^2/,
    );
    await expect(scene(page).locator('.nv-orbit__t')).toHaveCount(2);
    await page.keyboard.press('ArrowRight');
    await atRest(page, 2);
    for (const group of ANONYMOUS) {
      const row = scene(page).locator('.nv-groups tr', {
        hasText: group.name,
      });
      await expect(row).toHaveAttribute('data-state', 'withheld');
      await expect(row).toContainText('Not shown');
      expect(await row.innerText()).not.toMatch(/\d/);
      await expect(row.locator('.nv-ticks')).toHaveCount(0);
    }
  });

  await test.step('every section keeps the line of the group, with the words and no figure or mark', async () => {
    for (const group of ANONYMOUS) {
      const lines = read
        .filter((entry) => entry.key.startsWith('section-'))
        .flatMap((entry) => entry[group.lines]);
      expect(lines.length, group.name).toBeGreaterThanOrEqual(14);
      for (const line of lines) {
        expect(line.text).toBe(`${group.name}Not shown`);
        expect(line.marks).toBe(0);
      }
    }
    expect(read[3].text).toContain(
      'Fewer than three peers responded, so nothing from this group is shown.',
    );
  });

  await test.step('no page of comments has the group, or a word its members wrote', async () => {
    const comments = read.filter((entry) => entry.key.startsWith('comments-'));
    expect(comments).toHaveLength(5);
    for (const entry of comments) {
      expect(entry.peers).toEqual([]);
      expect(entry.directReports).toEqual([]);
      expect(entry.text).not.toMatch(/\b(Peers|Direct reports)\b/);
    }
    for (const entry of read) {
      for (const words of peerWords) {
        expect(entry.text, entry.key).not.toContain(words);
      }
    }
  });

  await test.step('every figure on every page is one the report was sent, which holds nothing of the group', async () => {
    const figures = read.flatMap((entry) =>
      entry.figures
        .filter((figure) => /^\d+\.\d+$/.test(figure))
        .map((figure) => ({ page: entry.key, figure })),
    );
    expect(figures.length).toBeGreaterThan(30);
    expect(figures.filter(({ figure }) => !sentStrings.has(figure))).toEqual(
      [],
    );
    const released = stringsIn(
      (function peersIn(value: unknown, found: object[] = []): object[] {
        if (value && typeof value === 'object') {
          if (
            hidden.has(
              String((value as { raterGroupType?: unknown }).raterGroupType),
            )
          ) {
            found.push(value);
          }
          Object.values(value).forEach((inner) => peersIn(inner, found));
        }
        return found;
      })(sent.body).filter(
        (entry) => (entry as { outcome?: unknown }).outcome === 'RELEASED',
      ),
    );
    expect(released).toEqual([]);
  });

  await test.step('an address that names a page opens it settled, and with motion reduced there is no Play', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const address = new URL(page.url());
    // The address an older link carries still opens the report.
    address.searchParams.set('view', 'neue');
    address.searchParams.set('page', 'standouts');
    await page.goto(address.toString());
    expect(await atRest(page, 9)).toBe('standouts');
    await expect(chrome(page).locator('[data-act="play"]')).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    expect(await atRest(page, 10)).toBe('comments-1');
  });

  await test.step('on paper every page is a sheet, with no control, and the stage is not printed', async () => {
    await page.emulateMedia({ media: 'print' });
    const sheets = page.locator('body > .nv-print .nv-sheet');
    await expect(sheets).toHaveCount(15);
    await expect(page.locator('dialog.nv-stage')).toBeHidden();
    // No control of the stage is on a sheet, and nothing drawn there can be pressed.
    await expect(
      page.locator('.nv-print :is([data-act], .nv-chrome, .nv-strip)'),
    ).toHaveCount(0);
    await expect(page.locator('body > .nv-print')).toHaveAttribute('inert', '');
    for (const group of ANONYMOUS) {
      const drawn = page.locator(`.nv-print [data-group="${group.type}"]`);
      await expect(drawn.first()).toBeAttached();
      await expect(
        drawn.locator('.nv-num, .nv-bar__at, .nv-ticks i, .nv-orbit__t'),
      ).toHaveCount(0);
    }
    await page.emulateMedia({ media: null });
    await expect(sheets).toHaveCount(0);
    await expect(stage(page)).toBeVisible();
  });

  await test.step('Close shuts it', async () => {
    await chrome(page).locator('[data-act="close"]').click();
    await expect(page.locator('dialog.nv-stage')).toHaveCount(0);
  });
});
