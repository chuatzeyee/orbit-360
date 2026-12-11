import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { HERE } from '../../../core/tenant/here';
import { ToastService } from '../../../shared/services/toast.service';
import { CLIPBOARD_WRITER, PeopleBulkPage } from './people-bulk.page';
import { PeopleApi } from './people.api';

const LIST =
  'Ada Fenn\tada@north.example\tManager\t\tHead of Design\n' +
  'Bo Lund\tbo@north.example\t\tada@north.example\tDesigner\n';

async function render({
  addSeveral = vi.fn(() =>
    of({
      added: [
        { id: 'p-1', displayName: 'Ada Fenn', email: 'ada@north.example', role: 'MANAGER' },
        { id: 'p-2', displayName: 'Bo Lund', email: 'bo@north.example', role: 'STAFF' },
      ],
    }),
  ) as ReturnType<typeof vi.fn>,
  overview = of({ totalCount: 12 }),
} = {}) {
  const write = vi.fn(async (_text: string) => undefined);
  const toasts = { confirm: vi.fn(), fail: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: PeopleApi, useValue: { addSeveral, overview: () => overview } },
      { provide: ToastService, useValue: toasts },
      { provide: CLIPBOARD_WRITER, useValue: write },
      {
        provide: HERE,
        useValue: {
          place: { slug: 'north', routerBase: '/orbit-360/o/north/' },
          form: { kind: 'path' },
          addressOf: (slug: string | null, path: string) =>
            `https://host.example/orbit-360/${slug ? `o/${slug}` : ''}${path}`,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(PeopleBulkPage);
  const page = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const paste = async (text: string) => {
    const box = page.querySelector('textarea') as HTMLTextAreaElement;
    box.value = text;
    box.dispatchEvent(new Event('input'));
    await settle();
  };
  const submit = async () => {
    page.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle();
  };
  const press = async (words: string) => {
    Array.from(page.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === words)
      ?.click();
    await settle();
  };
  const said = () => page.textContent?.replace(/\s+/g, ' ') ?? '';
  const table = () =>
    Array.from(page.querySelectorAll('table.read tbody tr'), (row) =>
      Array.from(row.children, (cell) => cell.textContent?.trim()),
    );
  const button = () =>
    page.querySelector<HTMLButtonElement>('button[type="submit"]');
  return { page, paste, submit, press, said, table, button, addSeveral, write, toasts };
}

describe('PeopleBulkPage', () => {
  it('opens on an empty list, with how many people the organisation has of those the free service allows', async () => {
    const { page, said, button } = await render();

    expect(page.querySelector('h1')?.textContent?.trim()).toBe(
      'Add several people',
    );
    expect(said()).toContain(
      'Your organisation has 12 of the 50 people the free service allows',
    );
    expect(button()?.disabled).toBe(true);
    expect(button()?.textContent?.trim()).toBe('Add people');
  });

  it('shows what it read as a table, and offers to add that many', async () => {
    const { paste, table, button, said } = await render();

    await paste(LIST);

    expect(table()).toEqual([
      ['1', 'Ada Fenn', 'ada@north.example', 'Manager', '', 'Head of Design'],
      ['2', 'Bo Lund', 'bo@north.example', 'Staff', 'ada@north.example', 'Designer'],
    ]);
    expect(said()).toContain('2 people read');
    expect(said()).toContain('This list adds 2');
    expect(button()?.disabled).toBe(false);
    expect(button()?.textContent?.trim()).toBe('Add 2 people');
  });

  it('says each problem beside its row, and sends nothing while there is one', async () => {
    const { paste, submit, table, button, addSeveral, said } = await render();

    await paste('Ada Fenn\tada@north.example\nBo Lund\tbo-at-north\n');

    expect(table()[2]).toEqual(['', 'This does not read as an email address']);
    expect(button()?.disabled).toBe(true);
    // The counts say what would happen: nobody is added while a row is at fault.
    expect(said()).toContain('2 people read, 1 to correct before any is added');
    expect(said()).not.toContain('This list adds');
    expect(button()?.textContent?.trim()).toBe('Add people');
    await submit();
    expect(addSeveral).not.toHaveBeenCalled();
  });

  it('adds everyone in one call, then gives each a line to pass on and one for all', async () => {
    const { paste, submit, press, said, addSeveral, write, page } = await render();

    await paste(LIST);
    await submit();

    expect(addSeveral).toHaveBeenCalledExactlyOnceWith({
      people: [
        {
          displayName: 'Ada Fenn',
          email: 'ada@north.example',
          role: 'MANAGER',
          jobTitle: 'Head of Design',
        },
        {
          displayName: 'Bo Lund',
          email: 'bo@north.example',
          role: 'STAFF',
          managerEmail: 'ada@north.example',
          jobTitle: 'Designer',
        },
      ],
    });
    expect(said()).toContain('2 people added');
    expect(said()).toContain('Pass each person their sign-in link');
    expect(said()).not.toContain('sends no e-mail');
    expect(page.querySelector('textarea')).toBeNull();

    await press('Copy all');
    expect(write).toHaveBeenLastCalledWith(
      'Ada Fenn: sign in at https://host.example/orbit-360/o/north/ with the Google account ada@north.example\n' +
        'Bo Lund: sign in at https://host.example/orbit-360/o/north/ with the Google account bo@north.example',
    );
    page
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Copy the sign-in link for Bo Lund"]',
      )
      ?.click();
    expect(write).toHaveBeenLastCalledWith(
      'Bo Lund: sign in at https://host.example/orbit-360/o/north/ with the Google account bo@north.example',
    );
  });

  it('shows what the database says against a row beside that row, adds nobody, and lets the list be put right', async () => {
    const refused = new ApiFailure(
      400,
      'VALIDATION_FAILED',
      'The request is not valid.',
      {
        fields: [],
        rows: [
          {
            row: 1,
            path: 'email',
            code: 'CONFLICT',
            message: 'Someone in your organisation already has this address',
          },
        ],
      },
      'request-1',
    );
    const addSeveral = vi.fn(() => throwError(() => refused));
    const { paste, submit, table, button, said } = await render({ addSeveral });

    await paste(LIST);
    await submit();

    expect(table()[2]).toEqual([
      '',
      'Someone in your organisation already has this address',
    ]);
    expect(said()).not.toContain('people added');
    expect(button()?.disabled).toBe(true);

    await paste(LIST.replace('bo@', 'bo2@'));
    expect(table()).toHaveLength(2);
    expect(button()?.disabled).toBe(false);
  });

  it('says a refusal of the whole list as an alert, such as the ceiling reached', async () => {
    const addSeveral = vi.fn(() =>
      throwError(
        () =>
          new ApiFailure(409, 'CONFLICT', 'Refused.', { platformCode: 'QUOTA_EXCEEDED' }, 'request-2'),
      ),
    );
    const { paste, submit, page } = await render({ addSeveral });

    await paste(LIST);
    await submit();

    expect(page.querySelector('[role="alert"]')).not.toBeNull();
    expect(page.querySelector('textarea')).not.toBeNull();
  });

  it('still works where the count of people could not be read: it says nothing of room', async () => {
    const { said, paste, button } = await render({
      overview: throwError(() => new Error('no answer')),
    });

    await paste(LIST);

    expect(said()).not.toContain('the free service allows');
    expect(button()?.disabled).toBe(false);
  });
});
