import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  Directive,
  ElementRef,
  inject,
  Injector,
  input,
  TemplateRef,
  ViewEncapsulation,
} from '@angular/core';
import { FormChangeBar } from './form-change-bar';
import { ChangePath } from './form-diff';

/** Context for a custom field change template. `$implicit` is the formatted previous value. */
export interface FieldChangeContext {
  $implicit: string;
  previous: unknown;
  current: unknown;
  /** `true` if the entry did not exist in the baseline (e.g. a new FormArray item). */
  added: boolean;
  path: ChangePath;
  reset: () => void;
}

/**
 * Replaces the content of `<fcb-field-change>`.
 *
 * ```html
 * <fcb-field-change [bar]="bar" path="name">
 *   <ng-template fcbFieldChangeTemplate let-previous let-reset="reset">
 *     Was "{{ previous }}" <button type="button" (click)="reset()">↺</button>
 *   </ng-template>
 * </fcb-field-change>
 * ```
 */
@Directive({ selector: 'ng-template[fcbFieldChangeTemplate]' })
export class FieldChangeTemplate {
  readonly template = inject<TemplateRef<FieldChangeContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _dir: FieldChangeTemplate,
    ctx: unknown,
  ): ctx is FieldChangeContext {
    return true;
  }
}

/**
 * Marks an element (e.g. the wrapper of a field) while that field has changes:
 * adds the class `fcb-field--changed` and `data-changed="true"`.
 *
 * ```html
 * <div class="field" [fcbChangedField]="bar" path="price">…</div>
 * ```
 */
@Directive({
  selector: '[fcbChangedField]',
  host: {
    '[class.fcb-field--changed]': 'changed()',
    '[attr.data-changed]': 'changed()',
  },
})
export class ChangedField {
  readonly bar = input.required<FormChangeBar>({ alias: 'fcbChangedField' });
  readonly path = input.required<ChangePath>();
  readonly changed = computed(() => this.bar().isChanged(this.path()));
}

/**
 * Shows a "Back to <previous value>" button for a single field while it differs
 * from the baseline. Clicking it resets just that field.
 *
 * ```html
 * <label for="price">Price</label>
 * <fcb-field-change [bar]="bar" path="price" label="Price" />
 * <input id="price" formControlName="price" />
 * …
 * <fcb-form-change-bar #bar="fcbFormChangeBar" [form]="form" />
 * ```
 */
@Component({
  selector: 'fcb-field-change',
  exportAs: 'fcbFieldChange',
  imports: [NgTemplateOutlet],
  templateUrl: './field-change.html',
  styleUrl: './field-change.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'fcb-field-change',
    '[attr.data-state]': 'changed() ? "changed" : "unchanged"',
  },
})
export class FieldChange {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The change bar that tracks the form (`#bar="fcbFormChangeBar"`). */
  readonly bar = input.required<FormChangeBar>();
  /** Control path within the form, e.g. `name`, `address.city` or `skills.0`. */
  readonly path = input.required<ChangePath>();
  /** Field name for screen readers ("Price: Back to 24 €"). Default: `fieldLabels` of the bar. */
  readonly label = input<string | null>(null);
  /** Show the previous value in the button ("Back to 24 €"). Otherwise just "Reset". */
  readonly showValue = input(true, { transform: booleanAttribute });
  /** Custom formatting of the previous value. Default: `formatValue` of the bar. */
  readonly format = input<((value: unknown) => string) | null>(null);
  /**
   * Where focus moves after resetting (the button disappears).
   * Element or CSS selector. Default: the first input/select/textarea in the parent element.
   */
  readonly focusTarget = input<HTMLElement | string | null>(null);

  protected readonly customTpl = contentChild(FieldChangeTemplate);

  protected readonly labels = computed(() => this.bar().text());
  /** `true` while the field differs from the baseline. */
  readonly changed = computed(() => this.bar().isChanged(this.path()));
  protected readonly previous = computed(() => this.bar().baselineAt(this.path()));
  protected readonly added = computed(() => this.changed() && this.previous() === undefined);
  protected readonly formatted = computed(() => {
    const format = this.format();
    return format ? format(this.previous()) : this.bar().format(this.previous(), this.path());
  });
  protected readonly buttonText = computed(() =>
    this.showValue() ? this.labels().resetTo(this.formatted()) : this.labels().resetField,
  );
  /** Field name, read before the visible text so the accessible name says which field. */
  protected readonly fieldName = computed(() => this.label() ?? this.bar().labelFor(this.path()));

  protected readonly context = computed<FieldChangeContext>(() => ({
    $implicit: this.formatted(),
    previous: this.previous(),
    current: this.bar().currentAt(this.path()),
    added: this.added(),
    path: this.path(),
    reset: () => this.reset(),
  }));

  /** Resets this field to its baseline value. */
  reset(): void {
    const active = this.host.nativeElement.ownerDocument.activeElement;
    const hadFocus = !!active && this.host.nativeElement.contains(active);
    const target = hadFocus ? this.resolveFocusTarget() : null;
    if (this.bar().resetField(this.path()) && target) {
      afterNextRender(() => target.focus(), { injector: this.injector });
    }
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
    const field = host.closest('.fcb-field--changed');
    return (
      (field ?? host.parentElement)?.querySelector<HTMLElement>('input, select, textarea') ?? null
    );
  }
}
