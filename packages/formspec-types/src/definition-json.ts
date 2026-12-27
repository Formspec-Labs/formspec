/** @filedesc `definitionFromJson` — types a Definition imported from a `.json` file without a cast. */
import type { FormDefinition } from './index.js';

/**
 * `T` as TypeScript infers it from a `.json` import: a literal such as `'field'` arrives as `string`, and a
 * key that only a sibling array entry has arrives as `undefined`.
 */
type Widened<T> = T extends string
  ? string
  : T extends readonly (infer Entry)[]
    ? Widened<Entry>[]
    : T extends object
      ? { [K in keyof T]: string extends K ? Widened<T[K]> | undefined : Widened<T[K]> }
      : T;

/** The type of an imported Definition file: {@link FormDefinition} with every string literal widened. */
export type FormDefinitionJson = Widened<FormDefinition>;

/**
 * Type a Definition imported from a `.json` file. Missing keys and wrong value types are compile errors; the
 * words inside strings (an Item `type`, `status`) are not checked. `lintDocument` in `@formspec-org/engine` checks those.
 */
export function definitionFromJson(json: FormDefinitionJson): FormDefinition {
  return json as FormDefinition;
}
