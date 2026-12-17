import { Component, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ChangedField, FieldChange } from './field-change';
import { FormChangeBar, unsavedChangesGuard } from './form-change-bar';

@Component({
  imports: [ReactiveFormsModule, FormChangeBar, FieldChange, ChangedField],
  template: `
    <form [formGroup]="form">
      <div class="field" [fcbChangedField]="bar" path="price">
        <fcb-field-change [bar]="bar" path="price" />
        <input id="price" formControlName="price" />
      </div>
      <div class="field" [fcbChangedField]="bar" path="visible">
        <fcb-field-change [bar]="bar" path="visible" />
        <input id="visible" type="checkbox" formControlName="visible" />
      </div>
      <fcb-form-change-bar
        #bar="fcbFormChangeBar"
        [form]="form"
        [fieldLabels]="{ price: 'Price', visible: 'Visible' }"
        [formatValue]="format"
        [historyShortcuts]="true"
      />
    </form>
  `,
})
class Host {
  readonly form = new FormGroup({
    price: new FormControl('24', { nonNullable: true }),
    visible: new FormControl(true, { nonNullable: true }),
  });
  readonly bar = viewChild.required(FormChangeBar);
  readonly format = (value: unknown, path: string) =>
    path === 'price' ? `${value} €` : value ? 'Yes' : 'No';
  formChangeBar() {
    return this.bar();
  }
}

describe('FormChangeBar history and field changes', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const edit = async (name: 'price' | 'visible', value: string | boolean) => {
    const control = host.form.controls[name] as FormControl<unknown>;
    control.markAsDirty();
    control.setValue(value);
    await fixture.whenStable();
  };
  const fieldButton = (path: string) =>
    el.querySelector<HTMLButtonElement>(`[path="${path}"] .fcb-field-change__reset`);

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await fixture.whenStable();
  });

  afterEach(() => el.remove());

  it('lists changes with label, before and after', async () => {
    await edit('price', '28');
    expect(host.bar().changeList()).toEqual([
      { path: 'price', label: 'Price', before: '24', after: '28' },
    ]);

    el.querySelector<HTMLButtonElement>('.fcb-bar__toggle')!.click();
    await fixture.whenStable();
    const item = el.querySelector('.fcb-bar__item')!;
    expect(item.textContent).toContain('Price');
    expect(item.querySelector('s')?.textContent).toBe('24 €');
    expect(item.querySelector('.fcb-bar__item-after')?.textContent).toBe('28 €');
  });

  it('shows "Back to …" per changed field and resets only that field', async () => {
    expect(fieldButton('price')).toBeNull();
    await edit('price', '28');
    await edit('visible', false);

    const button = fieldButton('price')!;
    expect(button.textContent?.replace(/\s+/g, ' ').trim()).toBe('Price: Back to 24 €');
    expect(el.querySelector('.field')!.classList).toContain('fcb-field--changed');

    button.click();
    await fixture.whenStable();
    expect(host.form.controls.price.value).toBe('24');
    expect(host.form.controls.visible.value).toBe(false);
    expect(host.bar().count()).toBe(1);
    expect(fieldButton('price')).toBeNull();
  });

  it('makes the form pristine again when the last field is reset', async () => {
    await edit('price', '28');
    host.bar().resetField('price');
    await fixture.whenStable();
    expect(host.form.pristine).toBe(true);
    expect(host.bar().hasChanges()).toBe(false);
  });

  it('undoes and redoes edits', async () => {
    await edit('price', '28');
    await new Promise((r) => setTimeout(r, 0));
    await edit('visible', false);
    expect(host.bar().canUndo()).toBe(true);

    host.bar().undo();
    await fixture.whenStable();
    expect(host.form.getRawValue()).toEqual({ price: '28', visible: true });

    host.bar().undo();
    await fixture.whenStable();
    expect(host.form.getRawValue()).toEqual({ price: '24', visible: true });
    expect(host.form.pristine).toBe(true);
    expect(host.bar().canRedo()).toBe(true);

    host.bar().redo();
    await fixture.whenStable();
    expect(host.form.getRawValue()).toEqual({ price: '28', visible: true });
    expect(host.bar().count()).toBe(1);
  });

  it('merges quick edits of the same field into one step', async () => {
    await edit('price', '2');
    await edit('price', '25');
    await edit('price', '250');
    host.bar().undo();
    await fixture.whenStable();
    expect(host.form.controls.price.value).toBe('24');
  });

  it('makes discarding undoable', async () => {
    await edit('price', '28');
    host.bar().discardChanges();
    await fixture.whenStable();
    expect(host.form.controls.price.value).toBe('24');

    host.bar().undo();
    await fixture.whenStable();
    expect(host.form.controls.price.value).toBe('28');
    expect(host.bar().hasChanges()).toBe(true);
  });

  it('supports Ctrl+Z and Ctrl+Shift+Z', async () => {
    await edit('price', '28');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    await fixture.whenStable();
    expect(host.form.controls.price.value).toBe('24');
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Z', ctrlKey: true, shiftKey: true }),
    );
    await fixture.whenStable();
    expect(host.form.controls.price.value).toBe('28');
  });

  it('clears the history when new data is loaded into the pristine form', async () => {
    await edit('price', '28');
    host.form.reset({ price: '30', visible: true });
    await fixture.whenStable();
    expect(host.bar().canUndo()).toBe(false);
    expect(host.bar().hasChanges()).toBe(false);
  });

  it('keeps the status without a time limit until it is closed', async () => {
    await edit('price', '28');
    host.bar().discardChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 50));
    const bar = el.querySelector<HTMLElement>('fcb-form-change-bar')!;
    expect(bar.dataset['state']).toBe('open');
    expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Discarded. Changed your mind? Just undo.',
    );

    const close = el.querySelector<HTMLButtonElement>('.fcb-bar__close')!;
    expect(close.getAttribute('aria-label')).toBe('Close message');
    close.click();
    await fixture.whenStable();
    expect(bar.dataset['state']).toBe('closed');
  });

  it('reads before and after with words for screen readers', async () => {
    await edit('price', '28');
    el.querySelector<HTMLButtonElement>('.fcb-bar__toggle')!.click();
    await fixture.whenStable();
    const diff = el.querySelector('.fcb-bar__item-diff')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(diff).toBe('from 24 € → to 28 €');
  });

  it('lets the guard pass without changes', async () => {
    expect(await unsavedChangesGuard(host)).toBe(true);
  });
});
