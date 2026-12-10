import type { RateeReportDetail } from '@orbit360/contract';
import { NEUE_REPORTS } from '../testing/neue-reports';
import { withBlock, withoutBlock } from '../testing/neue-templates';
import { deckOf, shortOf } from './deck-of';
import { DECK_WORDS } from './deck.words';

const keys = (report: RateeReportDetail): readonly string[] =>
  deckOf(report).entries.map((entry) => entry.key);

describe('the deck of a report', () => {
  it('gives the seeded shape fifteen pages in six chapters', () => {
    const deck = deckOf(NEUE_REPORTS.full);
    expect(keys(NEUE_REPORTS.full)).toEqual([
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
    expect(deck.chapters.map((chapter) => chapter.name)).toEqual([
      DECK_WORDS.chapters.start,
      DECK_WORDS.chapters.picture,
      DECK_WORDS.chapters.sections,
      DECK_WORDS.chapters.standouts,
      DECK_WORDS.chapters.comments,
      '',
    ]);
  });

  it('numbers the pages from 0 and lays the chapters end to end over them', () => {
    const { entries, chapters } = deckOf(NEUE_REPORTS.full);
    expect(entries.map((entry) => entry.index)).toEqual(
      entries.map((_, at) => at),
    );
    expect(chapters[0].start).toBe(0);
    chapters.forEach((chapter, at) => {
      expect(chapter.end).toBeGreaterThan(chapter.start);
      expect(chapter.end).toBe(chapters[at + 1]?.start ?? entries.length);
    });
    entries.forEach((entry) => {
      const chapter = chapters[entry.chapter];
      expect(entry.index).toBeGreaterThanOrEqual(chapter.start);
      expect(entry.index).toBeLessThan(chapter.end);
    });
  });

  it('names a section page by its category and a comments page by its question', () => {
    const { entries } = deckOf(NEUE_REPORTS.full);
    const section = entries.find((entry) => entry.key === 'section-2');
    const comments = entries.find((entry) => entry.key === 'comments-1');
    expect(section).toMatchObject({
      module: 'section',
      subject: 'Working with others',
      name: 'Working with others',
      placement: 'data',
    });
    const asked = NEUE_REPORTS.full.questions.find(
      (question) => question.type === 'TEXT',
    );
    expect(comments).toMatchObject({
      module: 'comments',
      subject: asked?.id,
      name: asked?.title,
    });
  });

  it('holds on every page but the last while the story plays, so Play is there from the cover to the last page of comments', () => {
    for (const report of [NEUE_REPORTS.full, NEUE_REPORTS.nothingToShow]) {
      const { entries } = deckOf(report);
      expect(entries.map((entry) => entry.auto)).toEqual(
        entries.map((entry) => entry.key !== 'closing'),
      );
    }
  });

  it('gives a page only to what the template of the report chose to show', () => {
    const report = NEUE_REPORTS.full;
    const ids = report.questions
      .filter((question) => question.type === 'TEXT')
      .map((question) => question.id);
    // A block of comments that lists two of the five questions: two pages.
    const two = withBlock(report, 'COMMENTS', (block) => ({
      ...block,
      questionIds: [ids[3], ids[0]],
    }));
    expect(
      deckOf(two)
        .entries.filter((entry) => entry.module === 'comments')
        .map((entry) => entry.subject),
    ).toEqual([ids[3], ids[0]]);
    // No block of comments, of questions or of highlights: no page of any of them.
    const bare = withoutBlock(
      report,
      'COMMENTS',
      'QUESTION_BY_QUESTION',
      'HIGHLIGHTS',
    );
    expect(keys(bare)).toEqual(['cover', 'how-to-read', 'overall', 'closing']);
    // No block that holds the overall figure or the figures of the sections: no overall picture.
    expect(
      keys(
        withoutBlock(
          bare,
          'SUMMARY',
          'OVERALL',
          'BY_RATER_GROUP',
          'BY_COMPETENCY',
        ),
      ),
    ).toEqual(['cover', 'how-to-read', 'closing']);
  });

  it('says there is no comment to show where the only released comments are of groups the template leaves out', () => {
    const report = withBlock(NEUE_REPORTS.full, 'COMMENTS', (block) => ({
      ...block,
      groups: [],
    }));
    expect(
      deckOf(report)
        .entries.filter((entry) => entry.module === 'comments')
        .map((entry) => entry.key),
    ).toEqual(['comments-none']);
  });

  it('never lets two neighbours arrive on the same field by the same entrance', () => {
    const { entries } = deckOf(NEUE_REPORTS.full);
    entries.slice(1).forEach((entry, at) => {
      const before = entries[at];
      expect(`${entry.field} ${entry.enter}`).not.toBe(
        `${before.field} ${before.enter}`,
      );
    });
  });

  it('gives a category of comment questions only no section page', () => {
    const report = NEUE_REPORTS.full;
    const only: RateeReportDetail = {
      ...report,
      questions: report.questions.filter(
        (question) =>
          question.category !== 'Overall' || question.type === 'TEXT',
      ),
    };
    const sections = deckOf(only).entries.filter(
      (entry) => entry.module === 'section',
    );
    expect(sections.map((entry) => entry.subject)).toEqual([
      'Communication',
      'Working with others',
      'Getting things done',
      'Growth',
    ]);
  });

  it('keeps the same keys when a group is not shown', () => {
    expect(keys(NEUE_REPORTS.peersWithheld)).toEqual(keys(NEUE_REPORTS.full));
    expect(keys(NEUE_REPORTS.longName)).toEqual(keys(NEUE_REPORTS.full));
  });

  it('leaves the chapter of comments out where the questionnaire asks for none', () => {
    const deck = deckOf(NEUE_REPORTS.noComments);
    expect(deck.entries.some((entry) => entry.module === 'comments')).toBe(
      false,
    );
    expect(deck.chapters.map((chapter) => chapter.name)).not.toContain(
      DECK_WORDS.chapters.comments,
    );
    expect(deck.entries).toHaveLength(10);
  });

  it('gives one page that says so where comments were asked for and none is released', () => {
    const report = NEUE_REPORTS.full;
    const none: RateeReportDetail = {
      ...report,
      questions: report.questions.map((question) =>
        question.type === 'TEXT'
          ? {
              ...question,
              cells: question.cells.map((cell) =>
                cell.raterGroupType === 'SELF' ||
                cell.raterGroupType === 'MANAGER'
                  ? {
                      raterGroupType: cell.raterGroupType,
                      outcome: 'NO_ANSWER' as const,
                    }
                  : {
                      raterGroupType: cell.raterGroupType,
                      outcome: 'WITHHELD' as const,
                      reason: 'TOO_FEW_ANSWERS' as const,
                      minimum: 3,
                    },
              ),
            }
          : question,
      ),
    };
    const comments = deckOf(none).entries.filter(
      (entry) => entry.module === 'comments',
    );
    expect(comments.map((entry) => entry.key)).toEqual(['comments-none']);
    expect(comments[0].subject).toBeNull();
  });

  it('is the cover, how to read and the closing where nothing can be shown', () => {
    expect(NEUE_REPORTS.nothingToShow.layout.nothingToShow).not.toBeNull();
    expect(keys(NEUE_REPORTS.nothingToShow)).toEqual([
      'cover',
      'how-to-read',
      'closing',
    ]);
  });

  it('has no overall picture and no standouts where no question is rated', () => {
    const report = NEUE_REPORTS.full;
    const unrated: RateeReportDetail = {
      ...report,
      combined: null,
      questions: report.questions.filter(
        (question) => question.type === 'TEXT',
      ),
    };
    const modules = deckOf(unrated).entries.map((entry) => entry.module);
    expect(modules).not.toContain('overall');
    expect(modules).not.toContain('standouts');
    expect(modules).not.toContain('section');
    expect(modules.filter((module) => module === 'comments')).toHaveLength(5);
  });

  it('is the same deck for the same report, key for key', () => {
    expect(deckOf(NEUE_REPORTS.full)).toEqual(deckOf(NEUE_REPORTS.full));
  });

  it('carries no figure, count or comment of the report', () => {
    const said = JSON.stringify(deckOf(NEUE_REPORTS.peersWithheld));
    for (const question of NEUE_REPORTS.peersWithheld.questions) {
      if (question.type === 'TEXT') {
        for (const cell of question.cells) {
          if (cell.outcome === 'RELEASED') {
            cell.comments.forEach((text) => expect(said).not.toContain(text));
          }
        }
      }
    }
    expect(said).not.toMatch(/\d\.\d/);
  });
});

describe('the short name of a page', () => {
  it('keeps a name of 28 characters or fewer whole', () => {
    expect(shortOf('Getting things done')).toBe('Getting things done');
    expect(shortOf('a'.repeat(28))).toBe('a'.repeat(28));
  });

  it('cuts a longer one on a word and ends it with an ellipsis', () => {
    const short = shortOf('Comments on working with others and beyond');
    expect(short).toBe('Comments on working with…');
    expect(short.length).toBeLessThanOrEqual(28);
  });

  it('cuts a single long word at the limit', () => {
    expect(shortOf('a'.repeat(40))).toBe(`${'a'.repeat(27)}…`);
  });
});
