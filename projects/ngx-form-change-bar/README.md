# Form change bar (`ngx-form-change-bar`)

An Angular component that appears as soon as a form has unsaved changes – with a list of what changed, per-field reset, undo/redo, save/discard and a dialog when leaving the page.

- **Per field:** a changed field is highlighted and shows "Back to *previous value*". One click resets just that field.
- **Change list:** the count in the bar opens a list of all changes (*before* → *after*), each with its own "Revert".
- **Undo/redo** for the whole form (optionally <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd>). Discarding can be undone, too.
- **Leave protection:** a router guard shows a dialog listing what would be lost – *Stay here*, *Save and continue* or *Leave*.
- **Counts real changes:** if a user types a value back to its original, it no longer counts (unlike `form.dirty`).
- **No dependencies** besides `@angular/core`, `@angular/common` and `@angular/forms` (not even the router).
- **Styleable** via CSS custom properties and stable class names; **configurable** via inputs, `provideFormChangeBar()` and your own `ng-template`s.
- **Accessible:** labelled region, announcements via `role="status"`, `aria-expanded` on the change list, reset buttons named after their field, `aria-disabled` while saving, focus is returned after buttons disappear, native `<dialog>`, `prefers-reduced-motion` and Windows high contrast mode.

## Run the demo locally

```bash
npm install
npm start
```

Then open <http://localhost:4200>. The demo (`projects/demo`) edits a product: change a few fields, open the change list, try undo/redo, then switch to "Orders" to see the leave dialog.

## Use it in your own project

**Option A – copy (recommended, zero dependencies):** copy the folder `projects/ngx-form-change-bar/src/lib` into your project (e.g. to `src/app/shared/form-change-bar`). The `*.spec.ts` files are optional.

**Option B – build it as a library:**

```bash
npm run build   # creates dist/ngx-form-change-bar
```

## Usage

```ts
import {
  ChangedField,
  FieldChange,
  FormChangeBar,
  FormChangeBarSaveEvent,
  HasFormChangeBar,
} from 'ngx-form-change-bar';

@Component({
  imports: [ReactiveFormsModule, FormChangeBar, FieldChange, ChangedField],
  templateUrl: './product-editor.html',
})
export class ProductEditor implements HasFormChangeBar {
  readonly form = new FormGroup({ name: new FormControl(''), price: new FormControl('') });
  readonly saving = signal(false);
  readonly bar = viewChild.required(FormChangeBar);

  formChangeBar() {
    return this.bar(); // used by unsavedChangesGuard
  }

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
  <div class="field" [fcbChangedField]="bar" path="price">
    <label for="price">Price</label>
    <fcb-field-change [bar]="bar" path="price" />
    <input id="price" formControlName="price" />
  </div>

  <fcb-form-change-bar
    #bar="fcbFormChangeBar"
    [form]="form"
    [fieldLabels]="{ name: 'Name', price: 'Price' }"
    [saving]="saving()"
    (save)="save($event)"
  />
</form>
```

```ts
// Routes
{ path: 'product', component: ProductEditor, canDeactivate: [unsavedChangesGuard] }
```

### How changes are counted

- When `[form]` is set, the current value is stored as the **baseline**.
- Every value (leaf) that differs from the baseline counts as one change. Added or removed FormArray entries count once each.
- A **pristine** form never has changes. If you fill it programmatically (`patchValue` after loading, `reset(data)`), that value automatically becomes the new baseline (and the history is cleared).
- For programmatic changes that *should* count (e.g. "add entry"), call `form.markAsDirty()` first.
- After saving, call `event.complete()` or `bar.markAsSaved()`.

## `fcb-form-change-bar`

### Inputs

| Input | Type | Default | Description |
| --- | --- | --- | --- |
| `form` | `AbstractControl \| null` | `null` | The form to watch. |
| `changes` | `number \| null` | `null` | Manual mode without `form` (e.g. for Signal Forms): number of changes. |
| `position` | `'bottom' \| 'top' \| 'sticky-bottom' \| 'sticky-top' \| 'inline'` | `'bottom'` | Fixed to the viewport, sticky inside its container, or in the normal flow. |
| `fieldLabels` | `Record<string, string>` | `{}` | Field names per control path for the change list and the leave dialog. |
| `formatValue` | `(value, path, labels) => string` | see `defaultFormatValue` | Display text of values, e.g. `28` → `28 €`. |
| `labels` | `Partial<FormChangeBarLabels>` | `{}` | Override texts (language, wording). |
| `showCount` | `boolean` | `true` | Show the count in the text. |
| `showChangeList` | `boolean` | `true` | The count opens the list of changes. |
| `showDiscard` | `boolean` | `true` | Show "Discard". |
| `history` | `boolean` | `true` | Undo/redo buttons; discarding becomes undoable. |
| `historyShortcuts` | `boolean` | `false` | <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd>, + <kbd>Shift</kbd> + <kbd>Z</kbd> and + <kbd>Y</kbd>. Replaces the browser's text undo while there is history. |
| `historyMergeTime` | `number` | `900` | Edits of the same field within this many ms become one undo step. |
| `statusDuration` | `number` | `6000` | How long "Saved" / "Discarded" stays visible. `0` turns it off. |
| `blockSaveWhenInvalid` | `boolean` | `true` | For invalid forms: mark fields as touched, show a hint, don't emit `save`. |
| `saving` | `boolean` | `false` | Disables the buttons and shows "Saving …". |
| `saveShortcut` | `boolean` | `false` | <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> saves. |
| `warnOnLeave` | `boolean` | `false` | Browser warning when closing or reloading the tab. |
| `includeDisabled` | `boolean` | `false` | Also compare disabled fields (`getRawValue()`). |
| `focusTarget` | `HTMLElement \| string \| null` | `null` | Focus target when the buttons disappear after save/discard. Default: the surrounding `<form>`. |

### Outputs

| Output | Event | Description |
| --- | --- | --- |
| `save` | `{ value, form, paths, changes, complete() }` | "Save" was clicked (or the shortcut used). `changes` is the same as `changeList()`. |
| `discard` | `{ baseline, form, preventDefault() }` | Before the reset. `preventDefault()` skips `form.reset(baseline)`. **FormArrays:** `reset()` neither adds nor removes entries – rebuild the array to match `baseline` and call `form.reset(baseline)` yourself. If the reset fails, the bar stays open and a warning is logged. |

### Public API (`#bar="fcbFormChangeBar"`)

| Member | Description |
| --- | --- |
| `count()`, `hasChanges()`, `changedPaths()` | Signals with the current state. |
| `changeList()` | `{ path, label, before, after }[]` – fits a PATCH request or an audit log. |
| `isChanged(path)`, `baselineAt(path)`, `currentAt(path)` | Per-field state. |
| `resetField(path)` | Resets one control to its baseline value. |
| `undo()`, `redo()`, `canUndo()`, `canRedo()` | History. |
| `saveChanges()`, `discardChanges()`, `markAsSaved()` | Same as the buttons / after saving. |
| `confirmLeave()` | Opens the leave dialog, resolves `true` if leaving is fine. |

`unsavedChangesGuard` calls `confirmLeave()` on a component that implements `HasFormChangeBar`. It does not import `@angular/router`, but matches `CanDeactivateFn`.

## `fcb-field-change` and `[fcbChangedField]`

`<fcb-field-change [bar]="bar" path="price" />` shows "Back to 24 €" while the field is changed; clicking it resets just that field and moves focus back to the input. Screen readers hear "Price: Back to 24 €".

| Input | Default | Description |
| --- | --- | --- |
| `bar`, `path` | – | The bar and the control path (`price`, `address.city`, `tags.0`). |
| `label` | `fieldLabels` of the bar | Field name for screen readers. |
| `showValue` | `true` | `false` shows just "Reset" (useful for long texts). |
| `format` | `formatValue` of the bar | Custom formatting of the previous value. |
| `focusTarget` | input inside the field | Focus target after resetting. |

Use `<ng-template fcbFieldChangeTemplate let-previous let-reset="reset">` inside it for your own markup.

`[fcbChangedField]="bar" path="price"` on any wrapper adds the class `fcb-field--changed` (and `data-changed`) while the field is changed – the default style is a soft yellow background.

## App-wide configuration

```ts
bootstrapApplication(App, {
  providers: [
    provideFormChangeBar({
      position: 'sticky-bottom',
      saveShortcut: true,
      historyShortcuts: true,
      labels: {
        save: 'Apply',
        message: (count) => `${count} pending change${count === 1 ? '' : 's'}`,
        resetTo: (previous) => `Was: ${previous}`,
      },
    }),
  ],
});
```

`provideFormChangeBar()` also works in the `providers` of a route or component. Inputs override the configuration per instance. All texts (including the leave dialog) are in `FormChangeBarLabels`.

## Custom templates

```html
<fcb-form-change-bar [form]="form" (save)="save($event)">
  <!-- Replaces the text -->
  <ng-template fcbChangeBarMessage let-count let-paths="paths">
    <strong>{{ count }} changed:</strong> {{ paths.join(', ') }}
  </ng-template>

  <!-- Replaces Discard/Save, e.g. with your own button components -->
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

Set the variables on `:root`, a parent element or directly on the component. The demo's three looks are nothing but variables:

```css
/* Docked to the bottom edge */
fcb-form-change-bar.docked {
  --fcb-radius: 0;
  --fcb-offset: 0px;
  --fcb-max-width: none;
  --fcb-bg: #2340d8;
  --fcb-accent: #ffffff;
  --fcb-accent-color: #2340d8;
}
```

| Variable | Default |
| --- | --- |
| `--fcb-bg` / `--fcb-color` | `#1d1a14` / `#ffffff` |
| `--fcb-accent` / `--fcb-accent-color` | `#f5c136` / `#1d1a14` (Save button) |
| `--fcb-border` / `--fcb-radius` / `--fcb-shadow` | `1px solid rgb(255 255 255 / .25)` / `14px` / soft shadow |
| `--fcb-padding` / `--fcb-gap` | `0.5rem` / `0.25rem` |
| `--fcb-max-width` / `--fcb-offset` / `--fcb-z-index` | `820px` / `1rem` / `1000` |
| `--fcb-font` / `--fcb-font-size` | `inherit` / `1rem` |
| `--fcb-hover` / `--fcb-divider` / `--fcb-focus-ring` | `rgb(255 255 255 / .14)` / `rgb(255 255 255 / .2)` / `3px solid var(--fcb-accent)` |
| `--fcb-indicator-color` / `--fcb-hint-color` | `var(--fcb-accent)` / `#fca5a5` |
| `--fcb-button-radius` / `--fcb-button-height` | `calc(var(--fcb-radius) * .6)` / `44px` |
| `--fcb-list-max-height` / `--fcb-duration` | `45vh` / `250ms` |
| `--fcb-dialog-bg` / `--fcb-dialog-color` / `--fcb-dialog-radius` / `--fcb-dialog-backdrop` | `#fff` / `#1d1a14` / `14px` / `rgb(0 0 0 / .6)` |
| `--fcb-field-link-color` / `--fcb-field-font-size` / `--fcb-field-max-width` | `#2340d8` / `0.875rem` / `65%` |
| `--fcb-field-changed-bg` / `--fcb-field-changed-radius` | `#fff3c9` / `10px` |

Stable class names: `.fcb-form-change-bar` (host, with `data-state="open|closed"` and `data-position`), `.fcb-bar`, `.fcb-bar__list`, `.fcb-bar__item`, `.fcb-bar__row`, `.fcb-bar__toggle`, `.fcb-bar__text`, `.fcb-bar__actions`, `.fcb-button`, `.fcb-button--primary`, `.fcb-button--secondary`, `.fcb-button--ghost`, `.fcb-dialog`, `.fcb-field-change`, `.fcb-field-change__reset`, `.fcb-field--changed`.

Every built-in rule has the specificity of a single class. That way element resets such as Tailwind's `button { color: inherit }` cannot break the bar, while any selector with two classes wins – e.g. `.my-bar .fcb-bar { border-radius: 0 }` – without `::ng-deep` or `!important`.

## Development

```bash
npm test    # tests for the component and the demo (Vitest)
npm run build
```

## License

MIT
