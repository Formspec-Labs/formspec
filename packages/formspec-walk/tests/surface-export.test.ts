/** @filedesc An exported app produces nonempty, scoped walks and refuses unresolved destinations. */
import { expect, it } from 'vitest';
import { surfaceWalkExport } from '../../../tests/e2e/fixtures/surface-walk-export';
import { derivePlan } from '../src/index.js';
import { surfaceWalkTargets, emitSurfaceWalk } from '../bin/surface-walk.mjs';

const options = { url: 'http://localhost/preview/index.html?app=filing#/?edition=sample&slot=old&section=last', params: { state: 'New York' } };

it('derives each form mount and preserves the preview base, encoded parameters and slot scope', () => {
    const targets = surfaceWalkTargets(surfaceWalkExport, options);
    expect(targets.map(t => t.title)).toEqual(['registration/contact/details', 'registration/equipment/details', 'registration/equipment/inventory']);
    expect(targets[2].url).toBe('http://localhost/preview/index.html?app=filing#/equipment/New%20York?edition=sample&slot=inventory');
    expect(targets[2].root).toContain('[data-slot="inventory"]');
    expect(emitSurfaceWalk(targets)).toContain('checkSurfaceForm(page, target)');
});

it('refuses an unresolved parameter, missing Definition or empty walk', () => {
    expect(() => surfaceWalkTargets(surfaceWalkExport, { ...options, params: {} })).toThrow(/state/);
    const missing = structuredClone(surfaceWalkExport);
    delete (missing.documents as Record<string, unknown>)['urn:example:form:contact'];
    expect(() => surfaceWalkTargets(missing, options)).toThrow(/urn:example:form:contact/);
    const empty = structuredClone(surfaceWalkExport);
    for (const route of (empty.documents['urn:example:surface:registration'] as any).routes) route.slots = [];
    expect(() => surfaceWalkTargets(empty, options)).toThrow(/no form routes/i);
});

it('walks mounted forms when the export also contains a supporting Definition', () => {
    const bundle = structuredClone(surfaceWalkExport);
    const url = 'urn:example:form:support';
    bundle.manifest.definitions!.push({ url });
    (bundle.documents as Record<string, unknown>)[url] = {
        $formspec: '1.0', version: '1.0.0', url, title: 'Supporting Definition', items: [],
    };
    expect(surfaceWalkTargets(bundle, options)).toHaveLength(3);
});

it('preserves a literal fragment character in an authored route', () => {
    const bundle = structuredClone(surfaceWalkExport);
    const surface = bundle.documents['urn:example:surface:registration'] as { routes: { path: string }[] };
    surface.routes[0].path = '/contact#details';
    const [contact] = surfaceWalkTargets(bundle, options);
    expect(new URL(contact.url).hash).toBe('#/contact%23details?edition=sample&slot=details');
});

it('derives sparse regional wording and navigation from the engine Locale cascade', () => {
    const bundle = structuredClone(surfaceWalkExport);
    for (const form of ['contact', 'equipment']) {
        for (const [locale, strings] of [
            ['fr', { 'name.label': 'Nom', '$ui.wizard.next': 'Suivant' }],
            ['fr-CA', { 'city.label': 'Ville' }],
        ] as const) {
            const url = `urn:example:locale:${form}:${locale}`;
            (bundle.manifest.locales ??= []).push({ url, locale });
            (bundle.documents as Record<string, unknown>)[url] = {
                $formspecLocale: '2.0', version: '1.0.0', locale,
                target: { kind: 'definition', url: `urn:example:form:${form}` }, strings,
            };
        }
    }
    const targets = surfaceWalkTargets(bundle, { ...options, locale: 'fr-CA' });
    expect(targets).toHaveLength(3);
    expect(targets[0].locale.strings).toEqual({ 'name.label': 'Nom', 'city.label': 'Ville', '$ui.wizard.next': 'Suivant' });
});

it('supports custom walk and Playwright import specifiers in emitSurfaceWalk', () => {
    const targets = surfaceWalkTargets(surfaceWalkExport, options);
    const emitted = emitSurfaceWalk(targets, '@custom/walk', '@custom/playwright');
    expect(emitted).toContain('import { test } from "@custom/playwright";');
    expect(emitted).toContain('import { checkSurfaceForm } from "@custom/walk";');
});

it('threads ComponentDocuments from the bundle onto matching walk targets so disabled repeat controls are omitted', () => {
    const bundle = structuredClone(surfaceWalkExport);
    const contactDef = bundle.documents['urn:example:form:contact'] as any;
    contactDef.items.push({
        key: 'roster', type: 'group', label: 'Roster', repeatable: true,
        children: [{ key: 'member', type: 'field', dataType: 'string', label: 'Member name' }],
    });
    const componentUrl = 'urn:example:component:contact-roster';
    (bundle.manifest as any).components = [{ url: componentUrl }];
    (bundle.documents as Record<string, unknown>)[componentUrl] = {
        $formspecComponent: '1.0',
        version: '1.0.0',
        url: componentUrl,
        targetDefinition: { url: 'urn:example:form:contact', compatibleVersions: '^1.0.0' },
        tree: {
            component: 'Stack',
            children: [
                { component: 'Accordion', bind: 'roster', allowAdd: false, allowRemove: false,
                    children: [{ component: 'TextInput', bind: 'member' }] },
            ],
        },
    };
    const targets = surfaceWalkTargets(bundle, options);
    const contactTarget = targets.find(t => t.title === 'registration/contact/details');
    const equipmentTarget = targets.find(t => t.title === 'registration/equipment/inventory');
    expect(contactTarget?.component?.url).toBe(componentUrl);
    expect(equipmentTarget?.component).toBeUndefined();
    const plan = derivePlan(contactTarget!.definition, { theme: contactTarget!.theme, component: contactTarget!.component });
    const roster = plan.groups.find(g => g.path === 'roster');
    expect(roster?.repeat?.addLabel).toBeUndefined();
    expect(roster?.repeat?.removeLabel).toBeUndefined();
});
