import { standAt } from '../tenant/here';
import { chooseWorkspace } from './workspace.choose';
import {
  WORKSPACE_KEY,
  chosenWorkspace,
  workspaceHere,
} from './workspace.store';

const at = (slug: string | null) =>
  standAt({
    place: { slug, routerBase: '/' },
    form: { kind: 'path' },
    addressOf: (_slug, path) => path,
  });

describe('the organisation a tab is in', () => {
  afterEach(() => {
    sessionStorage.clear();
    standAt();
  });

  it('is noted with its slug, and read back only where what is kept is whole', () => {
    chooseWorkspace({ id: 'w', name: 'Works', role: 'STAFF', slug: 'works' });
    expect(chosenWorkspace()).toEqual({
      id: 'w',
      name: 'Works',
      role: 'STAFF',
      slug: 'works',
    });
    // What an earlier build kept has no slug: it is not an organisation any more.
    sessionStorage.setItem(
      WORKSPACE_KEY,
      JSON.stringify({ id: 'w', name: 'Works', role: 'STAFF' }),
    );
    expect(chosenWorkspace()).toBeNull();
    sessionStorage.setItem(
      WORKSPACE_KEY,
      JSON.stringify({ id: 'w', name: 'Works', role: 'STAFF', slug: '../x' }),
    );
    expect(chosenWorkspace()).toBeNull();
    sessionStorage.setItem(WORKSPACE_KEY, 'not json');
    expect(chosenWorkspace()).toBeNull();
  });

  it('is the page’s own only at that organisation’s address: the address decides, not the note', () => {
    chooseWorkspace({ id: 'w', name: 'Works', role: 'STAFF', slug: 'works' });
    at('works');
    expect(workspaceHere()?.id).toBe('w');
    at('other');
    expect(workspaceHere()).toBeNull();
    at(null);
    expect(workspaceHere()).toBeNull();
    // The note itself is untouched: it says where the tab was.
    expect(chosenWorkspace()?.slug).toBe('works');
  });
});
