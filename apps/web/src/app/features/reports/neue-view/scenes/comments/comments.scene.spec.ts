import { NEUE_REPORTS } from '../../testing/neue-reports';
import {
  entrancesWithoutOrder,
  renderScene,
  textOf,
} from '../../testing/scene.testing';
import { SCENE } from './comments.scene';
import { COMMENTS_WORDS } from './comments.words';

const headings = (root: HTMLElement) =>
  Array.from(root.querySelectorAll('.nv-comments__h'), (el) => textOf(el));

describe('a comments page', () => {
  it('is titled by its question, with what was asked', async () => {
    const { root, source } = await renderScene(SCENE, 'comments-1');
    const question = source.report.questions.find(
      (entry) => entry.id === source.entry.subject,
    );
    const title = root.querySelector('h2') as HTMLElement;
    expect(title.id).toBe('nv-t-comments-1');
    expect(title.getAttribute('tabindex')).toBe('-1');
    expect(textOf(title)).toBe(question?.title);
    expect(textOf(root.querySelector('.nv-comments__prompt'))).toBe(
      question?.text,
    );
  });

  it('draws every comment of every shown group as a quotation, word for word and in order', async () => {
    const { root, source } = await renderScene(SCENE, 'comments-2');
    const question = source.report.questions.find(
      (entry) => entry.id === source.entry.subject,
    );
    const sent =
      question?.type === 'TEXT'
        ? question.cells.flatMap((cell) =>
            cell.outcome === 'RELEASED' ? cell.comments : [],
          )
        : [];
    expect(sent.length).toBeGreaterThan(0);
    expect(
      Array.from(root.querySelectorAll('blockquote p'), (el) => el.textContent),
    ).toEqual(sent);
    expect(headings(root)).toEqual([
      'Self',
      'Manager Owen Marlow',
      'Peers',
      'Direct reports',
    ]);
  });

  it('has no heading, no comment and no word of a group that is not shown', async () => {
    const full = NEUE_REPORTS.full.questions.flatMap((question) =>
      question.type === 'TEXT'
        ? question.cells.flatMap((cell) =>
            cell.raterGroupType === 'PEER' && cell.outcome === 'RELEASED'
              ? cell.comments
              : [],
          )
        : [],
    );
    expect(full.length).toBeGreaterThan(0);
    for (const key of ['comments-1', 'comments-3', 'comments-5']) {
      const { root } = await renderScene(SCENE, key, 'peersWithheld');
      expect(headings(root)).toEqual([
        'Self',
        'Manager Owen Marlow',
        'Direct reports',
      ]);
      expect(root.querySelector('[data-group="PEER"]')).toBeNull();
      const page = textOf(root.querySelector('.nv-lay__main'));
      expect(page).not.toMatch(/peer/i);
      for (const comment of full) {
        expect(page).not.toContain(comment);
      }
    }
  });

  it('draws what a person wrote as text, whatever it holds', async () => {
    const report = NEUE_REPORTS.full;
    const written = '<img src=x onerror=alert(1)> & <b>bold</b>';
    const { root, source } = await renderScene(SCENE, 'comments-1', {
      ...report,
      questions: report.questions.map((question) =>
        question.type === 'TEXT'
          ? {
              ...question,
              cells: question.cells.map((cell) =>
                cell.outcome === 'RELEASED'
                  ? { ...cell, comments: [written] }
                  : cell,
              ),
            }
          : question,
      ),
    });
    expect(source.entry.subject).not.toBeNull();
    expect(root.querySelector('blockquote img, blockquote b')).toBeNull();
    expect(root.querySelector('blockquote p')?.textContent).toBe(written);
  });

  it('says that no comment can be shown, on the one page of a report without any', async () => {
    const report = NEUE_REPORTS.full;
    const { root } = await renderScene(SCENE, 'comments-none', {
      ...report,
      questions: report.questions.map((question) =>
        question.type === 'TEXT'
          ? {
              ...question,
              cells: question.cells.map((cell) => ({
                raterGroupType: 'PEER' as const,
                outcome: 'WITHHELD' as const,
                reason: 'TOO_FEW_RESPONSES' as const,
                minimum: 3,
                ...(cell.raterGroupType === 'DIRECT_REPORT'
                  ? { raterGroupType: 'DIRECT_REPORT' as const }
                  : {}),
              })),
            }
          : question,
      ),
    });
    expect(textOf(root.querySelector('h2'))).toBe(COMMENTS_WORDS.noneTitle);
    expect(textOf(root.querySelector('.nv-lede'))).toBe(COMMENTS_WORDS.none);
    expect(root.querySelector('blockquote')).toBeNull();
  });

  it('gives every entrance an order', async () => {
    const { root } = await renderScene(SCENE, 'comments-1');
    expect(entrancesWithoutOrder(root)).toEqual([]);
  });
});
