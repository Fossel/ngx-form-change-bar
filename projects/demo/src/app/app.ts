import { Component, computed, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  FormChangeBar,
  FormChangeBarActions,
  FormChangeBarDiscardEvent,
  FormChangeBarLabels,
  FormChangeBarMessage,
  FormChangeBarPosition,
  FormChangeBarSaveEvent,
} from 'ngx-form-change-bar';

type Theme = 'dark' | 'light' | 'brand';
type Language = 'en' | 'de';

/** Example translation: every text of the bar can be replaced. */
const GERMAN_LABELS: Partial<FormChangeBarLabels> = {
  message: (count) =>
    count === 0
      ? 'Ungespeicherte Änderungen'
      : count === 1
        ? '1 ungespeicherte Änderung'
        : `${count} ungespeicherte Änderungen`,
  save: 'Speichern',
  saving: 'Speichert …',
  discard: 'Verwerfen',
  invalid: 'Bitte prüfe die markierten Felder.',
  regionLabel: 'Ungespeicherte Änderungen',
};

const FIELD_NAMES: Record<string, string> = {
  theme: 'Theme',
  density: 'Density',
  notifications: 'Notifications',
};

@Component({
  selector: 'app-root',
  imports: [ReactiveFormsModule, FormChangeBar, FormChangeBarMessage, FormChangeBarActions],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  // ------------------------------------------------------- Demo settings
  protected readonly positions: FormChangeBarPosition[] = [
    'bottom',
    'top',
    'sticky-bottom',
    'inline',
  ];
  protected readonly position = signal<FormChangeBarPosition>('bottom');
  protected readonly theme = signal<Theme>('dark');
  protected readonly language = signal<Language>('en');
  protected readonly showCount = signal(true);
  protected readonly showDiscard = signal(true);
  protected readonly blockInvalid = signal(true);
  protected readonly labels = computed(() => (this.language() === 'de' ? GERMAN_LABELS : {}));

  // ------------------------------------------------- Example 1: profile
  protected readonly profile = new FormGroup({
    name: new FormControl('Ada Lovelace', { nonNullable: true, validators: Validators.required }),
    email: new FormControl('ada@example.org', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    role: new FormControl('dev', { nonNullable: true }),
    newsletter: new FormControl(false, { nonNullable: true }),
    bio: new FormControl('', { nonNullable: true }),
    skills: new FormArray([new FormControl('Angular', { nonNullable: true })]),
  });
  protected readonly saving = signal(false);
  protected readonly lastSaved = signal<string | null>(null);

  protected addSkill(): void {
    // Mark as dirty first, then change – otherwise the change becomes the new baseline.
    this.profile.markAsDirty();
    this.profile.controls.skills.push(new FormControl('', { nonNullable: true }));
  }

  protected removeSkill(index: number): void {
    this.profile.markAsDirty();
    this.profile.controls.skills.removeAt(index);
  }

  /** Simulates loading from a server: the pristine form adopts the values as its baseline. */
  protected loadFromServer(): void {
    this.profile.controls.skills.clear();
    ['Angular', 'TypeScript', 'CSS'].forEach((skill) =>
      this.profile.controls.skills.push(new FormControl(skill, { nonNullable: true })),
    );
    this.profile.reset({
      name: 'Grace Hopper',
      email: 'grace@example.org',
      role: 'lead',
      newsletter: true,
      bio: 'Inventor of the first compiler.',
      skills: ['Angular', 'TypeScript', 'CSS'],
    });
  }

  /**
   * `reset()` can neither add nor remove FormArray entries. So rebuild the
   * array to match the baseline, then reset.
   */
  protected onDiscard(event: FormChangeBarDiscardEvent): void {
    event.preventDefault();
    const baseline = event.baseline as ReturnType<typeof this.profile.getRawValue>;
    const skills = this.profile.controls.skills;
    skills.clear();
    baseline.skills.forEach((skill) => skills.push(new FormControl(skill, { nonNullable: true })));
    this.profile.reset(baseline);
  }

  protected onSave(event: FormChangeBarSaveEvent): void {
    this.saving.set(true);
    // This is where an HTTP request would normally go.
    setTimeout(() => {
      this.saving.set(false);
      event.complete();
      this.lastSaved.set(new Date().toLocaleTimeString('en-GB'));
    }, 1200);
  }

  // ------------------------------- Example 2: custom templates, inline
  protected readonly settings = new FormGroup({
    theme: new FormControl('system', { nonNullable: true }),
    density: new FormControl('normal', { nonNullable: true }),
    notifications: new FormControl(true, { nonNullable: true }),
  });

  protected fieldNames(paths: readonly string[]): string {
    return paths.map((path) => FIELD_NAMES[path] ?? path).join(', ');
  }
}
