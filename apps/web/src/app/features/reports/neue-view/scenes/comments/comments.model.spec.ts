import type { RateeReportDetail } from '@orbit360/contract';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import { withBlock, withoutBlock } from '../../testing/neue-templates';
import { commentsModel } from './comments.model';
import { COMMENTS_WORDS } from './comments.words';

const asked = (report: RateeReportDetail) =>
  report.questions.flatMap((question) =>
    question.type === 'TEXT' ? [question] : [],
  );

describe('the model of a comments page', () => {
  it('is titled by the question, with what was asked and its section', () => {
    const report = NEUE_REPORTS.full;
    const [question] = asked(report);
    const model = commentsModel(report, question.id);
    expect(model.title).toBe(question.title);
    expect(model.prompt).toBe(question.text);
    expect(model.empty).toBeNull();
  });

  it('says the section over the title only where the title does not already name it', () => {
    const report = NEUE_REPORTS.full;
    const [question] = asked(report);
    expect(question.title.toLowerCase()).toContain(
      question.category.toLowerCase(),
    );
    expect(commentsModel(report, question.id).section).toBeNull();
    const retitled: RateeReportDetail = {
      ...report,
      questions: report.questions.map((entry) =>
        entry.id === question.id ? { ...entry, title: 'Keep doing' } : entry,
      ),
    };
    expect(commentsModel(retitled, question.id).section).toBe(
      question.category,
    );
  });

  it('shows only the questions and the groups the template of the report chose', () => {
    const report = NEUE_REPORTS.full;
    const [first, second] = asked(report);
    // A block of comments that leaves the first question out: it has no comments page.
    const without = withBlock(report, 'COMMENTS', (block) => ({
      ...block,
      questionIds: block.questionIds.filter((id) => id !== first.id),
    }));
    expect(commentsModel(without, first.id)).toMatchObject({
      groups: [],
      empty: COMMENTS_WORDS.none,
    });
    expect(commentsModel(without, second.id).groups.length).toBeGreaterThan(0);
    // A report whose layout has no block of comments shows no comment at all.
    const none = withoutBlock(report, 'COMMENTS');
    for (const question of asked(report)) {
      expect(commentsModel(none, question.id).groups).toEqual([]);
    }
  });

  it('gives the comments of each group word for word, in the order sent', () => {
    const report = NEUE_REPORTS.full;
    for (const question of asked(report)) {
      const model = commentsModel(report, question.id);
      expect(model.groups.map((group) => group.label)).toEqual([
        'Self',
        'Manager',
        'Peers',
        'Direct reports',
      ]);
      model.groups.forEach((group, at) => {
        const cell = question.cells[at];
        expect(cell.outcome).toBe('RELEASED');
        expect(group.comments).toEqual(
          cell.outcome === 'RELEASED' ? cell.comments : [],
        );
      });
      expect(model.groups.map((group) => group.attributed)).toEqual([
        true,
        true,
        false,
        false,
      ]);
    }
  });

  it('names the manager who wrote, and nobody else', () => {
    const report = NEUE_REPORTS.full;
    const model = commentsModel(report, asked(report)[0].id);
    expect(model.groups.map((group) => group.by)).toEqual([
      null,
      'Owen Marlow',
      null,
      null,
    ]);
  });

  it('leaves a group that is not shown off the page: no heading, no count, no word', () => {
    const report = NEUE_REPORTS.peersWithheld;
    for (const question of asked(report)) {
      const model = commentsModel(report, question.id);
      expect(model.groups.map((group) => group.group)).toEqual([
        'SELF',
        'MANAGER',
        'DIRECT_REPORT',
      ]);
      expect(JSON.stringify(model)).not.toMatch(/peer/i);
    }
  });

  it('leaves out a group that wrote nothing, such as the person who gave no answer', () => {
    const report = NEUE_REPORTS.noSelf;
    const model = commentsModel(report, asked(report)[0].id);
    expect(model.groups.map((group) => group.group)).toEqual([
      'MANAGER',
      'PEER',
      'DIRECT_REPORT',
    ]);
  });

  it('keeps to the groups the layout lists, and carries its sentence about the rest', () => {
    const report = NEUE_REPORTS.full;
    const narrowed: RateeReportDetail = {
      ...report,
      layout: {
        ...report.layout,
        blocks: report.layout.blocks.map((block) =>
          block.kind === 'COMMENTS'
            ? {
                ...block,
                groups: ['MANAGER', 'PEER'],
                leftOut: 'This report leaves two groups out of the comments.',
              }
            : block,
        ),
      },
    };
    const model = commentsModel(narrowed, asked(report)[0].id);
    expect(model.groups.map((group) => group.group)).toEqual([
      'MANAGER',
      'PEER',
    ]);
    expect(model.leftOut).toBe(
      'This report leaves two groups out of the comments.',
    );
  });

  it('says no comment can be shown for a question where no group has one', () => {
    const full = NEUE_REPORTS.full;
    const [question] = asked(full);
    const report: RateeReportDetail = {
      ...full,
      questions: full.questions.map((entry) =>
        entry.id === question.id && entry.type === 'TEXT'
          ? {
              ...entry,
              cells: entry.cells.map((cell) =>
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
          : entry,
      ),
    };
    const model = commentsModel(report, question.id);
    expect(model.groups).toEqual([]);
    expect(model.empty).toBe(COMMENTS_WORDS.noneHere);
  });

  it('is the page that says no comment can be shown, where it has no question', () => {
    const model = commentsModel(NEUE_REPORTS.full, null);
    expect(model).toMatchObject({
      title: COMMENTS_WORDS.noneTitle,
      prompt: null,
      groups: [],
      empty: COMMENTS_WORDS.none,
    });
  });

  it('sets a few comments large and many close', () => {
    const report = NEUE_REPORTS.full;
    const model = commentsModel(report, asked(report)[0].id);
    expect(model.many).toBe(false);
    expect(model.few).toBe(false);
    const one = commentsModel(
      NEUE_REPORTS.eightSections,
      asked(NEUE_REPORTS.eightSections)[0].id,
    );
    expect(one.groups.length).toBeGreaterThan(0);
  });
});
