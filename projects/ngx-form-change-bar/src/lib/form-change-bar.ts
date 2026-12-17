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

/** Emitted when "Save" is clicked. */
export interface FormChangeBarSaveEvent<T = unknown> {
  /** Current form value (`null` without a form). */
  value: T;
  form: AbstractControl | null;
  /** Changed paths relative to the baseline. */
  paths: readonly ChangePath[];
  /** Call after a successful save: the current value becomes the new baseline. */
  complete: () => void;
}

/** Emitted when "Discard" is clicked, before the form is reset. */
export interface FormChangeBarDiscardEvent<T = unknown> {
  /** Baseline the form is reset to. */
  baseline: T;
  form: AbstractControl | null;
  /** Prevents the automatic `form.reset(baseline)`, e.g. to rebuild FormArrays yourself. */
  preventDefault: () => void;
}

/**
 * A bar that appears while a form has unsaved changes.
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

  /** The form to watch (FormGroup, FormArray or FormControl). */
  readonly form = input<AbstractControl | null>(null);
  /**
   * Manual mode without `form`: set the number of changes from outside
   * (e.g. for Signal Forms or custom state). `> 0` shows the bar.
   */
  readonly changes = input<number | null>(null);
  readonly position = input<FormChangeBarPosition>(this.config.position);
  /** Override individual texts; the rest comes from the configuration. */
  readonly labels = input<Partial<FormChangeBarLabels>>({});
  readonly showCount = input(this.config.showCount, { transform: booleanAttribute });
  readonly showDiscard = input(this.config.showDiscard, { transform: booleanAttribute });
  readonly blockSaveWhenInvalid = input(this.config.blockSaveWhenInvalid, {
    transform: booleanAttribute,
  });
  readonly saveShortcut = input(this.config.saveShortcut, { transform: booleanAttribute });
  readonly warnOnLeave = input(this.config.warnOnLeave, { transform: booleanAttribute });
  readonly includeDisabled = input(this.config.includeDisabled, { transform: booleanAttribute });
  /** While `true`, the buttons are disabled and "Saving …" is shown. */
  readonly saving = input(false, { transform: booleanAttribute });
  /**
   * Where focus moves when the bar disappears after save/discard.
   * Element or CSS selector. Default: the surrounding `<form>`.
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

  /** Paths of the changed values (empty in manual mode). */
  readonly changedPaths = computed<readonly ChangePath[]>(() =>
    this.form() && !this.pristine() ? diffPaths(this.baseline(), this.current()) : [],
  );
  /** Number of changed values. */
  readonly count = computed(() =>
    this.form() ? this.changedPaths().length : Math.max(0, this.changes() ?? 0),
  );
  /** `true` while there are unsaved changes. */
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
    // For every new `form` input: capture the baseline and subscribe to events.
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

    // Hide the invalid-fields hint once the form is valid or the bar disappears.
    effect(() => {
      if (!this.invalid() || !this.visible()) {
        untracked(() => this.showInvalidHint.set(false));
      }
    });
  }

  // ------------------------------------------------------------ Public API

  /**
   * Adopt the current value as the new baseline (e.g. after a successful save).
   * Marks the form as `pristine`.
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

  /** Triggers "Save", just like clicking the button. */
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

  /** Triggers "Discard": resets the form to the baseline. */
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
        // reset() neither adds nor removes FormArray entries. Instead of silently
        // adopting the wrong value as the baseline, keep the bar open.
        this.baseline.set(original);
        form.markAsDirty();
        if (isDevMode()) {
          console.warn(
            '[fcb-form-change-bar] The form could not be fully reset ' +
              '(probably the length of a FormArray changed). In the (discard) event, call ' +
              'preventDefault(), rebuild the FormArrays to match event.baseline and then ' +
              'call form.reset(event.baseline).',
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
      // Required by older browsers.
      event.returnValue = '';
    }
  }

  private read(form: AbstractControl): unknown {
    return this.includeDisabled() ? form.getRawValue() : form.value;
  }

  private sync(form: AbstractControl): void {
    const value = this.read(form);
    // A pristine form has no changes by definition. If it is filled
    // programmatically (patchValue after an HTTP load, reset(data)), that
    // value becomes the new baseline.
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
