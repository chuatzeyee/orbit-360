import type {
  QuestionId,
  SectionId,
  SurveyDetail,
  SurveyId,
} from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import {
  addQuestion,
  addSection,
  changeQuestion,
  changeSection,
  removeQuestion,
  setDetails,
} from './draft/draft-edits';
import {
  SURVEY,
  VICTOR,
  aDefinition,
  aDetail,
  aPublishedDetail,
  aRating,
  aSection,
  aVersion,
  anId,
} from './testing/survey.testing';
import {
  A,
  answered,
  broken,
  failed,
  Q1,
  setUp,
} from './survey-draft.store.testing';

describe('SurveyDraftStore', () => {
  describe('opening a survey: four states', () => {
    it('is loading until the survey is read, then ready with the server’s draft as its working copy', () => {
      const { store, reads } = setUp();

      store.open(SURVEY);

      expect(store.loadState().kind).toBe('LOADING');
      expect(reads.map((read) => read.surveyId)).toEqual([SURVEY]);

      answered(reads[0], aDetail());

      expect(store.loadState().kind).toBe('READY');
      expect(store.draft().title).toBe('Year-end 360 survey');
      expect(store.server()?.editCounter).toBe(7);
      expect(store.saveState()).toBe('CLEAN');
      expect(store.isOpen(SURVEY)).toBe(true);
    });

    it('a survey that does not exist is not found', () => {
      const { store, reads } = setUp();

      store.open(SURVEY);
      failed(
        reads[0],
        new ApiFailure(404, 'NOT_FOUND', 'Not found.', undefined, 'req-1'),
      );

      expect(store.loadState().kind).toBe('NOT_FOUND');
      expect(store.isOpen(SURVEY)).toBe(false);
    });

    it('an address that is neither "new" nor an identifier is not found, and nothing is asked', () => {
      const { store, reads } = setUp();

      store.open('not-an-identifier');

      expect(store.loadState().kind).toBe('NOT_FOUND');
      expect(reads).toEqual([]);
    });

    it('a failed read is failed, in the interface’s words, and can be tried again', () => {
      const { store, reads } = setUp();

      store.open(SURVEY);
      failed(reads[0], broken);

      const state = store.loadState();
      expect(state.kind === 'FAILED' && state.message.title).toBe(
        'This survey could not be loaded.',
      );

      store.reload();
      expect(store.loadState().kind).toBe('LOADING');
      answered(reads[1], aDetail());
      expect(store.loadState().kind).toBe('READY');
    });

    it('a new survey is ready at once, empty, with nothing asked of the server', () => {
      const { store, reads } = setUp();

      store.open('new');

      expect(store.loadState().kind).toBe('READY');
      expect(store.server()).toBeNull();
      expect(store.draft()).toEqual({
        title: '',
        description: null,
        displayMode: 'SEQUENTIAL',
        sections: [],
      });
      expect(store.saveState()).toBe('CLEAN');
      expect(reads).toEqual([]);
    });

    it('opening the survey already open asks nothing again and keeps what was entered', () => {
      const { store, reads, opened } = setUp();
      opened().edit(setDetails({ title: 'Changed' }));

      store.open(SURVEY);

      expect(reads).toHaveLength(1);
      expect(store.draft().title).toBe('Changed');
    });

    it('once closed, the same survey is read afresh', () => {
      const { store, reads, opened } = setUp();
      opened().edit(setDetails({ title: 'Changed' }));

      store.close();
      store.open(SURVEY);

      expect(reads).toHaveLength(2);
      expect(store.loadState().kind).toBe('LOADING');
    });
  });

  describe('unsaved changes are computed, not set', () => {
    it('any edit makes the draft dirty', () => {
      const store = setUp().opened();

      store.edit(setDetails({ title: 'Team 360' }));

      expect(store.isDirty()).toBe(true);
      expect(store.saveState()).toBe('DIRTY');
    });

    it('undoing an edit by hand makes the draft clean again', () => {
      const store = setUp().opened();

      store.edit(setDetails({ title: 'Team 360' }));
      store.edit(setDetails({ title: 'Year-end 360 survey' }));

      expect(store.isDirty()).toBe(false);
      expect(store.saveState()).toBe('CLEAN');
    });

    it('spaces round a text change nothing that would be stored, so they are not unsaved changes', () => {
      const store = setUp().opened();

      store.edit(setDetails({ title: ' Year-end 360 survey  ' }));

      expect(store.isDirty()).toBe(false);
    });

    it('a survey with no draft cannot be edited', () => {
      const store = setUp().opened(aPublishedDetail());

      store.edit(setDetails({ title: 'Changed' }));

      expect(store.draft().title).toBe('Year-end 360 survey');
      expect(store.actions().edit).toBe(false);
    });
  });

  describe('saving', () => {
    it('the route carries every section and question, and the answer takes the place of the working copy', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(changeQuestion(Q1, { title: 'Listens well' }));

      const saving = store.save();

      expect(store.saveState()).toBe('SAVING');
      expect(saves[0].surveyId).toBe(SURVEY);
      expect(saves[0].request.editCounter).toBe(7);
      expect(saves[0].request.sections[0].questions[0].title).toBe(
        'Listens well',
      );
      expect(saves[0].request.sections).toHaveLength(2);

      const stored = aDetail({
        editCounter: 8,
        definition: aDefinition({
          sections: [
            aSection(1, {
              name: 'Working with others',
              questions: [aRating(101, { title: 'Listens well (stored)' })],
            }),
          ],
        }),
      });
      answered(saves[0], stored);

      expect(await saving).toBe(true);
      expect(store.server()?.editCounter).toBe(8);
      expect(store.draft().sections[0].questions[0].title).toBe(
        'Listens well (stored)',
      );
      expect(store.saveState()).toBe('CLEAN');
    });

    it('reports the draft as saved, with the server’s time, only once the server has confirmed', async () => {
      const { store, saves, session, opened } = setUp();
      opened(
        aDetail({
          updatedAt: '2026-11-25T01:00:00.000Z' as SurveyDetail['updatedAt'],
        }),
      ).edit(setDetails({ title: 'Changed' }));

      const saving = store.save();

      expect(store.saveState()).toBe('SAVING');
      expect(session.lastSavedAt()).toBeNull();

      answered(
        saves[0],
        aDetail({
          editCounter: 8,
          definition: aDefinition({ title: 'Changed' }),
        }),
      );
      await saving;

      expect(store.saveState()).toBe('CLEAN');
      expect(store.savedAt()).toBe('2026-11-26T02:42:00.000Z');
      expect(session.lastSavedAt()).toEqual(
        new Date('2026-11-26T02:42:00.000Z'),
      );
    });

    it('two calls in a row send one request and share its outcome', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(setDetails({ title: 'Changed' }));

      const first = store.save();
      const second = store.save();

      expect(saves).toHaveLength(1);
      answered(
        saves[0],
        aDetail({
          editCounter: 8,
          definition: aDefinition({ title: 'Changed' }),
        }),
      );
      expect(await Promise.all([first, second])).toEqual([true, true]);
      expect(saves).toHaveLength(1);
    });

    it('with nothing changed it sends nothing, and the time of the last save does not move', async () => {
      const { store, saves, opened } = setUp();
      opened();

      expect(await store.save()).toBe(true);

      expect(saves).toEqual([]);
      expect(store.savedAt()).toBe(aDetail().updatedAt);
    });

    it('a failed save keeps the working copy, marks it not saved and says what happened; saving again succeeds', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(setDetails({ title: 'Changed' }));

      const saving = store.save();
      failed(saves[0], new NoAnswer());

      expect(await saving).toBe(false);
      expect(store.draft().title).toBe('Changed');
      expect(store.saveState()).toBe('NOT_SAVED');
      expect(store.failure()?.message.title).toBe(
        'Orbit 360 could not be reached, so the draft was not saved.',
      );
      expect(store.server()?.editCounter).toBe(7);

      const again = store.save();
      answered(
        saves[1],
        aDetail({
          editCounter: 8,
          definition: aDefinition({ title: 'Changed' }),
        }),
      );

      expect(await again).toBe(true);
      expect(store.saveState()).toBe('CLEAN');
      expect(store.failure()).toBeNull();
    });

    it('a further edit after a failed save is unsaved changes again', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(setDetails({ title: 'Changed' }));
      const saving = store.save();
      failed(saves[0], broken);
      await saving;

      store.edit(setDetails({ title: 'Changed again' }));

      expect(store.saveState()).toBe('DIRTY');
    });

    it('a save refused as changed by someone else keeps the person’s content and says who and when', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(setDetails({ title: 'Mine' }));

      const saving = store.save();
      failed(
        saves[0],
        new ApiFailure(
          409,
          'SURVEY_CHANGED',
          'Changed.',
          {
            changedBy: VICTOR,
            changedAt: '2026-11-26T06:30:00.000Z',
            status: 'DRAFT',
            hasDraft: true,
            latestVersionNumber: null,
          },
          'req-9',
        ),
      );

      expect(await saving).toBe(false);
      expect(store.draft().title).toBe('Mine');
      expect(store.saveState()).toBe('NOT_SAVED');
      expect(store.failure()?.message.title).toMatch(
        /^Victor Marlow changed this draft on /,
      );
    });

    it('a save to a survey deleted meanwhile says that it no longer exists, and creates nothing', async () => {
      const { store, saves, creates, opened } = setUp();
      opened().edit(setDetails({ title: 'Mine' }));

      const saving = store.save();
      failed(
        saves[0],
        new ApiFailure(404, 'NOT_FOUND', 'Not found.', undefined, 'req-1'),
      );

      expect(await saving).toBe(false);
      expect(store.failure()?.message.title).toBe(
        'This survey no longer exists, so the draft was not saved.',
      );
      expect(store.draft().title).toBe('Mine');
      expect(creates).toEqual([]);
    });

    it('a draft that breaks a rule is not sent: the steps concerned show what is wrong', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(addQuestion(A, 'new-q'));

      expect(await store.save()).toBe(false);

      expect(saves).toEqual([]);
      expect(store.shows('questions')).toBe(true);
      expect(store.shows('details')).toBe(false);
      expect(store.failure()?.message.title).toBe('The draft was not saved.');
      expect(store.saveState()).toBe('NOT_SAVED');
    });

    it('says what is wrong beside a field only once the person has tried to save or to move on', async () => {
      const { store, opened } = setUp();
      opened().edit(setDetails({ title: ' ' }));

      expect(store.messageAt('survey', 'title')).toBe('');

      await store.save();

      expect(store.messageAt('survey', 'title')).toBe(
        'Enter a title for the survey.',
      );
      expect(store.messageAt('survey', 'description')).toBe('');

      store.edit(setDetails({ title: 'Team 360' }));
      expect(store.messageAt('survey', 'title')).toBe('');
    });

    it('a draft that is valid and not yet complete is saved', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(addSection('new-s'));
      store.edit(changeSection('new-s', { name: 'Leading people' }));

      void store.save();

      expect(saves).toHaveLength(1);
      expect(saves[0].request.sections[2]).toEqual({
        name: 'Leading people',
        description: null,
        questions: [],
      });
    });

    it('keeps the keys of new items across the save, so that the selection stays on the item selected', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(addSection('new-s'));
      store.edit(changeSection('new-s', { name: 'Added' }));
      store.selectSection('new-s');

      const saving = store.save();
      answered(
        saves[0],
        aDetail({
          editCounter: 8,
          definition: aDefinition({
            sections: [
              ...aDefinition().sections,
              aSection(3, { name: 'Added', questions: [] }),
            ],
          }),
        }),
      );
      await saving;

      expect(store.selectedSection()?.key).toBe('new-s');
      expect(store.selectedSection()?.id).toBe(anId<SectionId>(3));
      expect(store.isDirty()).toBe(false);
    });

    it('keeps what was typed while the save was in flight, as unsaved changes', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(setDetails({ title: 'Sent' }));

      const saving = store.save();
      store.edit(setDetails({ title: 'Typed meanwhile' }));
      answered(
        saves[0],
        aDetail({ editCounter: 8, definition: aDefinition({ title: 'Sent' }) }),
      );
      await saving;

      expect(store.draft().title).toBe('Typed meanwhile');
      expect(store.server()?.editCounter).toBe(8);
      expect(store.saveState()).toBe('DIRTY');
    });
  });

  describe('a new survey', () => {
    it('the first save creates it with the route, from the details alone, and carries on from the answer', async () => {
      const { store, creates, saves } = setUp();
      store.open('new');
      store.edit(setDetails({ title: '  Team 360 ' }));

      const saving = store.save();

      expect(creates.map((create) => create.request)).toEqual([
        {
          title: 'Team 360',
          description: null,
          displayMode: 'SEQUENTIAL',
        },
      ]);
      const created = aDetail({
        id: anId<SurveyId>(77),
        editCounter: 1,
        definition: aDefinition({
          title: 'Team 360',
          description: null,
          sections: [],
        }),
      });
      answered(creates[0], created);

      expect(await saving).toBe(true);
      expect(saves).toEqual([]);
      expect(store.server()?.id).toBe(anId<SurveyId>(77));
      expect(store.isOpen(anId<SurveyId>(77))).toBe(true);
      expect(store.draft().title).toBe('Team 360');
      expect(store.saveState()).toBe('CLEAN');
    });

    it('pressing twice creates one survey', async () => {
      const { store, creates } = setUp();
      store.open('new');
      store.edit(setDetails({ title: 'Team 360' }));

      void store.save();
      void store.save();

      expect(creates).toHaveLength(1);
    });

    it('with no title nothing is created, and the Details step shows what is needed', async () => {
      const { store, creates } = setUp();
      store.open('new');
      store.edit(setDetails({ description: 'Only a description' }));

      expect(await store.save()).toBe(false);

      expect(creates).toEqual([]);
      expect(store.shows('details')).toBe(true);
    });

    it('a title already in use is refused with a message that belongs beside the title', async () => {
      const { store, creates } = setUp();
      store.open('new');
      store.edit(setDetails({ title: 'team 360 ' }));

      const saving = store.save();
      failed(
        creates[0],
        new ApiFailure(409, 'SURVEY_TITLE_TAKEN', 'Taken.', undefined, 'req-2'),
      );

      expect(await saving).toBe(false);
      expect(store.failure()?.message.field).toBe('title');
      expect(store.draft().title).toBe('team 360 ');
    });
  });

  describe('moving between steps', () => {
    it('a move forward with nothing changed sends nothing and moves', async () => {
      const { store, saves, opened } = setUp();
      opened();

      expect(await store.moveTo('details', 'sections')).toBe('sections');
      expect(saves).toEqual([]);
    });

    it('a move forward with unsaved changes saves first, then moves', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(changeSection(A, { name: 'Renamed' }));

      const moving = store.moveTo('sections', 'questions');
      await Promise.resolve();

      expect(saves).toHaveLength(1);
      expect(saves[0].request).toMatchObject({
        title: 'Year-end 360 survey',
        displayMode: 'SEQUENTIAL',
      });
      expect(saves[0].request.sections[0].name).toBe('Renamed');
      answered(saves[0], aDetail({ editCounter: 8 }));
      expect(await moving).toBe('questions');
    });

    it('stays where the change was made when that save fails, with the failure shown', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(changeQuestion(Q1, { text: 'Reworded' }));

      const moving = store.moveTo('questions', 'review');
      await Promise.resolve();
      failed(saves[0], broken);

      expect(await moving).toBe('questions');
      expect(store.failure()?.message.title).toBe('The draft was not saved.');
    });

    it('a move back checks nothing and saves nothing', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(addQuestion(A, 'new-q'));

      expect(await store.moveTo('questions', 'details')).toBe('details');
      expect(saves).toEqual([]);
      expect(store.shows('questions')).toBe(false);
    });

    it('keeps the person on a step that is not valid, and shows what is wrong there', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(changeSection(A, { name: '' }));

      expect(await store.moveTo('sections', 'questions')).toBe('sections');
      expect(store.shows('sections')).toBe(true);
      expect(saves).toEqual([]);
    });

    it('a move from Details to Review stops at the first step that is not valid', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(removeQuestion(anId<QuestionId>(201)));

      const moving = store.moveTo('details', 'review');
      await Promise.resolve();
      // The draft is valid, only not complete, so it is saved on the way.
      answered(
        saves[0],
        aDetail({
          editCounter: 8,
          definition: aDefinition({
            sections: [aSection(1), aSection(2, { questions: [] })],
          }),
        }),
      );

      expect(await moving).toBe('questions');
      expect(store.shows('questions')).toBe(true);
      expect(store.shows('details')).toBe(false);
    });

    it('moves towards a later step that needs putting right without saving a draft that cannot be saved yet', async () => {
      const { store, saves, opened } = setUp();
      opened().edit(addQuestion(A, 'new-q'));

      expect(await store.moveTo('details', 'questions')).toBe('questions');
      expect(saves).toEqual([]);
      expect(store.isDirty()).toBe(true);
    });
  });

  describe('publishing', () => {
    it('sends the edit counter alone, and afterwards holds the survey as published, read-only, at the version created', async () => {
      const { store, publications, opened } = setUp();
      opened();

      const publishing = store.publish();

      expect(store.saveState()).toBe('PUBLISHING');
      expect(publications[0].surveyId).toBe(SURVEY);
      expect(publications[0].request).toEqual({ editCounter: 7 });

      answered(publications[0], aVersion());
      const version = await publishing;

      expect(version?.versionNumber).toBe(1);
      expect(store.server()).toMatchObject({
        status: 'PUBLISHED',
        hasDraft: false,
        editCounter: 9,
        latestVersion: { versionNumber: 1, title: 'Year-end 360 survey' },
      });
      expect(store.actions().edit).toBe(false);
      expect(store.saveState()).toBe('CLEAN');
    });

    it('is not sent while the draft has unsaved changes', async () => {
      const { store, publications, opened } = setUp();
      opened().edit(setDetails({ title: 'Changed' }));

      expect(await store.publish()).toBeNull();
      expect(publications).toEqual([]);
    });

    it('is not sent while the draft is not complete', async () => {
      const { store, publications, opened } = setUp();
      opened(aDetail({ definition: aDefinition({ sections: [] }) }));

      expect(await store.publish()).toBeNull();
      expect(publications).toEqual([]);
    });

    it('is sent once however often it is asked for, and no save is sent meanwhile', async () => {
      const { store, publications, saves, opened } = setUp();
      opened();

      void store.publish();
      void store.publish();
      void store.save();

      expect(publications).toHaveLength(1);
      expect(saves).toEqual([]);
    });

    it('a failed publication says the survey was not published, leaves the draft as it was and can be tried again', async () => {
      const { store, publications, opened } = setUp();
      opened();

      const publishing = store.publish();
      failed(publications[0], broken);

      expect(await publishing).toBeNull();
      expect(store.failure()?.message).toEqual({
        title: 'The survey was not published.',
        next: 'Try again. If it keeps happening, quote this reference: req-42.',
      });
      expect(store.server()).toMatchObject({
        status: 'DRAFT',
        hasDraft: true,
        editCounter: 7,
      });
      expect(store.saveState()).toBe('CLEAN');

      void store.publish();
      expect(publications).toHaveLength(2);
    });

    it('a publication refused because the survey changed says who published it meanwhile', async () => {
      const { store, publications, opened } = setUp();
      opened();

      const publishing = store.publish();
      failed(
        publications[0],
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
      await publishing;

      expect(store.failure()?.message.title).toMatch(
        /^Victor Marlow published this survey as version 1 on /,
      );
    });
  });

  describe('the selection of the Questions step, by key', () => {
    it('shows the first section until one is chosen, and no question', () => {
      const store = setUp().opened();

      expect(store.selectedSection()?.key).toBe(A);
      expect(store.selectedQuestion()).toBeNull();
    });

    it('removing the first question leaves the second, which was selected, selected', () => {
      const store = setUp().opened();
      store.selectQuestion(anId<QuestionId>(102));

      store.edit(removeQuestion(Q1));

      expect(store.selectedQuestion()?.key).toBe(anId<QuestionId>(102));
    });

    it('in another section no question of the first is shown, and back in the first the selected one is again', () => {
      const store = setUp().opened();
      store.selectQuestion(Q1);

      store.selectSection(anId<SectionId>(2));
      expect(store.selectedQuestion()).toBeNull();

      store.selectSection(A);
      expect(store.selectedQuestion()?.key).toBe(Q1);
    });

    it('once the selected question is removed, none is selected', () => {
      const store = setUp().opened();
      store.selectQuestion(Q1);

      store.edit(removeQuestion(Q1));

      expect(store.selectedQuestion()).toBeNull();
    });
  });
});
