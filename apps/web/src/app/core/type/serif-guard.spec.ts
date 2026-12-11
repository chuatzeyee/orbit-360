import { TestBed } from '@angular/core/testing';
import { FACE_MARK, KIN_MARK, SerifGuard } from './serif-guard';

// The guard reads computed styles. The unit runner's document computes a family and a
// display from inline styles, which is all these cases need.
const SERIF = "font-family: 'Canela', 'Fraunces', serif";
const BODY = "font-family: 'IBM Plex Sans', sans-serif";

/** Lets the observer's callback run. */
const settled = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

function declareFaces(families: readonly string[]): void {
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      ready: Promise.resolve(),
      forEach: (visit: (face: { family: string }) => void) =>
        families.forEach((family) => visit({ family })),
    },
  });
}

function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

describe('SerifGuard', () => {
  let guard: SerifGuard;

  beforeEach(() => {
    document.documentElement.style.setProperty(
      '--font-serif',
      "'Canela', 'Fraunces', serif",
    );
    document.body.innerHTML = '';
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    guard.stop();
    document.documentElement.style.removeProperty('--font-serif');
    Reflect.deleteProperty(document, 'fonts');
  });

  const start = (families: readonly string[]): void => {
    declareFaces(families);
    guard = TestBed.inject(SerifGuard);
    guard.start();
  };

  describe('in a build that carries the serif', () => {
    beforeEach(() => start(["'Canela'", 'IBM Plex Sans']));

    it('leaves a title the serif can draw as it is', async () => {
      const host = mount(`<h1 style="${SERIF}">Autumn feedback round</h1>`);
      await settled();
      expect(host.querySelector(`[${FACE_MARK}]`)).toBeNull();
    });

    it('sets a title that needs another character whole in the body face', async () => {
      const host = mount(`<h1 style="${SERIF}">José Okafor</h1>`);
      await settled();
      expect(host.querySelector('h1')?.getAttribute(FACE_MARK)).toBe('plain');
    });

    it('judges a title split into words as one block', async () => {
      const host = mount(
        // (the unit runner's document does not hand a family down, so each word says it)
        `<h2 style="${SERIF}"><span style="${SERIF}">What</span> <span style="${SERIF}">next?</span></h2><h2 style="${SERIF}"><span style="${SERIF}">Plain</span></h2>`,
      );
      await settled();
      const [first, second] = Array.from(host.querySelectorAll('h2'));
      expect(first.getAttribute(FACE_MARK)).toBe('plain');
      expect(first.querySelector(`span[${FACE_MARK}]`)).toBeNull();
      expect(second.hasAttribute(FACE_MARK)).toBe(false);
    });

    it('makes straight quotation marks curly, which the serif has, and keeps the serif', async () => {
      const host = mount(`<h1 style="${SERIF}">Siobhan O'Brien</h1>`);
      await settled();
      expect(host.querySelector('h1')?.textContent).toBe('Siobhan O’Brien');
      expect(host.querySelector(`[${FACE_MARK}]`)).toBeNull();
    });

    it('leaves text in the body face alone, whatever it holds', async () => {
      const host = mount(`<p style="${BODY}">What's next? 62%</p>`);
      await settled();
      expect(host.querySelector('p')?.textContent).toBe("What's next? 62%");
      expect(host.querySelector(`[${FACE_MARK}]`)).toBeNull();
    });

    it('follows the text: marked when it comes to need another character, unmarked when it no longer does', async () => {
      const host = mount(`<h1 style="${SERIF}">Operations</h1>`);
      const title = host.querySelector('h1') as HTMLElement;
      const text = title.firstChild as Text;
      await settled();
      text.nodeValue = 'Research & development';
      await settled();
      expect(title.getAttribute(FACE_MARK)).toBe('plain');
      text.nodeValue = 'Research and development';
      await settled();
      expect(title.hasAttribute(FACE_MARK)).toBe(false);
    });

    it('reads what is typed but never rewrites it', async () => {
      const host = mount(
        `<div contenteditable="true"><h2 style="${SERIF}">It's typed</h2></div>`,
      );
      const title = host.querySelector('h2') as HTMLElement;
      Object.defineProperty(title, 'isContentEditable', { value: true });
      (title.firstChild as Text).nodeValue = "It's typed here";
      await settled();
      expect(title.textContent).toBe("It's typed here");
      expect(title.getAttribute(FACE_MARK)).toBe('plain');
    });

    it('asks at once for the face that stands behind the serif, and for no other', () => {
      guard.stop();
      const load = vi.fn((_family: string, _style: string) =>
        Promise.resolve(),
      );
      const face = (family: string, style = 'normal') => ({
        family,
        style,
        status: 'unloaded',
        load: () => load(family, style),
      });
      const faces = [
        face("'Canela'"),
        face('Stand-in'),
        face('Stand-in', 'italic'),
        face('Fraunces'),
      ];
      Object.defineProperty(document, 'fonts', {
        configurable: true,
        value: {
          ready: Promise.resolve(),
          forEach: (visit: (each: unknown) => void) => faces.forEach(visit),
        },
      });
      document.documentElement.style.setProperty(
        '--font-serif-behind',
        "'Stand-in'",
      );
      guard.start();
      document.documentElement.style.removeProperty('--font-serif-behind');
      expect(load.mock.calls).toEqual([['Stand-in', 'normal']]);
    });

    describe('a list, whose entries go together', () => {
      const entry = (title: string): string =>
        `<li><h2 class="name" style="${SERIF}">${title}</h2><p style="${BODY}">Draft</p></li>`;
      const marks = (host: HTMLElement): (string | null)[] =>
        Array.from(host.querySelectorAll('h2')).map((title) =>
          title.getAttribute(FACE_MARK),
        );

      it('sets the same title of every entry in the body face where one entry needs it', async () => {
        const host = mount(
          `<ul>${entry('Spring round')}${entry('Q3/Q4 review')}${entry('Autumn round')}</ul>`,
        );
        await settled();
        expect(marks(host)).toEqual(['plain', 'plain', 'plain']);
        expect(host.querySelector('p')?.hasAttribute(FACE_MARK)).toBe(false);
        expect(host.querySelector('ul')?.getAttribute(KIN_MARK)).toBe('h2.name');
      });

      it('leaves a list the serif can draw all of, and another list beside a marked one', async () => {
        const host = mount(
          `<ul>${entry('Spring round')}${entry('Autumn round')}</ul><ul>${entry('R&D')}</ul>`,
        );
        await settled();
        expect(marks(host)).toEqual([null, null, 'plain']);
      });

      it('takes in an entry that comes later, and gives the serif back when the one that needed it goes', async () => {
        const host = mount(`<ul>${entry('Spring round')}${entry('What next?')}</ul>`);
        const list = host.querySelector('ul') as HTMLElement;
        await settled();
        list.insertAdjacentHTML('beforeend', entry('Autumn round'));
        await settled();
        expect(marks(host)).toEqual(['plain', 'plain', 'plain']);
        list.children[1].remove();
        await settled();
        expect(marks(host)).toEqual([null, null]);
        expect(list.hasAttribute(KIN_MARK)).toBe(false);
      });

      it('gives the serif back when the title is reworded inside what the serif holds', async () => {
        const host = mount(`<ul>${entry('Spring round')}${entry('What next?')}</ul>`);
        await settled();
        const title = host.querySelectorAll('h2')[1];
        (title.firstChild as Text).nodeValue = 'What next';
        await settled();
        expect(marks(host)).toEqual([null, null]);
      });

      it('keeps the rows of a table together too', async () => {
        const host = mount(
          `<table><tbody><tr><td style="${SERIF}" class="who">Tomasz Vale</td></tr><tr><td style="${SERIF}" class="who">José Okafor</td></tr></tbody></table>`,
        );
        await settled();
        expect(
          Array.from(host.querySelectorAll('td')).map((cell) =>
            cell.getAttribute(FACE_MARK),
          ),
        ).toEqual(['plain', 'plain']);
      });
    });
  });

  describe('in a build without the serif, where the fallback draws every character', () => {
    beforeEach(() => start(['Fraunces', 'IBM Plex Sans']));

    it('marks nothing, and still makes the quotation marks curly', async () => {
      const host = mount(
        `<h1 style="${SERIF}">José's review?</h1>`,
      );
      await settled();
      expect(host.querySelector('h1')?.textContent).toBe('José’s review?');
      expect(host.querySelector(`[${FACE_MARK}]`)).toBeNull();
    });
  });
});
