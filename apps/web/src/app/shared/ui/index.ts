// The public surface of the shared interface library.
// The component gallery is deliberately not exported from here.
export {
  AVATAR_HUES,
  AvatarComponent,
  hueOf,
  type AvatarSize,
  type Who,
} from './avatar/avatar.component';
export {
  AvatarGroupComponent,
  type GroupMember,
} from './avatar/avatar-group.component';
export { initials } from './avatar/initials';
export { BusyDirective } from './button/busy.directive';
export { UnavailableDirective } from './button/unavailable.directive';
export { SwitchComponent } from './choice/switch.component';
export { uniqueName } from './choice/unique-name';
export { DialogComponent, type DialogKind } from './dialog/dialog.component';
export {
  ErrorSummaryComponent,
  type FieldError,
} from './field/error-summary.component';
export {
  FIELD,
  FieldControlDirective,
  GrowingTextareaDirective,
} from './field/field-control.directive';
export { FieldComponent } from './field/field.component';
export { countWords, wordCountText } from './field/word-count';
export {
  daysBetween,
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatTime,
  isDateOnly,
  todayInProductTime,
} from './format/date';
export { AppDatePipe, type DateForm } from './format/date.pipe';
export {
  LONG_NAME,
  LONGEST_NAME,
  type NameLength,
  nameLength,
} from './format/name-length';
export { ICON_NAMES, type IconName } from './icon/icon-name';
export { IconSpriteComponent } from './icon/icon-sprite.component';
export { IconComponent } from './icon/icon.component';
export {
  PAGE_HEADER,
  PageActionsDirective,
  PageAsideDirective,
  PageHeaderComponent,
  PageLocatorDirective,
  PageMetaDirective,
  PageStatusDirective,
  type PageTone,
} from './page/page-header.component';
export { BreadcrumbsComponent, type Crumb } from './page/breadcrumbs.component';
export {
  OrbitComponent,
  type OrbitGroup,
  type OrbitVariant,
} from './orbit/orbit.component';
export { PageBackdropComponent } from './backdrop/page-backdrop.component';
export { HeroBandComponent } from './hero/hero-band.component';
export {
  BY_PAGE,
  PagedList,
  type ListStatus,
  type PageOfItems,
  type PagedListOptions,
  type PageQuery,
} from './list/paged-list';
export {
  PersonPickerComponent,
  type PeopleFound,
  type PersonSearch,
  type PickablePerson,
} from './people/person-picker.component';
export { MeterComponent } from './progress/meter.component';
export { AnswerCellComponent } from './rating/answer-cell.component';
export { ScaleComponent } from './rating/scale.component';
export { SliderComponent } from './rating/slider.component';
export { StarsComponent } from './rating/stars.component';
export { EmptyStateComponent } from './state/empty-state.component';
export { SkeletonComponent } from './state/skeleton.component';
export {
  STATUS_LOOK,
  StatusComponent,
  type StatusKind,
  type StatusShape,
  type Tone,
} from './status/status.component';
export { StepperComponent, type Step } from './stepper/stepper.component';
export { TableFootComponent } from './table/table-foot.component';
export { TabPanelComponent, TabsComponent } from './tabs/tabs.component';
export { TooltipDirective } from './tooltip/tooltip.directive';

// Luminous: the new components.
export { CardComponent } from './card/card.component';
export { StatTileComponent } from './stat/stat-tile.component';
export {
  CalloutComponent,
  type CalloutTone,
} from './callout/callout.component';
export { GroupChipComponent } from './chip/group-chip.component';
export {
  CoverageCellComponent,
  type Coverage,
} from './chip/coverage-cell.component';
export { ProgressRingComponent } from './ring/progress-ring.component';
export {
  SegmentedComponent,
  type Segment,
} from './segmented/segmented.component';
export { SearchFieldComponent } from './search/search-field.component';
export { DrawerComponent } from './drawer/drawer.component';
export { LifecycleComponent, type Stage } from './timeline/lifecycle.component';
export {
  TimelineComponent,
  type TimelineEvent,
} from './timeline/timeline.component';
export { BarChartComponent, type BarRow } from './chart/bar-chart.component';
export {
  DotPlotComponent,
  GAP_FLAG,
  type DotRow,
} from './chart/dot-plot.component';
export { DivergingComponent, type GapRow } from './chart/diverging.component';
export {
  DistributionComponent,
  type Bucket,
} from './chart/distribution.component';
export { RadarComponent, type RadarSeries } from './chart/radar.component';
export {
  WhoRespondedComponent,
  type GroupResponse,
} from './chart/who-responded.component';
export {
  GROUPS,
  GROUP_HUE,
  GROUP_ICON,
  GROUP_WORDS,
  arcPath,
  groupArc,
  type Group,
} from './illustration/arcs';
export {
  IllustrationComponent,
  type IllustrationName,
} from './illustration/illustration.component';
export { SignInDiagramComponent } from './illustration/sign-in-diagram.component';
export { SuccessSealComponent } from './illustration/success-seal.component';
export { WithheldBannerComponent } from './illustration/withheld-banner.component';

// Instrument (the look under A/B comparison): the tick primitives and the
// page head. The shared layout rules live in instrument/_instrument.scss, taken by
// path from a page's Instrument styles; they are not exported from here.
export {
  GROUP_GAP_DEGREES,
  dialFrame,
  dialNeedle,
  dialTicks,
  type DialFrame,
  type DialGroup,
  type DialTick,
  MOST_DIAL_TICKS,
  scaledGroups,
} from './instrument/dial-geometry';
export {
  TICK_COLOUR,
  TICK_REST,
  TICK_SAVED,
  type TickTone,
} from './instrument/tick-tone';
export { TickDialComponent } from './instrument/tick-dial.component';
export {
  MOST_TICKS,
  TickStripComponent,
} from './instrument/tick-strip.component';
export { TickScaleComponent } from './instrument/tick-scale.component';
export {
  InstrumentHeadComponent,
  type HeadMeta,
} from './instrument/instrument-head.component';
