import { DOCUMENT } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SignedInPerson } from '@orbit360/contract';
import { SessionService } from '../auth/session.service';
import { clearBackendMode, setBackendMode } from '../backend/backend-mode';
import { FrontDoor, GOOGLE_OFFERED } from './front-door';

describe('FrontDoor', () => {
  afterEach(() => clearBackendMode());

  function setUp(offered: boolean, person: SignedInPerson | null = null) {
    const who = signal(person);
    TestBed.configureTestingModule({
      providers: [
        { provide: GOOGLE_OFFERED, useValue: offered },
        { provide: SessionService, useValue: { person: who } },
      ],
    });
    return { door: TestBed.inject(FrontDoor), who };
  }

  it('is the demonstration throughout on a build with no Google sign-in', () => {
    expect(setUp(false).door.orbitOnly()).toBe(false);
  });

  it('speaks as Orbit alone to somebody signed out where Google sign-in is offered', () => {
    expect(setUp(true).door.orbitOnly()).toBe(true);
  });

  it('wears the demonstration once it is asked for, and stops when the person goes back', () => {
    const { door } = setUp(true);
    door.demonstrationChosen.set(true);
    expect(door.orbitOnly()).toBe(false);
    door.demonstrationChosen.set(false);
    expect(door.orbitOnly()).toBe(true);
  });

  it('wears the demonstration for a person signed in to it', () => {
    const { door, who } = setUp(true);
    who.set({ id: 'p' } as unknown as SignedInPerson);
    expect(door.orbitOnly()).toBe(false);
  });

  it('leaves a tab of the platform to the platform', () => {
    setBackendMode('platform');
    expect(setUp(true).door.orbitOnly()).toBe(false);
  });

  it('reads the offer from what the build wrote on the document', () => {
    const element = document.createElement('html');
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { documentElement: element } }],
    });
    expect(TestBed.inject(GOOGLE_OFFERED)).toBe(false);
    TestBed.resetTestingModule();
    element.setAttribute('data-sign-in', 'google');
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { documentElement: element } }],
    });
    expect(TestBed.inject(GOOGLE_OFFERED)).toBe(true);
  });
});
