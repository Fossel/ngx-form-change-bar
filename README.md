# Form change bar (`ngx-form-change-bar`)

An Angular component that appears as soon as a form has unsaved changes – with a list of what changed, per-field reset, undo/redo, save/discard and a dialog when leaving the page.

- **Per field:** a changed field is highlighted and shows "Back to _previous value_". One click resets just that field.
- **Change list:** the count in the bar opens a list of all changes (_before_ → _after_), each with its own "Revert".
- **Undo/redo** for the whole form (optionally <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd>). Discarding can be undone, too.
- **Leave protection:** a router guard shows a dialog listing what would be lost – _Stay here_, _Save and continue_ or _Leave_.
- **Signal Forms and Reactive Forms:** pass a `form(signal(model))` or a `FormGroup` – everything works the same with both.
- **Counts real changes:** if a user types a value back to its original, it no longer counts (unlike `form.dirty`).
- **No dependencies** besides `@angular/core`, `@angular/common` and `@angular/forms` (not even the router).
- **Styleable** via CSS custom properties and stable class names; **configurable** via inputs, `provideFormChangeBar()` and your own `ng-template`s.
- **Built for WCAG 2.2 AAA** – see [Accessibility](#accessibility).

## Run the demo locally

```bash
npm install
npm start
```

Then open <http://localhost:4200>. The demo (`projects/demo`) edits a product: change a few fields, open the change list, try undo/redo, then switch to "Orders" to see the leave dialog.

## Install

```bash
ng add ngx-form-change-bar
```

`ng add` installs the package and adds `provideFormChangeBar()` to your `app.config.ts` (it asks whether to warn before closing the tab and whether to enable keyboard shortcuts). Then import the components in your form, see [Usage](#usage).

Prefer plain npm? `npm install ngx-form-change-bar` works too – `provideFormChangeBar()` is optional, the defaults work without it.

**Zero dependencies:** besides Angular itself (`@angular/core`, `@angular/common`, `@angular/forms` ≥ 22.3) the package has none. You can also copy the folder `projects/ngx-form-change-bar/src/lib` into your project instead (the `*.spec.ts` files are optional).

## Usage

The examples use **Signal Forms** (`@angular/forms/signals`, stable since Angular 22). **Reactive Forms** work the same way, see [below](#reactive-forms).

```ts
import { form, FormField, required } from '@angular/forms/signals';
import {
  ChangedField,
  FieldChange,
  FormChangeBar,
  FormChangeBarSaveEvent,
  HasFormChangeBar,
} from 'ngx-form-change-bar';

@Component({
  imports: [FormField, FormChangeBar, FieldChange, ChangedField],
  templateUrl: './product-editor.html',
})
export class ProductEditor implements HasFormChangeBar {
  readonly model = signal({ name: '', price: '' });
  readonly productForm = form(this.model, (p) => required(p.name));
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
<form novalidate>
  <div class="field" [fcbChangedField]="bar" path="price">
    <label for="price">Price</label>
    <fcb-field-change [bar]="bar" path="price" />
    <input id="price" [formField]="productForm.price" />
  </div>

  <fcb-form-change-bar
    #bar="fcbFormChangeBar"
    [form]="productForm"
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

### Reactive Forms

Pass the `FormGroup` (or `FormArray`/`FormControl`) instead – nothing else changes:

```ts
readonly form = new FormGroup({ name: new FormControl(''), price: new FormControl('') });
```

```html
<form [formGroup]="form">
  <div class="field" [fcbChangedField]="bar" path="price">
    <label for="price">Price</label>
    <fcb-field-change [bar]="bar" path="price" />
    <input id="price" formControlName="price" />
  </div>
  <fcb-form-change-bar #bar="fcbFormChangeBar" [form]="form" (save)="save($event)" />
</form>
```

### How changes are counted

- When `[form]` is set, the current value is stored as the **baseline**.
- Every value (leaf) that differs from the baseline counts as one change. Added or removed FormArray entries count once each.
- Only user edits count: a form that is not `dirty` never has changes. If you fill it programmatically (Signal Forms: `model.set(data)`; Reactive Forms: `patchValue` or `reset(data)`), that value automatically becomes the new baseline (and the history is cleared).
- For programmatic changes that _should_ count (e.g. "add entry"), mark the form as dirty first (`productForm().markAsDirty()` or `form.markAsDirty()`).
- After saving, call `event.complete()` or `bar.markAsSaved()`.

## `fcb-form-change-bar`

### Inputs

| Input                  | Type                                                               | Default                  | Description                                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `form`                 | Signal Form \| `AbstractControl` \| `null`                         | `null`                   | The form to watch: `form(signal(model))` or a `FormGroup`/`FormArray`/`FormControl`.                                                                                   |
| `changes`              | `number \| null`                                                   | `null`                   | Manual mode without `form` (e.g. for template-driven forms or your own state): number of changes.                                                                      |
| `position`             | `'bottom' \| 'top' \| 'sticky-bottom' \| 'sticky-top' \| 'inline'` | `'bottom'`               | Fixed to the viewport, sticky inside its container, or in the normal flow.                                                                                             |
| `fieldLabels`          | `Record<string, string>`                                           | `{}`                     | Field names per control path for the change list and the leave dialog.                                                                                                 |
| `formatValue`          | `(value, path, labels) => string`                                  | see `defaultFormatValue` | Display text of values, e.g. `28` → `28 €`.                                                                                                                            |
| `labels`               | `Partial<FormChangeBarLabels>`                                     | `{}`                     | Override texts (language, wording).                                                                                                                                    |
| `showCount`            | `boolean`                                                          | `true`                   | Show the count in the text.                                                                                                                                            |
| `showChangeList`       | `boolean`                                                          | `true`                   | The count opens the list of changes.                                                                                                                                   |
| `showDiscard`          | `boolean`                                                          | `true`                   | Show "Discard".                                                                                                                                                        |
| `history`              | `boolean`                                                          | `true`                   | Undo/redo buttons; discarding becomes undoable.                                                                                                                        |
| `historyShortcuts`     | `boolean`                                                          | `false`                  | <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd>, + <kbd>Shift</kbd> + <kbd>Z</kbd> and + <kbd>Y</kbd>. Replaces the browser's text undo while there is history.            |
| `historyMergeTime`     | `number`                                                           | `900`                    | Edits of the same field within this many ms become one undo step.                                                                                                      |
| `showStatus`           | `boolean`                                                          | `true`                   | Show "Saved" / "Discarded" (with a close button) after saving or discarding.                                                                                           |
| `statusDuration`       | `number`                                                           | `0`                      | `0` keeps the status until the next edit or until it is closed (no time limit). A number auto-hides it after that many ms – note that this is not AAA conform (2.2.3). |
| `blockSaveWhenInvalid` | `boolean`                                                          | `true`                   | For invalid forms: mark fields as touched, show a hint, don't emit `save`.                                                                                             |
| `saving`               | `boolean`                                                          | `false`                  | Disables the buttons and shows "Saving …".                                                                                                                             |
| `saveShortcut`         | `boolean`                                                          | `false`                  | <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> saves.                                                                                                                     |
| `warnOnLeave`          | `boolean`                                                          | `false`                  | Browser warning when closing or reloading the tab.                                                                                                                     |
| `includeDisabled`      | `boolean`                                                          | `false`                  | Reactive Forms: also compare disabled fields (`getRawValue()`). Signal Forms always compare the whole model.                                                           |
| `focusTarget`          | `HTMLElement \| string \| null`                                    | `null`                   | Focus target when the buttons disappear after save/discard. Default: the surrounding `<form>`.                                                                         |

### Outputs

| Output    | Event                                         | Description                                                                                                                                                                                                                                                                 |
| --------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `save`    | `{ value, form, paths, changes, complete() }` | "Save" was clicked (or the shortcut used). `changes` is the same as `changeList()`.                                                                                                                                                                                         |
| `discard` | `{ baseline, form, preventDefault() }`        | Before the reset. `preventDefault()` skips the reset. **Reactive FormArrays:** `reset()` neither adds nor removes entries – rebuild the array to match `baseline` and call `form.reset(baseline)` yourself. If the reset fails, the bar stays open and a warning is logged. |

### Public API (`#bar="fcbFormChangeBar"`)

| Member                                                   | Description                                                                |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| `count()`, `hasChanges()`, `changedPaths()`              | Signals with the current state.                                            |
| `changeList()`                                           | `{ path, label, before, after }[]` – fits a PATCH request or an audit log. |
| `isChanged(path)`, `baselineAt(path)`, `currentAt(path)` | Per-field state.                                                           |
| `resetField(path)`                                       | Resets one control to its baseline value.                                  |
| `undo()`, `redo()`, `canUndo()`, `canRedo()`             | History.                                                                   |
| `saveChanges()`, `discardChanges()`, `markAsSaved()`     | Same as the buttons / after saving.                                        |
| `confirmLeave()`                                         | Opens the leave dialog, resolves `true` if leaving is fine.                |

`unsavedChangesGuard` calls `confirmLeave()` on a component that implements `HasFormChangeBar`. It does not import `@angular/router`, but matches `CanDeactivateFn`.

## `fcb-field-change` and `[fcbChangedField]`

`<fcb-field-change [bar]="bar" path="price" />` shows "Back to 24 €" while the field is changed; clicking it resets just that field and moves focus back to the input. Screen readers hear "Price: Back to 24 €".

| Input         | Default                  | Description                                                       |
| ------------- | ------------------------ | ----------------------------------------------------------------- |
| `bar`, `path` | –                        | The bar and the control path (`price`, `address.city`, `tags.0`). |
| `label`       | `fieldLabels` of the bar | Field name for screen readers.                                    |
| `showValue`   | `true`                   | `false` shows just "Reset" (useful for long texts).               |
| `format`      | `formatValue` of the bar | Custom formatting of the previous value.                          |
| `focusTarget` | input inside the field   | Focus target after resetting.                                     |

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

| Variable                                                                                   | Default                                                                            |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `--fcb-bg` / `--fcb-color`                                                                 | `#1d1a14` / `#ffffff`                                                              |
| `--fcb-accent` / `--fcb-accent-color`                                                      | `#f5c136` / `#1d1a14` (Save button)                                                |
| `--fcb-border` / `--fcb-radius` / `--fcb-shadow`                                           | `1px solid rgb(255 255 255 / .25)` / `14px` / soft shadow                          |
| `--fcb-padding` / `--fcb-gap`                                                              | `0.5rem` / `0.25rem`                                                               |
| `--fcb-max-width` / `--fcb-offset` / `--fcb-z-index`                                       | `820px` / `1rem` / `1000`                                                          |
| `--fcb-font` / `--fcb-font-size`                                                           | `inherit` / `1rem`                                                                 |
| `--fcb-hover` / `--fcb-divider` / `--fcb-focus-ring`                                       | `rgb(255 255 255 / .14)` / `rgb(255 255 255 / .2)` / `3px solid var(--fcb-accent)` |
| `--fcb-indicator-color` / `--fcb-hint-color`                                               | `var(--fcb-accent)` / `#fca5a5`                                                    |
| `--fcb-button-radius` / `--fcb-button-height`                                              | `calc(var(--fcb-radius) * .6)` / `44px`                                            |
| `--fcb-list-max-height` / `--fcb-duration` / `--fcb-before-color`                          | `45vh` / `250ms` / `inherit`                                                       |
| `--fcb-dialog-bg` / `--fcb-dialog-color` / `--fcb-dialog-radius` / `--fcb-dialog-backdrop` | `#fff` / `#1d1a14` / `14px` / `rgb(0 0 0 / .6)`                                    |
| `--fcb-field-link-color` / `--fcb-field-font-size` / `--fcb-field-max-width`               | `#1c34b0` / `0.875rem` / `65%`                                                     |
| `--fcb-field-changed-bg` / `--fcb-field-changed-radius`                                    | `#fff3c9` / `10px`                                                                 |

Stable class names: `.fcb-form-change-bar` (host, with `data-state="open|closed"` and `data-position`), `.fcb-bar`, `.fcb-bar__list`, `.fcb-bar__item`, `.fcb-bar__row`, `.fcb-bar__toggle`, `.fcb-bar__text`, `.fcb-bar__actions`, `.fcb-button`, `.fcb-button--primary`, `.fcb-button--secondary`, `.fcb-button--ghost`, `.fcb-dialog`, `.fcb-field-change`, `.fcb-field-change__reset`, `.fcb-field--changed`.

Every built-in rule has the specificity of a single class. That way element resets such as Tailwind's `button { color: inherit }` cannot break the bar, while any selector with two classes wins – e.g. `.my-bar .fcb-bar { border-radius: 0 }` – without `::ng-deep` or `!important`.

## Accessibility

The component and the demo are built and checked against **WCAG 2.2 level AAA** (axe-core with all `wcag2aaa`/`wcag22aa` rules, no violations in any of the demo's states and looks, plus keyboard checks in the browser). A test with real screen readers (NVDA, VoiceOver) is still recommended before relying on it in production.

| Criterion                                 | How it is met                                                                                                                                                                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.4.6 Contrast (enhanced)                 | All default colors have at least 7:1 (bar text 17:1, Save 10:1, field link 8.7:1 on the highlight). The previous value is struck through instead of faded. If you change the colors, keep 7:1.                                      |
| 1.4.11 Non-text contrast                  | Focus rings and borders of controls at least 3:1.                                                                                                                                                                                   |
| 1.4.1 Use of color                        | Changed fields are not only highlighted, they also show the "Back to …" button with text.                                                                                                                                           |
| 1.3.1 Info and relationships              | Region with a name, list of changes as `<ul>`, `aria-expanded`/`aria-controls` on the count, native `<dialog>` with `aria-labelledby`/`aria-describedby`. Screen readers hear "Price: from 24 € to 28 €" and "Price: Back to 24 €". |
| 2.1.1 Keyboard                            | Everything works with the keyboard; shortcuts are optional extras.                                                                                                                                                                  |
| 2.2.3 No timing                           | The "Saved" / "Discarded" status stays until the next edit or until it is closed (default `statusDuration: 0`).                                                                                                                     |
| 2.4.7 / 2.4.13 Focus visible / appearance | 3px focus ring with offset on every control.                                                                                                                                                                                        |
| 2.4.11 / 2.4.12 Focus not obscured        | While a fixed bar is open, its height is set as `scroll-padding` on the document and reserved below the form, and a focused element that would end up under the bar is scrolled into view.                                          |
| 2.4.3 Focus order                         | When buttons disappear (save, discard, reset field, close), focus moves to the form or the field instead of getting lost.                                                                                                           |
| 2.5.3 Label in name                       | Accessible names start with the field name and contain the visible text.                                                                                                                                                            |
| 2.5.5 Target size (enhanced)              | All buttons at least 44×44 px (the field link has an enlarged hit area).                                                                                                                                                            |
| 3.3.1 / 3.3.3 / 3.3.6 Errors              | Saving an invalid form is blocked, fields are marked as touched and a hint is announced. Discarding can be undone, leaving asks first.                                                                                              |
| 4.1.3 Status messages                     | Count, hints and status are announced via `role="status"`.                                                                                                                                                                          |
| 2.3.3 Animation from interactions         | Animations are turned off with `prefers-reduced-motion`.                                                                                                                                                                            |

Your part: give every field a visible label, show error messages next to fields (see the demo), connect `<fcb-field-change id="…">` with `aria-describedby` on the input, and keep 7:1 contrast when you restyle.

## Development

```bash
npm test    # tests for the component and the demo (Vitest)
npm run build
```

### Releasing

1. Set `version` in `projects/ngx-form-change-bar/package.json` and commit.
2. `git tag v0.1.0 && git push --follow-tags` – the _Release_ workflow tests, builds and publishes to npm (needs the repository secret `NPM_TOKEN`).

Or by hand: `npm login`, then `npm run release` (tests, builds library and `ng add` schematic, publishes `dist/ngx-form-change-bar`).

## License

MIT
