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
type Language = 'de' | 'en';

const ENGLISH_LABELS: Partial<FormChangeBarLabels> = {
  message: (count) =>
    count === 0 ? 'Unsaved changes' : count === 1 ? '1 unsaved change' : `${count} unsaved changes`,
  save: 'Save',
  saving: 'Saving …',
  discard: 'Discard',
  invalid: 'Please check the highlighted fields.',
  regionLabel: 'Unsaved changes',
};

const FIELD_NAMES: Record<string, string> = {
  theme: 'Design',
  density: 'Dichte',
  notifications: 'Benachrichtigungen',
};

@Component({
  selector: 'app-root',
  imports: [ReactiveFormsModule, FormChangeBar, FormChangeBarMessage, FormChangeBarActions],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  // ------------------------------------------------ Einstellungen der Demo
  protected readonly positions: FormChangeBarPosition[] = [
    'bottom',
    'top',
    'sticky-bottom',
    'inline',
  ];
  protected readonly position = signal<FormChangeBarPosition>('bottom');
  protected readonly theme = signal<Theme>('dark');
  protected readonly language = signal<Language>('de');
  protected readonly showCount = signal(true);
  protected readonly showDiscard = signal(true);
  protected readonly blockInvalid = signal(true);
  protected readonly labels = computed(() => (this.language() === 'en' ? ENGLISH_LABELS : {}));

  // ------------------------------------------------------ Beispiel 1: Profil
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
    // Erst dirty markieren, dann ändern – sonst zählt die Änderung als neuer Ausgangswert.
    this.profile.markAsDirty();
    this.profile.controls.skills.push(new FormControl('', { nonNullable: true }));
  }

  protected removeSkill(index: number): void {
    this.profile.markAsDirty();
    this.profile.controls.skills.removeAt(index);
  }

  /** Simuliert das Laden vom Server: Das unberührte Formular übernimmt die Werte als Ausgangswert. */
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
      bio: 'Erfinderin des ersten Compilers.',
      skills: ['Angular', 'TypeScript', 'CSS'],
    });
  }

  /**
   * `reset()` kann FormArray-Einträge weder anlegen noch entfernen. Deshalb das
   * Array passend zum Ausgangswert neu aufbauen und dann zurücksetzen.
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
    // Hier würde normalerweise ein HTTP-Request stehen.
    setTimeout(() => {
      this.saving.set(false);
      event.complete();
      this.lastSaved.set(new Date().toLocaleTimeString('de-DE'));
    }, 1200);
  }

  // ------------------------------------- Beispiel 2: eigene Templates, inline
  protected readonly settings = new FormGroup({
    theme: new FormControl('system', { nonNullable: true }),
    density: new FormControl('normal', { nonNullable: true }),
    notifications: new FormControl(true, { nonNullable: true }),
  });

  protected fieldNames(paths: readonly string[]): string {
    return paths.map((path) => FIELD_NAMES[path] ?? path).join(', ');
  }
}
