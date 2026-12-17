import { effect, Injector, untracked } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { FieldState, FieldTree, isFieldTree } from '@angular/forms/signals';
import { ChangePath } from './form-diff';

/**
 * Everything the bar can watch: a Signal Form (`form(signal(model))`) or a
 * Reactive Form (`FormGroup`, `FormArray`, `FormControl`).
 */
// A Signal Form is called to get its state; `FieldTree<any>` itself would resolve to
// the Reactive compat type, so the call signature is used instead.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FormChangeBarForm = AbstractControl | (() => FieldState<any>);

/** Small internal bridge so the bar works the same with both kinds of forms. */
export interface FormAdapter {
  read(): unknown;
  isPristine(): boolean;
  isInvalid(): boolean;
  /** Replaces the whole value (may throw for Reactive FormArrays of another length). */
  setValue(value: unknown): void;
  /** Sets one field. Returns `false` for unknown paths (may throw like `setValue`). */
  setFieldValue(path: ChangePath, value: unknown): boolean;
  /** Sets the value and makes the form pristine again. */
  reset(value: unknown): void;
  markAsPristine(): void;
  markAsDirty(): void;
  markAllAsTouched(): void;
  /** Calls `onChange` whenever value, dirty or validity change. Returns a cleanup function. */
  watch(onChange: () => void, injector: Injector): () => void;
}

export function createFormAdapter(
  form: FormChangeBarForm | null,
  includeDisabled: () => boolean,
): FormAdapter | null {
  if (!form) {
    return null;
  }
  if (form instanceof AbstractControl) {
    return reactiveAdapter(form, includeDisabled);
  }
  if (isFieldTree(form)) {
    return signalAdapter(form as FieldTree<unknown>);
  }
  return null;
}

function reactiveAdapter(control: AbstractControl, includeDisabled: () => boolean): FormAdapter {
  return {
    read: () => (includeDisabled() ? control.getRawValue() : control.value),
    isPristine: () => control.pristine,
    isInvalid: () => control.invalid,
    setValue: (value) => control.setValue(value as never),
    setFieldValue: (path, value) => {
      const child = control.get(path);
      if (!child) {
        return false;
      }
      child.setValue(value as never);
      return true;
    },
    reset: (value) => control.reset(value as never),
    markAsPristine: () => control.markAsPristine(),
    markAsDirty: () => control.markAsDirty(),
    markAllAsTouched: () => control.markAllAsTouched(),
    watch: (onChange) => {
      const sub = control.events.subscribe(() => onChange());
      return () => sub.unsubscribe();
    },
  };
}

function signalAdapter(tree: FieldTree<unknown>): FormAdapter {
  const state = () => tree();
  const fieldAt = (path: ChangePath): FieldTree<unknown> | null => {
    let node: unknown = tree;
    for (const key of path ? path.split('.') : []) {
      node = (node as Record<string, unknown> | undefined)?.[key];
    }
    return isFieldTree(node) ? node : null;
  };
  return {
    read: () => state().value(),
    isPristine: () => !state().dirty(),
    isInvalid: () => state().invalid(),
    setValue: (value) => state().value.set(value),
    setFieldValue: (path, value) => {
      const field = fieldAt(path);
      if (!field) {
        return false;
      }
      field().value.set(value);
      return true;
    },
    reset: (value) => state().reset(value),
    markAsPristine: () => state().reset(),
    markAsDirty: () => state().markAsDirty(),
    markAllAsTouched: () => state().markAsTouched(),
    watch: (onChange, injector) => {
      const ref = effect(
        () => {
          const s = state();
          s.value();
          s.dirty();
          s.invalid();
          untracked(onChange);
        },
        { injector },
      );
      return () => ref.destroy();
    },
  };
}
