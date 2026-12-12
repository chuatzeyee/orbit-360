import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  LOGO_FILE_MAX_BYTES,
  LOGO_STUDIO,
  type LogoFrame,
  type LogoStudio,
  type OpenPicture,
} from './logo-pick';
import {
  LogoPickerComponent,
  type PickedLogo,
} from './logo-picker.component';

// jsdom has no modal dialog: stood in as the element being open.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

@Component({
  imports: [LogoPickerComponent],
  template: `
    <app-logo-picker
      letters="NW"
      [logo]="logo()?.dataUrl ?? null"
      [removable]="true"
      (picked)="got($event)"
      (refused)="said.set($event)"
    />
  `,
})
class HostComponent {
  readonly logo = signal<PickedLogo | null>(null);
  readonly said = signal('');
  readonly picks: (PickedLogo | null)[] = [];
  got(logo: PickedLogo | null): void {
    this.picks.push(logo);
    this.logo.set(logo);
  }
}

function studioOf(pngBytes = 1200) {
  const closed: string[] = [];
  const painted: LogoFrame[] = [];
  const drawn: { frame: LogoFrame; side: number }[] = [];
  const studio: LogoStudio = {
    open: vi.fn(async (file: File): Promise<OpenPicture> => {
      if (file.name.startsWith('broken')) {
        throw new Error('not a picture');
      }
      return {
        source: {} as CanvasImageSource,
        width: 400,
        height: 200,
        vector: false,
        close: () => void closed.push(file.name),
      };
    }),
    paint: (_canvas, _picture, frame) => void painted.push(frame),
    png: async (_picture, frame, side) => {
      drawn.push({ frame, side });
      return new Uint8Array(pngBytes);
    },
  };
  return { studio, closed, painted, drawn };
}

async function render(pngBytes?: number) {
  const made = studioOf(pngBytes);
  TestBed.configureTestingModule({
    providers: [{ provide: LOGO_STUDIO, useValue: made.studio }],
  });
  const fixture = TestBed.createComponent(HostComponent);
  const page = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await new Promise((done) => setTimeout(done, 0));
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const input = page.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) {
    throw new Error('no file input');
  }
  const choose = async (name: string, type = 'image/png', size = 2048) => {
    const file = new File(['x'], name, { type });
    Object.defineProperty(file, 'size', { value: size });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
  };
  const button = (name: string) =>
    Array.from(page.querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === name,
    ) as HTMLButtonElement;
  const press = async (name: string) => {
    button(name).click();
    await settle();
  };
  const mark = () => page.querySelector('.mark') as HTMLButtonElement;
  const stage = () => page.querySelector<HTMLElement>('.stage');
  return {
    ...made,
    host: fixture.componentInstance,
    page,
    input,
    choose,
    press,
    button,
    mark,
    stage,
    settle,
  };
}

describe('LogoPickerComponent', () => {
  it('is the initials and a control named for what it does, and opens the file chooser', async () => {
    const { mark, input, page } = await render();
    const opened = vi.spyOn(input, 'click').mockImplementation(() => undefined);

    expect(mark().getAttribute('aria-label')).toBe('Add a logo');
    expect(mark().textContent?.trim()).toBe('NW');
    expect(input.accept).toBe('image/png,image/jpeg,image/webp,image/svg+xml');
    mark().click();

    expect(opened).toHaveBeenCalledTimes(1);
    expect(page.querySelector('.stage')).toBeNull();
  });

  it.each([
    ['notes.gif', 'image/gif', 10, 'Choose a PNG, JPEG, WebP or SVG picture'],
    ['huge.png', 'image/png', LOGO_FILE_MAX_BYTES + 1, 'The picture is larger than 10 MB. Choose a smaller one'],
    ['broken.png', 'image/png', 10, 'The picture could not be read. Choose another file'],
  ])('says why %s is not taken, and opens nothing', async (name, type, size, words) => {
    const { choose, host, stage } = await render();

    await choose(name, type, size);

    expect(host.said()).toBe(words);
    expect(stage()).toBeNull();
    expect(host.picks).toEqual([]);
  });

  it('opens a picture whole in the square, and hands over the logo made of it', async () => {
    const { choose, press, host, painted, drawn, mark, stage } = await render();

    await choose('mark.png');
    expect(stage()).not.toBeNull();
    expect(painted.at(-1)).toEqual({ zoom: 1, x: 0, y: 0 });
    // Nothing is handed over until it is used.
    expect(host.picks).toEqual([]);

    await press('Use logo');

    expect(drawn).toEqual([{ frame: { zoom: 1, x: 0, y: 0 }, side: 256 }]);
    expect(host.picks).toHaveLength(1);
    expect(host.picks[0]?.dataUrl).toBe(
      `data:image/png;base64,${host.picks[0]?.base64}`,
    );
    expect(stage()).toBeNull();
    expect(mark().getAttribute('aria-label')).toBe('Change logo');
    expect(mark().querySelector('img')?.getAttribute('src')).toBe(
      host.picks[0]?.dataUrl,
    );
  });

  it('enlarges with the zoom, fills and fits with one press, and moves with the arrow keys and a drag', async () => {
    const { choose, press, page, painted, stage, settle } = await render();
    await choose('mark.png');

    const zoom = page.querySelector('input[type="range"]') as HTMLInputElement;
    expect(zoom.max).toBe('4');
    zoom.value = '3';
    zoom.dispatchEvent(new Event('input'));
    await settle();
    expect(painted.at(-1)).toEqual({ zoom: 3, x: 0, y: 0 });

    await press('Fill');
    expect(painted.at(-1)).toEqual({ zoom: 2, x: 0, y: 0 });

    stage()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await settle();
    expect(painted.at(-1)?.x).toBeCloseTo(0.1);

    const square = stage() as HTMLElement;
    Object.defineProperty(square, 'clientWidth', { value: 256 });
    const pointer = (type: string, clientX: number) => {
      const event = new Event(type) as Event & { clientX: number; clientY: number };
      event.clientX = clientX;
      event.clientY = 0;
      square.dispatchEvent(event);
    };
    pointer('pointerdown', 100);
    pointer('pointermove', 10_000);
    pointer('pointerup', 10_000);
    await settle();
    expect(painted.at(-1)).toEqual({ zoom: 2, x: 1, y: 0 });
    // Let go, it no longer follows.
    pointer('pointermove', 0);
    await settle();
    expect(painted.at(-1)?.x).toBe(1);

    await press('Fit');
    expect(painted.at(-1)).toEqual({ zoom: 1, x: 0, y: 0 });
  });

  it('hands over nothing where the square is put away, and lets go of the picture', async () => {
    const { choose, press, host, closed, stage } = await render();
    await choose('mark.png');

    await press('Cancel');

    expect(stage()).toBeNull();
    expect(host.picks).toEqual([]);
    expect(closed).toEqual(['mark.png']);
  });

  it('frames the logo in use again from the mark, and takes another in its place', async () => {
    const { choose, press, host, closed, mark, stage, input, settle } = await render();
    const opened = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    await choose('first.png');
    await press('Use logo');

    mark().click();
    await settle();
    expect(stage()).not.toBeNull();
    expect(opened).not.toHaveBeenCalled();

    await press('Choose another');
    expect(opened).toHaveBeenCalledTimes(1);
    await choose('second.png');
    // Put away, the first is still the one in use.
    await press('Cancel');
    expect(closed).toEqual(['second.png']);

    mark().click();
    await settle();
    await choose('third.png');
    await press('Use logo');
    expect(closed).toEqual(['second.png', 'first.png']);
    expect(host.picks).toHaveLength(2);
  });

  it('takes the logo away again', async () => {
    const { choose, press, host, mark, stage, settle } = await render();
    await choose('mark.png');
    expect(
      Array.from(stage()?.parentElement?.querySelectorAll('button') ?? []).map(
        (button) => button.textContent?.trim(),
      ),
    ).not.toContain('Remove');
    await press('Use logo');

    mark().click();
    await settle();
    await press('Remove');

    expect(host.picks.at(-1)).toBeNull();
    expect(mark().getAttribute('aria-label')).toBe('Add a logo');
    expect(stage()).toBeNull();
  });

  it('says so in the square where the picture cannot be made small enough, and keeps it open', async () => {
    const { choose, press, host, page, stage } = await render(30_001);
    await choose('detailed.png');

    await press('Use logo');

    expect(page.querySelector('.failed')?.textContent).toBe(
      'The picture could not be made into a logo. Choose another',
    );
    expect(stage()).not.toBeNull();
    expect(host.picks).toEqual([]);
  });
});
