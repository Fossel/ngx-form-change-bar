import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  FormChangeBar,
  FormChangeBarDiscardEvent,
  FormChangeBarSaveEvent,
} from './form-change-bar';
import { provideFormChangeBar } from './form-change-bar.config';
import { FormChangeBarMessage } from './form-change-bar.templates';

@Component({
  imports: [ReactiveFormsModule, FormChangeBar, FormChangeBarMessage],
  template: `
    <form [formGroup]="form">
      <input id="name" formControlName="name" />
      <fcb-form-change-bar
        [form]="form"
        [saving]="saving()"
        [saveShortcut]="true"
        (save)="saved = $event"
        (discard)="discarded = $event"
      >
        @if (customMessage()) {
          <ng-template fcbChangeBarMessage let-count>Custom message: {{ count }}</ng-template>
        }
      </fcb-form-change-bar>
    </form>
  `,
})
class Host {
  readonly form = new FormGroup({
    name: new FormControl('Ada', { nonNullable: true, validators: Validators.required }),
    city: new FormControl('Hamburg', { nonNullable: true }),
    tags: new FormArray([new FormControl('a', { nonNullable: true })]),
  });
  readonly saving = signal(false);
  readonly customMessage = signal(false);
  readonly bar = viewChild.required(FormChangeBar);
  saved?: FormChangeBarSaveEvent;
  discarded?: FormChangeBarDiscardEvent;
}

describe('FormChangeBar', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const barHost = () => el.querySelector('fcb-form-change-bar') as HTMLElement;
  const status = () => el.querySelector('[role="status"]')?.textContent?.trim();
  const discardButton = () => el.querySelector<HTMLButtonElement>('.fcb-button--secondary')!;
  const saveButton = () => el.querySelector<HTMLButtonElement>('.fcb-button--primary')!;
  const userEdit = async (name: keyof Host['form']['controls'], value: string) => {
    const control = host.form.controls[name] as FormControl<string>;
    // Like DefaultValueAccessor: mark dirty first, then set the value.
    control.markAsDirty();
    control.setValue(value);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideFormChangeBar({ labels: { save: 'Store' } })],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('is closed without changes', () => {
    expect(barHost().dataset['state']).toBe('closed');
    expect(host.bar().count()).toBe(0);
    expect(status()).toBe('');
  });

  it('counts changes and announces them', async () => {
    await userEdit('name', 'Grace');
    await userEdit('city', 'Berlin');
    expect(barHost().dataset['state']).toBe('open');
    expect(host.bar().count()).toBe(2);
    expect(host.bar().changedPaths()).toEqual(['name', 'city']);
    expect(status()).toBe('2 changes');
  });

  it('closes when a value is typed back to its original', async () => {
    await userEdit('name', 'Grace');
    await userEdit('name', 'Ada');
    expect(host.form.dirty).toBe(true);
    expect(host.bar().hasChanges()).toBe(false);
    expect(barHost().dataset['state']).toBe('closed');
  });

  it('adopts programmatic values in a pristine form as the baseline', async () => {
    host.form.patchValue({ name: 'Geladen vom Server' });
    await fixture.whenStable();
    expect(host.bar().hasChanges()).toBe(false);

    await userEdit('name', 'Ada');
    expect(host.bar().count()).toBe(1);
  });

  it('discards changes and resets to the baseline', async () => {
    await userEdit('name', 'Grace');
    discardButton().click();
    await fixture.whenStable();
    expect(host.form.controls.name.value).toBe('Ada');
    expect(host.form.pristine).toBe(true);
    expect(host.discarded?.baseline).toEqual({ name: 'Ada', city: 'Hamburg', tags: ['a'] });
    expect(host.bar().hasChanges()).toBe(false);
    // The bar stays for a moment so the user can still undo.
    expect(status()).toBe('Discarded. Changed your mind? Just undo.');
  });

  it('respects preventDefault on discard', async () => {
    host.bar().discard.subscribe((event) => event.preventDefault());
    await userEdit('name', 'Grace');
    host.bar().discardChanges();
    expect(host.form.controls.name.value).toBe('Grace');
  });

  it('emits save and adopts the value after complete()', async () => {
    await userEdit('city', 'Berlin');
    const save = saveButton();
    expect(save.textContent?.trim()).toBe('Store');
    save.click();
    expect(host.saved?.value).toEqual({ name: 'Ada', city: 'Berlin', tags: ['a'] });
    expect(host.saved?.paths).toEqual(['city']);

    host.saved?.complete();
    await fixture.whenStable();
    expect(host.form.pristine).toBe(true);
    expect(host.bar().hasChanges()).toBe(false);
  });

  it('blocks saving an invalid form and shows a hint', async () => {
    await userEdit('name', '');
    host.bar().saveChanges();
    await fixture.whenStable();
    expect(host.saved).toBeUndefined();
    expect(host.form.controls.name.touched).toBe(true);
    expect(el.querySelector('.fcb-bar__hint')).not.toBeNull();
    expect(status()).toContain('Please check the highlighted fields.');
  });

  it('disables the buttons while saving', async () => {
    await userEdit('name', 'Grace');
    host.saving.set(true);
    await fixture.whenStable();
    expect(discardButton().getAttribute('aria-disabled')).toBe('true');
    expect(saveButton().getAttribute('aria-disabled')).toBe('true');
    expect(el.querySelector('.fcb-bar')?.getAttribute('aria-busy')).toBe('true');
    saveButton().click();
    expect(host.saved).toBeUndefined();
  });

  it('counts added FormArray entries', async () => {
    host.form.markAsDirty();
    host.form.controls.tags.push(new FormControl('b', { nonNullable: true }));
    await fixture.whenStable();
    expect(host.bar().changedPaths()).toEqual(['tags.1']);
  });

  it('keeps the bar open and warns when reset() cannot restore a FormArray', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    host.form.markAsDirty();
    host.form.controls.tags.push(new FormControl('b', { nonNullable: true }));
    host.bar().discardChanges();
    await fixture.whenStable();
    expect(host.form.controls.tags.length).toBe(2);
    expect(host.bar().hasChanges()).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('restores FormArrays via preventDefault and a custom rebuild', async () => {
    host.bar().discard.subscribe((event) => {
      event.preventDefault();
      const baseline = event.baseline as { tags: string[] };
      const tags = host.form.controls.tags;
      tags.clear();
      baseline.tags.forEach((tag) => tags.push(new FormControl(tag, { nonNullable: true })));
      host.form.reset(event.baseline as never);
    });

    host.form.markAsDirty();
    host.form.controls.tags.push(new FormControl('b', { nonNullable: true }));
    host.bar().discardChanges();
    await fixture.whenStable();
    expect(host.form.controls.tags.value).toEqual(['a']);
    expect(host.bar().hasChanges()).toBe(false);

    host.form.markAsDirty();
    host.form.controls.tags.removeAt(0);
    expect(host.bar().count()).toBe(1);
    host.bar().discardChanges();
    await fixture.whenStable();
    expect(host.form.controls.tags.value).toEqual(['a']);
    expect(host.bar().hasChanges()).toBe(false);
  });

  it('saves with Ctrl+S when enabled', async () => {
    await userEdit('name', 'Grace');
    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(host.saved).toBeDefined();
  });

  it('has a labelled region and uses custom templates', async () => {
    host.customMessage.set(true);
    await userEdit('name', 'Grace');
    expect(el.querySelector('section.fcb-bar')?.getAttribute('aria-label')).toBe('Unsaved changes');
    expect(el.querySelector('.fcb-bar__message')?.textContent).toContain('Custom message: 1');
  });

  it('returns focus to the form after discarding', async () => {
    await userEdit('name', 'Grace');
    discardButton().focus();
    discardButton().click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('form'));
  });
});

describe('FormChangeBar (manual mode)', () => {
  @Component({
    imports: [FormChangeBar],
    template: `<fcb-form-change-bar [changes]="changes()" position="inline" />`,
  })
  class ManualHost {
    readonly changes = signal(0);
  }

  it('shows based on [changes]', async () => {
    const fixture = TestBed.createComponent(ManualHost);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const bar = fixture.nativeElement.querySelector('fcb-form-change-bar') as HTMLElement;
    expect(bar.dataset['state']).toBe('closed');
    fixture.componentInstance.changes.set(3);
    await fixture.whenStable();
    expect(bar.dataset['state']).toBe('open');
    expect(bar.dataset['position']).toBe('inline');
    expect(bar.textContent).toContain('3 changes');
  });
});
