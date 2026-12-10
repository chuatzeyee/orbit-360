import {
  BANDED_DEFINITION,
  Q1,
  Q2,
  STANDARD_DEFINITION,
} from '../testing/templates.testing';
import {
  addCompetency,
  addMap,
  heldElsewhere,
  removeCompetency,
  removeMap,
  renameCompetency,
  setShortLabel,
  toggleMapCompetency,
  toggleQuestion,
  useMaps,
  useOwnCompetencies,
} from './competency-edits';

describe('editing competencies, maps and short labels', () => {
  const own = useOwnCompetencies(STANDARD_DEFINITION, true);

  it('starts the template’s own competencies with one empty competency, and goes back to the categories without maps', () => {
    expect(own.scoring.competencies).toEqual([
      { key: 'competency-1', name: '', questions: [], weight: 1 },
    ]);
    const mapped = useMaps(own, true);
    expect(useOwnCompetencies(mapped, false).maps).toBeNull();
    expect(useOwnCompetencies(mapped, false).scoring.competencies).toBeNull();
    expect(STANDARD_DEFINITION.scoring.competencies).toBeNull();
  });

  it('names a competency and gives it questions at weight 1', () => {
    const named = renameCompetency(own, 0, 'Developing people');
    const asked = toggleQuestion(
      toggleQuestion(named, 0, Q1, true),
      0,
      Q2,
      true,
    );

    expect(asked.scoring.competencies?.[0]).toEqual({
      key: 'competency-1',
      name: 'Developing people',
      questions: [
        { questionId: Q1, weight: 1 },
        { questionId: Q2, weight: 1 },
      ],
      weight: 1,
    });
    expect(
      toggleQuestion(asked, 0, Q1, false).scoring.competencies?.[0].questions,
    ).toEqual([{ questionId: Q2, weight: 1 }]);
  });

  it('says which competency already holds a question, as no question may be in two', () => {
    const two = addCompetency(
      toggleQuestion(renameCompetency(own, 0, 'Leading'), 0, Q1, true),
    );

    expect(two.scoring.competencies?.[1].key).toBe('competency-2');
    expect(heldElsewhere(two, 1, Q1)).toBe('Leading');
    expect(heldElsewhere(two, 0, Q1)).toBeNull();
  });

  it('takes a removed competency out of every map', () => {
    const mapped = toggleMapCompetency(
      useMaps(own, true),
      0,
      'competency-1',
      true,
    );

    expect(mapped.maps?.[0].competencyKeys).toEqual(['competency-1']);
    expect(removeCompetency(mapped, 0).maps?.[0].competencyKeys).toEqual([]);
  });

  it('takes a removed map out of every band scheme', () => {
    const mapped = addMap(
      useMaps({ ...BANDED_DEFINITION, scoring: own.scoring }, true),
    );
    const schemed = {
      ...mapped,
      bandSchemes: [
        {
          ...mapped.bandSchemes[0],
          byMap: [{ mapKey: 'map-2', bandSetKey: 'set-1' }],
        },
      ],
    };

    expect(removeMap(schemed, 1).bandSchemes[0].byMap).toEqual([]);
    expect(removeMap(schemed, 1).maps?.map((m) => m.key)).toEqual(['map-1']);
  });

  it('sets a short label, and takes it out when emptied', () => {
    const labelled = setShortLabel(STANDARD_DEFINITION, Q1, '01. Feedback');

    expect(labelled.shortLabels).toEqual([
      { questionId: Q1, label: '01. Feedback' },
    ]);
    expect(setShortLabel(labelled, Q1, ' ').shortLabels).toEqual([]);
  });
});
