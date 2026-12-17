import { InjectionToken, Provider } from '@angular/core';

/** Where the bar appears. */
export type FormChangeBarPosition = 'bottom' | 'top' | 'sticky-bottom' | 'sticky-top' | 'inline';

/** All texts of the bar, overridable for other languages or wording. */
export interface FormChangeBarLabels {
  /** Text depending on the number of changes. Without the counter, `count` is 0. */
  message: (count: number) => string;
  save: string;
  saving: string;
  discard: string;
  /** Hint shown when saving while fields are still invalid. */
  invalid: string;
  /** Accessible name of the bar (aria-label of the region). */
  regionLabel: string;
  /** Status after saving. */
  saved: string;
  /** Status after discarding (with history enabled the user can still undo). */
  discarded: string;
  /** Status after discarding without history. */
  discardedNoUndo: string;
  undo: string;
  redo: string;
  /** Accessible name of the button that closes the status. */
  closeStatus: string;
  /** Change list: words read by screen readers around before/after ("from 24 € to 28 €"). */
  changedFrom: string;
  changedTo: string;
  /** Change list: text of the per-row reset button. */
  resetItem: string;
  /** Field change: text of the reset button showing the previous value. */
  resetTo: (previous: string) => string;
  /** Field change: text of the reset button when the value is not shown. */
  resetField: string;
  /** Shown instead of a previous value for entries that did not exist before. */
  addedValue: string;
  /** Shown for empty values (`''`, `null`, `[]`). */
  emptyValue: string;
  /** Shown for boolean values. */
  yes: string;
  no: string;
  /** Leave dialog. */
  leaveTitle: string;
  leaveText: string;
  stay: string;
  saveAndLeave: string;
  leave: string;
}

/** Turns a value into display text, e.g. `28` → `28 €`. */
export type FormChangeBarFormatter = (
  value: unknown,
  path: string,
  labels: FormChangeBarLabels,
) => string;

/** App-wide defaults. Every value can be overridden per instance via inputs. */
export interface FormChangeBarConfig {
  position: FormChangeBarPosition;
  labels: FormChangeBarLabels;
  showCount: boolean;
  showDiscard: boolean;
  /** The count opens a list of all changes with before → after and a reset per row. */
  showChangeList: boolean;
  /** Undo/redo buttons for the whole form; discarding becomes undoable. */
  history: boolean;
  /** Ctrl/⌘ + Z, Ctrl/⌘ + Shift + Z and Ctrl/⌘ + Y for undo/redo (replaces native text undo). */
  historyShortcuts: boolean;
  /** Edits of the same field within this time (ms) are merged into one history step. */
  historyMergeTime: number;
  /** Show "Saved" / "Discarded" after saving or discarding. */
  showStatus: boolean;
  /**
   * Auto-hide the status after this many ms. `0` (default) keeps it until the next
   * edit or until the user closes it – no time limit (WCAG 2.2.3).
   */
  statusDuration: number;
  /** When saving an invalid form: mark all fields as touched and do not emit `save`. */
  blockSaveWhenInvalid: boolean;
  /** Ctrl/⌘ + S triggers save while there are changes. */
  saveShortcut: boolean;
  /** Browser warning when leaving or reloading the page with unsaved changes. */
  warnOnLeave: boolean;
  /** Compare `getRawValue()` instead of `value`, i.e. include disabled fields. */
  includeDisabled: boolean;
  /** Formats values for the change list, the leave dialog and field changes. */
  formatValue: FormChangeBarFormatter;
}

export const DEFAULT_FORM_CHANGE_BAR_LABELS: FormChangeBarLabels = {
  message: (count) =>
    count === 0 ? 'Unsaved changes' : count === 1 ? '1 change' : `${count} changes`,
  save: 'Save',
  saving: 'Saving …',
  discard: 'Discard',
  invalid: 'Please check the highlighted fields.',
  regionLabel: 'Unsaved changes',
  saved: 'Saved',
  discarded: 'Discarded. Changed your mind? Just undo.',
  discardedNoUndo: 'Changes discarded',
  undo: 'Undo',
  redo: 'Redo',
  closeStatus: 'Close message',
  changedFrom: 'from',
  changedTo: 'to',
  resetItem: 'Revert',
  resetTo: (previous) => `Back to ${previous}`,
  resetField: 'Reset',
  addedValue: 'New entry',
  emptyValue: 'empty',
  yes: 'Yes',
  no: 'No',
  leaveTitle: 'Leave page without saving?',
  leaveText: 'These changes would be lost:',
  stay: 'Stay here',
  saveAndLeave: 'Save and continue',
  leave: 'Leave',
};

/** Default formatter: empty → "empty", booleans → Yes/No, arrays → comma separated. */
export const defaultFormatValue: FormChangeBarFormatter = (value, path, labels) => {
  if (value === null || value === undefined || value === '') {
    return labels.emptyValue;
  }
  if (typeof value === 'boolean') {
    return value ? labels.yes : labels.no;
  }
  if (value instanceof Date) {
    return value.toLocaleString();
  }
  if (Array.isArray(value)) {
    return value.length
      ? value.map((v) => defaultFormatValue(v, path, labels)).join(', ')
      : labels.emptyValue;
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
};

export const DEFAULT_FORM_CHANGE_BAR_CONFIG: FormChangeBarConfig = {
  position: 'bottom',
  labels: DEFAULT_FORM_CHANGE_BAR_LABELS,
  showCount: true,
  showDiscard: true,
  showChangeList: true,
  history: true,
  historyShortcuts: false,
  historyMergeTime: 900,
  showStatus: true,
  statusDuration: 0,
  blockSaveWhenInvalid: true,
  saveShortcut: false,
  warnOnLeave: false,
  includeDisabled: false,
  formatValue: defaultFormatValue,
};

export const FORM_CHANGE_BAR_CONFIG = new InjectionToken<FormChangeBarConfig>(
  'FORM_CHANGE_BAR_CONFIG',
  {
    providedIn: 'root',
    factory: () => DEFAULT_FORM_CHANGE_BAR_CONFIG,
  },
);

/** Partial configuration; labels may be partially overridden as well. */
export type FormChangeBarConfigOverrides = Partial<Omit<FormChangeBarConfig, 'labels'>> & {
  labels?: Partial<FormChangeBarLabels>;
};

/**
 * Sets app-wide defaults (or per route/component).
 *
 * ```ts
 * providers: [provideFormChangeBar({ position: 'sticky-bottom', labels: { save: 'Apply' } })]
 * ```
 */
export function provideFormChangeBar(overrides: FormChangeBarConfigOverrides = {}): Provider {
  return {
    provide: FORM_CHANGE_BAR_CONFIG,
    useValue: {
      ...DEFAULT_FORM_CHANGE_BAR_CONFIG,
      ...overrides,
      labels: { ...DEFAULT_FORM_CHANGE_BAR_LABELS, ...overrides.labels },
    } satisfies FormChangeBarConfig,
  };
}
