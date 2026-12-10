import {
  RBL_LIMITS as L,
  type CompetencyDefinition,
  type QuestionId,
  type ReportTemplateDefinition,
  type ShortLabel,
} from '@orbit360/contract';
import { freshKey, toggled } from './choices';

/**
 * The edits of a template's own competencies, maps and short labels. Each returns a new definition. Questions take weight 1:
 * other weights are not agreed. Leaving the survey's categories behind starts
 * with one empty competency; going back to them drops the maps, which need the
 * template's own competencies.
 */

type D = ReportTemplateDefinition;

const withCompetencies = (
  d: D,
  competencies: readonly CompetencyDefinition[] | null,
): D => ({
  ...d,
  scoring: { ...d.scoring, competencies },
});

export function useOwnCompetencies(d: D, own: boolean): D {
  if (own === (d.scoring.competencies !== null)) return d;
  return own
    ? withCompetencies(d, [
        { key: 'competency-1', name: '', questions: [], weight: 1 },
      ])
    : { ...withCompetencies(d, null), maps: null };
}

export function addCompetency(d: D): D {
  const list = d.scoring.competencies ?? [];
  if (list.length >= L.competencies) return d;
  const key = freshKey(
    'competency',
    list.map((c) => c.key),
  );
  return withCompetencies(d, [
    ...list,
    { key, name: '', questions: [], weight: 1 },
  ]);
}

export function removeCompetency(d: D, index: number): D {
  const list = d.scoring.competencies ?? [];
  const gone = list[index];
  if (!gone) return d;
  const maps =
    d.maps?.map((m) => ({
      ...m,
      competencyKeys: m.competencyKeys.filter((k) => k !== gone.key),
    })) ?? null;
  return {
    ...withCompetencies(
      d,
      list.filter((_, i) => i !== index),
    ),
    maps,
  };
}

export function renameCompetency(d: D, index: number, name: string): D {
  const list = d.scoring.competencies ?? [];
  return withCompetencies(
    d,
    list.map((c, i) => (i === index ? { ...c, name } : c)),
  );
}

export function toggleQuestion(
  d: D,
  index: number,
  id: QuestionId,
  on: boolean,
): D {
  const list = d.scoring.competencies ?? [];
  return withCompetencies(
    d,
    list.map((c, i) => {
      if (i !== index) return c;
      const ids = toggled(
        c.questions.map((q) => q.questionId),
        id,
        on,
      ) as QuestionId[];
      return {
        ...c,
        questions: ids.map((questionId) => ({ questionId, weight: 1 })),
      };
    }),
  );
}

/** The competency, other than the one given, that already holds a question; `null` if none does. */
export function heldElsewhere(
  d: D,
  index: number,
  id: QuestionId,
): string | null {
  const other = (d.scoring.competencies ?? []).find(
    (c, i) => i !== index && c.questions.some((q) => q.questionId === id),
  );
  return other ? other.name || 'another competency' : null;
}

export function useMaps(d: D, on: boolean): D {
  if (on === (d.maps !== null)) return d;
  return on
    ? { ...d, maps: [{ key: 'map-1', name: '', competencyKeys: [] }] }
    : { ...d, maps: null };
}

export function addMap(d: D): D {
  const maps = d.maps ?? [];
  if (maps.length >= L.maps) return d;
  const key = freshKey(
    'map',
    maps.map((m) => m.key),
  );
  return { ...d, maps: [...maps, { key, name: '', competencyKeys: [] }] };
}

export function removeMap(d: D, index: number): D {
  const maps = d.maps ?? [];
  const gone = maps[index];
  if (!gone) return d;
  const bandSchemes = d.bandSchemes.map((s) => ({
    ...s,
    byMap: s.byMap.filter((b) => b.mapKey !== gone.key),
  }));
  return { ...d, maps: maps.filter((_, i) => i !== index), bandSchemes };
}

export function renameMap(d: D, index: number, name: string): D {
  return {
    ...d,
    maps: (d.maps ?? []).map((m, i) => (i === index ? { ...m, name } : m)),
  };
}

export function toggleMapCompetency(
  d: D,
  index: number,
  key: string,
  on: boolean,
): D {
  return {
    ...d,
    maps: (d.maps ?? []).map((m, i) =>
      i === index
        ? { ...m, competencyKeys: toggled(m.competencyKeys, key, on) }
        : m,
    ),
  };
}

/** A question's short label; an empty one is taken out, so the survey's title is used. */
export function setShortLabel(d: D, id: QuestionId, label: string): D {
  const others = d.shortLabels.filter((s) => s.questionId !== id);
  const next: readonly ShortLabel[] =
    label.trim() === '' ? others : [...others, { questionId: id, label }];
  return { ...d, shortLabels: next };
}
