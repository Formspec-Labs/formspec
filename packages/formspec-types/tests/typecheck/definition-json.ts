import { definitionFromJson } from '../../src/index.js';
// Imported files, not literals: only a JSON import widens `'field'` to `string`.
import grant from '../../../../examples/grant-application/definition.json' with { type: 'json' };
import form from '../../../../examples/react-demo/src/definition.json' with { type: 'json' };

definitionFromJson(form);
// Items here differ in their `labels` keys, which TypeScript fills in as `undefined`.
definitionFromJson(grant);

const { url: _url, ...withoutUrl } = form;
// @ts-expect-error a Definition needs a url
definitionFromJson(withoutUrl);
// @ts-expect-error an Item label is a string
definitionFromJson({ ...form, items: [{ key: 'name', type: 'field', label: 3 }] });
