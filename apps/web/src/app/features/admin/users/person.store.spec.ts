import { TestBed } from '@angular/core/testing';
import type { PersonDetail } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { PeopleApi } from './people.api';
import { AISHA, BEN, aDetail, aManagerDetail } from './people.testing';
import { PersonStore } from './person.store';

function setUp() {
  const reads: { userId: string; answer: Subject<PersonDetail> }[] = [];
  const api = {
    read: (userId: string) => {
      const answer = new Subject<PersonDetail>();
      reads.push({ userId, answer });
      return answer;
    },
  };
  TestBed.configureTestingModule({
    providers: [PersonStore, { provide: PeopleApi, useValue: api }],
  });
  return { store: TestBed.inject(PersonStore), reads };
}

const notFound = new ApiFailure(
  404,
  'NOT_FOUND',
  'Nobody.',
  undefined,
  'req-1',
);
const broken = new ApiFailure(
  500,
  'INTERNAL_ERROR',
  'Broken.',
  undefined,
  'req-2',
);

describe('PersonStore', () => {
  it('reads the person the address names, and is loading until they arrive', () => {
    const { store, reads } = setUp();

    store.load(BEN.id);

    expect(store.state()).toEqual({ kind: 'LOADING' });
    expect(reads.map(({ userId }) => userId)).toEqual([BEN.id]);
    expect(store.person()).toBeNull();
  });

  it('holds the person exactly as the server sent them', () => {
    const { store, reads } = setUp();
    const ben = aDetail();
    store.load(BEN.id);

    reads[0].answer.next(ben);

    expect(store.person()).toBe(ben);
  });

  it('a person the directory does not have is not found, not a failure', () => {
    const { store, reads } = setUp();
    store.load(BEN.id);

    reads[0].answer.error(notFound);

    expect(store.state()).toEqual({ kind: 'NOT_FOUND' });
  });

  it('an address that is not an identifier in form is not found without asking the server', () => {
    const { store, reads } = setUp();

    store.load('import-me');

    expect(store.state()).toEqual({ kind: 'NOT_FOUND' });
    expect(reads).toHaveLength(0);
  });

  it('any other failure is a failed read, which keeps what failed', () => {
    const { store, reads } = setUp();
    store.load(BEN.id);

    reads[0].answer.error(broken);

    expect(store.state()).toEqual({ kind: 'FAILED', error: broken });
  });

  it('an action’s answer replaces the person, and no second read is made', () => {
    const { store, reads } = setUp();
    store.load(BEN.id);
    reads[0].answer.next(aDetail());
    const changed = aDetail({ jobTitle: 'Senior engineer' });

    store.apply(changed);

    expect(store.person()).toBe(changed);
    expect(reads).toHaveLength(1);
  });

  it('after a refusal it reads the person again, keeping them on show meanwhile', () => {
    const { store, reads } = setUp();
    store.load(BEN.id);
    const before = aDetail();
    reads[0].answer.next(before);

    store.reload();

    expect(store.person()).toBe(before);
    expect(reads.map(({ userId }) => userId)).toEqual([BEN.id, BEN.id]);
    const now = aDetail({ isActive: false });
    reads[1].answer.next(now);
    expect(store.person()).toBe(now);
  });

  it('the form uses the person already held, and reads only where it holds someone else or nobody', () => {
    const { store, reads } = setUp();
    store.open(BEN.id);
    reads[0].answer.next(aDetail());

    store.open(BEN.id);
    expect(reads).toHaveLength(1);

    store.open(AISHA.id);
    expect(reads.map(({ userId }) => userId)).toEqual([BEN.id, AISHA.id]);
    expect(store.state()).toEqual({ kind: 'LOADING' });
  });

  it('never shows one person under another’s address: a different person starts from loading, and a late answer is dropped', () => {
    const { store, reads } = setUp();
    store.load(BEN.id);
    store.load(AISHA.id);
    const aisha = aManagerDetail();

    reads[1].answer.next(aisha);
    reads[0].answer.next(aDetail());

    expect(store.person()).toBe(aisha);
  });
});
