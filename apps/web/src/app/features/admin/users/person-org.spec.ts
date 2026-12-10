import {
  DELIVERY,
  HRD,
  INF,
  LEGACY,
  OLD_BRANCH,
  ORGANISATION,
  PLATFORMS,
  SVC,
} from './people.testing';
import { NO_PLACE, choose, placeChoices, placeOf } from './person-org';

const NOTHING_HELD = { division: null, branch: null, unit: null };
const labels = (choices: readonly { label: string }[]) =>
  choices.map((choice) => choice.label);

describe('the place of a person in the organisation', () => {
  it('offers the active Divisions, each as its label, and no retired one to a person who does not hold it', () => {
    const { divisions, branches, units } = placeChoices(
      ORGANISATION,
      NO_PLACE,
      NOTHING_HELD,
    );

    expect(labels(divisions)).toEqual([
      'DELIVERY',
      'Human Resources (HRD)',
    ]);
    expect(branches).toEqual([]);
    expect(units).toEqual([]);
  });

  it('offers only the chosen Division’s Branches, and only the chosen Branch’s Units', () => {
    const chosen = {
      divisionId: DELIVERY.id,
      branchId: INF.id,
      unitId: null,
    };

    const { branches, units } = placeChoices(
      ORGANISATION,
      chosen,
      NOTHING_HELD,
    );

    expect(labels(branches)).toEqual(['Infrastructure (INF)', 'Platforms (PLT)']);
    expect(labels(units)).toEqual(['Services (SVC)']);
    expect(
      labels(
        placeChoices(
          ORGANISATION,
          { divisionId: HRD.id, branchId: null, unitId: null },
          NOTHING_HELD,
        ).branches,
      ),
    ).toEqual(['Talent (TAL)']);
  });

  it('offers the person’s own retired entries, marked, while the level above is unchanged', () => {
    const held = { division: LEGACY, branch: null, unit: null };

    expect(
      labels(placeChoices(ORGANISATION, placeOf(held), held).divisions),
    ).toEqual([
      'DELIVERY',
      'Human Resources (HRD)',
      'Legacy (LEG) (retired)',
    ]);

    const inOld = {
      division: DELIVERY,
      branch: OLD_BRANCH,
      unit: null,
    };
    expect(
      labels(placeChoices(ORGANISATION, placeOf(inOld), inOld).branches),
    ).toContain('Old Branch (OLD) (retired)');
    expect(
      labels(
        placeChoices(
          ORGANISATION,
          { divisionId: HRD.id, branchId: null, unitId: null },
          inOld,
        ).branches,
      ),
    ).toEqual(['Talent (TAL)']);
  });

  it('offers what the person holds even where the list could not be read, so that it can be kept', () => {
    const held = { division: DELIVERY, branch: INF, unit: SVC };

    const choices = placeChoices([], placeOf(held), held);

    expect(labels(choices.divisions)).toEqual(['DELIVERY']);
    expect(labels(choices.branches)).toEqual(['Infrastructure (INF)']);
    expect(labels(choices.units)).toEqual(['Services (SVC)']);
  });

  it('clears the levels below one chosen afresh, and keeps them where the same is chosen again', () => {
    const full = {
      divisionId: DELIVERY.id,
      branchId: INF.id,
      unitId: SVC.id,
    };

    expect(choose(full, 'divisionId', HRD.id)).toEqual({
      divisionId: HRD.id,
      branchId: null,
      unitId: null,
    });
    expect(choose(full, 'branchId', PLATFORMS.id)).toEqual({
      divisionId: DELIVERY.id,
      branchId: PLATFORMS.id,
      unitId: null,
    });
    expect(choose(full, 'unitId', null)).toEqual({ ...full, unitId: null });
    expect(choose(full, 'divisionId', DELIVERY.id)).toBe(full);
    expect(choose(full, 'divisionId', null)).toEqual(NO_PLACE);
  });
});
