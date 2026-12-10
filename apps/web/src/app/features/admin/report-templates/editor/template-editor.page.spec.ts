import { ActivatedRoute, convertToParamMap } from '@angular/router';
import type {
  ReportTemplateDefinition,
  ReportTemplateDetail,
  ReportTemplateVersionDetail,
  SurveyDetail,
  SurveyVersionDetail,
  SurveyVersionId,
} from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  allSaid,
  render,
  said,
  settle,
  standInForModalDialogs,
} from '../../dashboard/render.testing';
import { answer, fail, standInApi } from '../testing/api.stand-in';
import {
  BANDED_DEFINITION,
  Q3,
  STANDARD_DEFINITION,
  STANDARD_SUMMARY,
  SURVEY_DEFINITION,
  TEMPLATE_ID,
  aDetail,
  aPublishedDetail,
} from '../testing/templates.testing';
import { TemplateEditorPage } from './template-editor.page';

const ROUTE = {
  provide: ActivatedRoute,
  useValue: {
    snapshot: { paramMap: convertToParamMap({ templateId: TEMPLATE_ID }) },
  },
};

async function open(detail: ReportTemplateDetail = aDetail()) {
  standInForModalDialogs();
  const { calls, provider } = standInApi();
  const fixture = render(TemplateEditorPage, {}, [provider, ROUTE]);
  const root = fixture.nativeElement as HTMLElement;
  answer(calls.get[0], detail);
  if (detail.survey) {
    answer(calls.survey[0], {
      latestVersion: {
        id: 'sv-1' as SurveyVersionId,
        title: 'Team 360',
        versionNumber: 1,
      },
    } as SurveyDetail);
    answer(calls.surveyVersion[0], {
      definition: SURVEY_DEFINITION,
    } as SurveyVersionDetail);
  }
  await settle(fixture);
  const button = (words: string, within: ParentNode = root) => {
    const found = Array.from(within.querySelectorAll('button')).find(
      (b) => said(b) === words,
    );
    if (!found) throw new Error(`no button "${words}"`);
    return found;
  };
  const row = (title: string) => {
    const found = Array.from(
      root.querySelectorAll<HTMLElement>('li.block'),
    ).find((li) => said(li.querySelector('.block-title')) === title);
    if (!found) throw new Error(`no block "${title}"`);
    return found;
  };
  const tab = (name: string) => {
    const found = Array.from(
      root.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((t) => said(t).startsWith(name));
    if (!found) throw new Error(`no tab ${name}`);
    return found;
  };
  const dialog = () => root.querySelector('app-publish-dialog dialog[open]');
  return {
    fixture,
    root,
    calls,
    button,
    row,
    tab,
    dialog,
    page: fixture.componentInstance,
  };
}

const titleInput = (root: HTMLElement) => {
  const input = root.querySelector<HTMLInputElement>(
    'app-block-settings input[name="title"]',
  );
  if (!input) throw new Error('no title');
  return input;
};

describe('TemplateEditorPage', () => {
  it('adds strengths and areas, moves it above By competency with the keyboard, titles it and removes the spread, and saves that', async () => {
    const { fixture, root, calls, button, row } = await open();

    const kind = root.querySelector<HTMLSelectElement>(
      'select[name="add-kind"]',
    );
    if (!kind) throw new Error('no kinds');
    kind.value = 'STRENGTHS_AND_AREAS';
    kind.dispatchEvent(new Event('change'));
    button('Add block').click();
    await settle(fixture);

    // The new block is chosen: its settings are open.
    const title = titleInput(root);
    title.value = 'Where you stand out';
    title.dispatchEvent(new Event('input'));
    await settle(fixture);

    // Up past Comments, Question by question, Spread, By rater group and By category.
    for (let i = 0; i < 5; i += 1) {
      row('Where you stand out')
        .querySelector<HTMLButtonElement>('button[aria-label^="Move up"]')
        ?.click();
      await settle(fixture);
    }
    row('Spread of ratings')
      .querySelector<HTMLButtonElement>('button[aria-label^="Remove"]')
      ?.click();
    await settle(fixture);
    expect(said(root.querySelector('.save-state'))).toBe('Unsaved changes');

    button('Save draft').click();
    const saved = calls.save[0].request.definition as ReportTemplateDefinition;
    const kinds = saved.blocks.map((b) => b.kind);
    expect(kinds.indexOf('STRENGTHS_AND_AREAS')).toBe(
      kinds.indexOf('BY_COMPETENCY') - 1,
    );
    expect(kinds).not.toContain('SPREAD');
    expect(
      saved.blocks.find((b) => b.kind === 'STRENGTHS_AND_AREAS'),
    ).toMatchObject({
      title: 'Where you stand out',
    });
    answer(calls.save[0], aDetail(saved));
    await settle(fixture);
    expect(said(root.querySelector('.save-state'))).toBe('Saved');
  });

  it('offers the choice for comments that say nothing for the whole template, beside its Comments blocks, and saves leaving them out', async () => {
    const { fixture, root, calls, button } = await open();
    const choice = (value: string) =>
      root.querySelector<HTMLInputElement>(
        `app-saying-nothing input[value="${value}"]`,
      );

    // Not one block's setting: shown whichever block is chosen, outside the chosen block's settings.
    expect(choice('KEEP')?.checked).toBe(true);
    expect(root.querySelector('.settings-col app-saying-nothing')).toBeNull();

    choice('LEAVE_OUT')?.click();
    await settle(fixture);
    button('Save draft').click();

    const saved = calls.save[0].request.definition as ReportTemplateDefinition;
    expect(saved.commentsSayingNothing).toBe('LEAVE_OUT');
  });

  it('sets the copyright line under the settings of the whole template, in every template, and saves it', async () => {
    const withoutComments: ReportTemplateDefinition = {
      ...STANDARD_DEFINITION,
      blocks: STANDARD_DEFINITION.blocks.filter((b) => b.kind !== 'COMMENTS'),
    };
    const { fixture, root, calls, button } = await open(
      aDetail(withoutComments, {
        draft: {
          definition: withoutComments,
          copyrightLine: 'The line of before',
          editCounter: 3,
          problems: [],
        },
      }),
    );
    const line = root.querySelector<HTMLInputElement>(
      '.whole-template app-copyright-line input',
    );

    expect(root.querySelector('app-saying-nothing')).toBeNull();
    expect(said(root.querySelector('.whole-template legend'))).toBe(
      'Settings of the whole template',
    );
    expect(line?.value).toBe('The line of before');
    expect(line?.matches(':disabled')).toBe(false);

    if (!line) throw new Error('no copyright line');
    line.value = '© 2025 Example';
    line.dispatchEvent(new Event('change'));
    await settle(fixture);
    button('Save draft').click();

    const saved = calls.save[0].request.definition as ReportTemplateDefinition;
    expect(saved.copyrightLine).toBe('© 2025 Example');
  });

  it('shows the line of the latest version, and lets no one change it, where the template is read only', async () => {
    const { fixture, root, calls } = await open(aPublishedDetail());
    answer(calls.version[0], {
      definition: STANDARD_DEFINITION,
      copyrightLine: 'The line of version 2',
    } as ReportTemplateVersionDetail);
    await settle(fixture);
    const line = root.querySelector<HTMLInputElement>(
      'app-copyright-line input',
    );

    expect(line?.value).toBe('The line of version 2');
    expect(line?.matches(':disabled')).toBe(true);
  });

  it('hides the choice in a template without a Comments block, unless it leaves them out, so it can still be seen and undone', async () => {
    const withoutComments = (
      setting: ReportTemplateDefinition['commentsSayingNothing'],
    ): ReportTemplateDefinition => ({
      ...STANDARD_DEFINITION,
      blocks: STANDARD_DEFINITION.blocks.filter((b) => b.kind !== 'COMMENTS'),
      ...(setting ? { commentsSayingNothing: setting } : {}),
    });

    const kept = await open(aDetail(withoutComments(undefined)));
    expect(kept.root.querySelector('app-saying-nothing')).toBeNull();

    const leftOut = await open(aDetail(withoutComments('LEAVE_OUT')));
    expect(
      leftOut.root.querySelector<HTMLInputElement>(
        'app-saying-nothing input[value="LEAVE_OUT"]',
      )?.checked,
    ).toBe(true);
  });

  it('offers no control to remove the head, who responded or the account of anonymity', async () => {
    const { row } = await open();

    expect(
      row('Head').querySelector(
        'button[aria-label^="Remove"], button[aria-label^="Move"]',
      ),
    ).toBeNull();
    expect(
      row('Who responded').querySelector('button[aria-label^="Remove"]'),
    ).toBeNull();
    expect(
      row('How anonymity works in this report').querySelector(
        'button[aria-label^="Remove"], button[aria-label^="Move"]',
      ),
    ).toBeNull();
  });

  it('keeps the changes when the save is refused as stale, and loads the current draft when asked', async () => {
    const { fixture, root, calls, button } = await open();
    const name = root.querySelector<HTMLInputElement>('input[name="name"]');
    if (!name) throw new Error('no name');
    name.value = 'Mine';
    name.dispatchEvent(new Event('input'));
    button('Save draft').click();
    fail(
      calls.save[0],
      new ApiFailure(409, 'REPORT_TEMPLATE_STALE', 'x', undefined, 'r'),
    );
    await settle(fixture);

    expect(said(root.querySelector('[role="alert"]'))).toContain(
      'Someone else changed this template',
    );
    expect(name.value).toBe('Mine');
    button('Load the current draft').click();
    answer(calls.get[1], aDetail(STANDARD_DEFINITION, { name: 'Theirs' }));
    await settle(fixture);
    expect(
      root.querySelector<HTMLInputElement>('input[name="name"]')?.value,
    ).toBe('Theirs');
  });

  it('refuses to publish with every problem listed, each leading to its setting', async () => {
    const problems = [
      {
        path: 'scoring.competencies.0.questions',
        message: 'Sets direction is not on the main scale.',
      },
      { path: 'blocks.1.title', message: 'The title is too long.' },
    ];
    const own: ReportTemplateDefinition = {
      ...STANDARD_DEFINITION,
      scoring: {
        ...STANDARD_DEFINITION.scoring,
        competencies: [
          {
            key: 'competency-1',
            name: 'Leading',
            questions: [{ questionId: Q3, weight: 1 }],
            weight: 1,
          },
        ],
      },
    };
    const { fixture, root, calls, button, tab, dialog } = await open(
      aDetail(own, {
        draft: {
          definition: own,
          copyrightLine: null,
          editCounter: 3,
          problems,
        },
      }),
    );

    expect(said(tab('Competencies and maps'))).toContain('1');
    expect(said(tab('Blocks'))).toContain('1');
    button('Publish').click();
    await settle(fixture);
    expect(said(dialog()?.querySelector('h2'))).toBe(
      'Put right 2 problems before publishing',
    );
    expect(allSaid(dialog() as Element, 'li')).toEqual([
      'Sets direction is not on the main scale.',
      'The title is too long.',
    ]);
    expect(calls.publish).toHaveLength(0);

    button(
      'Sets direction is not on the main scale.',
      dialog() as Element,
    ).click();
    await settle(fixture);
    await settle(fixture);
    expect(tab('Competencies and maps').getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(document.activeElement?.getAttribute('name')).toBe(
      'competencyQuestion',
    );
    expect(
      said(root.querySelector('app-competencies-panel .field-error')),
    ).toBe('Sets direction is not on the main scale.');
  });

  it('confirms the version to be created and publishes it', async () => {
    const { fixture, root, calls, button, dialog } = await open();

    button('Publish').click();
    await settle(fixture);
    expect(said(dialog()?.querySelector('h2'))).toBe('Publish version 1?');
    button('Publish version 1', dialog() as Element).click();
    expect(calls.publish[0].request).toEqual({ editCounter: 3 });
    answer(calls.publish[0], {
      versionNumber: 1,
    } as ReportTemplateVersionDetail);
    answer(calls.get[1], aPublishedDetail());
    await settle(fixture);

    expect(said(root)).toContain('Version 1 published');
    expect(said(root)).toContain('Start a new draft');
  });

  it('asks before leaving with unsaved changes, and stays when asked to', async () => {
    const { fixture, root, page, button } = await open();
    expect(page.confirmLeave()).toBe(true);

    const name = root.querySelector<HTMLInputElement>('input[name="name"]');
    if (!name) throw new Error('no name');
    name.value = 'Changed';
    name.dispatchEvent(new Event('input'));
    await settle(fixture);
    const asked = page.confirmLeave() as Promise<boolean>;
    await settle(fixture);
    const leave = root.querySelector('app-dialog:last-of-type dialog[open]');
    expect(said(leave?.querySelector('h2'))).toBe('Leave without saving?');
    button('Keep editing', leave as Element).click();
    await expect(asked).resolves.toBe(false);

    const again = page.confirmLeave() as Promise<boolean>;
    await settle(fixture);
    button('Leave without saving').click();
    await expect(again).resolves.toBe(true);
  });

  it('shows the standard report read only, with nothing to save or publish', async () => {
    const standard = aDetail(STANDARD_DEFINITION, {
      ...STANDARD_SUMMARY,
      draft: null,
      versions: aPublishedDetail().versions,
    });
    const { fixture, root, calls } = await open(standard);
    answer(calls.version[0], {
      definition: STANDARD_DEFINITION,
    } as ReportTemplateVersionDetail);
    await settle(fixture);

    expect(said(root)).toContain(
      'The standard report is today’s report and cannot be changed.',
    );
    expect(root.querySelector('button.add')).toBeNull();
    expect(Array.from(root.querySelectorAll('button')).map(said)).not.toContain(
      'Save draft',
    );
    expect(
      root.querySelector<HTMLFieldSetElement>('fieldset.settings-col')
        ?.disabled,
    ).toBe(true);
    expect(root.querySelectorAll('li.block')).toHaveLength(
      STANDARD_DEFINITION.blocks.length,
    );
  });

  it('starts a new draft of a published template', async () => {
    const { fixture, calls, button, root } = await open(aPublishedDetail());

    button('Start a new draft').click();
    answer(calls.startDraft[0], aDetail());
    await settle(fixture);
    expect(Array.from(root.querySelectorAll('button')).map(said)).toContain(
      'Save draft',
    );
  });

  it('says what is wrong beside a setting as soon as it is typed', async () => {
    const { fixture, root } = await open();
    const title = titleInput(root);
    title.value = '';
    title.dispatchEvent(new Event('input'));
    await settle(fixture);

    expect(said(root.querySelector('app-block-settings .field-error'))).toBe(
      'Give this block a title.',
    );
    expect(said(root.querySelector('.problems'))).toContain(
      'Give this block a title.',
    );
  });

  it('says no "score", "grade" or "rank" in any word of the editor', async () => {
    const own: ReportTemplateDefinition = {
      ...BANDED_DEFINITION,
      scoring: {
        ...BANDED_DEFINITION.scoring,
        competencies: [
          { key: 'competency-1', name: 'Leading', questions: [], weight: 1 },
        ],
      },
      maps: [
        { key: 'map-1', name: 'Teamwork', competencyKeys: ['competency-1'] },
      ],
    };
    const { fixture, root, button, tab, row } = await open(aDetail(own));
    const words: string[] = [];
    const take = () => {
      words.push(said(root));
      root.querySelectorAll('option, [aria-label], [title]').forEach((el) => {
        words.push(
          el.textContent ?? '',
          el.getAttribute('aria-label') ?? '',
          el.getAttribute('title') ?? '',
        );
      });
    };
    for (const block of allSaid(root, 'li.block .block-title')) {
      row(block).querySelector<HTMLButtonElement>('.block-open')?.click();
      await settle(fixture);
      take();
    }
    for (const name of [
      'How figures',
      'Competencies',
      'Bands',
      'Group labels',
    ]) {
      tab(name).click();
      await settle(fixture);
      take();
    }
    button('Publish').click();
    await settle(fixture);
    take();

    expect(words.join(' ')).not.toMatch(
      /\b(score|scores|scored|scoring|grade|grades|graded|rank|ranks|ranked|ranking)\b/i,
    );
  });
});
