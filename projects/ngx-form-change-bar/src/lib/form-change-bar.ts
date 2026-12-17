import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  isDevMode,
  output,
  signal,
  untracked,
  ViewEncapsulation,
} from '@angular/core';
import { AbstractControl } from '@angular/forms';
import {
  FORM_CHANGE_BAR_CONFIG,
  FormChangeBarLabels,
  FormChangeBarPosition,
} from './form-change-bar.config';
import {
  FormChangeBarActions,
  FormChangeBarContext,
  FormChangeBarMessage,
} from './form-change-bar.templates';
import { ChangePath, cloneValue, diffPaths, isEqualValue } from './form-diff';

/** Wird beim Klick auf „Speichern“ ausgelöst. */
export interface FormChangeBarSaveEvent<T = unknown> {
  /** Aktueller Formularwert (bzw. `null` ohne Formular). */
  value: T;
  form: AbstractControl | null;
  /** Geänderte Pfade relativ zum Ausgangswert. */
  paths: readonly ChangePath[];
  /** Nach erfolgreichem Speichern aufrufen: aktueller Wert wird neuer Ausgangswert. */
  complete: () => void;
}

/** Wird beim Klick auf „Verwerfen“ ausgelöst, bevor das Formular zurückgesetzt wird. */
export interface FormChangeBarDiscardEvent<T = unknown> {
  /** Ausgangswert, auf den zurückgesetzt wird. */
  baseline: T;
  form: AbstractControl | null;
  /** Verhindert das automatische `form.reset(baseline)`, z. B. um FormArrays selbst neu aufzubauen. */
  preventDefault: () => void;
}

/**
 * Leiste, die bei ungespeicherten Formularänderungen erscheint.
 *
 * ```html
 * <form [formGroup]="form">
 *   …
 *   <fcb-form-change-bar [form]="form" (save)="save($event)" />
 * </form>
 * ```
 */
@Component({
  selector: 'fcb-form-change-bar',
  exportAs: 'fcbFormChangeBar',
  imports: [NgTemplateOutlet],
  templateUrl: './form-change-bar.html',
  styleUrl: './form-change-bar.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'fcb-form-change-bar',
    '[attr.data-position]': 'position()',
    '[attr.data-state]': 'visible() ? "open" : "closed"',
    '(document:keydown)': 'onKeydown($event)',
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
})
export class FormChangeBar {
  private readonly config = inject(FORM_CHANGE_BAR_CONFIG);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  // ---------------------------------------------------------------- Inputs

  /** Das zu beobachtende Formular (FormGroup, FormArray oder FormControl). */
  readonly form = input<AbstractControl | null>(null);
  /**
   * Manueller Modus ohne `form`: Anzahl Änderungen von außen setzen
   * (z. B. für Signal Forms oder eigene Zustände). `> 0` zeigt die Leiste.
   */
  readonly changes = input<number | null>(null);
  readonly position = input<FormChangeBarPosition>(this.config.position);
  /** Einzelne Texte überschreiben; der Rest kommt aus der Konfiguration. */
  readonly labels = input<Partial<FormChangeBarLabels>>({});
  readonly showCount = input(this.config.showCount, { transform: booleanAttribute });
  readonly showDiscard = input(this.config.showDiscard, { transform: booleanAttribute });
  readonly blockSaveWhenInvalid = input(this.config.blockSaveWhenInvalid, {
    transform: booleanAttribute,
  });
  readonly saveShortcut = input(this.config.saveShortcut, { transform: booleanAttribute });
  readonly warnOnLeave = input(this.config.warnOnLeave, { transform: booleanAttribute });
  readonly includeDisabled = input(this.config.includeDisabled, { transform: booleanAttribute });
  /** Während `true` sind die Buttons gesperrt und „Speichert …“ wird angezeigt. */
  readonly saving = input(false, { transform: booleanAttribute });
  /**
   * Wohin der Fokus geht, wenn die Leiste nach Speichern/Verwerfen verschwindet.
   * Element oder CSS-Selektor. Standard: das umgebende `<form>`.
   */
  readonly focusTarget = input<HTMLElement | string | null>(null);

  // --------------------------------------------------------------- Outputs

  readonly save = output<FormChangeBarSaveEvent>();
  readonly discard = output<FormChangeBarDiscardEvent>();

  // ----------------------------------------------------------------- State

  protected readonly messageTpl = contentChild(FormChangeBarMessage);
  protected readonly actionsTpl = contentChild(FormChangeBarActions);

  private readonly baseline = signal<unknown>(null);
  private readonly current = signal<unknown>(null);
  private readonly pristine = signal(true);
  protected readonly invalid = signal(false);
  protected readonly showInvalidHint = signal(false);

  /** Pfade der geänderten Werte (leer im manuellen Modus). */
  readonly changedPaths = computed<readonly ChangePath[]>(() =>
    this.form() && !this.pristine() ? diffPaths(this.baseline(), this.current()) : [],
  );
  /** Anzahl geänderter Werte. */
  readonly count = computed(() =>
    this.form() ? this.changedPaths().length : Math.max(0, this.changes() ?? 0),
  );
  /** `true`, solange es ungespeicherte Änderungen gibt. */
  readonly hasChanges = computed(() => this.count() > 0);
  protected readonly visible = computed(() => this.hasChanges() || this.saving());

  protected readonly text = computed<FormChangeBarLabels>(() => ({
    ...this.config.labels,
    ...this.labels(),
  }));
  protected readonly message = computed(() =>
    this.text().message(this.showCount() ? this.count() : 0),
  );
  protected readonly announcement = computed(() => {
    if (!this.visible()) {
      return '';
    }
    return this.showInvalidHint() ? `${this.message()}. ${this.text().invalid}` : this.message();
  });

  protected readonly context = computed<FormChangeBarContext>(() => ({
    $implicit: this.count(),
    count: this.count(),
    paths: this.changedPaths(),
    form: this.form(),
    invalid: this.invalid(),
    saving: this.saving(),
    save: () => this.saveChanges(),
    discard: () => this.discardChanges(),
  }));

  constructor() {
    // Bei jedem neuen `form`-Input: Ausgangswert festhalten und Ereignisse abonnieren.
    effect((onCleanup) => {
      const form = this.form();
      if (!form) {
        return;
      }
      untracked(() => {
        this.baseline.set(cloneValue(this.read(form)));
        this.sync(form);
      });
      const sub = form.events.subscribe(() => this.sync(form));
      onCleanup(() => sub.unsubscribe());
    });

    // Hinweis auf ungültige Felder ausblenden, sobald das Formular gültig ist oder die Leiste verschwindet.
    effect(() => {
      if (!this.invalid() || !this.visible()) {
        untracked(() => this.showInvalidHint.set(false));
      }
    });
  }

  // ------------------------------------------------------------ Public API

  /**
   * Aktuellen Wert als neuen Ausgangswert übernehmen (z. B. nach erfolgreichem Speichern).
   * Markiert das Formular als `pristine`.
   */
  markAsSaved(): void {
    const form = this.form();
    const hadFocus = this.containsFocus();
    if (form) {
      this.baseline.set(cloneValue(this.read(form)));
      form.markAsPristine();
      this.sync(form);
    }
    if (hadFocus) {
      this.restoreFocus();
    }
  }

  /** Löst „Speichern“ aus – wie ein Klick auf den Button. */
  saveChanges(): void {
    if (this.saving()) {
      return;
    }
    const form = this.form();
    if (form && this.blockSaveWhenInvalid() && form.invalid) {
      form.markAllAsTouched();
      this.showInvalidHint.set(true);
      return;
    }
    this.showInvalidHint.set(false);
    this.save.emit({
      value: form ? this.read(form) : null,
      form,
      paths: this.changedPaths(),
      complete: () => this.markAsSaved(),
    });
  }

  /** Löst „Verwerfen“ aus – setzt das Formular auf den Ausgangswert zurück. */
  discardChanges(): void {
    if (this.saving()) {
      return;
    }
    const form = this.form();
    const hadFocus = this.containsFocus();
    let prevented = false;
    const baseline = cloneValue(this.baseline());
    this.discard.emit({ baseline, form, preventDefault: () => (prevented = true) });
    if (form && !prevented) {
      const original = this.baseline();
      form.reset(baseline);
      if (!isEqualValue(this.read(form), original)) {
        // reset() fügt keine FormArray-Einträge hinzu und entfernt keine. Statt den
        // falschen Wert still als Ausgangswert zu übernehmen, bleibt die Leiste offen.
        this.baseline.set(original);
        form.markAsDirty();
        if (isDevMode()) {
          console.warn(
            '[fcb-form-change-bar] Das Formular konnte nicht vollständig zurückgesetzt werden ' +
              '(vermutlich hat sich die Länge eines FormArrays geändert). Im (discard)-Event ' +
              'preventDefault() aufrufen, die FormArrays passend zu event.baseline neu aufbauen ' +
              'und dann form.reset(event.baseline) aufrufen.',
          );
        }
      }
    }
    if (form) {
      this.sync(form);
    }
    this.showInvalidHint.set(false);
    if (hadFocus && !this.hasChanges()) {
      this.restoreFocus();
    }
  }

  // ------------------------------------------------------------- Internals

  protected onKeydown(event: KeyboardEvent): void {
    if (
      this.saveShortcut() &&
      this.hasChanges() &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.key.toLowerCase() === 's'
    ) {
      event.preventDefault();
      this.saveChanges();
    }
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.warnOnLeave() && this.hasChanges()) {
      event.preventDefault();
      // Für ältere Browser nötig.
      event.returnValue = '';
    }
  }

  private read(form: AbstractControl): unknown {
    return this.includeDisabled() ? form.getRawValue() : form.value;
  }

  private sync(form: AbstractControl): void {
    const value = this.read(form);
    // Ein unberührtes Formular hat per Definition keine Änderungen. Wird es
    // programmatisch befüllt (patchValue nach HTTP-Load, reset(data)), wird
    // dieser Wert zum neuen Ausgangswert.
    if (form.pristine) {
      this.baseline.set(cloneValue(value));
    }
    this.current.set(value);
    this.pristine.set(form.pristine);
    this.invalid.set(form.invalid);
  }

  private containsFocus(): boolean {
    const active = this.host.nativeElement.ownerDocument.activeElement;
    return !!active && this.host.nativeElement.contains(active);
  }

  private restoreFocus(): void {
    afterNextRender(
      () => {
        if (this.visible()) {
          return;
        }
        const target = this.resolveFocusTarget();
        if (!target) {
          return;
        }
        if (!target.hasAttribute('tabindex') && target.tabIndex < 0) {
          target.setAttribute('tabindex', '-1');
        }
        target.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  private resolveFocusTarget(): HTMLElement | null {
    const target = this.focusTarget();
    const host = this.host.nativeElement;
    if (target instanceof HTMLElement) {
      return target;
    }
    if (typeof target === 'string') {
      return host.ownerDocument.querySelector<HTMLElement>(target);
    }
    return host.closest('form');
  }
}
