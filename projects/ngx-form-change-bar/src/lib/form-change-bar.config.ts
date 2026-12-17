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
}

/** App-wide defaults. Every value can be overridden per instance via inputs. */
export interface FormChangeBarConfig {
  position: FormChangeBarPosition;
  labels: FormChangeBarLabels;
  showCount: boolean;
  showDiscard: boolean;
  /** When saving an invalid form: mark all fields as touched and do not emit `save`. */
  blockSaveWhenInvalid: boolean;
  /** Ctrl/⌘ + S triggers save while there are changes. */
  saveShortcut: boolean;
  /** Browser warning when leaving or reloading the page with unsaved changes. */
  warnOnLeave: boolean;
  /** Compare `getRawValue()` instead of `value`, i.e. include disabled fields. */
  includeDisabled: boolean;
}

export const DEFAULT_FORM_CHANGE_BAR_LABELS: FormChangeBarLabels = {
  message: (count) =>
    count === 0 ? 'Unsaved changes' : count === 1 ? '1 unsaved change' : `${count} unsaved changes`,
  save: 'Save',
  saving: 'Saving …',
  discard: 'Discard',
  invalid: 'Please check the highlighted fields.',
  regionLabel: 'Unsaved changes',
};

export const DEFAULT_FORM_CHANGE_BAR_CONFIG: FormChangeBarConfig = {
  position: 'bottom',
  labels: DEFAULT_FORM_CHANGE_BAR_LABELS,
  showCount: true,
  showDiscard: true,
  blockSaveWhenInvalid: true,
  saveShortcut: false,
  warnOnLeave: false,
  includeDisabled: false,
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
