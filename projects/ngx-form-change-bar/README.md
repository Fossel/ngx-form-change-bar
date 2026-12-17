# Änderungsleiste für Formulare (`ngx-form-change-bar`)

Eine Angular-Komponente, die erscheint, sobald ein Formular ungespeicherte Änderungen hat – mit Anzahl der Änderungen, „Speichern“ und „Verwerfen“.

- **Keine Abhängigkeiten** außer `@angular/core`, `@angular/common` und `@angular/forms`.
- **Zählt echte Änderungen:** Wer einen Wert zurück auf den Ausgangswert tippt, sieht die Leiste wieder verschwinden (anders als `form.dirty`).
- **Stylebar** über CSS Custom Properties und Klassen mit Spezifität 0 (`:where()`), eigene CSS-Regeln gewinnen immer.
- **Konfigurierbar** über Inputs, app-weit über `provideFormChangeBar()` und über eigene `ng-template`s für Text und Buttons.
- **Barrierearm:** beschriftete Region, Ansage per `role="status"`, `aria-disabled` statt `disabled` beim Speichern (Fokus bleibt erhalten), Fokus-Rückgabe nach dem Ausblenden, `prefers-reduced-motion` und Windows-Kontrastmodus.
- Optional: <kbd>Strg</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> zum Speichern und Browser-Warnung beim Verlassen der Seite.

## Demo lokal starten

```bash
npm install
npm start
```

Dann <http://localhost:4200> öffnen. Die Demo liegt in `projects/demo`, die Komponente in `projects/ngx-form-change-bar`.

## In ein eigenes Projekt übernehmen

**Variante A – kopieren (empfohlen, null Abhängigkeiten):** Den Ordner `projects/ngx-form-change-bar/src/lib` in dein Projekt kopieren (z. B. nach `src/app/shared/form-change-bar`). Die `*.spec.ts`-Dateien kannst du mitnehmen oder weglassen.

**Variante B – als Bibliothek bauen:**

```bash
npm run build   # erzeugt dist/ngx-form-change-bar
```

## Verwendung

```ts
import { FormChangeBar, FormChangeBarSaveEvent } from 'ngx-form-change-bar';

@Component({
  imports: [ReactiveFormsModule, FormChangeBar],
  templateUrl: './profile.html',
})
export class Profile {
  readonly form = new FormGroup({ name: new FormControl(''), email: new FormControl('') });
  readonly saving = signal(false);

  save(event: FormChangeBarSaveEvent) {
    this.saving.set(true);
    this.api.save(event.value).subscribe({
      next: () => event.complete(), // aktueller Wert wird neuer Ausgangswert
      complete: () => this.saving.set(false),
    });
  }
}
```

```html
<form [formGroup]="form">
  <input formControlName="name" />
  <input formControlName="email" />

  <fcb-form-change-bar [form]="form" [saving]="saving()" (save)="save($event)" />
</form>
```

### Wie Änderungen gezählt werden

- Beim Setzen von `[form]` wird der aktuelle Wert als **Ausgangswert** gemerkt.
- Gezählt werden alle Werte (Blätter), die vom Ausgangswert abweichen. Neue oder entfernte FormArray-Einträge zählen je einmal.
- Ein **unberührtes** Formular (`pristine`) hat nie Änderungen. Befüllst du es programmatisch (`patchValue` nach dem Laden, `reset(daten)`), wird dieser Wert automatisch zum neuen Ausgangswert.
- Programmatische Änderungen, die *als Änderung zählen sollen* (z. B. „Eintrag hinzufügen“), vorher mit `form.markAsDirty()` markieren.
- Nach dem Speichern `event.complete()` oder `bar.markAsSaved()` aufrufen.

### Inputs

| Input | Typ | Standard | Beschreibung |
| --- | --- | --- | --- |
| `form` | `AbstractControl \| null` | `null` | Zu beobachtendes Formular. |
| `changes` | `number \| null` | `null` | Manueller Modus ohne `form` (z. B. für Signal Forms): Anzahl Änderungen. |
| `position` | `'bottom' \| 'top' \| 'sticky-bottom' \| 'sticky-top' \| 'inline'` | `'bottom'` | Fixiert am Viewport, sticky im Container oder im Fluss. |
| `labels` | `Partial<FormChangeBarLabels>` | `{}` | Texte überschreiben (Sprache, Wording). |
| `showCount` | `boolean` | `true` | Anzahl im Text anzeigen. |
| `showDiscard` | `boolean` | `true` | „Verwerfen“ anzeigen. |
| `blockSaveWhenInvalid` | `boolean` | `true` | Bei ungültigem Formular: Felder als touched markieren, Hinweis zeigen, kein `save`. |
| `saving` | `boolean` | `false` | Sperrt die Buttons und zeigt „Speichert …“. |
| `saveShortcut` | `boolean` | `false` | <kbd>Strg</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> speichert. |
| `warnOnLeave` | `boolean` | `false` | Browser-Warnung beim Verlassen der Seite. |
| `includeDisabled` | `boolean` | `false` | Deaktivierte Felder mitvergleichen (`getRawValue()`). |
| `focusTarget` | `HTMLElement \| string \| null` | `null` | Fokusziel, wenn die Leiste nach Speichern/Verwerfen verschwindet. Standard: umgebendes `<form>`. |

### Outputs

| Output | Event | Beschreibung |
| --- | --- | --- |
| `save` | `{ value, form, paths, complete() }` | Klick auf „Speichern“ (oder Tastenkürzel). |
| `discard` | `{ baseline, form, preventDefault() }` | Vor dem Zurücksetzen. `preventDefault()` verhindert `form.reset(baseline)`. **Wichtig bei FormArrays:** `reset()` legt keine Einträge an und entfernt keine – dann Array passend zu `baseline` neu aufbauen und selbst `form.reset(baseline)` aufrufen (siehe `onDiscard` in der Demo). Gelingt das Zurücksetzen nicht, bleibt die Leiste offen und es gibt eine Warnung in der Konsole. |

### Öffentliche API (`#bar="fcbFormChangeBar"`)

`count()`, `changedPaths()`, `hasChanges()` (Signals) sowie `saveChanges()`, `discardChanges()`, `markAsSaved()`.

Beispiel für einen Router-Guard:

```ts
export const unsavedChangesGuard: CanDeactivateFn<{ bar: Signal<FormChangeBar> }> = (component) =>
  !component.bar().hasChanges() || confirm('Ungespeicherte Änderungen verwerfen?');
```

## App-weite Konfiguration

```ts
bootstrapApplication(App, {
  providers: [
    provideFormChangeBar({
      position: 'sticky-bottom',
      saveShortcut: true,
      labels: {
        save: 'Save',
        discard: 'Discard',
        message: (count) => `${count} unsaved change${count === 1 ? '' : 's'}`,
      },
    }),
  ],
});
```

`provideFormChangeBar()` funktioniert auch in `providers` einer Route oder Komponente. Inputs überschreiben die Konfiguration pro Instanz.

## Eigene Templates

```html
<fcb-form-change-bar [form]="form" (save)="save($event)">
  <!-- Ersetzt den Text -->
  <ng-template fcbChangeBarMessage let-count let-paths="paths">
    <strong>{{ count }} geändert:</strong> {{ paths.join(', ') }}
  </ng-template>

  <!-- Ersetzt die Buttons, z. B. durch eigene Button-Komponenten -->
  <ng-template fcbChangeBarActions let-save="save" let-discard="discard" let-saving="saving">
    <my-button variant="ghost" (click)="discard()">Zurücksetzen</my-button>
    <my-button [loading]="saving" (click)="save()">Übernehmen</my-button>
  </ng-template>

  <!-- Freier Inhalt landet zwischen Text und Buttons -->
  <a href="/hilfe">Hilfe</a>
</fcb-form-change-bar>
```

Kontext beider Templates: `$implicit`/`count`, `paths`, `form`, `invalid`, `saving`, `save()`, `discard()`.

## Styling

Variablen auf `:root`, einem Eltern-Element oder direkt auf der Komponente setzen:

```css
:root {
  --fcb-bg: #ffffff;
  --fcb-color: #111827;
  --fcb-border: 1px solid #e5e7eb;
  --fcb-primary-bg: #2563eb;
  --fcb-primary-color: #ffffff;
}
```

| Variable | Standard |
| --- | --- |
| `--fcb-font` / `--fcb-font-size` | `inherit` / `0.9375rem` |
| `--fcb-bg` / `--fcb-color` | `#1f2937` / `#f9fafb` |
| `--fcb-border` / `--fcb-radius` / `--fcb-shadow` | `1px solid transparent` / `0.75rem` / weicher Schatten |
| `--fcb-padding` / `--fcb-gap` | `0.75rem 1rem` / `0.75rem` |
| `--fcb-max-width` / `--fcb-offset` / `--fcb-z-index` | `48rem` / `1rem` / `1000` |
| `--fcb-indicator-color` / `--fcb-hint-color` | `#fbbf24` / `#fca5a5` |
| `--fcb-button-radius` / `--fcb-button-padding` / `--fcb-button-font-weight` | `0.5rem` / `0.5rem 1rem` / `600` |
| `--fcb-primary-bg` / `--fcb-primary-color` / `--fcb-primary-bg-hover` | `#f9fafb` / `#111827` / `#e5e7eb` |
| `--fcb-secondary-bg` / `--fcb-secondary-color` / `--fcb-secondary-border` / `--fcb-secondary-bg-hover` | `transparent` / `currentColor` / `1px solid rgb(255 255 255 / .35)` / `rgb(255 255 255 / .1)` |
| `--fcb-focus-ring` / `--fcb-duration` | `2px solid #60a5fa` / `200ms` |

Für tiefere Anpassungen stehen stabile Klassen bereit: `.fcb-form-change-bar` (Host, mit `data-state="open|closed"` und `data-position`), `.fcb-bar`, `.fcb-bar__message`, `.fcb-bar__indicator`, `.fcb-bar__text`, `.fcb-bar__hint`, `.fcb-bar__actions`, `.fcb-button`, `.fcb-button--primary`, `.fcb-button--secondary`. Alle Standard-Styles stehen in `:where()` – eine einfache Regel wie `.fcb-bar { border-radius: 0 }` reicht zum Überschreiben, ohne `::ng-deep` oder `!important`.

## Entwicklung

```bash
npm test    # Tests für Komponente und Demo (Vitest)
npm run build
```

## Lizenz

MIT
