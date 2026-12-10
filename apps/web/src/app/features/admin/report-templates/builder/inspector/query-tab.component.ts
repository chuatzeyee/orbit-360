import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  DESIGN_LIMITS,
  QUERY_SORT_BYS,
  RATER_GROUP_TYPES,
  type Calculation,
  type DesignBlock,
  type DesignQuery,
  type QueryRowSource,
  type QueryRows,
  type QuerySeriesKind,
  type RaterGroupType,
} from '@orbit360/contract';
import { IconComponent, SwitchComponent } from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import {
  calculationsOffered,
  extrasOffered,
  gapFilterOffered,
  problemsOf,
  ranksOffered,
  rowsFor,
  seriesOffered,
  sourcesOffered,
} from '../model/query-choices';
import { settledBlock } from '../model/settle';
import { CONTROLS, type Option, optionsOf } from '../ui/controls';
import {
  BUILDER,
  CALCULATIONS,
  GROUPS,
  ROW_SOURCES,
  SERIES,
  SORTS,
} from '../words';

type QueryBlock = Extract<
  DesignBlock,
  { kind: 'TABLE' | 'FIGURE' | 'BIG_NUMBER' }
>;

const ALL = 'ALL';
const SUBJECT = 'SUBJECT';
const CHOSEN = 'CHOSEN';
const SECTION = 'S:';

/**
 * The query of a table, a figure or a big number, built as a sentence of
 * choices: show a calculation, for rows, across a series. Each list holds
 * only what the engine's rules allow where the block stands, and a choice
 * that no longer goes with another gives way to the first that does. Nothing
 * is typed. One fixed line says how a result that is not shown is drawn.
 */
@Component({
  selector: 'app-query-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CONTROLS, IconComponent, SwitchComponent],
  templateUrl: './query-tab.component.html',
  styleUrl: './query-tab.component.scss',
})
export class QueryTabComponent {
  readonly block = input.required<QueryBlock>();

  private readonly actions = inject(BuilderActions);
  private readonly store = inject(BuilderStore);

  protected readonly words = BUILDER;
  protected readonly groupNames = GROUPS;
  protected readonly calculationNames = CALCULATIONS;
  protected readonly groups = RATER_GROUP_TYPES;
  protected readonly limits = DESIGN_LIMITS;
  protected readonly all = ALL;
  protected readonly chosen = CHOSEN;

  protected readonly query = computed(() => this.block().query);
  protected readonly place = computed(() => {
    const place = this.actions.queryPlaceOf(this.block());
    if (!place) throw new Error('A block with a query has a place.');
    return place;
  });
  protected readonly one = computed(() => this.block().kind === 'BIG_NUMBER');

  protected readonly sources = computed<readonly Option[]>(() => {
    const offered = sourcesOffered(this.place());
    const held = this.query().rows.source;
    return optionsOf(
      offered.includes(held) ? offered : [...offered, held],
      ROW_SOURCES,
    );
  });
  protected readonly calculations = computed(() =>
    optionsOf(
      calculationsOffered(this.query().rows.source, this.place()),
      CALCULATIONS,
    ),
  );
  protected readonly series = computed(() =>
    optionsOf(
      seriesOffered(
        this.query().rows.source,
        this.query().calculation,
        this.place(),
      ),
      SERIES,
    ),
  );
  /** The questions a table of questions may be of: all, the page's section, or one named. */
  protected readonly questionsOf = computed<readonly Option[]>(() => [
    { value: ALL, label: 'Every section' },
    ...(this.place().repeat === 'SECTION'
      ? [{ value: SUBJECT, label: 'The section of this page' }]
      : []),
    ...this.place().sections.map((key) => ({
      value: SECTION + key,
      label: key,
    })),
  ]);
  protected readonly questionsValue = computed(() => {
    const rows = this.query().rows;
    if (rows.source !== 'QUESTIONS') return ALL;
    return typeof rows.of === 'string' ? rows.of : SECTION + rows.of.section;
  });
  protected readonly sectionOptions = computed<readonly Option[]>(() =>
    this.place().sections.map((key) => ({ value: key, label: key })),
  );
  protected readonly groupOptions = optionsOf(RATER_GROUP_TYPES, GROUPS);
  protected readonly whichOptions: readonly Option[] = [
    { value: ALL, label: 'All of them' },
    { value: CHOSEN, label: 'Those chosen' },
  ];
  protected readonly ranks = computed(() =>
    optionsOf(ranksOffered(this.query().rows.source), CALCULATIONS),
  );
  protected readonly picks: readonly Option[] = [
    { value: 'ALL', label: 'Every row' },
    { value: 'TOP', label: 'The highest' },
    { value: 'BOTTOM', label: 'The lowest' },
  ];
  protected readonly sorts = optionsOf(QUERY_SORT_BYS, SORTS);
  protected readonly directions = computed<readonly Option[]>(() =>
    this.query().sort.by === 'NAME'
      ? [
          { value: 'ASC', label: 'A to Z' },
          { value: 'DESC', label: 'Z to A' },
        ]
      : [
          { value: 'ASC', label: 'Lowest first' },
          { value: 'DESC', label: 'Highest first' },
        ],
  );
  protected readonly decimals: readonly Option[] = [
    { value: '', label: 'As the report' },
    { value: '0', label: 'None' },
    { value: '1', label: 'One' },
    { value: '2', label: 'Two' },
  ];
  protected readonly gapFilter = computed(() =>
    gapFilterOffered(this.query().rows.source),
  );
  protected readonly extras = computed(() => {
    const block = this.block();
    return block.kind === 'TABLE' ? extrasOffered(block.query.rows.source) : [];
  });
  protected readonly extraColumns = computed<readonly Calculation[]>(() => {
    const block = this.block();
    return block.kind === 'TABLE' ? block.extraColumns : [];
  });
  protected readonly perPage = computed(() => {
    const block = this.block();
    return block.kind === 'BIG_NUMBER' ? null : block.perPage;
  });
  protected readonly problems = computed(() =>
    problemsOf(this.query(), this.place(), this.extraColumns()),
  );

  /** The keys chosen of rows of sections; `null` for all. */
  protected readonly sectionKeys = computed(() => {
    const rows = this.query().rows;
    return rows.source === 'SECTIONS' ? rows.keys : null;
  });
  protected readonly rowGroups = computed(() => {
    const rows = this.query().rows;
    return rows.source === 'RATER_GROUPS' ? rows.groups : null;
  });
  protected readonly seriesGroups = computed(() => {
    const series = this.query().series;
    return series.kind === 'RATER_GROUPS' ? series.groups : null;
  });

  private change(change: (block: QueryBlock) => QueryBlock, key?: string): void {
    const pageRepeat = this.store.page()?.repeat?.over ?? null;
    this.actions.changeBlock(
      this.block().id,
      (block) =>
        block.kind === 'TABLE' ||
        block.kind === 'FIGURE' ||
        block.kind === 'BIG_NUMBER'
          ? settledBlock(change(block), pageRepeat, this.store.sections())
          : block,
      key,
    );
  }

  private set(change: (query: DesignQuery) => DesignQuery, key?: string): void {
    this.change(
      (block) => ({ ...block, query: change(block.query) }) as QueryBlock,
      key,
    );
  }

  protected setSource(value: string): void {
    const source = value as QueryRowSource;
    this.set((query) => ({ ...query, rows: rowsFor(source, this.place()) }));
  }

  protected setRows(rows: QueryRows): void {
    this.set((query) => ({ ...query, rows }));
  }

  protected setQuestionsOf(value: string): void {
    this.setRows({
      source: 'QUESTIONS',
      of:
        value === ALL || value === SUBJECT
          ? value
          : { section: value.slice(SECTION.length) },
    });
  }

  /** All sections, or those chosen, starting from every one. */
  protected setWhichSections(value: string): void {
    this.setRows({
      source: 'SECTIONS',
      keys: value === ALL ? null : [...this.place().sections],
    });
  }

  protected toggleSection(key: string, on: boolean): void {
    const held = this.sectionKeys() ?? [];
    const keys = this.place().sections.filter((each) =>
      each === key ? on : held.includes(each),
    );
    if (keys.length > 0) this.setRows({ source: 'SECTIONS', keys });
  }

  protected setWhichRowGroups(value: string): void {
    this.setRows({
      source: 'RATER_GROUPS',
      groups: value === ALL ? null : [...RATER_GROUP_TYPES],
    });
  }

  protected toggleRowGroup(group: RaterGroupType, on: boolean): void {
    const groups = toggled(this.rowGroups(), group, on);
    if (groups.length > 0) this.setRows({ source: 'RATER_GROUPS', groups });
  }

  protected setCalculation(value: string): void {
    this.set((query) => ({ ...query, calculation: value as Calculation }));
  }

  protected setSeries(value: string): void {
    const kind = value as QuerySeriesKind;
    this.set((query) => ({
      ...query,
      series: kind === 'RATER_GROUPS' ? { kind, groups: null } : { kind },
    }));
  }

  protected setWhichSeriesGroups(value: string): void {
    this.set((query) => ({
      ...query,
      series: {
        kind: 'RATER_GROUPS',
        groups: value === ALL ? null : [...RATER_GROUP_TYPES],
      },
    }));
  }

  protected toggleSeriesGroup(group: RaterGroupType, on: boolean): void {
    const groups = toggled(this.seriesGroups(), group, on);
    if (groups.length > 0) {
      this.set((query) => ({
        ...query,
        series: { kind: 'RATER_GROUPS', groups },
      }));
    }
  }

  protected setPick(value: string): void {
    const [by] = ranksOffered(this.query().rows.source);
    this.set((query) => ({
      ...query,
      pick:
        value === 'ALL' || by === undefined
          ? { kind: 'ALL' }
          : {
              kind: value as 'TOP' | 'BOTTOM',
              n: query.pick.kind === 'ALL' ? 3 : query.pick.n,
              by: query.pick.kind === 'ALL' ? by : query.pick.by,
            },
    }));
  }

  protected setPickN(n: number | null): void {
    this.set((query) =>
      query.pick.kind === 'ALL' || n === null
        ? query
        : { ...query, pick: { ...query.pick, n } },
    );
  }

  protected setPickBy(value: string): void {
    this.set((query) =>
      query.pick.kind === 'ALL'
        ? query
        : { ...query, pick: { ...query.pick, by: value as Calculation } },
    );
  }

  protected setOnly(on: boolean): void {
    this.set((query) => ({
      ...query,
      only: on ? 'GAPS_AT_THRESHOLD' : 'ALL',
    }));
  }

  protected setSortBy(value: string): void {
    this.set((query) => ({
      ...query,
      sort: { ...query.sort, by: value as DesignQuery['sort']['by'] },
    }));
  }

  protected setDirection(value: string): void {
    this.set((query) => ({
      ...query,
      sort: { ...query.sort, direction: value === 'DESC' ? 'DESC' : 'ASC' },
    }));
  }

  protected setLimit(limit: number | null): void {
    this.set((query) => ({ ...query, limit }));
  }

  protected setDecimals(value: string): void {
    const decimals = value === '' ? null : (Number(value) as 0 | 1 | 2);
    this.set((query) => ({
      ...query,
      format: { ...query.format, decimals },
    }));
  }

  protected toggleExtra(calculation: Calculation, on: boolean): void {
    this.change((block) => {
      if (block.kind !== 'TABLE') return block;
      const extraColumns = this.extras().filter((each) =>
        each === calculation ? on : block.extraColumns.includes(each),
      );
      return extraColumns.length > DESIGN_LIMITS.extraColumns
        ? block
        : { ...block, extraColumns };
    });
  }

  protected setPerPage(perPage: number | null): void {
    this.change((block) =>
      block.kind === 'BIG_NUMBER' ? block : { ...block, perPage },
    );
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }
}

/** The groups with one added or taken away, in the catalogue's order; every group where none was chosen. */
function toggled(
  held: readonly RaterGroupType[] | null,
  group: RaterGroupType,
  on: boolean,
): readonly RaterGroupType[] {
  const now = held ?? RATER_GROUP_TYPES;
  return RATER_GROUP_TYPES.filter((each) =>
    each === group ? on : now.includes(each),
  );
}
