import {
  DELIVERY,
  HRD,
  INF,
  LEGACY,
  OLD_BRANCH,
  ORGANISATION,
  PLATFORMS,
  SVC,
  TALENT,
} from '../users/people.testing';
import { canRemove, cleaned, draftProblems, treeOf } from './organisation-tree';

describe('the organisation list as a tree', () => {
  it('puts each Branch inside its Division and each Unit inside its Branch, in the server’s order', () => {
    const tree = treeOf(ORGANISATION);

    expect(tree.map((node) => node.unit.id)).toEqual([
      DELIVERY.id,
      HRD.id,
      LEGACY.id,
    ]);
    expect(tree[0].children.map((node) => node.unit.id)).toEqual([
      INF.id,
      OLD_BRANCH.id,
      PLATFORMS.id,
    ]);
    expect(tree[0].children[0].children.map((node) => node.unit.id)).toEqual([
      SVC.id,
    ]);
    expect(tree[1].children.map((node) => node.unit.id)).toEqual([TALENT.id]);
    expect(tree[2].children).toEqual([]);
  });

  it('allows removing only an entry nobody holds and nothing sits below', () => {
    const [delivery, inf, svc, old] = ORGANISATION;

    expect(canRemove(delivery)).toBe(false);
    expect(canRemove(inf)).toBe(false);
    expect(canRemove(svc)).toBe(false);
    expect(canRemove(old)).toBe(true);
  });

  it('names a missing name or code, a code of the wrong characters, and one too long', () => {
    expect(draftProblems({ name: ' ', code: '' })).toEqual({
      name: 'Enter a name.',
      code: 'Enter a code.',
    });
    expect(draftProblems({ name: 'Infrastructure', code: 'IN F' })).toEqual({
      code: 'Use letters, digits, & or - only.',
    });
    expect(
      draftProblems({ name: 'x'.repeat(101), code: 'A'.repeat(21) }),
    ).toEqual({
      name: 'Use no more than 100 characters.',
      code: 'Use no more than 20 characters.',
    });
    expect(draftProblems({ name: 'People Team', code: ' P& ' })).toEqual(
      {},
    );
  });

  it('sends a draft with the spaces at either end removed', () => {
    expect(cleaned({ name: ' Infrastructure ', code: ' INF ' })).toEqual({
      name: 'Infrastructure',
      code: 'INF',
    });
  });
});
