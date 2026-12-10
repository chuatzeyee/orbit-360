import { uniqueName } from './unique-name';

describe('uniqueName', () => {
  it('gives two groups different names', () => {
    expect(uniqueName('choice')).not.toBe(uniqueName('choice'));
  });

  it('gives a name that can be used as an attribute and an identifier', () => {
    expect(uniqueName('choice')).toMatch(/^choice-[0-9]+$/);
  });
});
