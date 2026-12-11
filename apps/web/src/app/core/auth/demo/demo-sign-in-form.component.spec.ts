import { TestBed } from '@angular/core/testing';
import type { DemoPerson, SignedInPerson, UserId } from '@orbit360/contract';
import { Subject, of } from 'rxjs';
import { ApiClientService } from '../../api/api-client.service';
import { SessionService } from '../session.service';
import { NO_ANSWER, aPerson } from '../session.testing';
import { DemoSignInFormComponent } from './demo-sign-in-form.component';

const person = (
  id: string,
  displayName: string,
  role: DemoPerson['role'],
): DemoPerson => ({
  id: id as UserId,
  displayName,
  role,
  jobTitle: 'Analyst',
  division: 'PE',
});

const PEOPLE = [
  person('u-1', 'Morgan Ashby', 'SUPER_ADMIN'),
  person('u-2', 'Helena Voss', 'MANAGER'),
  person('u-3', 'Kofi Mensah', 'STAFF'),
  person('u-4', 'Mei Tanaka', 'STAFF'),
];

function render({
  inDialog = false,
  signedIn = null as SignedInPerson | null,
} = {}) {
  const answers: Subject<SignedInPerson>[] = [];
  const post = vi.fn(() => {
    const answer = new Subject<SignedInPerson>();
    answers.push(answer);
    return answer;
  });
  const get = vi.fn(() => of({ items: PEOPLE }));
  const accept = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: ApiClientService, useValue: { get, post } },
      { provide: SessionService, useValue: { accept, person: () => signedIn } },
    ],
  });
  const fixture = TestBed.createComponent(DemoSignInFormComponent);
  fixture.componentRef.setInput('inDialog', inDialog);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const buttons = () => Array.from(root.querySelectorAll('button'));
  return { fixture, root, buttons, get, post, accept, answers };
}

describe('DemoSignInFormComponent', () => {
  it('lists the invented people under a heading for each role, and no field of any kind', () => {
    const { root, buttons, get } = render();

    expect(get).toHaveBeenCalledWith('/demo/people');
    expect(
      Array.from(root.querySelectorAll('h2'), (h) => h.textContent?.trim()),
    ).toEqual([
      'Choose a person to sign in as',
      'Super administrator',
      'Managers',
      'Staff',
    ]);
    expect(buttons().length).toBe(4);
    expect(buttons()[2].textContent).toContain('Kofi Mensah');
    expect(buttons()[2].textContent).toContain('Analyst, PE');
    expect(root.querySelector('input')).toBeNull();
  });

  it('signs in as the person chosen and hands them to the session', () => {
    const { fixture, buttons, post, accept, answers } = render();

    buttons()[2].click();
    fixture.detectChanges();
    expect(post).toHaveBeenCalledWith('/auth/sign-in', { userId: 'u-3' });
    // Nobody else can be chosen while the request is in flight.
    expect(buttons().every((button) => button.disabled)).toBe(true);
    buttons()[1].click();
    expect(post).toHaveBeenCalledTimes(1);

    const signedIn = aPerson({ id: 'u-3' as UserId });
    answers[0].next(signedIn);
    expect(accept).toHaveBeenCalledWith(signedIn);
  });

  it('says so when the sign-in has no answer, and lets the person choose again', () => {
    const { fixture, root, buttons, accept, answers } = render();

    buttons()[0].click();
    answers[0].error(NO_ANSWER);
    fixture.detectChanges();

    expect(accept).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'Sign-in could not be completed.',
    );
    expect(buttons().some((button) => button.disabled)).toBe(false);
  });

  it('in the signed-out dialog lists nobody, and its submit signs the same person in again', () => {
    const { fixture, buttons, post } = render({
      inDialog: true,
      signedIn: aPerson({ id: 'u-4' as UserId }),
    });

    expect(buttons().length).toBe(0);
    fixture.componentInstance.submit();
    expect(post).toHaveBeenCalledWith('/auth/sign-in', { userId: 'u-4' });
  });
});
