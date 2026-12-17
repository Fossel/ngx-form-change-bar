import { InjectionToken, Provider } from '@angular/core';

/** Wo die Leiste erscheint. */
export type FormChangeBarPosition = 'bottom' | 'top' | 'sticky-bottom' | 'sticky-top' | 'inline';

/** Alle Texte der Leiste – überschreibbar für eigene Sprachen/Wording. */
export interface FormChangeBarLabels {
  /** Text abhängig von der Anzahl Änderungen. Ohne Zähler wird `count` = 0 übergeben. */
  message: (count: number) => string;
  save: string;
  saving: string;
  discard: string;
  /** Hinweis, wenn beim Speichern noch ungültige Felder existieren. */
  invalid: string;
  /** Zugänglicher Name der Leiste (aria-label der Region). */
  regionLabel: string;
}

/** App-weite Standardwerte. Jeder Wert kann per Input pro Instanz überschrieben werden. */
export interface FormChangeBarConfig {
  position: FormChangeBarPosition;
  labels: FormChangeBarLabels;
  showCount: boolean;
  showDiscard: boolean;
  /** Beim Speichern ungültiger Formulare: alle Felder als touched markieren und nicht `save` auslösen. */
  blockSaveWhenInvalid: boolean;
  /** Strg/⌘ + S löst Speichern aus, solange Änderungen vorhanden sind. */
  saveShortcut: boolean;
  /** Browser-Warnung beim Verlassen/Neuladen der Seite mit ungespeicherten Änderungen. */
  warnOnLeave: boolean;
  /** `getRawValue()` statt `value` vergleichen, also deaktivierte Felder mitzählen. */
  includeDisabled: boolean;
}

export const DEFAULT_FORM_CHANGE_BAR_LABELS: FormChangeBarLabels = {
  message: (count) =>
    count === 0
      ? 'Ungespeicherte Änderungen'
      : count === 1
        ? '1 ungespeicherte Änderung'
        : `${count} ungespeicherte Änderungen`,
  save: 'Speichern',
  saving: 'Speichert …',
  discard: 'Verwerfen',
  invalid: 'Bitte prüfe die markierten Felder.',
  regionLabel: 'Ungespeicherte Änderungen',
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

/** Teilweise Konfiguration – Labels dürfen ebenfalls teilweise überschrieben werden. */
export type FormChangeBarConfigOverrides = Partial<Omit<FormChangeBarConfig, 'labels'>> & {
  labels?: Partial<FormChangeBarLabels>;
};

/**
 * Setzt app-weite (oder pro Route/Komponente gültige) Standardwerte.
 *
 * ```ts
 * providers: [provideFormChangeBar({ position: 'sticky-bottom', labels: { save: 'Übernehmen' } })]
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
