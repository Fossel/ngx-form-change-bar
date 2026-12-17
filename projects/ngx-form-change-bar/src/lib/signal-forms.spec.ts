import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { form, FormField, required } from '@angular/forms/signals';
import { ChangedField, FieldChange } from './field-change';
import { FormChangeBar } from './form-change-bar';

@Component({
  imports: [FormField, FormChangeBar, FieldChange, ChangedField],
  template: `
    <div class="field" [fcbChangedField]="bar" path="price">
      <fcb-field-change [bar]="bar" path="price" />
      <input id="price" [formField]="productForm.price" />
    </div>
    <input id="name" [formField]="productForm.name" />
    <fcb-form-change-bar
      #bar="fcbFormChangeBar"
      [form]="productForm"
      [fieldLabels]="{ price: 'Price', name: 'Name' }"
      (save)="$event.complete()"
    />
  `,
})
class Host {
  readonly model = signal({ name: 'Mug', price: '24' });
  readonly productForm = form(this.model, (p) => {
    required(p.name);
  });
  readonly bar = viewChild.required(FormChangeBar);
}

describe('FormChangeBar with Signal Forms', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  /** Types into an input like a user (marks the field dirty). */
  const type = async (id: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await fixture.whenStable();
  });

  afterEach(() => el.remove());

  it('counts and lists user edits', async () => {
    await type('price', '28');
    expect(host.bar().count()).toBe(1);
    expect(host.bar().changeList()).toEqual([
      { path: 'price', label: 'Price', before: '24', after: '28' },
    ]);
    expect(el.querySelector('fcb-form-change-bar')?.getAttribute('data-state')).toBe('open');
  });

  it('adopts programmatic values of a pristine form as the baseline', async () => {
    host.model.set({ name: 'Bowl', price: '30' });
    await fixture.whenStable();
    expect(host.bar().hasChanges()).toBe(false);
    expect(host.bar().baselineAt('name')).toBe('Bowl');
  });

  it('resets a single field and becomes pristine again', async () => {
    await type('price', '28');
    el.querySelector<HTMLButtonElement>('.fcb-field-change__reset')!.click();
    await fixture.whenStable();
    expect(host.model().price).toBe('24');
    expect(host.bar().hasChanges()).toBe(false);
    expect(host.productForm().dirty()).toBe(false);
  });

  it('undoes, redoes and discards', async () => {
    await type('price', '28');
    host.bar().undo();
    await fixture.whenStable();
    expect(host.model().price).toBe('24');
    host.bar().redo();
    await fixture.whenStable();
    expect(host.model().price).toBe('28');

    host.bar().discardChanges();
    await fixture.whenStable();
    expect(host.model().price).toBe('24');
    expect(host.bar().hasChanges()).toBe(false);
    host.bar().undo();
    await fixture.whenStable();
    expect(host.model().price).toBe('28');
  });

  it('blocks saving an invalid form and saves a valid one', async () => {
    await type('name', '');
    expect(host.bar().saveChanges()).toBe(false);
    expect(host.productForm.name().touched()).toBe(true);

    await type('name', 'Cup');
    expect(host.bar().saveChanges()).toBe(true);
    await fixture.whenStable();
    expect(host.bar().hasChanges()).toBe(false);
    expect(host.bar().baselineAt('name')).toBe('Cup');
  });
});
