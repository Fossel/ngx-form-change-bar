import { Directive, inject, TemplateRef } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { ChangePath } from './form-diff';

/** Kontext für eigene Templates. `$implicit` ist die Anzahl der Änderungen. */
export interface FormChangeBarContext {
  $implicit: number;
  count: number;
  paths: readonly ChangePath[];
  form: AbstractControl | null;
  invalid: boolean;
  saving: boolean;
  save: () => void;
  discard: () => void;
}

/**
 * Ersetzt den Text der Leiste.
 *
 * ```html
 * <ng-template fcbChangeBarMessage let-count>{{ count }} Felder geändert</ng-template>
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
 * Ersetzt die Buttons der Leiste komplett (z. B. für eigene Button-Komponenten).
 *
 * ```html
 * <ng-template fcbChangeBarActions let-save="save" let-discard="discard">
 *   <my-button (click)="discard()">Zurück</my-button>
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
