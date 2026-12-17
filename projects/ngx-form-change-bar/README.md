# Form change bar (`ngx-form-change-bar`)

An Angular component that appears as soon as a form has unsaved changes – showing the number of changes plus "Save" and "Discard".

- **No dependencies** besides `@angular/core`, `@angular/common` and `@angular/forms`.
- **Counts real changes:** if a user types a value back to its original, the bar disappears again (unlike `form.dirty`).
- **Styleable** via CSS custom properties and zero-specificity classes (`:where()`), so your own CSS rules always win.
- **Configurable** via inputs, app-wide via `provideFormChangeBar()`, and with your own `ng-template`s for the text and the buttons.
- **Accessible:** labelled region, announcements via `role="status"`, `aria-disabled` instead of `disabled` while saving (focus is kept), focus is returned after the bar hides, respects `prefers-reduced-motion` and Windows high contrast mode.
- Optional: <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> to save, and a browser warning when leaving the page.

## Run the demo locally

```bash
npm install
npm start
```

Then open <http://localhost:4200>. The demo lives in `projects/demo`, the component in `projects/ngx-form-change-bar`.

## Use it in your own project

**Option A – copy (recommended, zero dependencies):** copy the folder `projects/ngx-form-change-bar/src/lib` into your project (e.g. to `src/app/shared/form-change-bar`). The `*.spec.ts` files are optional.

**Option B – build it as a library:**

```bash
npm run build   # creates dist/ngx-form-change-bar
```

## Usage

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
      next: () => event.complete(), // the current value becomes the new baseline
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

### How changes are counted

- When `[form]` is set, the current value is stored as the **baseline**.
- Every value (leaf) that differs from the baseline counts as one change. Added or removed FormArray entries count once each.
- A **pristine** form never has changes. If you fill it programmatically (`patchValue` after loading, `reset(data)`), that value automatically becomes the new baseline.
- For programmatic changes that *should* count (e.g. "add entry"), call `form.markAsDirty()` first.
- After saving, call `event.complete()` or `bar.markAsSaved()`.

### Inputs

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `form` | `AbstractControl \| null` | `null` | The form to watch. |
| `changes` | `number \| null` | `null` | Manual mode without `form` (e.g. for Signal Forms): number of changes. |
| `position` | `'bottom' \| 'top' \| 'sticky-bottom' \| 'sticky-top' \| 'inline'` | `'bottom'` | Fixed to the viewport, sticky inside its container, or in the normal flow. |
| `labels` | `Partial<FormChangeBarLabels>` | `{}` | Override texts (language, wording). |
| `showCount` | `boolean` | `true` | Show the count in the text. |
| `showDiscard` | `boolean` | `true` | Show "Discard". |
| `blockSaveWhenInvalid` | `boolean` | `true` | For invalid forms: mark fields as touched, show a hint, don't emit `save`. |
| `saving` | `boolean` | `false` | Disables the buttons and shows "Saving …". |
| `saveShortcut` | `boolean` | `false` | <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> saves. |
| `warnOnLeave` | `boolean` | `false` | Browser warning when leaving the page. |
| `includeDisabled` | `boolean` | `false` | Also compare disabled fields (`getRawValue()`). |
| `focusTarget` | `HTMLElement \| string \| null` | `null` | Focus target when the bar disappears after save/discard. Default: the surrounding `<form>`. |

### Outputs

| Output | Event | Description |
| --- | --- | --- |
| `save` | `{ value, form, paths, complete() }` | "Save" was clicked (or the shortcut used). |
| `discard` | `{ baseline, form, preventDefault() }` | Before the reset. `preventDefault()` skips `form.reset(baseline)`. **Important for FormArrays:** `reset()` neither adds nor removes entries – rebuild the array to match `baseline` and call `form.reset(baseline)` yourself (see `onDiscard` in the demo). If the reset fails, the bar stays open and a warning is logged to the console. |

### Public API (`#bar="fcbFormChangeBar"`)

`count()`, `changedPaths()`, `hasChanges()` (signals) and `saveChanges()`, `discardChanges()`, `markAsSaved()`.

Example router guard:

```ts
export const unsavedChangesGuard: CanDeactivateFn<{ bar: Signal<FormChangeBar> }> = (component) =>
  !component.bar().hasChanges() || confirm('Discard unsaved changes?');
```

## App-wide configuration

```ts
bootstrapApplication(App, {
  providers: [
    provideFormChangeBar({
      position: 'sticky-bottom',
      saveShortcut: true,
      labels: {
        save: 'Apply',
        discard: 'Reset',
        message: (count) => `${count} pending change${count === 1 ? '' : 's'}`,
      },
    }),
  ],
});
```

`provideFormChangeBar()` also works in the `providers` of a route or component. Inputs override the configuration per instance.

## Custom templates

```html
<fcb-form-change-bar [form]="form" (save)="save($event)">
  <!-- Replaces the text -->
  <ng-template fcbChangeBarMessage let-count let-paths="paths">
    <strong>{{ count }} changed:</strong> {{ paths.join(', ') }}
  </ng-template>

  <!-- Replaces the buttons, e.g. with your own button components -->
  <ng-template fcbChangeBarActions let-save="save" let-discard="discard" let-saving="saving">
    <my-button variant="ghost" (click)="discard()">Reset</my-button>
    <my-button [loading]="saving" (click)="save()">Apply</my-button>
  </ng-template>

  <!-- Any other content is placed between the text and the buttons -->
  <a href="/help">Help</a>
</fcb-form-change-bar>
```

Context of both templates: `$implicit`/`count`, `paths`, `form`, `invalid`, `saving`, `save()`, `discard()`.

## Styling

Set the variables on `:root`, a parent element or directly on the component:

```css
:root {
  --fcb-bg: #ffffff;
  --fcb-color: #111827;
  --fcb-border: 1px solid #e5e7eb;
  --fcb-primary-bg: #2563eb;
  --fcb-primary-color: #ffffff;
}
```

| Variable | Default |
| --- | --- |
| `--fcb-font` / `--fcb-font-size` | `inherit` / `0.9375rem` |
| `--fcb-bg` / `--fcb-color` | `#1f2937` / `#f9fafb` |
| `--fcb-border` / `--fcb-radius` / `--fcb-shadow` | `1px solid transparent` / `0.75rem` / soft shadow |
| `--fcb-padding` / `--fcb-gap` | `0.75rem 1rem` / `0.75rem` |
| `--fcb-max-width` / `--fcb-offset` / `--fcb-z-index` | `48rem` / `1rem` / `1000` |
| `--fcb-indicator-color` / `--fcb-hint-color` | `#fbbf24` / `#fca5a5` |
| `--fcb-button-radius` / `--fcb-button-padding` / `--fcb-button-font-weight` | `0.5rem` / `0.5rem 1rem` / `600` |
| `--fcb-primary-bg` / `--fcb-primary-color` / `--fcb-primary-bg-hover` | `#f9fafb` / `#111827` / `#e5e7eb` |
| `--fcb-secondary-bg` / `--fcb-secondary-color` / `--fcb-secondary-border` / `--fcb-secondary-bg-hover` | `transparent` / `currentColor` / `1px solid rgb(255 255 255 / .35)` / `rgb(255 255 255 / .1)` |
| `--fcb-focus-ring` / `--fcb-duration` | `2px solid #60a5fa` / `200ms` |

For deeper customization there are stable class names: `.fcb-form-change-bar` (host, with `data-state="open|closed"` and `data-position`), `.fcb-bar`, `.fcb-bar__message`, `.fcb-bar__indicator`, `.fcb-bar__text`, `.fcb-bar__hint`, `.fcb-bar__actions`, `.fcb-button`, `.fcb-button--primary`, `.fcb-button--secondary`. All default styles are wrapped in `:where()` – a simple rule like `.fcb-bar { border-radius: 0 }` is enough to override them, without `::ng-deep` or `!important`.

## Development

```bash
npm test    # tests for the component and the demo (Vitest)
npm run build
```

## License

MIT
