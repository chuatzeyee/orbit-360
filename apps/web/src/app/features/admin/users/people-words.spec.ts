import { FORM, LIST, MANAGER_CHANGE, PERSON, orgUnitWord } from './people-words';
import { DELIVERY, HRD, LEGACY } from './people.testing';

describe('the words of the people directory', () => {
  it('the lede counts the directory and the people who are deactivated', () => {
    expect(LIST.lede(312, 4)).toBe('312 people, 4 deactivated');
  });

  it('counts one person and one deactivated person in the singular, and says nothing of none', () => {
    expect(LIST.lede(1, 0)).toBe('1 person');
    expect(LIST.lede(12, 1)).toBe('12 people, 1 deactivated');
    expect(LIST.lede(0, 0)).toBe('0 people');
  });

  it('writes an entry as its name, its code in brackets where they differ, and marks a retired one', () => {
    expect(orgUnitWord(DELIVERY)).toBe('DELIVERY');
    expect(orgUnitWord(HRD)).toBe('Human Resources (HRD)');
    expect(orgUnitWord(LEGACY)).toBe('Legacy (LEG) (retired)');
  });

  it('says how many people report to a person', () => {
    expect(PERSON.reportCount(60)).toBe('60 people');
    expect(PERSON.reportCount(1)).toBe('1 person');
  });

  it('says who can and cannot read the released reports, whether a manager is set, changed or cleared', () => {
    expect(
      MANAGER_CHANGE.consequence('Ben Thorne', 'Aisha Redfern', 'Farah Inglis'),
    ).toBe(
      'Farah Inglis will be able to read Ben Thorne’s released reports. Aisha Redfern can no longer read them.',
    );
    expect(MANAGER_CHANGE.consequence('Ben Thorne', null, 'Aisha Redfern')).toBe(
      'Aisha Redfern will be able to read Ben Thorne’s released reports.',
    );
    expect(MANAGER_CHANGE.consequence('Ben Thorne', 'Aisha Redfern', null)).toBe(
      'Ben Thorne will have no manager. Aisha Redfern can no longer read Ben Thorne’s released reports.',
    );
  });

  it('names the way back from the dialog by the manager who is kept', () => {
    expect(MANAGER_CHANGE.keep('Aisha Redfern')).toBe('Keep Aisha Redfern');
    expect(MANAGER_CHANGE.keep(null)).toBe('Keep no manager');
  });

  it('says what is now recorded, and "none" where nothing is', () => {
    expect(FORM.nowRecorded('Platform Team')).toBe(
      'Now recorded: Platform Team',
    );
    expect(FORM.nowRecorded(null)).toBe('Now recorded: none');
  });

  it('counts the fields at fault in the summary’s heading', () => {
    expect(FORM.problems(1)).toBe('Fix 1 field, then save again.');
    expect(FORM.problems(3)).toBe('Fix 3 fields, then save again.');
  });
});
