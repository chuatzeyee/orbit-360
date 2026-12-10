import { actionsFor, ledeOf } from './survey-actions';

const NOTHING = {
  edit: false,
  openReadOnly: false,
  preview: true,
  publish: false,
  deleteDraft: false,
  discardDraft: false,
  startDraft: false,
  archive: false,
  restore: false,
  versionHistory: false,
  changeOffer: false,
};

describe('actionsFor: the rule as one table', () => {
  it('a first draft: edit, preview, publish and delete, and nothing else', () => {
    expect(actionsFor('DRAFT', true)).toEqual({
      ...NOTHING,
      edit: true,
      publish: true,
      deleteDraft: true,
    });
  });

  it('a published survey with a draft in progress: edit, preview, publish, discard, the history and the offer', () => {
    expect(actionsFor('PUBLISHED', true)).toEqual({
      ...NOTHING,
      edit: true,
      publish: true,
      discardDraft: true,
      versionHistory: true,
      changeOffer: true,
    });
  });

  it('a published survey with no draft: read-only, a new draft, archiving, the history and the offer; no editing', () => {
    expect(actionsFor('PUBLISHED', false)).toEqual({
      ...NOTHING,
      openReadOnly: true,
      startDraft: true,
      archive: true,
      versionHistory: true,
      changeOffer: true,
    });
  });

  it('an archived survey: read-only, restoring and the history; no editing and no new draft', () => {
    expect(actionsFor('ARCHIVED', false)).toEqual({
      ...NOTHING,
      openReadOnly: true,
      restore: true,
      versionHistory: true,
    });
  });

  it('only the draft never published offers deletion, and every state offers the preview', () => {
    const all = [
      actionsFor('DRAFT', true),
      actionsFor('PUBLISHED', true),
      actionsFor('PUBLISHED', false),
      actionsFor('ARCHIVED', false),
    ];

    expect(all.map((actions) => actions.deleteDraft)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(all.every((actions) => actions.preview)).toBe(true);
  });
});

describe('ledeOf: the line under the list’s title', () => {
  it('counts the surveys listed and the drafts among them', () => {
    expect(ledeOf(7, 2)).toBe('7 surveys, 2 drafts');
  });

  it('one survey that is a draft, and one that is not', () => {
    expect(ledeOf(1, 1)).toBe('1 survey, 1 draft');
    expect(ledeOf(1, 0)).toBe('1 survey');
  });

  it('several surveys with no draft, with one, and with nothing else', () => {
    expect(ledeOf(3, 0)).toBe('3 surveys, no drafts');
    expect(ledeOf(7, 1)).toBe('7 surveys, 1 draft');
    expect(ledeOf(3, 3)).toBe('3 surveys, 3 drafts');
  });

  it('writes a large count as people read it', () => {
    expect(ledeOf(1250, 40)).toBe('1,250 surveys, 40 drafts');
  });

  it('says nothing where there is no survey: the empty state speaks then', () => {
    expect(ledeOf(0, 0)).toBe('');
  });
});
