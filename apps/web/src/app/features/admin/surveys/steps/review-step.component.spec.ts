import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { QuestionId, SectionId, SurveyDetail } from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import { ToastService } from '../../../../shared/services/toast.service';
import { changeQuestion } from '../draft/draft-edits';
import type { SurveyDraftStore } from '../survey-draft.store';
import {
  allSaid,
  control,
  found,
  letDialogsOpen,
  render,
  said,
  settle,
} from '../testing/render.testing';
import { aStoreSetUp, answer } from '../testing/store.testing';
import {
  SURVEY,
  VICTOR,
  aDetail,
  aPublishedDetail,
  aVersion,
  anId,
} from '../testing/survey.testing';
import { ReviewStepComponent } from './review-step.component';

function draw(
  detail: SurveyDetail = aDetail(),
  edit?: (store: SurveyDraftStore) => void,
) {
  const setUp = aStoreSetUp();
  let store!: SurveyDraftStore;
  const fixture = render(ReviewStepComponent, {}, setUp.providers, () => {
    store = setUp.opened(detail);
    edit?.(store);
  });
  const root = fixture.nativeElement as HTMLElement;
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true);
  return {
    ...setUp,
    fixture,
    root,
    store,
    navigate,
    toasts: () =>
      TestBed.inject(ToastService)
        .toasts()
        .map((toast) => `${toast.kind}: ${toast.text}`),
    dialog: () => found<HTMLDialogElement>(root, 'dialog'),
    publish: () => found<HTMLButtonElement>(root, '.publish button'),
    async press(element: HTMLElement) {
      element.click();
      for (let turn = 0; turn < 3; turn += 1) {
        await new Promise((resolve) => setTimeout(resolve));
        await settle(fixture);
      }
    },
  };
}

describe('ReviewStepComponent', () => {
  beforeEach(() => letDialogsOpen());
  afterEach(() => document.body.replaceChildren());

  it('opens with its plain name as the page’s heading', () => {
    const { root } = draw();

    expect(said(root.querySelector('h1'))).toBe('Review');
    expect(said(root.querySelector('.step-count'))).toBe('Step 4 of 4');
  });

  describe('the summary', () => {
    it('shows the number of sections, questions and required questions, and the display mode in words', () => {
      const { root } = draw();

      expect(allSaid(root, '.figures dt')).toEqual([
        'Sections',
        'Questions',
        'Required questions',
        'Layout',
      ]);
      expect(allSaid(root, '.figures dd')).toEqual([
        '2',
        '3',
        '2',
        'One section at a time',
      ]);
    });

    it('shows each category with the number of questions in it', () => {
      const { root } = draw();

      expect(allSaid(root, '.categories li span')).toEqual([
        'Communication',
        '1',
        'Teamwork',
        '1',
        'In your words',
        '1',
      ]);
    });

    it('lists each publishing check with its result in words, as a shape and a sentence', () => {
      const { root } = draw();

      expect(allSaid(root, '.checks li')).toEqual([
        'Every item is valid',
        'At least one section',
        'Every section has a question',
      ]);
      expect(
        root.querySelectorAll('.checks li app-status.good svg'),
      ).toHaveLength(3);
    });

    it('shows the survey as a reviewer will see it, and a link to the preview that says it came from Review', () => {
      const { root } = draw();

      expect(root.querySelectorAll('app-survey-content .entry')).toHaveLength(
        3,
      );
      const preview = control(root, 'Preview survey');
      expect(preview.getAttribute('href')).toBe(
        `/admin/surveys/${SURVEY}/preview?from=review`,
      );
    });
  });

  describe('publishing', () => {
    it('"Publish survey" opens a dialog that names version 1 and says it cannot be changed or deleted; nothing is sent yet', async () => {
      const { publish, dialog, press, publications } = draw();

      await press(publish());

      expect(dialog().open).toBe(true);
      expect(said(dialog().querySelector('h2'))).toBe(
        'Publish version 1?',
      );
      expect(said(dialog().querySelector('.modal-in > p'))).toBe(
        'Version 1 cannot be changed or deleted once published. To change the survey later, start a new draft.',
      );
      expect(allSaid(dialog(), '.modal-actions button')).toEqual([
        'Publish survey',
        'Keep editing',
      ]);
      expect(publications).toEqual([]);
    });

    it('the dialog names the next version for a survey that already has one', async () => {
      const { publish, dialog, press } = draw(
        aPublishedDetail({ hasDraft: true }),
      );

      await press(publish());

      expect(said(dialog().querySelector('h2'))).toBe(
        'Publish version 2?',
      );
    });

    it('cancelling the dialog sends nothing and leaves the draft as it was', async () => {
      const { root, publish, dialog, press, publications, store } = draw();
      await press(publish());

      await press(control(dialog(), 'Keep editing'));

      expect(dialog().open).toBe(false);
      expect(publications).toEqual([]);
      expect(store.server()?.status).toBe('DRAFT');
      expect(root.querySelector('.publish [role="alert"]')).toBeNull();
    });

    it('confirming publishes with the edit counter, says the version number, and opens the read-only page', async () => {
      const { publish, dialog, press, publications, navigate, toasts, store } =
        draw();
      await press(publish());

      await press(control(dialog(), 'Publish survey'));

      expect(publications.map((publication) => publication.request)).toEqual([
        { editCounter: 7 },
      ]);
      expect(
        control(dialog(), 'Publish survey').getAttribute('aria-busy'),
      ).toBe('true');

      answer(publications[0], aVersion());
      await press(dialog());

      expect(toasts()).toEqual([
        'confirmation: Version 1 published',
      ]);
      expect(navigate).toHaveBeenCalledWith([
        '/admin/surveys',
        SURVEY,
        'overview',
      ]);
      expect(store.server()?.status).toBe('PUBLISHED');
    });

    it('a second press while the publication is in flight sends nothing more', async () => {
      const { publish, dialog, press, publications } = draw();
      await press(publish());

      await press(control(dialog(), 'Publish survey'));
      await press(control(dialog(), 'Publish survey'));

      expect(publications).toHaveLength(1);
    });

    it('a failed publication says the survey was not published, with the reference, and offers the button again', async () => {
      const {
        root,
        publish,
        dialog,
        press,
        publications,
        navigate,
        toasts,
        store,
      } = draw();
      await press(publish());
      await press(control(dialog(), 'Publish survey'));

      publications[0].answer.error(
        new ApiFailure(500, 'INTERNAL_ERROR', 'Broken.', undefined, 'req-42'),
      );
      await press(root);

      expect(allSaid(root, '.publish [role="alert"] p')).toEqual([
        'The survey was not published.',
        'Try again. If it keeps happening, quote this reference: req-42.',
      ]);
      expect(dialog().open).toBe(false);
      expect(publish().getAttribute('aria-disabled')).toBeNull();
      expect(publish().getAttribute('aria-busy')).toBeNull();
      expect(store.server()?.status).toBe('DRAFT');
      expect(navigate).not.toHaveBeenCalled();
      expect(toasts()).toEqual([]);

      await press(publish());
      await press(control(dialog(), 'Publish survey'));
      expect(publications).toHaveLength(2);
    });

    it('a publication refused because someone else published says who, as which version and when', async () => {
      const { root, publish, dialog, press, publications } = draw();
      await press(publish());
      await press(control(dialog(), 'Publish survey'));

      publications[0].answer.error(
        new ApiFailure(
          409,
          'SURVEY_CHANGED',
          'Changed.',
          {
            changedBy: VICTOR,
            changedAt: '2026-11-26T06:30:00.000Z',
            status: 'PUBLISHED',
            hasDraft: false,
            latestVersionNumber: 1,
          },
          'req-9',
        ),
      );
      await press(root);

      expect(allSaid(root, '.publish [role="alert"] p')[0]).toBe(
        'Victor Marlow published this survey as version 1 on 26 Nov 2026, 14:30.',
      );
    });

    it('a refusal as not complete lists each unmet check from its details, each leading to the step that puts it right', async () => {
      const { root, publish, dialog, press, publications } = draw();
      await press(publish());
      await press(control(dialog(), 'Publish survey'));

      publications[0].answer.error(
        new ApiFailure(
          409,
          'SURVEY_NOT_COMPLETE',
          'Not complete.',
          {
            reasons: ['ITEM_NOT_VALID', 'SECTION_WITHOUT_QUESTION'],
            emptySectionIds: [anId<SectionId>(2)],
            fields: [
              {
                path: 'sections.0.questions.1.category',
                message: 'A category is needed.',
              },
            ],
          },
          'req-5',
        ),
      );
      await press(root);

      const lines = Array.from(
        root.querySelectorAll<HTMLAnchorElement>(
          '.publish [role="alert"] li a',
        ),
      );
      expect(
        lines.map((line) => [said(line), line.getAttribute('href')]),
      ).toEqual([
        [
          'Section 1, question 2: A category is needed.',
          `/admin/surveys/${SURVEY}/questions`,
        ],
        [
          'In your words needs at least one question.',
          `/admin/surveys/${SURVEY}/questions`,
        ],
      ]);
    });

    it('a refusal for having no section leads to the Sections step', async () => {
      const { root, publish, dialog, press, publications } = draw();
      await press(publish());
      await press(control(dialog(), 'Publish survey'));

      publications[0].answer.error(
        new ApiFailure(
          409,
          'SURVEY_NOT_COMPLETE',
          'Not complete.',
          { reasons: ['NO_SECTION'], emptySectionIds: [], fields: [] },
          'req-5',
        ),
      );
      await press(root);

      const [line] = Array.from(
        root.querySelectorAll<HTMLAnchorElement>(
          '.publish [role="alert"] li a',
        ),
      );
      expect([said(line), line.getAttribute('href')]).toEqual([
        'Add at least one section.',
        `/admin/surveys/${SURVEY}/sections`,
      ]);
    });
  });

  describe('when publishing is not available', () => {
    it('with unsaved changes the button stays in its place, unavailable, with its reason beside it, and opens no dialog', async () => {
      const { root, publish, dialog, press } = draw(aDetail(), (store) =>
        store.edit(changeQuestion(anId<QuestionId>(101), { text: 'Reworded' })),
      );

      expect(publish().getAttribute('aria-disabled')).toBe('true');
      expect(said(root.querySelector('.publish .reason'))).toBe(
        'Save the draft first.',
      );

      await press(publish());

      expect(dialog().open).toBe(false);
    });

    it('with a check that is not met the button is unavailable and says why, and the check says what is wrong', () => {
      const { root, publish } = draw(
        aDetail({ definition: { ...aDetail().definition, sections: [] } }),
      );

      expect(publish().getAttribute('aria-disabled')).toBe('true');
      expect(said(root.querySelector('.publish .reason'))).toBe(
        'Meet every check above to publish.',
      );
      expect(allSaid(root, '.checks li')[1]).toBe(
        'No sections yet',
      );
      expect(root.querySelectorAll('.checks li app-status.bad')).toHaveLength(
        1,
      );
    });

    it('with nothing in the way the button is available and gives no reason', () => {
      const { root, publish } = draw();

      expect(publish().getAttribute('aria-disabled')).toBeNull();
      expect(root.querySelector('.publish .reason')).toBeNull();
    });
  });

  it('holds no field: Review only shows, and its one action is to publish', () => {
    const { root } = draw();
    const live = Array.from(
      root.querySelectorAll<HTMLInputElement>('input, textarea, select'),
    ).filter((field) => !field.disabled);

    expect(live).toEqual([]);
  });
});
