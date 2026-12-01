# @formspec/webcomponent — API Reference

*Auto-generated from TypeScript declarations — do not hand-edit.*

`<formspec-render>` custom element that binds a FormEngine to the DOM. Provides a component registry, styling pipeline, navigation (wizard/field focus), and accessibility attributes.

## `defaultTheme: import("@formspec-org/layout").ThemeDocument`

## `resolveActionRef(host: Pick<ActionHost, '_responseActionsDocument' | '_definition' | 'engine'>, actionRef: string, nodeId?: string): ActionResolution`

## `emitActionFinding(host: Pick<ActionHost, 'dispatchEvent'>, finding: ActionRefFinding): void`

## `invokeAction(host: ActionHost, actionRef: string, nodeId?: string): SubmitDetail | null | Promise<SubmitDetail | null>`

## `invokeAutosaveAction(host: ActionHost, actionRef: string): Promise<ResponseActionInvocationResult<SubmitDetail>>`

#### interface `ResponseActionInvokerInput`

- **document**: `ResponseActionsDocument | null`
- **actionRef**: `string`
- **nodeId?**: `string`
- **ports**: `ResponseActionInvocationPorts<TDetail>`

#### interface `ActionHost`

##### `dispatchEvent(event: Event): boolean`

#### type `ResponseActionEffect`

```ts
type ResponseActionEffect = NonNullable<ResponseAction['effects']>[number];
```

#### type `ResponseActionsDocument`

```ts
type ResponseActionsDocument = ResponseActionsDocumentInput;
```

#### type `ResponseActionInvokerResult`

```ts
type ResponseActionInvokerResult = ResponseActionInvocationResult<TDetail> | {
    invocation: ResponseActionInvocationResult<TDetail>;
};
```

#### type `ResponseActionInvoker`

```ts
type ResponseActionInvoker = (input: ResponseActionInvokerInput<TDetail>) => ResponseActionInvokerResult<TDetail> | Promise<ResponseActionInvokerResult<TDetail>>;
```

## `createCharacterCount(config: CharacterCountConfig): CharacterCountResult`

Theme `widgetConfig.maxLength` (theme §4.2: a character count display, not a hard cap), as USWDS
usa-character-count renders it: an sr-only limit message linked through aria-describedby, a visual status
(aria-hidden), and a polite live status repeated after a typing pause. No native maxlength, which would
silently truncate pasted text.

#### interface `CharacterCountConfig`

- **field** (`HTMLInputElement | HTMLTextAreaElement`): The text control the count describes. Its native `maxlength` is removed.
- **vm** (`FieldBehavior['vm']`): The field's view model: the count follows its value. Without one it follows the field's input events.
- **messageId** (`string`): Id for the sr-only limit message, which the field's aria-describedby names first.
- **classes** (`{
        message: string;
        status: string;
        statusOverLimit: string;
        srStatus: string;
    }`): Design-system classes for the three elements, and the status class while over the limit.
- **statusTag** (`'p' | 'div'`): Tag of the visual status element. Defaults to `p`.
- **engine** (`IFormEngine`): Locale-aware wording (Locale §3.1.10 `$ui.characterCount.*`), following a switch. Absent — the
pre-engine skeleton pass — keeps the inventory's English default.

##### `onOverLimitChange(overLimit: boolean): void`

Called whenever the over-limit state flips, e.g. to compose aria-invalid with Formspec validation.

#### interface `CharacterCountResult`

- **elements** (`HTMLElement[]`): Limit message, visual status, and live status, in order: append them after the control.

##### `dispose(): void`

Stop following the value and cancel a pending announcement.

## `renderCheckboxGroup: AdapterRenderFn<CheckboxGroupBehavior>`

## `renderDatePicker: AdapterRenderFn<DatePickerBehavior>`

## `renderDefaultHeading(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDefaultText(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDefaultCard(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDefaultAlert(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDefaultBadge(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDefaultProgressBar(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDefaultSummary(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDefaultValidationSummary(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderFileUpload: AdapterRenderFn<FileUploadBehavior>`

## `renderGroup: AdapterRenderFn<GroupLayoutBehavior>`

## `renderRepeatGroup: AdapterRenderFn<RepeatGroupLayoutBehavior>`

## `defaultAdapter: RenderAdapter`

## `applySurfaceProps(el: HTMLElement, comp: any, resolveToken: (value: unknown) => unknown): void`

## `renderSection(behavior: SectionLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderStack(behavior: StackLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderGrid(behavior: GridLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDivider(behavior: DividerLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderCollapsible(behavior: CollapsibleLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderPanel(behavior: PanelLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderAccordion(behavior: AccordionLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderModal(behavior: ModalLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderPopover(behavior: PopoverLayoutBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderMoneyInput: AdapterRenderFn<MoneyInputBehavior>`

## `renderNumberInput: AdapterRenderFn<NumberInputBehavior>`

## `renderRadioGroup: AdapterRenderFn<RadioGroupBehavior>`

## `renderRating: AdapterRenderFn<RatingBehavior>`

## `renderRepeatCards: AdapterRenderFn<RepeatGroupLayoutBehavior>`

A repeatable group as one card per instance (theme §4.2 `RepeatCards`): the row heading titles the card,
Remove sits in the card's footer, and Add follows the list. Same behavior as the default repeat chrome —
same rows, same locks, same announcements — so the two renders differ only in shape.

## `SelectClearSentinel`

Distinct value for the native select "clear" row (must stay in sync with `select.ts` behavior change handler).

## `renderSelect: AdapterRenderFn<SelectBehavior>`

## `createFieldDOM(behavior: FieldBehavior, actx: AdapterContext, options?: FieldDOMOptions): FieldDOM`

Create the common field wrapper structure: root div (or fieldset), label (or legend),
description, hint, error.

Uses behavior.widgetClassSlots for x-classes support (from theme widgetConfig).
When a FieldViewModel is available, reads current locale-resolved values from VM signals.
Returns element references for adapter-specific control insertion.

## `finalizeFieldDOM(fieldDOM: FieldDOM, behavior: FieldBehavior, actx: AdapterContext): void`

Finalize field DOM: append remote options status, error display, and apply theme styles.
Call this AFTER inserting the control element.

## `wrapInputAdornments(input: HTMLInputElement, behavior: {
    id: string;
    prefix?: string;
    suffix?: string;
}): HTMLElement`

Wrap `input` with display-only prefix/suffix spans (matches .formspec-input-adornment in React).
Returns `input` unchanged when neither is set. Span ids feed aria-describedby via bindSharedFieldEffects.

## `watchFieldValueChanges(behavior: FieldBehavior, fallbackControl: HTMLSelectElement, fn: () => void): () => void`

Run `fn` whenever the field value may have changed.

With a {@link FieldBehavior.vm}, tracks `vm.value` via Preact `effect` (engine view-model cells are typed as
read-only signal accessors only; observing them goes through `effect`, not `.subscribe` on the public type).

Without a VM, subscribes to `change` on `fallbackControl` (native &lt;select&gt; / similar).

## `applyControlSlotClass(control: HTMLElement, behavior: FieldBehavior, actx: AdapterContext, isGroup?: boolean): void`

#### interface `FieldDOMOptions`

- **labelFor** (`boolean`): Set false for group controls where the label shouldn't target a single input. Default true.
- **asGroup** (`boolean`): When true, use <fieldset> for root and <legend> for label.

#### interface `FieldDOM`

- **root**: `HTMLElement`
- **label**: `HTMLElement`
- **hint**: `HTMLElement`
- **error**: `HTMLElement`

## `renderSignature: AdapterRenderFn<SignatureBehavior>`

## `renderSkeleton: AdapterRenderFn<SkeletonBehavior>`

## `renderSlider: AdapterRenderFn<SliderBehavior>`

## `renderDefaultConditionalGroup(behavior: DisplayComponentBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderDefaultDataTable(behavior: DataTableBehavior, parent: HTMLElement, actx: AdapterContext): void`

## `renderTabs: AdapterRenderFn<TabsBehavior>`

## `renderTextInput: AdapterRenderFn<TextInputBehavior>`

## `renderToggle: AdapterRenderFn<ToggleBehavior>`

## `renderWizard: AdapterRenderFn<WizardBehavior>`

## `deriveAdapter(base: RenderAdapter, options: DeriveAdapterOptions): RenderAdapter`

An organization's look is a variant, not a fork: the same render functions and root classes, a new registered name and
a new declared stylesheet/vocabulary (typically a compiled `!default`-configured Sass partial — see
`formspec-adapters`' USWDS adapter). `base` is never mutated.

#### interface `DeriveAdapterOptions`

What a variant declares for itself. `stylesheets` is required, not inherited from `base`: a variant is
a distinct compiled sheet (own settings, own house rules — ADR 0064 decision 1), so its `classVocabulary`
is equally distinct and is never inherited either. A variant that skips `classVocabulary` renders with
no unknown-class check, the same as any adapter that never declares one. A variant built from a layered
base (ADR 0063 D-4) typically re-declares its own compiled base layer plus the base adapter's exported,
unchanged rules layer — see the USWDS adapter's README.

- **name**: `string`
- **stylesheets**: `StylesheetLayer[]`
- **classVocabulary?**: `ReadonlySet<string>`

#### interface `DisplayComponentBehavior`

- **comp**: `any`
- **host**: `DisplayHostSlice`

## `resolveDisplayItem(comp: ComponentDescriptor & {
    bind?: unknown;
}, ctx: Pick<RenderContext, 'prefix' | 'findItemByKey'>): ScopedDisplayItem | null`

The display Item behind `comp`: the planner links it by `bindPath` and drops the
value `bind` (a Text with `bind` shows a field value instead).

## `renderWithDisplayItemRelevance(comp: ComponentDescriptor & {
    bind?: unknown;
}, parent: HTMLElement, ctx: Pick<RenderContext, 'prefix' | 'findItemByKey' | 'engine' | 'cleanupFns'>, render: () => void): void`

Run `render` (which appends to `parent`) and, when `comp` was planned from a display Item, hide what it
appended while that Item is not relevant. Core §4.2.4: a display Item's only Bind property is
`relevant`, hiding its DOM like a field's.

## `displayHostSlice(ctx: RenderContext): DisplayHostSlice`

#### interface `DisplayHostSlice`

- **headingLevel** (`RenderContext['headingLevel']`): The depth a heading this component draws sits at — see {@link RenderContext.headingLevel}.

##### `watchCompText(comp: ComponentDescriptor, prop: string, fallback: string, write: (text: string) => void): void`

Call `write` with the text for `comp[prop]` now and whenever it changes.
A node planned from a display Item shows the Item label: Locale `<key>.label`,
else the inline label, FEL `{{}}`-interpolated in the Item's instance scope.
Any other node shows its `$component.<id>.<prop>` Locale string (`prop` may address an array element,
`items[0].label`), else `fallback`, following the active locale.

##### `renderComponent(comp: LayoutNode | ComponentDescriptor, parent: HTMLElement, prefix?: string): void`

##### `resolveToken(val: TokenResolvable): TokenResolvable`

##### `findItemByKey(key: string, items?: FormItem[]): FormItem | null`

##### `resolveValidationTarget(resultOrPath: string | ValidationResult): ValidationTargetMetadata`

##### `focusField(path: string): boolean`

#### interface `ScopedDisplayItem`

A display Item a node was planned from, with its instance path in the current render scope.

- **item**: `FormItem`
- **path**: `string`

## `renderMarkdown(src: string): string`

Minimal markdown-to-HTML converter for Text component `format: 'markdown'`.
Handles: **bold**, *italic*, `code`, ordered/unordered lists, line breaks.
Output is pre-sanitized (no raw HTML passthrough).

## `renderDividerDOM(behavior: DividerLayoutBehavior, parent: HTMLElement, actx: AdapterContext, classes: DividerClasses): void`

Render a Divider (component §5.15). Without a label source it is a plain `<hr>`. With one (an authored `label`,
or a display Item's label), one stable root follows the live label: a plain rule while it is empty (a `{{}}`
value not yet answered), a rule/label/rule row once it has text. The root stays put so Bind relevance, which
tracks the elements a render appended, keeps applying.

#### interface `DividerClasses`

Design-system classes for a Divider's elements.

- **rule** (`string`): A rule with no label: the whole Divider, or the rule shown while a live label is empty.
- **labeled** (`string`): The row holding two rules around the label.
- **line** (`string`): Each rule inside the labeled row.
- **label** (`string`): The label text.

## `createFieldHelpLink(references: readonly FieldHelpReference[]): HTMLAnchorElement | null`

The link for an item's human References, or `null` when none of them has an admissible destination.

References arrive already filtered and ordered by `resolveFieldHelp`; this picks the first one the URI
policy admits — HTTPS or same-app relative, the same rule the React renderer applies (References spec §7).
A reference the policy refuses never becomes a dead link.

`usa-link` sits beside the Formspec class so the USWDS and default adapters both style it without a seam.

## `DEFAULT_FIELD_HELP_LABEL`

Default affordance label when the Locale has no `<key>.helpLabel` (References spec §7).

#### interface `SectionLayoutBehavior`

- **headingLevel** (`string`): Heading tag for the title at this depth: `'h1'`…`'h6'`, from the host's root level downward.

#### interface `StackLayoutBehavior`

- **comp**: `any`
- **host**: `LayoutHostSlice`
- **titleText**: `LocalizedText | null`
- **descriptionText**: `LocalizedText | null`

#### interface `GridLayoutBehavior`

- **comp**: `any`
- **host**: `LayoutHostSlice`
- **titleText**: `LocalizedText | null`
- **descriptionText**: `LocalizedText | null`

#### interface `DividerLayoutBehavior`

- **labelText** (`string | null`): Label at render time (component §5.15 `label`), possibly empty while a `{{}}` value is unanswered; null when
the Divider has no label source and is only ever a plain rule.

##### `watchLabel(write: (text: string) => void): void`

Write the label now and whenever it changes (display Item label, Locale, `{{}}`); '' means show a plain rule.

#### interface `CollapsibleLayoutBehavior`

- **comp**: `any`
- **host**: `LayoutHostSlice`
- **titleText**: `LocalizedText`
- **descriptionText**: `LocalizedText | null`

#### interface `PanelLayoutBehavior`

- **comp**: `any`
- **host**: `LayoutHostSlice`
- **titleText**: `LocalizedText | null`
- **descriptionText**: `LocalizedText | null`

#### interface `AccordionLayoutBehavior`

- **repeatCount** (`ReadonlySignal<number>`): Current number of repeat instances (only when bound).
- **groupLabel** (`ReadonlySignal<string>`): The repeated group's live label (Locale `<key>.label`, `{{}}`); read it in effects or `rows.watch`.
- **relevant** (`ReadonlySignal<boolean>`): False while the bound group is non-relevant: hide the whole repeat container (headings, Add, Remove).
- **canAdd** (`ReadonlySignal<boolean>`): False at `maxRepeat` or when `allowAdd` is false: hide Add.

##### `sectionLabel(index: number): LocalizedText`

Summary text for section `index`: `labels[index]` (Locale `$component.<id>.labels[N]`), else "Section N".

##### `renderRows(build: (rows: AccordionRowsPass) => void): void`

Build the instance rows now and whenever the count or Remove availability changes. Each pass
renders untracked into its own scope, disposed before the next pass: render row children with
`rows.renderComponent`, never `host.renderComponent`, or every add/remove strands their effects.

##### `addInstance(): void`

Add a new repeat instance.

##### `removeInstance(index: number): void`

Remove a repeat instance by index.

#### interface `AccordionRowsPass`

One render pass of a repeat-bound Accordion's rows.

- **canRemove** (`boolean`): False at or below `minRepeat` or when `allowRemove` is false: omit Remove.

##### `renderComponent(comp: any, parent: HTMLElement, prefix: string): void`

Render a row child into this pass's scope.

##### `watch(fn: () => void): void`

Run `fn` as an effect disposed with this pass (e.g. row text that follows `groupLabel`).

#### interface `GroupRefs`

- **root** (`HTMLElement`): The element the adapter made for the group.

#### interface `GroupLayoutBehavior`

A bound (scope-changing) group: `address`, `employer[0]`. Titled or not, it wraps its children in one scope.

- **comp** (`any`): The planner's node: `cssClasses`, `style`, `accessibility`, and surface `props`.
- **titleText** (`LocalizedText | null`): The group's live title (Locale, `{{}}`, definition label), or null when it has none.
- **titleHidden** (`boolean`): `labelPosition: 'hidden'` (theme §5.2): draw the title for assistive technology only — it stays in
the accessible markup (a legend keeps naming the fieldset) and leaves the page.
- **hintText** (`LocalizedText | null`): The group's live hint (Locale `<key>.hint`, `{{}}`), or null when it has none.
- **headingLevel** (`string`): Heading tag for the title at this depth: `'h1'`…`'h6'`, from the host's root level downward.
- **section** (`boolean`): A section: a titled group at the form's root depth — the form's own division, which an adapter titles
and spaces apart from the nested groups inside it. Structural, not a heading number: the same group
is a section whatever depth the host started the form at.

##### `renderChildren(parent: HTMLElement): void`

Render the group's children into `parent`, scoped to the group's own path.

##### `bind(refs: GroupRefs): () => void`

Hides the group while it is not relevant.

#### interface `RepeatGroupRefs`

- **list** (`HTMLElement`): Row container: its element children are the rows, in order. Used to restore focus after add/remove.
- **addButton** (`HTMLElement`): Add control; hidden while Add is locked or the group is at `maxRepeat`.
- **announcer** (`HTMLElement`): Polite live region for add/remove announcements.

#### interface `RepeatRowText`

One repeat row's text, all following the active locale and `{{}}` values. Each comes from the group's
Locale strings (`<key>.rowLabel` / `<key>.removeLabel`, Locale §3.1.1) and is derived from the group
label only when the Locale is silent.

- **label** (`LocalizedText`): "Employer 1". Empty when the Locale suppresses the row heading: draw no heading, keep {@link ariaLabel}.
- **ariaLabel** (`LocalizedText`): "Employer 1 of 3" — the row's accessible name, never empty.
- **removeLabel** (`LocalizedText`): "Remove Employer"
- **removeAriaLabel** (`LocalizedText`): "Remove Employer 1"

#### interface `RepeatGroupRowsPass`

One render pass of a repeatable group's rows.

- **canRemove** (`boolean`): False at or below `minRepeat` or when `allowRemove` is false: omit Remove.

##### `rowText(index: number): RepeatRowText`

Localized text for row `index`; write it inside {@link watch}, never once at build time.

##### `renderRow(index: number, parent: HTMLElement): void`

Render row `index`'s children into `parent`, scoped to that row.

##### `watch(fn: () => void): void`

Run `fn` as an effect disposed with this pass.

#### interface `RepeatGroupLayoutBehavior`

A repeatable group's chrome: rows plus the Add and Remove affordances.

- **bindKey** (`string`): The repeated group's key, as authored.
- **titleText** (`LocalizedText | null`): The group's own live title (Locale, `{{}}`, definition label), or null when it has none.
- **titleHidden** (`boolean`): `labelPosition: 'hidden'` (theme §5.2): draw the title for assistive technology only — it stays in
the accessible markup (a legend keeps naming the fieldset) and leaves the page.
- **headingLevel** (`string`): Heading tag for a row heading at this depth: `'h1'`…`'h6'`, from the host's root level downward.
- **section** (`boolean`): A repeat at the form's root depth — see {@link GroupLayoutBehavior.section}.
- **addLabel** (`LocalizedText`): "Add Employer" — Locale `<key>.addLabel`, else derived from the group label.

##### `renderRows(build: (rows: RepeatGroupRowsPass) => void): void`

Build the rows now and again whenever the count or Remove availability changes. Each pass
renders untracked into its own scope, disposed before the next pass.

##### `addInstance(): void`

Append a row, announce it, and focus into it. No-op while Add is locked.

##### `removeInstance(index: number): void`

Remove row `index`, announce it, and move focus to the nearest surviving row.

##### `bind(refs: RepeatGroupRefs): () => void`

Hides the group while it is not relevant, and the Add control while Add is unavailable.

#### interface `ModalLayoutBehavior`

##### `bindAutoOpen(dialog: HTMLDialogElement, onOpen: () => void): void`

`trigger: "auto"`: keep `dialog` open exactly while the Modal's `when` holds and its page is shown
(Component spec §6.16, §8.1); `onOpen` runs after each automatic open. Call it instead of drawing
a trigger button.

#### interface `PopoverLayoutBehavior`

- **titleResolved** (`LocalizedText`): The popover's accessible name: `title`, else `triggerLabel`, else "Popover".
- **triggerLabelFallback** (`LocalizedText`): Trigger text when no `triggerBind` value is shown: `triggerLabel`, else "Open".

#### type `LocalizedText`

A component string (`$component.<id>.<prop>` Locale string, else the inline prop) that follows the active locale
and `{{}}` values. Write it with `watchText`; `peek()` it only to decide what DOM to build.

```ts
type LocalizedText = ReadonlySignal<string>;
```

## `layoutHostSlice(ctx: RenderContext): LayoutHostSlice`

#### interface `LayoutHostSlice`

Subset of {@link RenderContext} for layout adapters (recursive render + repeat/accordion helpers).

- **headingLevel** (`RenderContext['headingLevel']`): The depth a heading this layout draws over its children sits at — see {@link RenderContext.headingLevel}.

## `writeRichText(el: HTMLElement, text: string | null | undefined, options?: RichTextOptions): void`

Replace `el`'s content with `text` rendered through the core §4.2.1 subset.

Every node is built with `createElement` / `createTextNode` and every author string lands as a text node, so
no path exists from a string to markup except the five constructs the parser recognises.

Elements carry both the Formspec class and the USWDS one (`formspec-rich-list usa-list`), the same
dual-class convention the required marker already uses (`formspec-required usa-label--required`): the design
system styles its class, the default renderer styles its own, and neither adapter needs a seam for the other.

#### interface `RichTextOptions`

- **inline** (`boolean`): The host element's content model forbids block content — a `<label>` or a group's `<legend>`. Paragraphs
and list entries flatten to `<br>`-separated inline runs; the inline marks survive intact (core §4.2.1).
- **interpolate** (`(template: string) => string`): Resolve `{{expression}}` in each parsed leaf. Supply it **with the authored template as `text`**: the
structure then comes from what the author wrote and every interpolated value lands as a text node, so a
respondent's answer containing `**` or `[x](https://evil.test)` can never open a markup boundary
(core §4.2.1, "interpolate, then parse … the markup boundary is what the author wrote"). Omit it when
`text` is already final — a string with no `{{}}` left in it.

## `createSignatureCanvas(config: SignatureCanvasConfig): SignatureCanvasResult`

Create a signature canvas with mouse + touch drawing, DPR-aware scaling,
and ResizeObserver. Dispatches custom events on the provided eventTarget.

Adapters own the surrounding DOM (label, button, error); this utility
owns the canvas behavior.

#### interface `SignatureCanvasConfig`

@filedesc Shared signature canvas drawing utility — used by default and external adapters.

- **height** (`number`): Canvas height in CSS pixels.
- **strokeColor** (`string`): Stroke color for drawing.
- **eventTarget** (`HTMLElement`): Element that receives `formspec-signature-drawn` and `formspec-signature-cleared` events.

#### interface `SignatureCanvasResult`

- **canvas** (`HTMLCanvasElement`): The canvas element — append this to your adapter's DOM.

##### `clear(): void`

Clear the canvas and dispatch `formspec-signature-cleared`.

##### `dispose(): void`

Disconnect the ResizeObserver and clean up.

## `plainText(template: string | null | undefined, interpolate?: (template: string) => string): string`

An authored string as plain text: the structure the author wrote (core §4.2.1 subset) flattened first, the
`{{}}` leaves filled after — so a respondent's value never opens a markup boundary, and no markup reaches an
attribute or a live region.

## `toolText(template: string | null | undefined, max: number, interpolate?: (template: string) => string): string`

{@link plainText} of at most `max` characters for a WebMCP tool attribute (§8.2): text past the cap is cut at a
character boundary and ends in an ellipsis, so the result is never longer than `max`.

## `TOOL_DESCRIPTION_MAX`

§8.2 cap on the form root's `tooldescription`, in characters.

## `TOOL_PARAM_DESCRIPTION_MAX`

§8.2 cap on a control's `toolparamdescription`, in characters.

#### interface `AdapterContext`

Context passed to adapter render functions.

Extended beyond ADR 0046's minimal definition (onDispose only) with
styling helpers that the default adapter needs to reproduce current DOM.
External design-system adapters can ignore all but onDispose.

- **engine** (`IFormEngine`): The rendering engine, when one exists — absent only for the pre-engine skeleton pass
(`rendering/skeleton.ts`), which draws inert placeholder markup before boot. Adapters resolve
renderer chrome (Locale §3.1.10 `$ui.<ChromeStringKey>`) through {@link uiText} with this engine;
`uiText` degrades to the English default when it is absent.

##### `onDispose(fn: () => void): void`

Register a cleanup function called when the component is torn down.

##### `applyCssClass(el: HTMLElement, comp: any): void`

Apply cssClass from a PresentationBlock or comp descriptor to an element.

##### `applyStyle(el: HTMLElement, style: any): void`

Apply inline styles with token resolution to an element.

##### `applyAccessibility(el: HTMLElement, comp: any): void`

Apply accessibility attributes (role, aria-description, aria-live).

##### `applyClassValue(el: HTMLElement, classValue: unknown): void`

Apply a single class value (string or array) to an element's classList.

#### interface `StylesheetLayer`

One layer of an adapter's stylesheet, with a presence probe (ADR 0063 D-4): a page that already loads
this layer itself — a government site pulling USWDS from a CDN — must not receive it a second time.
Before linking, the renderer appends a hidden element carrying `presentWhen.className` to the render
root's tree, reads the computed `presentWhen.property`, and skips this layer when it already equals
`presentWhen.value`.

- **href** (`string`): Absolute URL of this layer's compiled CSS, typically `new URL('./x.css', import.meta.url).href`.

#### interface `RenderAdapter`

A render adapter provides DOM construction functions for component types.
Missing entries fall back to the default adapter.

- **rootClasses** (`readonly string[]`): Classes the render root carries beside `formspec-container`, on the live form and the boot skeleton
alike — the design system's own form class, so its form rules type the whole form without the
adapter's stylesheet re-deriving them (USWDS: `usa-form usa-form--large`). Part of the markup the
components assume, so a derived variant inherits it with them.
- **stylesheets** (`StylesheetLayer[]`): This adapter's stylesheet as ordered layers, least to most specific, each with its own presence probe
(ADR 0063 D-4): a single-sheet adapter declares one layer, the USWDS adapter its design system and its
own rules as two, so a page that already loads USWDS gets only the rules. The renderer links every
layer whose probe does not already match, ref-counted, before any Theme `stylesheets`; hosts never
import adapter CSS themselves.
- **classVocabulary** (`ReadonlySet<string>`): Every CSS class name this adapter's stylesheet selects — generated from the compiled sheet at build
time (ADR 0064 decision 2), never hand-listed. When present, the renderer warns once per (adapter
name, class) on a Theme `cssClass` this set does not contain (theme-spec §2.4/§3.x escape-hatch
ladder). Absent — the default adapter today — means no check runs.

#### type `AdapterRenderFn`

An adapter render function receives a behavior contract and a parent element.
It creates DOM, appends to parent, calls behavior.bind(refs), and registers dispose.

```ts
type AdapterRenderFn = (behavior: B, parent: HTMLElement, actx: AdapterContext) => void;
```

## `uiText(engine: IFormEngine | undefined, key: ChromeStringKey, params?: Record<string, string | number>, fallback?: string): LocalizedText`

Resolve `$ui.<key>` through the active Locale (Locale spec §3.1.10), following a switch like a label
does (`engine.localeSignal`). Precedence: an authored `$ui.<key>` Locale string, else `fallback` — a
site's own design-system default (USWDS's `- Select -`, the default adapter's longer signature-canvas
aria text, ...) — else the shared English default in {@link UI_STRINGS}. `{{$param}}` placeholders are
filled literally from `params`, never FEL: a chrome string carries no other FEL (§3.1.10).

`engine` is `undefined` only during the pre-engine skeleton pass (`AdapterContext.engine`), which draws
inert placeholder markup before boot; the result is then the static fallback/default text.

## `readValidationSummaryRows(host: DisplayHostSlice, comp: ValidationSummaryComp, showFieldErrorsByDefault: boolean): ValidationSummaryRow[]`

The rows a ValidationSummary shows now, reading the signals that change them — call it inside the render
effect. The selection, gating, wording and links are the shared reader's (`@formspec-org/layout`); this
host supplies the latest submit, the touch gate, the live report, each field's live label and control id,
and — the one thing only a renderer knows — whether a jump can land in its DOM.

## `watchText(actx: Pick<AdapterContext, 'onDispose'>, text: ReadonlySignal<string>, write: (value: string) => void): void`

Call `write` with `text` now and whenever it changes (locale switch, `{{}}` values). The effect is disposed with
the component's render scope, so a repeat row's strings go away with the row.

## `widthStopClass(prefix: string, width: string | undefined): string`

`<prefix>--<stop>` for a recognized `widgetConfig.width` (theme §4.2), leading-space-prefixed so it
appends onto an existing class string; `''` when `width` is absent or not one of the seven stops. A
design system names its own prefix (`formspec-input`, `usa-input`) but the stop vocabulary — and
which values count as "recognized" — is one closed set, `@formspec-org/types`' `WIDTH_STOPS`, so no
adapter can drift onto a different set of names.

## `useCheckboxGroup(ctx: BehaviorContext, comp: any): CheckboxGroupBehavior`

## `useDataTable(ctx: BehaviorContext, comp: any): DataTableBehavior`

## `useDatePicker(ctx: BehaviorContext, comp: any): DatePickerBehavior`

## `useFileUpload(ctx: BehaviorContext, comp: any): FileUploadBehavior`

## `useMoneyInput(ctx: BehaviorContext, comp: any): MoneyInputBehavior`

## `useNumberInput(ctx: BehaviorContext, comp: any): NumberInputBehavior`

## `useRadioGroup(ctx: BehaviorContext, comp: any): RadioGroupBehavior`

## `useRating(ctx: BehaviorContext, comp: any): RatingBehavior`

## `bindSelectCombobox(ctx: BehaviorContext, opts: SelectComboboxBindOpts, refs: FieldRefs): () => void`

#### interface `SelectComboboxBindOpts`

- **fieldPath**: `string`
- **dataType**: `string`
- **multiple**: `boolean`
- **searchable**: `boolean`
- **clearable**: `boolean`
- **placeholder**: `string`
- **vm**: `FieldViewModel | undefined`
- **labelText**: `string`
- **presentation**: `ResolvedPresentationBlock`
- **getOptions**: `() => ReadonlyArray<{
        value: string;
        label: string;
        keywords?: string[];
    }>`

## `useSelect(ctx: BehaviorContext, comp: any): SelectBehavior`

## `readRegistryMetadata(entry: RegistryEntry | undefined): Record<string, unknown>`

Registry entry metadata is an open object in schema; narrow for behavior reads.

## `readRegistryConstraints(entry: RegistryEntry | undefined): Record<string, unknown>`

## `resolveFieldPath(bind: string, prefix: string): string`

Build full field path from bind key and prefix.

## `isControlFocused(control: HTMLElement): boolean`

Read focus from the document or shadow root that owns the control.

## `toFieldId(fieldPath: string): string`

Convert a dotted field path to a DOM-safe element ID.

## `resolveAndStripTokens(block: PresentationBlock, resolveToken: (v: any) => any, comp?: any): ResolvedPresentationBlock`

Pre-resolve all $token. references in a PresentationBlock.
Adapters receive concrete values only — no token resolution needed.

## `resolveFieldText(item: {
    hint?: string | null;
    description?: string | null;
} | null | undefined, vm: FieldViewModel | undefined): {
    hint: string | null;
    description: string | null;
}`

Initial hint/description text for a field: the view model's Locale-resolved, `{{}}`-interpolated
strings, or the raw item strings when no view model exists. Read untracked: behaviors are created
inside render effects (repeat lists), where a tracked read would re-render the whole list whenever
an interpolated value changed. {@link bindSharedFieldEffects} keeps the DOM text current.

## `fieldOptions(ctx: BehaviorContext, fieldPath: string, vm: FieldViewModel | undefined, item: {
    options?: unknown[];
} | null | undefined): {
    options: () => any[];
    remoteOptionsState: {
        loading: boolean;
        error: string | null;
    };
}`

A choice field's options, and the re-render that follows them. The engine's view model resolves each
option label through the Locale cascade (field key, `$optionSet`, inline label — Locale §3.1) and follows
a locale switch and a remote load alike; adapters draw options once, so any change re-renders the field.
Without a view model (a bind the engine does not know), the raw options stand.

## `warnIfIncompatible(componentType: string, dataType: string, options?: {
    multiple?: boolean;
}): void`

Warn if the component type is incompatible with the item's dataType.

## `markFieldTouched(ctx: BehaviorContext, fieldPath: string): void`

Mark `fieldPath` touched once by the respondent's interaction: its validation shows from now on (see the
touched-tracking note in {@link bindSharedFieldEffects}). Does nothing for a field the respondent cannot
change: read-only, including calculated (read-only through its `calculate` bind). Its validation shows after an
explicit pass over all fields: submit, a wizard step (Core §5.5). Protected needs no case: a non-relevant field
renders inert here and cannot take focus.

## `bindSharedFieldEffects(ctx: BehaviorContext, fieldPath: string, vm: FieldViewModel | undefined, labelText: string, refs: FieldRefs, presentation?: ResolvedPresentationBlock): Array<() => void>`

Wire the shared reactive effects that all field behaviors need:
required indicator, validation display, readonly, relevance, touched tracking.

Returns an array of dispose functions.

## `useSignature(ctx: BehaviorContext, comp: any): SignatureBehavior`

## `useSlider(ctx: BehaviorContext, comp: any): SliderBehavior`

## `useTabs(ctx: BehaviorContext, comp: TabsComponentDescriptor): TabsBehavior`

#### type `TabsPlacement`

```ts
type TabsPlacement = 'top' | 'bottom' | 'left' | 'right';
```

#### type `TabsComponentDescriptor`

```ts
type TabsComponentDescriptor = ComponentDescriptor & {
    children?: ComponentDescriptor[];
    tabLabels?: string[];
    placement?: TabsPlacement;
    defaultTab?: number;
};
```

## `useTextInput(ctx: BehaviorContext, comp: TextInputComp): TextInputBehavior`

#### type `TextInputComp`

Field bind and TextInput props are spread onto {@link ComponentDescriptor} at render time.

```ts
type TextInputComp = ComponentDescriptor & {
    bind: string;
    placeholder?: string;
    inputMode?: string;
    maxLines?: number;
    prefix?: string;
    suffix?: string;
    width?: WidthStop;
};
```

## `useToggle(ctx: BehaviorContext, comp: any): ToggleBehavior`

#### interface `ResolvedPresentationBlock`

- **requiredIndicator** (`'marker' | 'none'`): Theme `requiredIndicator` (§5.2): `'none'` hides the visible required marker; `aria-required` is unaffected.

#### interface `FieldRefs`

- **onValidationChange** (`(hasError: boolean, message: string) => void`): Called by bind() when validation state changes. Adapters use this to toggle error classes.
- **skipSharedReadonlyControl** (`boolean`): When true, {@link bindSharedFieldEffects} does not set `readOnly` on the control (combobox manages it).
- **skipAriaDescribedBy** (`boolean`): When true, {@link bindSharedFieldEffects} sets `aria-describedby` on `refs.control` (group container) instead of the inner input.
- **valueIO** (`{
        element: HTMLInputElement;
        write: (value: string) => void;
    }`): Adapter-owned value carrier when the visible control is not the value element (USWDS date picker:
hidden ISO input + `setCalendarValue`). Defaults to `control` when absent.

#### interface `FieldBehavior`

- **vm** (`FieldViewModel`): FieldViewModel for reactive locale-resolved state. When present, bind() uses VM signals.
- **widgetClassSlots** (`{
        root?: unknown;
        label?: unknown;
        control?: unknown;
        hint?: unknown;
        error?: unknown;
    }`): Widget class slots from theme widgetConfig x-classes.
Used by the default adapter for slot-level class injection.
Custom adapters can ignore this.
- **compOverrides** (`ComponentPresentationOverrides`): Component-level style/class/accessibility overrides from the component descriptor.
Used by the default adapter to apply comp-level overrides.
Custom adapters can ignore this — they own their own styling.

##### `options(): ReadonlyArray<{
        value: string;
        label: string;
        keywords?: string[];
    }>`

##### `setValue(val: unknown): void`

##### `touch(): void`

##### `bind(refs: FieldRefs): () => void`

#### interface `RadioGroupBehavior`

- **groupRole**: `'radiogroup'`
- **inputName**: `string`
- **orientation?**: `string`

#### interface `CheckboxGroupBehavior`

##### `setValue(val: string[]): void`

#### interface `SelectBehavior`

- **searchable** (`boolean`): Combobox with optional filter (native &lt;select&gt; when false and not multiple).
- **multiple** (`boolean`): Multi-value combobox; use with multiChoice fields.
- **width** (`WidthStop`): Theme `widgetConfig.width` (theme §4.2 Width Stops): planner-carried, an adapter maps it to its own class.

#### interface `ToggleBehavior`

- **onLabel?**: `string`
- **offLabel?**: `string`

#### interface `TextInputBehavior`

- **maxLength** (`number`): Theme `widgetConfig.maxLength` (theme §4.2): character limit, rendered with a remaining-count display.
- **prefix** (`string`): Display-only text before/after the input: component prop, else definition item `prefix`/`suffix`.
- **width** (`WidthStop`): Theme `widgetConfig.width` (theme §4.2 Width Stops): planner-carried, an adapter maps it to its own class.

#### interface `NumberInputBehavior`

- **prefix** (`string`): Display-only text before/after the input (definition item `prefix`/`suffix`, core §4.2.3).
- **width** (`WidthStop`): Theme `widgetConfig.width` (theme §4.2 Width Stops): planner-carried, an adapter maps it to its own class.

##### `stepBy(direction: -1 | 1): void`

#### interface `DatePickerBehavior`

- **width** (`WidthStop`): Theme `widgetConfig.width` (theme §4.2 Width Stops): planner-carried, an adapter maps it to its own class.

#### interface `MoneyInputBehavior`

- **width** (`WidthStop`): Theme `widgetConfig.width` (theme §4.2 Width Stops): planner-carried, an adapter maps it to its own class.

#### interface `SliderBehavior`

- **min?**: `number`
- **max?**: `number`
- **step?**: `number`
- **showTicks**: `boolean`
- **showValue**: `boolean`

#### interface `RatingBehavior`

##### `setValue(value: number): void`

#### interface `FileUploadBehavior`

##### `files(): ReadonlyArray<{
        name: string;
        size: number;
        type: string;
    }>`

Reactive snapshot of currently selected files.

##### `removeFile(index: number): void`

Remove a file by index (multi-file mode accumulates).

##### `clearFiles(): void`

Clear all selected files.

#### interface `SignatureBehavior`

- **height**: `number`
- **strokeColor**: `string`

#### interface `DataTableRefs`

- **root**: `HTMLElement`
- **table**: `HTMLTableElement`
- **tbody**: `HTMLElement`

#### interface `DataTableBehavior`

- **headers** (`ReadonlyArray<import('../adapters/layout-behaviors').LocalizedText>`): One localized header per column: follows the active locale; read it in effects, never while building rows.
- **relevant** (`ReadonlySignal<boolean>`): False while the bound group is not relevant: hide the whole table.
- **canAdd** (`ReadonlySignal<boolean>`): False at `maxRepeat` or when `allowAdd` is false: hide Add; `addInstance` is a no-op.
- **canRemove** (`ReadonlySignal<boolean>`): False at or below `minRepeat` or when `allowRemove` is false: omit Remove; `removeInstance` is a no-op.

##### `addInstance(): void`

##### `removeInstance(index: number): void`

##### `bind(refs: DataTableRefs): () => void`

#### interface `WizardSidenavItemRefs`

Sidenav item refs for reactive class/text updates without DOM rebuilds.

- **item**: `HTMLElement`
- **button**: `HTMLButtonElement`
- **circle**: `HTMLElement`

#### interface `WizardProgressItemRefs`

Progress indicator refs for reactive class updates without DOM rebuilds.

- **indicator**: `HTMLElement`
- **label?**: `HTMLElement`

#### interface `WizardRefs`

- **stepIndicator** (`HTMLElement`): Visible “Step N of M” line (matches React Wizard).
- **announcer** (`HTMLElement`): Polite live region for step changes.
- **sidenavItems** (`WizardSidenavItemRefs[]`): Sidenav items built once by the adapter; bind() toggles classes/text.
- **progressItems** (`WizardProgressItemRefs[]`): Progress indicators built once by the adapter; bind() toggles classes.
- **onStepChange** (`(stepIndex: number, totalSteps: number) => void`): Callback invoked whenever the active step changes.

#### interface `WizardBehavior`

- **steps** (`ReadonlyArray<{
        id: string;
        title: import('../adapters/layout-behaviors').LocalizedText;
    }>`): Each step, with its planned title live: a group's label, a chrome key, or the authored title; empty when none.
- **activeStepTitle** (`import('../adapters/layout-behaviors').LocalizedText`): The step being shown, by the same rule — for chrome that names only the active one.
- **headingLevel** (`string`): Heading tag for a step's heading, `'h1'`…`'h6'`: the wizard's own depth, where each step's Section
would have drawn its title — the step's content sits one deeper.

##### `stepTitle(index: number): import('../adapters/layout-behaviors').LocalizedText`

A step's heading: its authored title, else the renderer's own numbering (Locale §3.1.10
`$ui.wizard.stepTitle`). Live, so a locale switch renames every step.

##### `activeStep(): number`

##### `totalSteps(): number`

##### `canGoNext(): boolean`

##### `canGoPrev(): boolean`

##### `goNext(): void`

##### `goPrev(): void`

##### `goToStep(index: number): void`

##### `renderStep(index: number, parent: HTMLElement): void`

##### `bind(refs: WizardRefs): () => void`

#### interface `TabsRefs`

- **onTabChange** (`(tabIndex: number) => void`): Callback invoked whenever the active tab changes.

#### interface `TabsBehavior`

- **tabLabels** (`ReadonlyArray<import('../adapters/layout-behaviors').LocalizedText>`): One label per tab: follows the active locale; write it with `watchText`.

##### `activeTab(): number`

##### `setActiveTab(index: number): void`

##### `renderTab(index: number, parent: HTMLElement): void`

##### `bind(refs: TabsRefs): () => void`

#### interface `BehaviorContext`

Context passed to behavior hooks. Subset of RenderContext
focused on what behaviors actually need.

- **fieldHelp** (`(fieldPath: string) => readonly FieldHelpReference[]`): Human-facing References bound to `fieldPath`, in presentation order (References spec §7).
- **announceAssistFill** (`(label: string) => void`): Tell the respondent the assistant filled the field with this plain-text label (assist-spec §8). The host
batches every call in one frame into a single live-region message; absent, the write is silent.
- **headingLevel** (`number`): The depth a heading this component draws sits at, 1–6 — see `RenderContext.headingLevel`.
- **getFieldVM** (`(fieldPath: string) => FieldViewModel | undefined`): Resolve the FieldViewModel for a component's bound field. Returns undefined if no VM exists.
- **isDeclarativeToolForm** (`boolean`): Whether the render root is the opt-in declarative WebMCP `<form>` (assist-spec §8.2), not the default `<div>`.

## `useWizard(ctx: BehaviorContext, comp: any): WizardBehavior`

## `HeadingPlugin: ComponentPlugin`

Renders an `<h1>`-`<h6>` heading; reactive when `bind` is set.

## `TextPlugin: ComponentPlugin`

Renders body text or markdown; reactive when `bind` is set.

## `CardPlugin: ComponentPlugin`

Renders a card container with optional title, subtitle, and children.

## `AlertPlugin: ComponentPlugin`

Renders an alert with optional dismiss control.

## `BadgePlugin: ComponentPlugin`

Renders an inline badge.

## `ProgressBarPlugin: ComponentPlugin`

Renders a `<progress>` bar with optional percent label.

## `SummaryPlugin: ComponentPlugin`

Renders a definition list summary of bound values.

## `ValidationSummaryPlugin: ComponentPlugin`

Renders validation messages with optional jump links.

## `HiddenPlugin: ComponentPlugin`

Theme §4.2 `Hidden`: a field whose value the form carries but the page never shows — row data other
questions read (`{{$payerName}}`), a value the Response must keep, a calculated field with no display.

It emits no DOM at all, not even `<input type="hidden">`. The Response is assembled from engine state,
never from the page, so a hidden control would carry nothing; an empty node would only add a focus,
label-association and flex-gap surface to every consumer. Adapter-agnostic by construction: there is no
markup for a design system to own, so this is a plugin rather than a per-adapter render.

## `registerDefaultComponents(): void`

Registers the built-in component plugins — layout, input, display, interactive, special, and the
`Hidden` presentation widget — with the global registry. The list below is the inventory.
Wizard behavior is driven by formPresentation.pageMode, not a component plugin.

## `makeInputPlugin(type: string, useBehavior: InputBehaviorHook): ComponentPlugin`

Builds a {@link ComponentPlugin} that runs `useBehavior` then the active adapter for `type`.

#### type `InputBehaviorHook`

```ts
type InputBehaviorHook = (ctx: BehaviorContext, comp: any) => FieldBehavior;
```

## `InputPlugins: ComponentPlugin[]`

All 12 built-in input component plugins, exported as a single array for bulk registration.

## `getActionButtonActionRef(button: HTMLButtonElement): string | undefined`

Read the exact authored or injected `actionRef` bound to a rendered ActionButton.

## `TabsPlugin: ComponentPlugin`

Renders a tabbed interface via the behavior-adapter pipeline.

## `ActionButtonPlugin: ComponentPlugin`

Renders an action button by resolving actionRef through the host Action registry.

## `buildSectionBehavior(comp: any, ctx: RenderContext): SectionLayoutBehavior`

## `buildStackBehavior(comp: any, ctx: RenderContext): StackLayoutBehavior`

## `buildGridBehavior(comp: any, ctx: RenderContext): GridLayoutBehavior`

## `buildDividerBehavior(comp: any, ctx: RenderContext): DividerLayoutBehavior`

## `buildCollapsibleBehavior(comp: any, ctx: RenderContext): CollapsibleLayoutBehavior`

## `buildPanelBehavior(comp: any, ctx: RenderContext): PanelLayoutBehavior`

## `buildAccordionBehavior(comp: any, ctx: RenderContext): AccordionLayoutBehavior`

## `buildModalBehavior(comp: any, ctx: RenderContext): ModalLayoutBehavior`

## `buildPopoverBehavior(comp: any, ctx: RenderContext): PopoverLayoutBehavior`

## `resolveCompText(ctx: Pick<RenderContext, 'engine' | 'prefix'>, comp: {
    id?: string;
}, prop: string, fallback: string): string`

Resolve a component string via the `$component.<id>.<prop>` Locale key, falling back to inline.
Locale §3.3.2: `{{}}` evaluates in form scope, or inside a repeat in the innermost repeat instance
scope. The engine scopes by Item path (the Item's parent), so address the component as a child
of that instance.

## `compText(ctx: Pick<RenderContext, 'engine' | 'prefix'>, comp: {
    id?: string;
}, prop: string, fallback: string | (() => string)): ReadonlySignal<string>`

{@link resolveCompText} as a signal: it recomputes on a locale switch, a Locale Document load, or a change to a
value its `{{}}` reads. Read it in an effect (adapters: `watchText`), never while rendering rows, so a
string change rewrites text in place instead of re-rendering the list around it.

## `plannedTitle(ctx: Pick<RenderContext, 'engine' | 'prefix'>, comp: {
    id?: string;
    title?: unknown;
    titleBind?: unknown;
    titleLocaleKey?: unknown;
    titleIndex?: unknown;
    props?: Record<string, unknown>;
}): ReadonlySignal<string>`

The live title of a node the planner titled: a page made from a group is titled by that group's label
(`titleBind`, so a Locale's `<key>.label` and a `{{}}` reach it); a page nobody authored by its `$ui`
locale key (`titleLocaleKey`); anything else by its `$component.<id>.title` string, else the inline title.
A node arrives either flattened (`comp.title`) or as a layout node (`comp.props.title`).

## `runLayoutAdapter(type: string, behavior: T, parent: HTMLElement, ctx: RenderContext): void`

## `makeLayoutPlugin(type: string, buildBehavior: LayoutBehaviorBuilder): ComponentPlugin`

Builds a {@link ComponentPlugin} that materializes layout behavior then delegates to the adapter.

#### type `LayoutBehaviorBuilder`

```ts
type LayoutBehaviorBuilder = (comp: any, ctx: RenderContext) => unknown;
```

## `LayoutPlugins: ComponentPlugin[]`

Built-in layout component plugins, exported as a single array for bulk registration.

## `ConditionalGroupPlugin: ComponentPlugin`

Renders a wrapper for conditional (relevance-gated) content.

## `DataTablePlugin: ComponentPlugin`

Renders a data-bound editable table for a repeat group.

## `focusFirstIn(container: HTMLElement): HTMLElement`

Focus the first focusable descendant, or the element itself. Returns the focused element.

## `FOCUSABLE_SELECTOR`

Selector matching keyboard-focusable elements.

#### class `FormspecRender`

`<formspec-render>` custom element -- the entry point for rendering a
Formspec form in the browser.

Orchestrates the full rendering pipeline:
- Accepts a definition, optional component document, and optional theme document.
- Creates and manages a {@link FormEngine} instance for reactive form state.
- Builds the DOM by walking the component tree (or falling back to definition items).
- Applies the 5-level theme cascade, token resolution, responsive breakpoints,
  and accessibility attributes.
- Manages ref-counted stylesheet injection, signal-driven DOM updates, and
  cleanup of effects and event listeners on disconnect.
- Supports replay, diagnostics snapshots, and runtime context injection.
- Opt-in declarative WebMCP tool (assist-spec §8.2): with a `tool-name` attribute the render root is a
  native `<form toolname tooldescription>`; named controls always carry `toolparamdescription`.

##### `constructor()`

- **_definition** (`FormDefinition | null`): @internal
- **_componentDocument** (`ComponentDocument | null`): @internal
- **_componentGraph** (`ComponentGraphProjectionContext | null`): @internal
- **_hostEvidence** (`LayoutHostEvidence | null`): @internal
- **_themeDocument** (`ThemeDocument | null`): @internal
- **_adapter** (`string | null`): @internal
- **_responseActionsDocument** (`ResponseActionsDocument | null`): @internal
- **_responseActionInvoker** (`ResponseActionInvoker | null`): @internal
- **_registryEntries** (`Map<string, RegistryEntry>`): @internal
- **engine** (`IFormEngine | null`): @internal
- **cleanupFns** (`Array<() => void>`): @internal
- **stylesheetHrefs** (`string[]`): @internal
- **stylesheetRoot** (`Document | ShadowRoot | null`): @internal
- **touchedFields** (`Set<string>`): Fields the user has interacted with (blur). Validation errors are hidden until touched.
- **touchedVersion** (`import("@preact/signals-core").Signal<number>`): Incremented when touched state changes so error-display effects can react.
- **_screenerCompleted** (`boolean`): Whether the screener has been completed (route selected).
- **_screenerRoute** (`ScreenerRoute | null`): The route selected by the screener, if any.
- **_screenerDocument** (`ScreenerDocument | null`): Standalone Screener Document.
- **_referencesDocuments** (`ReferencesDocumentLike[]`): @internal
- **_submitPendingSignal** (`import("@preact/signals-core").Signal<boolean>`): Shared pending state for submit flows (e.g. async host submits).
- **resolveToken** (`(val: unknown) => unknown`): @internal
- **resolveItemPresentation** (`(itemDesc: ItemDescriptor) => PresentationBlock`): @internal
- **applyStyle** (`(el: HTMLElement, style: Record<string, string | number> | undefined) => void`): @internal
- **applyCssClass** (`(el: HTMLElement, comp: ComponentPresentationSource) => void`): @internal
- **applyClassValue** (`(el: HTMLElement, classValue: unknown) => void`): @internal
- **resolveWidgetClassSlots** (`(presentation: PresentationBlock) => {
        root?: unknown;
        label?: unknown;
        control?: unknown;
        hint?: unknown;
        error?: unknown;
    }`): @internal
- **applyAccessibility** (`(el: HTMLElement, comp: ComponentPresentationSource) => void`): @internal
- **(set) screenerSeedAnswers** (`FormDataRecord | null | undefined`): Optional: only screener keys when you have no full `data` blob. Prefer {@link initialData}
with the same shape as `response.data` so screener + main form hydrate in one step.
- **(set) initialData** (`FormDataRecord | null | undefined`): Full Formspec response `data` (same object you would pass to engine hydration). Set
{@link screenerDocument} first when the payload includes screener keys. Set **before**
{@link definition} on a new element. Set {@link screenerDocument} first so screener keys in
`data` are split out for the gate; the rest is applied to the engine.
- **(set) definition** (`FormDefinition`): Set the form definition. Creates a new {@link FormEngine} instance and
schedules a re-render. Throws if engine initialization fails.
- **(get) definition** (`FormDefinition | null`): The currently loaded form definition object.
- **(set) componentDocument** (`ComponentDocument | null`): Set the component document (component tree, custom components, tokens,
breakpoints). Schedules a re-render.
- **(get) componentDocument** (`ComponentDocument | null`): The currently loaded component document.
- **(set) componentGraph** (`ComponentGraphProjectionContext | null | undefined`): Host-supplied, AppGraphValidator-backed Component graph projection context.
The renderer consumes this only as inert identity metadata.
- **(get) componentGraph** (`ComponentGraphProjectionContext | null`): The currently loaded Component graph projection context, if any.
- **(set) hostEvidence** (`LayoutHostEvidence | null | undefined`): Host-supplied AppGraphValidator-backed projection evidence.
The renderer forwards this to layout planning only; it does not validate,
fetch, apply ARIA, or infer hidden-state runtime behavior from it.
- **(get) hostEvidence** (`LayoutHostEvidence | null`): The currently loaded host projection evidence, if any.
- **(set) responseActionsDocument** (`ResponseActionsDocument | null | undefined`): Set the Response Actions document used by ActionButton actionRef resolution.
- **(get) responseActionsDocument** (`ResponseActionsDocument | null`): The currently loaded Response Actions document, or null if none is loaded.
- **(set) responseActionInvoker** (`ResponseActionInvoker | null | undefined`): Set a host-provided Response Actions invocation hook. Defaults to the built-in engine path.
- **(get) responseActionInvoker** (`ResponseActionInvoker | null`): The host-provided Response Actions invocation hook, or null when using the built-in engine path.
- **(set) themeDocument** (`ThemeDocument | null`): Set the theme document. The theme names the adapter it was written for;
setting it relinks adapter + theme stylesheets and schedules a re-render.
- **(get) themeDocument** (`ThemeDocument | null`): The currently loaded theme document, or `null` if none.
- **(set) headingLevel** (`number`): The heading depth of the form's own divisions — one below the heading the page places above the form,
so a screen reader's heading outline runs unbroken from the page into the form. `2` under a page whose
`h1` titles the form; the default, `3`, suits a form under a page's own `h2`. Each titled group puts its
children one level deeper; the level the sections take is what makes them sections. Attribute
`heading-level` sets it too.
- **(get) rootHeadingLevel** (`number`): @internal The depth the form's sections render at — {@link headingLevel}, as the render host reads it.
- **(set) adapter** (`string | null`): Host override of the render adapter for this element only — outranks the theme's `adapter`.
- **(get) adapter** (`string | null`): The element-level adapter override, or `null` when the theme or host default decides.
- **(get) resolvedAdapterName** (`string`): The adapter actually rendering this element: override → theme `adapter` → host default → `'default'`.
- **(get) showSubmit** (`boolean`): Whether to auto-inject an ActionButton into the layout plan. Defaults to true.
- **(get) showValidationSummary** (`boolean`): Whether to open the form with a validation summary — the latest submit's findings, each a link to its
field — when the documents place none (attribute `show-validation-summary`). Off by default: a
Component document decides where a summary goes; this is for a form rendered from its Definition alone.
- **(set) screenerDocument** (`ScreenerDocument | null`): Set the standalone Screener Document.
- **(get) registryEntries** (`Map<string, RegistryEntry>`): The current registry entry lookup (extension name → entry).
- **(set) localeDocuments** (`LocaleDocument | LocaleDocument[]`): Load one or more locale documents into the engine. If the engine
hasn't been created yet (no definition set), the documents are
buffered and applied when the engine boots.

Set **after** `definition` for immediate loading, or before if
pre-loading locale bundles before the form definition arrives.
- **(set) locale** (`string`): Set the active locale code. Updates the engine locale if available,
and sets `lang` and `dir` attributes for accessibility and RTL support.

If the engine hasn't been created yet, the locale code is buffered
and applied when the engine boots.
- **(get) locale** (`string`): The currently active locale code, or empty string if none set.
- **(set) referencesDocuments** (`ReferencesDocumentLike | ReferencesDocumentLike[] | null`): Load one or more References Documents (References spec §4). Human-audience entries bound to a field or
group render as that item's help link; agent-audience entries are never rendered.

Documents whose `targetDefinition.url` does not match the loaded Definition are refused with an error
(§4.3) — a References Document written for another form must not silently attach to this one.
- **resolveFieldHelp** (`(fieldPath: string) => readonly FieldHelpReference[]`): Human-facing References bound to `fieldPath`, across every loaded document, in presentation order.
`@formspec-org/layout` owns the rule so React and this renderer surface the same set.
- **findItemByKey** (`(key: string, items?: FormItem[]) => FormItem | null`): @internal

##### `attributeChangedCallback(name: string): void`

##### `isDeclarativeToolForm(): boolean`

Whether the render root is the opt-in declarative WebMCP `<form>` (assist-spec §8.2), not the default `<div>`.

##### `classifyScreenerRoute(route: ScreenerRoute | null | undefined): ScreenerRouteType`

@internal

##### `getScreenerState(): ScreenerStateSnapshot`

Returns the current screener completion + routing state.

##### `emitScreenerStateChange(reason: string, answers?: FormDataRecord): void`

@internal

##### `scheduleRender(): void`

@internal

##### `adapterStylesheets(): StylesheetLayer[]`

@internal Styling host seam — the resolved adapter's design-system CSS. Empty until a theme or a
definition arrives: on connect the adapter is only ever the fallback, and linking its skin then
costs a request the theme's adapter immediately replaces.

##### `adapterClassVocabulary(): ReadonlySet<string> | undefined`

@internal Styling host seam — the resolved adapter's declared class vocabulary, if it has one.

##### `connectedCallback(): void`

Custom element lifecycle callback. Links the stylesheets the resolved
adapter needs so a host never imports renderer or adapter CSS itself.

##### `getEngine(): IFormEngine | null`

Return the underlying {@link FormEngine} instance, or `null` if no
definition has been set yet. Useful for direct engine access in tests
or advanced integrations.

##### `getDiagnosticsSnapshot(options?: {
        profile?: 'live' | 'on-submit' | 'on-demand' | 'off';
    }): import("@formspec-org/engine").FormEngineDiagnosticsSnapshot | null`

Capture a diagnostics snapshot from the engine, including current signal
values, validation state, and repeat counts.

##### `applyReplayEvent(event: EngineReplayEvent): import("@formspec-org/engine").EngineReplayApplyResult`

Apply a single replay event (e.g. `setValue`, `addRepeat`) to the engine.

##### `replay(events: EngineReplayEvent[], options?: {
        stopOnError?: boolean;
    }): import("@formspec-org/engine").EngineReplayResult | {
        applied: number;
        results: never[];
        errors: {
            index: number;
            event: null;
            error: string;
        }[];
    }`

Replay a sequence of events against the engine in order.

##### `setRuntimeContext(context: Record<string, unknown>): void`

Inject a runtime context (e.g. `now`, user metadata) into the engine.

##### `touchAllFields(): void`

Mark all registered fields as touched so validation errors become visible.

##### `submit(options?: SubmitOptions): SubmitDetail | null`

Build a submit payload and validation report from the current form state.
Optionally dispatches `formspec-submit` with `{ response, validationReport }`.

##### `resolveActionRef(actionRef: string, nodeId?: string): import("@formspec-org/engine").ActionResolution`

Resolve an ActionButton actionRef against the loaded Response Actions document.

##### `invokeAction(actionRef: string, nodeId?: string): SubmitDetail | Promise<SubmitDetail | null> | null`

Invoke a resolved Action and dispatch declared hostEvent effects.

##### `resolveValidationTarget(resultOrPath: string | ValidationResult): import("./hub-types").ValidationTargetMetadata`

Resolve a validation result/path to a navigation target with metadata.

##### `setSubmitPending(pending: boolean): void`

Toggle shared submit pending state and emit `formspec-submit-pending-change`
whenever the value changes.

##### `isSubmitPending(): boolean`

Returns the current shared submit pending state.

##### `goToWizardStep(index: number): boolean`

Programmatically navigate to a wizard step in the first rendered wizard.

##### `focusField(path: string): boolean`

Reveal and focus a field by bind path.

##### `getEffectiveTheme(): ThemeDocument`

@internal

##### `render(): void`

Perform a full synchronous render of the form.

##### `getScreenerRoute(): ScreenerRoute | null`

Returns the screener route selected during the screening phase, or null.

##### `skipScreener(): void`

Programmatically skip the screener and proceed to the main form.

##### `restartScreener(): void`

Return to the screener from the main form.

##### `announceAssistFill(label: string): void`

Announce assistant-written fields (assist-spec §8): every label handed in during one frame becomes a single
"{labels} filled by your assistant" message — a `bulkSet` reads as one sentence, not one per field. The
region sits beside the render root, created once, so it is already in the tree when its text changes.

##### `disconnectedCallback(): void`

Custom element lifecycle callback. Disposes all signal effects,
decrements stylesheet ref-counts, tears down breakpoint listeners,
and removes the root container.

## `formatMoney(moneyVal: {
    amount: any;
    currency?: string;
} | null | undefined, locale?: string): string`

Format a Formspec money value `{amount, currency}` as a localized currency string.
Returns `''` when the amount is missing or not a finite number.

## `formatBytes(bytes: number): string`

Format a byte count into a human-readable string (KB, MB, GB).

## `HOST_CONFIG_ID`

Ids of the two inline `<script>` blocks the page builder writes and {@link bootHost} reads.

## `HOST_WASM_ID`

## `HOST_STATE_ATTRIBUTE`

Set on `<html>` once the form is drawn (`ready`) or could not be (`error`).

#### interface `HostReceipt`

The receipt page printed after the form (ADR 0166 §2): what was accepted, and how to check this document.

- **facts** (`Array<{
        label: string;
        value: string;
    }>`): Label and value pairs, shown as a definition list.
- **verify** (`string`): Plain-language instructions for checking the printed document.

#### interface `HostDocuments`

The pinned documents a page is built from (ADR 0166 §1). Nothing else shapes the render.

- **locales** (`LocaleDocument[]`): Every pinned Locale; `locale` picks the active one.
- **locale** (`string`): The Locale code to show; the Definition's own wording when absent.
- **initialData** (`FormDataRecord | null`): A Response's `data` to show filled in.
- **readOnly** (`boolean`): Print mode: every page of the form shown at once, controls read-only, navigation hidden, and the
`receipt` page after the form. The page Gotenberg turns into the receipt PDF.

## `renderHostPage(documents: HostDocuments): string`

The host page for `documents`: a complete HTML document that draws `<formspec-render>` from the pinned
Definition, Theme and Locales, and makes no request. The same page serves `walk serve` and the PDF
renderer. `<html data-formspec-host>` becomes `ready` once the form is drawn, or `error` with the
reason in `window.__formspecHost.error`.

## `HOST_CSP`

The page's content security policy: nothing loads from anywhere. Scripts and styles are the inline ones above;
`wasm-unsafe-eval` lets the engine's inline wasm start; `data:` images are the form's own (a drawn signature).
A Theme stylesheet URL, a Definition's remote data source or remote options are refused by the browser itself.

## `mountHost(documents: HostDocuments, runtime: HostRuntime, container?: HTMLElement, timeoutMs?: number): Promise<FormspecRender>`

Mount `<formspec-render>` in `container` from `documents` and resolve once it has drawn.

Self-contained: the engine is started from `runtime.wasmBytes`, so no request is made. The element
links its stylesheets only when the page lacks them; the page builder inlines both.

## `freezeControls(root: ParentNode): void`

Print mode (`readOnly`): the respondent's answers stay visible but nothing can change. Text-like
controls become read-only and announce it; choices, selects and file controls, which have no read-only
state, are disabled. The page's print stylesheet shows every page and hides navigation.

## `bootHost(root?: Document): Promise<void>`

Read the page's inline config and `.wasm`, mount, and report on `<html>` and `window.__formspecHost`.

## `HOST_ADAPTERS: readonly string[]`

The render adapters the host registers. A Theme naming another is refused, not silently drawn with this one.

#### interface `HostRuntime`

What the page supplies because it has no network: the engine's runtime `.wasm` bytes.

- **wasmBytes**: `BufferSource`

#### interface `ComponentAccessibility`

Accessibility block on a component or layout node.

- **role?**: `string`
- **description?**: `string`
- **liveRegion?**: `string`
- **ariaDescription?**: `string`

#### interface `ComponentPresentationSource`

Presentation fields read by styling helpers (component doc or synthesized planner comp).

- **cssClass?**: `string | string[]`
- **style?**: `Record<string, string | number>`
- **accessibility?**: `ComponentAccessibility`

#### interface `SubmitDetail`

- **response**: `FormResponse`
- **validationReport**: `ValidationReport | null`

#### interface `ComponentPresentationOverrides`

Component-level style/class/accessibility overrides on behavior objects.

- **cssClass?**: `string | string[]`
- **style?**: `Record<string, string | number>`
- **accessibility?**: `LayoutNode['accessibility']`

#### interface `ValidationTargetMetadata`

Metadata describing where a validation result points and whether it is jumpable.

- **path**: `string`
- **label**: `string`
- **formLevel**: `boolean`
- **jumpable**: `boolean`
- **fieldElement?**: `HTMLElement | null`

#### interface `RenderHost`

Interface for what emitNode/renderActualComponent need from {@link FormspecRender}.

- **rootHeadingLevel** (`number`): The heading depth of the form's own divisions — one below the heading the page places above the form
(`<formspec-render heading-level>`). A titled group at this depth is a section; each titled group puts
its children one level deeper.

##### `resolveToken(val: TokenResolvable): TokenResolvable`

##### `resolveItemPresentation(itemDesc: ItemDescriptor): PresentationBlock`

##### `applyStyle(el: HTMLElement, style: Record<string, string | number> | undefined): void`

##### `applyCssClass(el: HTMLElement, comp: ComponentPresentationSource): void`

##### `applyClassValue(el: HTMLElement, classValue: unknown): void`

##### `resolveWidgetClassSlots(presentation: PresentationBlock): {
        root?: unknown;
        label?: unknown;
        control?: unknown;
        hint?: unknown;
        error?: unknown;
    }`

##### `applyAccessibility(el: HTMLElement, comp: ComponentPresentationSource): void`

##### `findItemByKey(key: string, items?: FormItem[]): FormItem | null`

##### `resolveFieldHelp(fieldPath: string): readonly FieldHelpReference[]`

Human-facing References bound to `fieldPath`, in presentation order (References spec §7).

##### `announceAssistFill(label: string): void`

Announce an assistant-written field by label, batched per frame into one live-region message (assist-spec §8).

##### `submit(options?: {
        profile?: ValidationProfile;
        validationTuple?: ValidationOverride;
        emitEvent?: boolean;
    }): SubmitDetail | null`

##### `resolveActionRef(actionRef: string, nodeId?: string): ActionResolution`

##### `invokeAction(actionRef: string, nodeId?: string): SubmitDetail | null | Promise<SubmitDetail | null>`

##### `resolveValidationTarget(resultOrPath: string | ValidationResult): ValidationTargetMetadata`

##### `focusField(path: string): boolean`

##### `setSubmitPending(pending: boolean): void`

##### `isSubmitPending(): boolean`

##### `render(): void`

##### `isDeclarativeToolForm(): boolean`

Whether the render root is the opt-in declarative WebMCP `<form>` (assist-spec §8.2), not the default `<div>`.

#### type `ComponentDescriptor`

Component document tree node — planner output or component-doc shape.

#### type `FormDataRecord`

Response `data` / screener answer maps (JSON-compatible values).

```ts
type FormDataRecord = Record<string, unknown>;
```

#### type `TokenResolvable`

Values accepted by theme/component token resolution.

```ts
type TokenResolvable = unknown;
```

## `applyResponseDataToEngine(engine: IFormEngine, data: Record<string, any>): void`

Apply a response `data` object to the engine after `definition` is loaded. The engine walks the Definition:
every saved repeat row is kept (past `maxRepeat` included, reported as MAX_REPEAT); undeclared keys (e.g.
top-level screener keys) and calculated fields are ignored.

## `IssuerChrome({ resolved, locale, hostOrigin, mode, headerWidth, document: ownerDocument, }: IssuerChromeProps): HTMLElement | null`

#### interface `IssuerChromeProps`

- **resolved**: `ResolvedIssuer`
- **locale?**: `string`
- **hostOrigin?**: `string`
- **mode?**: `LogoRenderContext['mode']`
- **headerWidth?**: `LogoRenderContext['headerWidth']`
- **document?**: `Document`

## `selectLogoVariant(issuer: Issuer, ctx: LogoRenderContext): LogoVariant | undefined`

#### interface `LogoRenderContext`

- **mode**: `'light' | 'dark' | 'high-contrast'`
- **headerWidth**: `'wide' | 'narrow'`

## `parseQueryIssuerOverride(pageUrl: URL, allowedOrigins: readonly string[]): IssuerSource | undefined`

## `findFieldElement(host: NavigationHost, path: string): HTMLElement | null`

Field root for a resolved instance path (0-based indexes, as in `ValidationResult.path` and `data-name`).

## `revealTabsForField(_host: NavigationHost, fieldEl: HTMLElement): void`

## `focusField(host: NavigationHost, path: string): boolean`

#### interface `NavigationHost`

@filedesc Navigation barrel: exports NavigationHost, path utils, focus, and wizard helpers.

##### `querySelector(selectors: string): Element | null`

##### `querySelectorAll(selectors: string): NodeListOf<Element>`

## `normalizeFieldPath(path: unknown): string`

@filedesc Field path normalization; validation result paths share `data-name` 0-based indexes.

## `goToWizardStep(host: NavigationHost, index: number): boolean`

## `globalRegistry: ComponentRegistry`

Application-wide singleton registry shared by all `<formspec-render>` instances.

All 33 built-in component plugins are registered here at module load.
External code can register additional plugins via `globalRegistry.register(plugin)`.

#### interface `AdapterResolution`

Outcome of {@link ComponentRegistry.resolveAdapterName}.

- **name** (`string`): The adapter that will render.
- **missingAdapter** (`string`): Set when the theme named an adapter that is not registered; `name` is then the fallback.

#### class `ComponentRegistry`

Map-based registry that dispatches component type strings to their
{@link ComponentPlugin} implementations, and resolves render adapter
functions for the headless component architecture.

At render time the `FormspecRender` element looks up each component
descriptor's `component` field in the registry to find the plugin
responsible for building the corresponding DOM subtree.

Built-in components are registered at module load via
`registerDefaultComponents()`. Custom plugins can be added at any
time by calling {@link register} on the {@link globalRegistry} singleton.

- **(get) size** (`number`): The number of currently registered component plugins.
- **(get) adapterNames** (`string[]`): Names of every registered adapter.
- **(get) activeAdapterName** (`string`): Get the name of the currently active adapter.

##### `register(plugin: ComponentPlugin): void`

Register a component plugin, keyed by its `type` string.
If a plugin with the same type already exists it is silently replaced.

##### `get(type: string): ComponentPlugin | undefined`

Look up a registered plugin by component type.

##### `registerAdapter(adapter: RenderAdapter): void`

Register a render adapter. The 'default' adapter is always the fallback.

##### `setAdapter(name: string): void`

Set the host-level default adapter by name. Warns and keeps current if name is unknown.
Carries no CSS side effect — stylesheets follow the adapter each element resolves.

##### `getAdapter(name: string): RenderAdapter | undefined`

Look up a registered adapter by name.

##### `resolveAdapterName(elementAdapter: string | null | undefined, theme: ThemeDocument | null): AdapterResolution`

Resolve which adapter renders, in precedence order: element override,
the theme's `adapter` (theme-spec §2.4), host-level default, `'default'`.

##### `resolveAdapterFn(componentType: string, adapterName?: string): AdapterRenderFn | undefined`

Resolve the render function for a component type. Falls back to default adapter.

## `createBreakpointState(): BreakpointState`

## `setupBreakpoints(host: BreakpointHost, state: BreakpointState): void`

## `cleanupBreakpoints(state: BreakpointState): void`

#### interface `BreakpointHost`

##### `scheduleRender(): void`

#### interface `BreakpointState`

- **activeBreakpointSignal**: `ReturnType<typeof signal<string | null>>`
- **cleanups**: `Array<() => void>`

## `repeatAdapterType(node: LayoutNode, adapterName: string): string`

Which render draws a repeatable group's chrome: the theme's repeat presentation (theme §4.2
`RepeatCards`) when the active adapter has one, else the group's default repeat chrome. Both take the
same behavior, so the fallback is a different shape around the same rows — never a dropped group.

## `nodeDescriptor(node: LayoutNode): ComponentDescriptor`

A planner node flattened into the descriptor plugins and adapters read.

## `emitNode(host: RenderHost, node: LayoutNode, parent: HTMLElement, prefix: string, headingLevel?: number, cleanupFns?: Array<() => void>): void`

Walk a LayoutNode tree from the planner and emit DOM.
Effects register on `cleanupFns`: the host's list, or a repeat row pass's own list.

## `renderComponent(host: RenderHost, comp: LayoutNode | ComponentDescriptor, parent: HTMLElement, prefix?: string, cleanupFns?: Array<() => void>, headingLevel?: number): void`

Render a component, handling LayoutNode objects by delegating to emitNode.

## `renderActualComponent(host: RenderHost, comp: ComponentDescriptor, parent: HTMLElement, prefix?: string, cleanupFns?: Array<() => void>, headingLevel?: number): void`

Look up a component plugin and invoke its render function with a full RenderContext.

## `buildGroupBehavior(host: RenderHost, node: LayoutNode, prefix: string, headingLevel: number, cleanupFns: Array<() => void>, emitChild: EmitChild): GroupLayoutBehavior`

## `buildRepeatGroupBehavior(host: RenderHost, node: LayoutNode, prefix: string, headingLevel: number, cleanupFns: Array<() => void>, emitChild: EmitChild): RepeatGroupLayoutBehavior`

#### type `EmitChild`

Render one child of the group, in the group's scope. The renderer owns recursion; behaviors only ask for it.

```ts
type EmitChild = (child: LayoutNode, parent: HTMLElement, prefix: string, headingLevel: number, scope: Array<() => void>) => void;
```

## `hasLayoutTitle(comp: {
    title?: unknown;
    titleBind?: unknown;
    titleLocaleKey?: unknown;
    titleIndex?: unknown;
}): boolean`

Whether every adapter draws a heading over this component's children: a titled Section (the component
spec makes its title a heading) or a titled Card (both built-in adapters draw one). Children of such a
component sit one heading level deeper, as a titled group's do (`buildGroupBehavior`). A Stack or Grid
title heads a row of content, not a division of the form; a Panel, Collapsible or Accordion title is a
heading in one adapter and a `<summary>` or plain header in another, so their children stay at the same
depth — a flat outline, never a skipped level. A wizard's step heading is its Section's title, drawn at
the Section's depth, so the Section rule covers it.

## `headsChildren(comp: Parameters<typeof hasLayoutTitle>[0] & {
    component: string;
}): boolean`

## `itemLabel(engine: IFormEngine, item: FormItem | null | undefined, path: string, fallback?: string): ReadonlySignal<string>`

The label a respondent sees for the display or group Item at instance `path`, from
`engine.getItemLabelSignal` (Locale `<key>.label@context` → `<key>.label` → `labels[context]` → inline,
`{{}}` in the Item's scope). Recomputes on locale, label context, or interpolated value changes;
`fallback` stands in for a missing Item or an empty label.

## `repeatAffordances(args: Parameters<typeof readRepeatAffordances>): RepeatAffordances`

Derive repeat chrome state for the repeatable group at `repeatPath` (rule: engine `readRepeatAffordances`).

## `renderRepeatRows(cleanupFns: Array<() => void>, affordances: Pick<RepeatAffordances, 'count' | 'canRemove'>, build: (pass: RepeatRowsPass) => void): void`

Render a repeat's rows now and again whenever `count` or `canRemove` changes.
Each pass disposes the previous pass's row effects first (otherwise every add/remove cycle
strands a full set of field effects), and builds rows untracked: a signal a row reads while
rendering (an interpolated label) updates that text in place, never re-renders every row.

#### interface `RepeatRowsPass`

One render of a repeat's instance rows.

- **cleanupFns** (`Array<() => void>`): This pass's own disposal list: register every row effect here, never on the host's list.

#### type `RepeatAffordances`

`RepeatAffordanceState` as signals, one per field, so each effect re-runs only when its own field changes.

```ts
type RepeatAffordances = {
    [K in keyof RepeatAffordanceState]: ReadonlySignal<RepeatAffordanceState[K]>;
};
```

## `evaluateScreenerDocumentForRoute(screenerDocument: ScreenerDocument, answers: Record<string, unknown>): ScreenerRoute | null`

Evaluate a standalone Screener Document (WASM) and return the first matched route, if any.
See specs/screener/screener-spec.md — embedded `definition.screener` is not supported.

## `screenerAnswersSatisfyRequired(screener: ScreenerDocument, answers: Record<string, unknown>): boolean`

True when `answers` satisfies the same required / “at least one answer” rules as the Continue button.

## `normalizeScreenerSeedForItem(item: FormItem, raw: unknown, defaultCurrency: string): unknown`

Coerce values from external systems (saved responses, REST/GraphQL, auth claims, etc.) into
shapes the screener DOM and WASM screener evaluation expect.

## `buildInitialScreenerAnswers(screener: ScreenerDocument, seed: Record<string, any> | null, defaultCurrency: string): Record<string, any>`

Build the in-memory answer map for the screener from optional seed data (same keys as screener items).

## `extractScreenerSeedFromData(screenerDocument: ScreenerDocument | null | undefined, data: Record<string, any> | null | undefined): Record<string, any> | null`

From any plain object, select only entries whose keys match the standalone screener's `items`.
Set {@link FormspecRender.screenerDocument} before {@link FormspecRender.definition} when using
{@link FormspecRender.initialData} so seeds line up with the same document.

## `omitScreenerKeysFromData(screenerDocument: ScreenerDocument | null | undefined, data: Record<string, any>): Record<string, any>`

Shallow copy of `data` without top-level keys that match screener item keys.

## `hasActiveScreener(screenerDocument: ScreenerDocument | null | undefined): boolean`

True when a standalone Screener Document is attached and has at least one item.

## `renderScreener(host: ScreenerHost, container: HTMLElement): void`

#### interface `ScreenerHost`

- **_screenerDocument** (`ScreenerDocument | null`): Standalone Screener Document (`$formspecScreener`). Required for the gate UI.
- **screenerSeedAnswers** (`Record<string, unknown> | null`): Initial answers when the screener mounts — from {@link extractScreenerSeedFromData} / host integration.

##### `classifyScreenerRoute(route: ScreenerRoute | null | undefined): 'none' | 'internal' | 'external'`

##### `emitScreenerStateChange(reason: string, answers?: Record<string, unknown>): void`

##### `dispatchEvent(event: Event): boolean`

##### `render(): void`

## `renderSkeleton(node: LayoutNode, parent: HTMLElement, options: SkeletonOptions): number`

Draw the planned tree with the adapter's real markup, inert. Every control is disabled and the
container is `aria-busy`, so the swap is controls going live in place — nothing animates, nothing moves.
Returns the number of fields drawn.

#### interface `SkeletonOptions`

- **headingLevel** (`number`): The depth the form's sections render at (`FormspecRender.headingLevel`); defaults to the live render's.
- **conditionalPaths** (`ReadonlySet<string>`): Bind paths gated by `relevant`: the engine decides them, so they stay out of the reservation.
- **repeatCount** (`(bindPath: string) => number`): Rows a repeatable group opens with — from supplied data, else `minRepeat`. Known without the engine.
- **itemLabel** (`(bindPath: string) => string`): A bound Item's authored label, for the group titles and row legends the adapter draws.

## `bindWarningExplanations(container: HTMLElement, engine: IFormEngine, submitted: () => boolean, touched: (path?: string) => boolean, focusField?: (path: string) => void): () => void`

## `applyAccessibility(_host: StylingHost, el: HTMLElement, comp: ComponentPresentationSource): void`

## `applyCssClass(host: StylingHost, el: HTMLElement, comp: ComponentPresentationSource): void`

## `applyClassValue(host: StylingHost, el: HTMLElement, classValue: unknown): void`

## `resolveWidgetClassSlots(_host: StylingHost, presentation: PresentationBlock): {
    root?: unknown;
    label?: unknown;
    control?: unknown;
    hint?: unknown;
    error?: unknown;
}`

## `resolveItemPresentation(host: StylingHost, itemDesc: ItemDescriptor): PresentationBlock`

#### interface `StylingHost`

- **stylesheetRoot** (`Document | ShadowRoot | null`): The root the current `stylesheetHrefs` were linked into, or `null` when nothing is linked.
- **resolvedAdapterName** (`string`): The adapter this host resolved: its layers are linked, and its class vocabulary checks Theme classes.

##### `getRootNode(): Node`

##### `adapterStylesheets(): StylesheetLayer[]`

Stylesheet layers declared by the adapter this host resolved (ADR 0063 D-4).

##### `adapterClassVocabulary(): ReadonlySet<string> | undefined`

Class vocabulary declared by the adapter this host resolved, or `undefined` when it declares none.

##### `getEffectiveTheme(): ThemeDocument`

##### `findItemByKey(key: string, items?: FormItem[]): FormItem | null`

## `applyStyle(host: StylingHost, el: HTMLElement, style: Record<string, string | number> | undefined): void`

## `canonicalizeStylesheetHref(href: string): string`

## `loadStylesheets(host: StylingHost): HTMLLinkElement[]`

Link what the page lacks; returns the links this call created, for the caller to wait on.

## `cleanupStylesheets(host: StylingHost): void`

## `LAYOUT_STYLESHEET_HREF: string`

Structural layout CSS, shipped next to this module in `dist/`. Every adapter needs it,
so the renderer links it ahead of any adapter or theme sheet.

## `resolveToken(host: StylingHost, val: unknown): unknown`

## `emitThemeTokens(tokens: Record<string, string | number>, target?: HTMLElement): void`

Emit theme tokens as CSS custom properties on a target element (defaults to documentElement).

## `emitTokenProperties(host: StylingHost, container: HTMLElement): void`

## `touchFieldsInContainer(container: Element, touchedFields: Set<string>, touchedVersion: {
    value: number;
}): void`

Touch all fields within a specific DOM container element (e.g. a wizard panel).
Fields are identified by their `[data-name]` root elements.
Used for soft per-page wizard validation: errors become visible without blocking navigation.

## `touchAllFields(host: SubmitHost): void`

Mark all registered fields as touched so validation errors become visible.

## `submit(host: SubmitHost, options?: SubmitOptions): SubmitDetail | null`

Build a submit payload and validation report from the current form state.
Optionally dispatches `formspec-submit` with `{ response, validationReport }`.

## `setSubmitPending(host: SubmitHost, pending: boolean): void`

Toggle shared submit pending state and emit `formspec-submit-pending-change`
whenever the value changes.

## `isSubmitPending(host: SubmitHost): boolean`

Returns the current shared submit pending state.

## `resolveValidationTarget(host: SubmitHost, resultOrPath: string | ValidationResult): ValidationTargetMetadata`

Resolve a validation result/path to a navigation target with metadata.

#### interface `SubmitHost`

##### `dispatchEvent(event: Event): boolean`

##### `findItemByKey(key: string, items?: FormItem[]): FormItem | null`

##### `focusField(path: string): void`

#### interface `SubmitOptions`

- **touchFields** (`boolean`): When false, capture snapshot without marking untouched fields touched or moving focus.

#### interface `ScreenerRoute`

Selected screener route target (if any).

- **target**: `string`
- **label?**: `string`
- **extensions?**: `Record<string, unknown>`

#### interface `ScreenerStateSnapshot`

Snapshot of current screener completion and routing state.

- **hasScreener**: `boolean`
- **completed**: `boolean`
- **routeType**: `ScreenerRouteType`
- **route**: `ScreenerRoute | null`

#### interface `RenderContext`

Context object passed to every {@link ComponentPlugin} render function.

Provides access to the form engine, theme/component documents, and a
toolkit of rendering helpers so plugins can build DOM, resolve tokens,
apply theme styles, and recursively render child components without
depending on the `FormspecRender` element directly.

- **engine** (`IFormEngine`): The active form engine instance managing reactive form state.
- **componentDocument** (`ComponentDocument | null`): The loaded component document (component tree, custom components, tokens, breakpoints).
- **themeDocument** (`ThemeDocument | null`): The loaded theme document, or `null` when no theme is provided.
- **adapterName** (`string`): Adapter resolved for this element — pass to `globalRegistry.resolveAdapterFn`.
- **prefix** (`string`): Dotted path prefix for the current render scope (e.g. `"group[0]"`).
- **submit** (`(options?: {
        profile?: ValidationProfile;
        validationTuple?: ValidationOverride;
        emitEvent?: boolean;
    }) => {
        response: FormResponse;
        validationReport: ValidationReport | null;
    } | null`): Build submit payload + validation report and optionally dispatch `formspec-submit`.
- **resolveActionRef** (`(actionRef: string, nodeId?: string) => ActionResolution`): Resolve an ActionButton actionRef against the loaded Response Actions document.
- **invokeAction** (`(actionRef: string, nodeId?: string) => SubmitDetail | null | Promise<SubmitDetail | null>`): Invoke a resolved Action, including hostEvent effects.
- **resolveValidationTarget** (`(resultOrPath: string | ValidationResult) => ValidationTargetMetadata`): Resolve a validation result/path to a target path + label + jump metadata.
- **focusField** (`(path: string) => boolean`): Reveal and focus a field by path; returns false when no target field is found.
- **submitPendingSignal** (`Signal<boolean>`): Reactive shared submit pending signal used by submit-oriented plugins.
- **latestSubmitDetailSignal** (`Signal<SubmitDetail | null>`): Latest renderer submit detail (`{ response, validationReport }`), or null before first submit.
- **setSubmitPending** (`(pending: boolean) => void`): Set shared submit pending state and emit change event when it toggles.
- **isSubmitPending** (`() => boolean`): Read shared submit pending state.
- **headingLevel** (`number`): The heading depth this component sits at, 1–6: the form's root depth (`<formspec-render heading-level>`)
at the top of the form, one deeper inside each titled group and each container that heads its
children. A heading the component draws over its content — a Card or Panel title, a Section's, an
Accordion item's, a validation summary's — is `h${headingLevel}`; children rendered through
{@link renderComponent} sit one deeper when this component drew such a heading.
- **renderComponent** (`(comp: LayoutNode | import('./hub-types.js').ComponentDescriptor, parent: HTMLElement, prefix?: string, cleanupFns?: Array<() => void>) => void`): Recursively render a child component descriptor into a parent element. Its effects register on
`cleanupFns` when given (a repeat row pass's own list), else on this context's {@link cleanupFns}.
- **resolveToken** (`(val: TokenResolvable) => TokenResolvable`): Resolve a `$token.xxx` reference against component and theme token maps. Non-token values pass through unchanged.
- **applyStyle** (`(el: HTMLElement, style: Record<string, string | number> | undefined) => void`): Apply an inline style object to an element, resolving token references in values.
- **applyCssClass** (`(el: HTMLElement, comp: ComponentPresentationSource) => void`): Apply `cssClass` entries from a component descriptor to an element's classList.
- **applyAccessibility** (`(el: HTMLElement, comp: ComponentPresentationSource) => void`): Apply accessibility attributes (role, aria-description, aria-live) from a component descriptor.
- **resolveItemPresentation** (`(item: ItemDescriptor) => PresentationBlock`): Resolve the effective PresentationBlock for a definition item via the 5-level theme cascade.
- **cleanupFns** (`Array<() => void>`): Disposal callbacks for signal effects and event listeners created during this render cycle.
- **touchedFields** (`Set<string>`): Set of field paths that have been interacted with (blurred/changed).
Errors are only displayed for touched fields. Plugins can add paths here
to force inline error display (e.g. wizard soft-validation on Next click).
- **touchedVersion** (`Signal<number>`): Monotonic counter that increments whenever touched state changes.
Error-display effects subscribe to this so they re-run when fields are
touched programmatically (e.g. wizard Next click).
- **findItemByKey** (`(key: string, items?: FormItem[]) => FormItem | null`): Look up a definition item by key (supports dotted paths like `"group.field"`). Returns `null` if not found.
- **activeBreakpoint** (`string | null`): The currently active responsive breakpoint name, or `null` when no breakpoint matches.
- **behaviorContext** (`BehaviorContext`): Behavior context for the headless behavior→adapter pipeline.
- **adapterContext** (`AdapterContext`): Adapter context for the headless behavior→adapter pipeline.

#### interface `ComponentPlugin`

Contract for a component plugin registered with the {@link ComponentRegistry}.

Each plugin declares a `type` string (e.g. `"TextInput"`, `"Section"`) that
maps to a component document's `component` field, and a `render` function
that builds the DOM for that component type.

- **type** (`string`): Component type identifier matched against `comp.component` at render time.
- **render** (`(comp: LayoutNode, parent: HTMLElement, ctx: RenderContext) => void`): Build DOM for this component and append it to `parent`.

#### type `ScreenerRouteType`

Classifies the screener route relative to the current definition URL.

```ts
type ScreenerRouteType = 'none' | 'internal' | 'external';
```

