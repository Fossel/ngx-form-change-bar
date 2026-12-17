import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  isDevMode,
  numberAttribute,
  output,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import {
  FORM_CHANGE_BAR_CONFIG,
  FormChangeBarFormatter,
  FormChangeBarLabels,
  FormChangeBarPosition,
} from './form-change-bar.config';
import {
  FormChangeBarActions,
  FormChangeBarContext,
  FormChangeBarMessage,
} from './form-change-bar.templates';
import { createFormAdapter, FormAdapter, FormChangeBarForm } from './form-adapter';
import { ChangePath, cloneValue, diffPaths, isEqualValue, valueAt } from './form-diff';

/** One entry of `changeList()`: what changed, from what to what. */
export interface FormChange {
  path: ChangePath;
  /** Human readable field name (from `fieldLabels`, falls back to the path). */
  label: string;
  before: unknown;
  after: unknown;
}

/** Emitted when "Save" is clicked. */
export interface FormChangeBarSaveEvent<T = unknown> {
  /** Current form value (`null` without a form). */
  value: T;
  form: FormChangeBarForm | null;
  /** Changed paths relative to the baseline. */
  paths: readonly ChangePath[];
  /** All changes with before/after – e.g. for a PATCH request or an audit log. */
  changes: readonly FormChange[];
  /** Call after a successful save: the current value becomes the new baseline. */
  complete: () => void;
}

/** Emitted when "Discard" is clicked, before the form is reset. */
export interface FormChangeBarDiscardEvent<T = unknown> {
  /** Baseline the form is reset to. */
  baseline: T;
  form: FormChangeBarForm | null;
  /** Prevents the automatic `form.reset(baseline)`, e.g. to rebuild FormArrays yourself. */
  preventDefault: () => void;
}

/** Choice in the leave dialog. */
export type FormChangeBarLeaveChoice = 'stay' | 'save' | 'leave';

let nextId = 0;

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
    '(document:focusin)': 'onFocusIn($event)',
    '[style.min-height.px]': 'reservedSpace() || null',
  },
})
export class FormChangeBar {
  private readonly config = inject(FORM_CHANGE_BAR_CONFIG);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  // ---------------------------------------------------------------- Inputs

  /** The form to watch: a Signal Form (`form(signal(model))`) or a Reactive Form. */
  readonly form = input<FormChangeBarForm | null>(null);
  /**
   * Manual mode without `form`: set the number of changes from outside
   * (e.g. for template-driven forms or custom state). `> 0` shows the bar.
   */
  readonly changes = input<number | null>(null);
  readonly position = input<FormChangeBarPosition>(this.config.position);
  /** Override individual texts; the rest comes from the configuration. */
  readonly labels = input<Partial<FormChangeBarLabels>>({});
  /** Human readable names per control path, used in the change list and the leave dialog. */
  readonly fieldLabels = input<Record<string, string>>({});
  /** Formats values for the change list, the leave dialog and field changes. */
  readonly formatValue = input<FormChangeBarFormatter>(this.config.formatValue);
  readonly showCount = input(this.config.showCount, { transform: booleanAttribute });
  readonly showDiscard = input(this.config.showDiscard, { transform: booleanAttribute });
  readonly showChangeList = input(this.config.showChangeList, { transform: booleanAttribute });
  readonly history = input(this.config.history, { transform: booleanAttribute });
  readonly historyShortcuts = input(this.config.historyShortcuts, { transform: booleanAttribute });
  readonly historyMergeTime = input(this.config.historyMergeTime, { transform: numberAttribute });
  readonly showStatus = input(this.config.showStatus, { transform: booleanAttribute });
  readonly statusDuration = input(this.config.statusDuration, { transform: numberAttribute });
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
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly barElement = viewChild<ElementRef<HTMLElement>>('barElement');
  /** Space covered by a fixed bar at the bottom – reserved so the end of the form can scroll free. */
  protected readonly reservedSpace = signal(0);

  protected readonly ids = {
    list: `fcb-list-${nextId}`,
    dialogTitle: `fcb-dialog-title-${nextId}`,
    dialogText: `fcb-dialog-text-${nextId++}`,
  };

  /** Bridge to Signal Forms or Reactive Forms. */
  private readonly adapter = computed<FormAdapter | null>(() =>
    createFormAdapter(this.form(), () => untracked(() => this.includeDisabled())),
  );

  private readonly baseline = signal<unknown>(null);
  private readonly current = signal<unknown>(null);
  private readonly pristine = signal(true);
  protected readonly invalid = signal(false);
  protected readonly showInvalidHint = signal(false);
  protected readonly expanded = signal(false);
  /** Short status such as "Saved" – keeps the bar visible until closed or the next edit. */
  protected readonly status = signal<string | null>(null);
  private statusTimer?: ReturnType<typeof setTimeout>;

  private readonly past = signal<unknown[]>([]);
  private readonly future = signal<unknown[]>([]);
  private applyingHistory = false;
  private lastEdit = { path: '', time: 0 };
  private pendingLeave: ((ok: boolean) => void) | null = null;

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
  /** All changes with label, before and after – e.g. for a PATCH request. */
  readonly changeList = computed<readonly FormChange[]>(() =>
    this.changedPaths().map((path) => ({
      path,
      label: this.labelFor(path),
      before: valueAt(this.baseline(), path),
      after: valueAt(this.current(), path),
    })),
  );
  readonly canUndo = computed(() => this.history() && this.past().length > 0);
  readonly canRedo = computed(() => this.history() && this.future().length > 0);

  protected readonly visible = computed(
    () => this.hasChanges() || this.saving() || this.status() !== null,
  );

  /** Resolved texts (configuration merged with the `labels` input). */
  readonly text = computed<FormChangeBarLabels>(() => ({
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
    if (!this.hasChanges() && this.status()) {
      return this.status() ?? '';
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
      const form = this.adapter();
      if (!form) {
        return;
      }
      untracked(() => {
        this.baseline.set(cloneValue(form.read()));
        this.past.set([]);
        this.future.set([]);
        this.sync(form);
      });
      // Signal Forms are watched with an effect, which must not be created inside this one.
      onCleanup(untracked(() => form.watch(() => this.sync(form), this.injector)));
    });

    // Hide the invalid-fields hint once the form is valid or the bar disappears.
    effect(() => {
      if (!this.invalid() || !this.visible()) {
        untracked(() => this.showInvalidHint.set(false));
      }
    });

    // Collapse the change list when there is nothing left to show.
    effect(() => {
      if (!this.hasChanges()) {
        untracked(() => this.expanded.set(false));
      }
    });

    // "Save and continue": saving ended without complete() → stay on the page.
    let wasSaving = false;
    effect(() => {
      const saving = this.saving();
      if (wasSaving && !saving && this.pendingLeave && untracked(() => this.hasChanges())) {
        this.resolveLeave(false);
      }
      wasSaving = saving;
    });

    // A fixed bar must never hide the focused element (WCAG 2.4.11/2.4.12):
    // reserve its height as scroll padding while it is open.
    effect((onCleanup) => {
      const el = this.barElement()?.nativeElement;
      const position = this.position();
      if (
        !el ||
        !this.visible() ||
        (position !== 'bottom' && position !== 'top') ||
        typeof ResizeObserver === 'undefined'
      ) {
        return;
      }
      const doc = el.ownerDocument;
      const root = doc.documentElement;
      const prop = position === 'bottom' ? 'scrollPaddingBottom' : 'scrollPaddingTop';
      const previous = root.style[prop];
      const update = () => {
        const rect = el.getBoundingClientRect();
        const view = doc.defaultView?.innerHeight ?? 0;
        const covered = rect.height
          ? Math.ceil(position === 'bottom' ? view - rect.top : rect.bottom)
          : 0;
        root.style[prop] = covered > 0 ? `${covered + 8}px` : previous;
        this.reservedSpace.set(position === 'bottom' ? Math.max(0, covered) : 0);
      };
      const observer = new ResizeObserver(update);
      observer.observe(el);
      doc.defaultView?.addEventListener('resize', update);
      onCleanup(() => {
        observer.disconnect();
        doc.defaultView?.removeEventListener('resize', update);
        root.style[prop] = previous;
        this.reservedSpace.set(0);
      });
    });

    inject(DestroyRef).onDestroy(() => clearTimeout(this.statusTimer));
  }

  // ------------------------------------------------------------ Public API

  /** Baseline value at a control path such as `name`, `address.city` or `skills.0`. */
  baselineAt(path: ChangePath): unknown {
    return valueAt(this.baseline(), path);
  }

  /** Current value at a control path. */
  currentAt(path: ChangePath): unknown {
    return valueAt(this.current(), path);
  }

  /** `true` if the value at `path` (or anything below it) differs from the baseline. */
  isChanged(path: ChangePath): boolean {
    return this.changedPaths().some((p) => p === path || p.startsWith(`${path}.`));
  }

  /** Display text of a value, using `formatValue`. */
  format(value: unknown, path: ChangePath): string {
    return this.formatValue()(value, path, this.text());
  }

  /** Human readable name of a path (from `fieldLabels`). */
  labelFor(path: ChangePath): string {
    const labels = this.fieldLabels();
    if (labels[path]) {
      return labels[path];
    }
    const [head, ...rest] = path.split('.');
    return labels[head] ? [labels[head], ...rest].join(' ') : path;
  }

  /**
   * Resets a single control to its baseline value. Returns `false` if that is not
   * possible (unknown path, or a FormArray whose length changed).
   */
  resetField(path: ChangePath): boolean {
    const form = this.adapter();
    if (!form || this.saving()) {
      return false;
    }
    this.lastEdit = { path: '', time: 0 };
    try {
      if (!form.setFieldValue(path, cloneValue(this.baselineAt(path)))) {
        return false;
      }
      // Record the step right away – Signal Forms report changes asynchronously.
      this.sync(form);
    } catch {
      if (isDevMode()) {
        console.warn(
          `[fcb-form-change-bar] Could not reset "${path}". FormArrays whose length ` +
            'changed have to be rebuilt manually.',
        );
      }
      return false;
    }
    this.lastEdit = { path: '', time: 0 };
    if (!this.hasChanges()) {
      this.withoutHistory(() => form.markAsPristine());
      this.sync(form);
    }
    return true;
  }

  /**
   * Adopt the current value as the new baseline (e.g. after a successful save).
   * Marks the form as `pristine` and clears the history.
   */
  markAsSaved(): void {
    const form = this.adapter();
    const hadFocus = this.containsFocus();
    if (form) {
      this.baseline.set(cloneValue(form.read()));
      this.past.set([]);
      this.future.set([]);
      form.markAsPristine();
      this.sync(form);
    }
    this.expanded.set(false);
    this.setStatus(this.text().saved);
    this.resolveLeave(true);
    if (hadFocus) {
      this.restoreFocus();
    }
  }

  /** Triggers "Save", just like clicking the button. Returns `false` if saving was blocked. */
  saveChanges(): boolean {
    if (this.saving()) {
      return false;
    }
    const form = this.adapter();
    if (form && this.blockSaveWhenInvalid() && form.isInvalid()) {
      form.markAllAsTouched();
      this.showInvalidHint.set(true);
      return false;
    }
    this.showInvalidHint.set(false);
    this.save.emit({
      value: form ? form.read() : null,
      form: this.form(),
      paths: this.changedPaths(),
      changes: this.changeList(),
      complete: () => this.markAsSaved(),
    });
    return true;
  }

  /** Triggers "Discard": resets the form to the baseline (undoable with history). */
  discardChanges(): void {
    if (this.saving()) {
      return;
    }
    const form = this.adapter();
    const hadFocus = this.containsFocus();
    let prevented = false;
    const baseline = cloneValue(this.baseline());
    const before = form ? cloneValue(form.read()) : null;
    this.discard.emit({ baseline, form: this.form(), preventDefault: () => (prevented = true) });
    if (form && !prevented) {
      const original = this.baseline();
      this.withoutHistory(() => form.reset(baseline));
      if (!isEqualValue(form.read(), original)) {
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
      this.withoutHistory(() => this.sync(form));
    }
    const discarded = !!form && !this.hasChanges();
    if (discarded && this.history() && !isEqualValue(before, this.current())) {
      this.past.update((past) => [...past, before]);
      this.future.set([]);
    }
    this.lastEdit = { path: '', time: 0 };
    this.showInvalidHint.set(false);
    this.expanded.set(false);
    if (discarded || !form) {
      this.setStatus(this.history() && form ? this.text().discarded : this.text().discardedNoUndo);
    }
    if (hadFocus && !this.hasChanges()) {
      this.restoreFocus();
    }
  }

  /** Goes one step back in the history. */
  undo(): void {
    const form = this.adapter();
    const past = this.past();
    if (!form || !past.length || this.saving()) {
      return;
    }
    const now = cloneValue(this.current());
    if (this.apply(form, past[past.length - 1])) {
      this.past.set(past.slice(0, -1));
      this.future.update((future) => [...future, now]);
    }
  }

  /** Goes one step forward in the history. */
  redo(): void {
    const form = this.adapter();
    const future = this.future();
    if (!form || !future.length || this.saving()) {
      return;
    }
    const now = cloneValue(this.current());
    if (this.apply(form, future[future.length - 1])) {
      this.future.set(future.slice(0, -1));
      this.past.update((past) => [...past, now]);
    }
  }

  /** Opens or closes the change list. */
  toggleList(): void {
    if (this.hasChanges()) {
      this.expanded.update((open) => !open);
    }
  }

  /**
   * Asks the user before leaving with unsaved changes. Resolves `true` when it is
   * fine to leave (no changes, "Leave", or "Save and continue" after `complete()`).
   * Use it in a `canDeactivate` guard, see `unsavedChangesGuard`.
   */
  confirmLeave(): Promise<boolean> {
    if (!this.hasChanges()) {
      return Promise.resolve(true);
    }
    const dialog = this.dialog()?.nativeElement;
    if (!dialog || typeof dialog.showModal !== 'function') {
      return Promise.resolve(window.confirm(this.text().leaveTitle));
    }
    this.resolveLeave(false);
    return new Promise<boolean>((resolve) => {
      this.pendingLeave = resolve;
      dialog.showModal();
    });
  }

  // ------------------------------------------------------------- Internals

  protected onLeaveChoice(choice: FormChangeBarLeaveChoice): void {
    this.dialog()?.nativeElement.close();
    if (choice === 'stay') {
      this.resolveLeave(false);
    } else if (choice === 'leave') {
      const form = this.adapter();
      if (form) {
        this.withoutHistory(() => {
          form.reset(cloneValue(this.baseline()));
          this.sync(form);
        });
      }
      this.past.set([]);
      this.future.set([]);
      this.resolveLeave(true);
    } else if (!this.saveChanges()) {
      this.resolveLeave(false);
    }
    // For "save" the promise resolves once complete() is called.
  }

  protected onDialogCancel(): void {
    this.resolveLeave(false);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || this.dialog()?.nativeElement.open) {
      return;
    }
    const key = event.key.toLowerCase();
    if (this.saveShortcut() && this.hasChanges() && key === 's') {
      event.preventDefault();
      this.saveChanges();
    } else if (this.historyShortcuts() && key === 'z' && !event.shiftKey && this.canUndo()) {
      event.preventDefault();
      this.undo();
    } else if (
      this.historyShortcuts() &&
      ((key === 'z' && event.shiftKey) || key === 'y') &&
      this.canRedo()
    ) {
      event.preventDefault();
      this.redo();
    }
  }

  /** Scrolls a newly focused element out from under a fixed bar. */
  protected onFocusIn(event: FocusEvent): void {
    const target = event.target;
    const bar = this.barElement()?.nativeElement;
    if (
      !(target instanceof HTMLElement) ||
      !bar ||
      !this.visible() ||
      bar.contains(target) ||
      (this.position() !== 'bottom' && this.position() !== 'top')
    ) {
      return;
    }
    const a = target.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    if (a.bottom > b.top && a.top < b.bottom && b.height > 0) {
      target.scrollIntoView({ block: 'nearest' });
    }
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.warnOnLeave() && this.hasChanges()) {
      event.preventDefault();
      // Required by older browsers.
      event.returnValue = '';
    }
  }

  private sync(form: FormAdapter): void {
    const value = form.read();
    const previous = this.current();
    const pristine = form.isPristine();
    if (pristine) {
      // A pristine form has no changes by definition. If it is filled
      // programmatically (patchValue after an HTTP load, reset(data)), that
      // value becomes the new baseline – and the old history no longer applies.
      if (!this.applyingHistory && !isEqualValue(value, this.baseline())) {
        this.past.set([]);
        this.future.set([]);
      }
      this.baseline.set(cloneValue(value));
    } else if (!this.applyingHistory) {
      this.record(previous, value);
    }
    this.current.set(value);
    this.pristine.set(pristine);
    this.invalid.set(form.isInvalid());
  }

  /** Adds a history step for a user edit; quick edits of the same field are merged. */
  private record(previous: unknown, value: unknown): void {
    if (!this.history() || isEqualValue(previous, value)) {
      return;
    }
    this.clearStatus();
    const paths = diffPaths(previous, value);
    const path = paths.length === 1 ? paths[0] : '';
    const now = Date.now();
    const merge =
      path !== '' &&
      path === this.lastEdit.path &&
      now - this.lastEdit.time < this.historyMergeTime() &&
      this.past().length > 0;
    if (!merge) {
      this.past.update((past) => [...past, cloneValue(previous)]);
    }
    this.future.set([]);
    this.lastEdit = { path, time: now };
  }

  private apply(form: FormAdapter, value: unknown): boolean {
    let ok = true;
    this.withoutHistory(() => {
      try {
        form.markAsDirty();
        form.setValue(cloneValue(value));
      } catch {
        ok = false;
        if (isDevMode()) {
          console.warn(
            '[fcb-form-change-bar] Undo/redo failed, probably because the length of a ' +
              'FormArray changed.',
          );
        }
      }
      if (ok && isEqualValue(form.read(), this.baseline())) {
        form.markAsPristine();
      }
      this.sync(form);
    });
    this.lastEdit = { path: '', time: 0 };
    this.clearStatus();
    return ok;
  }

  private withoutHistory(fn: () => void): void {
    const previous = this.applyingHistory;
    this.applyingHistory = true;
    try {
      fn();
    } finally {
      this.applyingHistory = previous;
    }
  }

  private setStatus(text: string): void {
    clearTimeout(this.statusTimer);
    if (!this.showStatus()) {
      this.status.set(null);
      return;
    }
    this.status.set(text);
    if (this.statusDuration() > 0) {
      this.statusTimer = setTimeout(() => this.status.set(null), this.statusDuration());
    }
  }

  /** Closes the "Saved" / "Discarded" message. */
  dismissStatus(): void {
    const hadFocus = this.containsFocus();
    this.clearStatus();
    if (hadFocus && !this.visible()) {
      this.restoreFocus();
    }
  }

  private clearStatus(): void {
    clearTimeout(this.statusTimer);
    this.status.set(null);
  }

  private resolveLeave(ok: boolean): void {
    const resolve = this.pendingLeave;
    this.pendingLeave = null;
    resolve?.(ok);
  }

  private containsFocus(): boolean {
    const active = this.host.nativeElement.ownerDocument.activeElement;
    return !!active && this.host.nativeElement.contains(active);
  }

  private restoreFocus(): void {
    afterNextRender(
      () => {
        if (this.containsFocus()) {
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

/** A component that exposes its change bar, for `unsavedChangesGuard`. */
export interface HasFormChangeBar {
  formChangeBar(): FormChangeBar | undefined;
}

/**
 * `canDeactivate` guard that shows the leave dialog of the component's change bar.
 * No dependency on `@angular/router` – it matches the `CanDeactivateFn` signature.
 *
 * ```ts
 * { path: 'product', component: ProductEditor, canDeactivate: [unsavedChangesGuard] }
 * ```
 */
export function unsavedChangesGuard(
  component: HasFormChangeBar | null,
): Promise<boolean> | boolean {
  return component?.formChangeBar()?.confirmLeave() ?? true;
}
