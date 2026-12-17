import { JsonPipe } from '@angular/common';
import { afterNextRender, Component, computed, inject, signal, viewChild } from '@angular/core';
import { form, FormField, pattern, required } from '@angular/forms/signals';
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
  imports: [FormField, JsonPipe, FormChangeBar, FieldChange, ChangedField],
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

  /** The model is a plain signal – the Signal Form edits it directly. */
  protected readonly model = signal<Product>({ ...this.store.product() });
  protected readonly productForm = form(this.model, (p) => {
    required(p.name);
    required(p.price);
    pattern(p.price, /^\d+([.,]\d{1,2})?$/);
    pattern(p.stock, /^\d*$/);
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

  /** What `changeList()` returns – shown live below the form. */
  protected readonly output = computed(() =>
    this.bar()
      .changeList()
      .map(({ path, before, after }) => ({ path, before, after })),
  );

  constructor() {
    // The pristine form adopts the loaded values as its baseline.
    // On the first visit, start with two edits so the bar, the list and undo are visible.
    afterNextRender(() => {
      if (this.store.demoChangesShown) {
        return;
      }
      this.store.demoChangesShown = true;
      this.productForm().markAsDirty();
      this.model.update((product) => ({ ...product, price: '28', glaze: 'Tomato' }));
    });
  }

  /** Show an error only after the user touched the field (or tried to save). */
  protected hasError(name: 'name' | 'price' | 'stock'): boolean {
    const field = this.productForm[name]();
    return field.invalid() && field.touched();
  }

  protected async onSave(event: FormChangeBarSaveEvent): Promise<void> {
    this.saving.set(true);
    await this.store.save(event.value as Product);
    this.saving.set(false);
    event.complete();
  }
}
