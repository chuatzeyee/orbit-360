import { TestBed } from '@angular/core/testing';
import { SUPPORT_CONTACT } from './support-contact';

describe('SUPPORT_CONTACT', () => {
  it('holds no contact unless one is configured', () => {
    expect(TestBed.inject(SUPPORT_CONTACT)()).toBeNull();
  });
});
