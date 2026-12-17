import { JsonPipe } from '@angular/common';
import { afterNextRender, Component, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  ChangedField,
  FieldChange,
  FormChangeBar,
  FormChangeBarFormatter,
  FormChangeBarSaveEvent,
  HasFormChangeBar,
  defaultFormatValue,
} from 'ngx-form-change-bar';
import { Product, ProductStore } from '../product.store';

type Look = 'floating' | 'docked' | 'light';

@Component({
  selector: 'app-product-editor',
  imports: [ReactiveFormsModule, JsonPipe, FormChangeBar, FieldChange, ChangedField],
  templateUrl: './product-editor.html',
  styleUrl: './product-editor.css',
})
export class ProductEditor implements HasFormChangeBar {
  private readonly store = inject(ProductStore);

  protected readonly glazes: Record<string, string> = {
    Cobalt: '#2445c9',
    Tomato: '#d63a22',
    Moss: '#5d7332',
    Chalk: '#f4efe4',
    Night: '#2a2c3a',
  };
  protected readonly glazeNames = Object.keys(this.glazes);
  protected readonly shippingOptions = ['Parcel', 'Small parcel', 'Pickup only'];

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
    price: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d+([.,]\d{1,2})?$/)],
    }),
    stock: new FormControl('', { nonNullable: true, validators: Validators.pattern(/^\d*$/) }),
    glaze: new FormControl('', { nonNullable: true }),
    shipping: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    visible: new FormControl(true, { nonNullable: true }),
  });

  /** Names for the change list and the leave dialog. */
  protected readonly fieldLabels = {
    name: 'Name',
    price: 'Price',
    stock: 'Stock',
    glaze: 'Glaze',
    shipping: 'Shipping',
    description: 'Description',
    visible: 'Visible',
  };

  /** "28" → "28 €", everything else like the default. */
  protected readonly formatValue: FormChangeBarFormatter = (value, path, labels) =>
    path === 'price' && value !== '' ? `${value} €` : defaultFormatValue(value, path, labels);

  protected readonly looks: { id: Look; label: string }[] = [
    { id: 'floating', label: 'Floating' },
    { id: 'docked', label: 'Docked' },
    { id: 'light', label: 'Light' },
  ];
  protected readonly look = signal<Look>('floating');
  protected readonly saving = signal(false);

  readonly bar = viewChild.required(FormChangeBar);
  formChangeBar(): FormChangeBar {
    return this.bar();
  }

  private readonly value = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  protected readonly preview = computed(() => ({ ...this.form.getRawValue(), ...this.value() }));

  /** What `changeList()` returns – shown live below the form. */
  protected readonly output = computed(() =>
    this.bar()
      .changeList()
      .map(({ path, before, after }) => ({ path, before, after })),
  );

  constructor() {
    // The pristine form adopts the loaded values as its baseline.
    this.form.reset(this.store.product());

    // On the first visit, start with two edits so the bar, the list and undo are visible.
    afterNextRender(() => {
      if (this.store.demoChangesShown) {
        return;
      }
      this.store.demoChangesShown = true;
      this.form.markAsDirty();
      this.form.controls.price.setValue('28');
      this.form.controls.glaze.setValue('Tomato');
    });
  }

  /** Show an error only after the user touched the field (or tried to save). */
  protected hasError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected async onSave(event: FormChangeBarSaveEvent): Promise<void> {
    this.saving.set(true);
    await this.store.save(event.value as Product);
    this.saving.set(false);
    event.complete();
  }
}
