import { Directive, inject, TemplateRef } from '@angular/core';
import type { FormChangeBarForm } from './form-adapter';
import { ChangePath } from './form-diff';

/** Context for custom templates. `$implicit` is the number of changes. */
export interface FormChangeBarContext {
  $implicit: number;
  count: number;
  paths: readonly ChangePath[];
  form: FormChangeBarForm | null;
  invalid: boolean;
  saving: boolean;
  save: () => void;
  discard: () => void;
}

/**
 * Replaces the text of the bar.
 *
 * ```html
 * <ng-template fcbChangeBarMessage let-count>{{ count }} fields changed</ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[fcbChangeBarMessage]' })
export class FormChangeBarMessage {
  readonly template = inject<TemplateRef<FormChangeBarContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _dir: FormChangeBarMessage,
    ctx: unknown,
  ): ctx is FormChangeBarContext {
    return true;
  }
}

/**
 * Replaces the buttons of the bar entirely (e.g. with your own button components).
 *
 * ```html
 * <ng-template fcbChangeBarActions let-save="save" let-discard="discard">
 *   <my-button (click)="discard()">Back</my-button>
 *   <my-button (click)="save()">OK</my-button>
 * </ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[fcbChangeBarActions]' })
export class FormChangeBarActions {
  readonly template = inject<TemplateRef<FormChangeBarContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _dir: FormChangeBarActions,
    ctx: unknown,
  ): ctx is FormChangeBarContext {
    return true;
  }
}
