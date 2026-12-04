//! Definition expression findings through the public lint entry point.

use formspec_lint::{LintMode, LintOptions, lint, lint_with_options};
use serde_json::{Value, json};

#[test]
fn expression_diagnostics_name_the_authored_slot_in_every_mode() {
    let cases = [
        (
            "E401",
            include_str!("../../../tests/fixtures/lint/E401-unknown-function.json"),
        ),
        (
            "E402",
            include_str!("../../../tests/fixtures/lint/E402-undefined-field.json"),
        ),
        (
            "E403",
            include_str!("../../../tests/fixtures/lint/E403-undefined-variable.json"),
        ),
        (
            "E404",
            include_str!("../../../tests/fixtures/lint/E404-undefined-instance.json"),
        ),
        (
            "E405",
            include_str!("../../../tests/fixtures/lint/E405-unprojected-path.json"),
        ),
        (
            "E408",
            include_str!("../../../tests/fixtures/lint/E408-builtin-arity-mismatch.json"),
        ),
        (
            "W405",
            include_str!("../../../tests/fixtures/lint/W405-informative-instance-path.json"),
        ),
    ];
    for (code, fixture) in cases {
        let doc: Value = serde_json::from_str(fixture).unwrap();
        for mode in [LintMode::Runtime, LintMode::Authoring, LintMode::Strict] {
            let result = lint_with_options(
                &doc,
                &LintOptions {
                    mode,
                    ..Default::default()
                },
            );
            let findings: Vec<_> = result
                .diagnostics
                .iter()
                .filter(|d| d.code == code)
                .collect();
            assert_eq!(
                findings.len(),
                1,
                "{mode:?} {code}: {:?}",
                result.diagnostics
            );
            assert_eq!(findings[0].path, "$.items[0].initialValue");
        }
    }
}

#[test]
fn field_and_variable_references_require_a_visible_declaration() {
    let doc = json!({
        "$formspec":"1.0", "url":"urn:test:scopes", "version":"1.0.0", "status":"draft",
        "title":"Scoped expressions",
        "items":[{"type":"group","key":"g","label":"Group","children":[
            {"type":"field","dataType":"integer","key":"value","label":"Value"},
            {"type":"field","dataType":"integer","key":"inside","label":"Inside",
             "initialValue":"=$value + @local"}]},
            {"type":"field","dataType":"integer","key":"outside","label":"Outside",
             "initialValue":"=$value + @local + $g.value"}],
        "variables":[{"name":"local","scope":"g","expression":"$value"}]
    });
    let result = lint(&doc);
    for code in ["E402", "E403"] {
        let findings: Vec<_> = result
            .diagnostics
            .iter()
            .filter(|d| d.code == code)
            .collect();
        assert_eq!(findings.len(), 1, "{:?}", result.diagnostics);
        assert_eq!(findings[0].path, "$.items[1].initialValue");
    }
}

#[test]
fn projected_paths_allow_containers_and_use_the_delivered_shape() {
    let mut doc: Value = serde_json::from_str(include_str!(
        "../../../tests/fixtures/lint/E405-unprojected-path.json"
    ))
    .unwrap();
    doc["instances"]["prior"]["schema"] =
        json!({"rows[*].code":"string","fee":"money","tags":"multiChoice","file":"attachment"});
    for (cardinality, expression, expected) in [
        ("latest", "count(@instance('prior').rows)", false),
        (
            "latest",
            "some(@instance('prior').rows, $.code.missing = 'A')",
            true,
        ),
        // A declared money field reaches FEL as a Money value. Structured seeds read raw JSON.
        ("latest", "@instance('prior').fee.amount", true),
        ("latest", "@instance('prior').fee.missing", true),
        (
            "latest",
            "@instance('prior').file.customMetadata.page",
            false,
        ),
        ("latest", "@instance('prior').tags[1]", false),
        ("latest", "@instance('prior').tags[1].missing", true),
        (
            "latest",
            "some(@instance('prior').rows, $.code = 'A')",
            false,
        ),
        (
            "latest",
            "some(@instance('prior').rows, $.missing = 'A')",
            true,
        ),
        (
            "latest-per-subject",
            "some(@instance('prior'), $.missing = 'A')",
            true,
        ),
    ] {
        doc["instances"]["prior"]["response"]["cardinality"] = json!(cardinality);
        doc["items"][0]["initialValue"] = json!(format!("={expression}"));
        let diagnostics = lint(&doc).diagnostics;
        assert_eq!(
            diagnostics.iter().any(|d| d.code == "E405"),
            expected,
            "{diagnostics:?}"
        );
    }
    doc["instances"]["prior"]["response"]["mapping"] = json!("urn:test:reshape");
    assert!(!lint(&doc).diagnostics.iter().any(|d| d.code == "E405"));

    let response = doc["instances"]["prior"]["response"]
        .as_object_mut()
        .unwrap();
    response.remove("mapping");
    response.insert("cardinality".to_owned(), json!("latest"));
    let item = doc["items"][0].as_object_mut().unwrap();
    item.remove("initialValue");
    item.insert(
        "prePopulate".to_owned(),
        json!({"instance":"prior","path":"fee.amount"}),
    );
    let diagnostics = lint(&doc).diagnostics;
    assert!(
        !diagnostics
            .iter()
            .any(|d| d.code == "E405" || d.code == "E101"),
        "{diagnostics:?}"
    );
}

#[test]
fn self_relative_fields_are_checked_at_the_target_instead_of_its_parent() {
    let doc = json!({
        "$formspec":"1.0","url":"urn:test:self","version":"1.0.0","status":"draft","title":"Check self",
        "items":[{"key":"outer","type":"field","dataType":"integer","label":"Outer"},
            {"key":"group","type":"group","label":"Group","children":[
                {"key":"value","type":"field","dataType":"integer","label":"Value"}]}],
        "shapes":[{"id":"members","target":"group","severity":"error","message":"Members",
            "constraint":"$.value > 0 and $.outer > 0"}]
    });
    let diagnostics = lint(&doc).diagnostics;
    let failures: Vec<_> = diagnostics.iter().filter(|d| d.code == "E402").collect();
    assert_eq!(failures.len(), 1, "{diagnostics:?}");
    assert!(failures[0].message.contains("$.outer"));
}

#[test]
fn field_reads_require_data_items_and_subscripts_require_repeatable_groups() {
    let document = json!({
        "$formspec":"1.0","url":"urn:test:data-items","version":"1.0.0","status":"draft",
        "title":"Data-bearing Items",
        "items":[
            {"key":"heading","type":"display","label":"Heading"},
            {"key":"info","type":"group","label":"Info","children":[
                {"key":"code","type":"field","dataType":"string","label":"Code"}]},
            {"key":"answer","type":"field","dataType":"string","label":"Answer",
             "initialValue":"=$heading + $info[*].code"}
        ]
    });
    let findings: Vec<_> = lint(&document)
        .diagnostics
        .into_iter()
        .filter(|d| d.code == "E402")
        .collect();
    assert_eq!(findings.len(), 2, "{findings:?}");
    assert!(findings.iter().any(|d| d.message.contains("$heading")));
    assert!(findings.iter().any(|d| d.message.contains("$info[*].code")));
}

#[test]
fn repeat_paths_check_the_current_row_and_disallow_double_subscripts() {
    let document = json!({
        "$formspec":"1.0","url":"urn:test:current-row","version":"1.0.0","status":"draft",
        "title":"Current row",
        "items":[{"key":"rows","type":"group","repeatable":true,"label":"Rows","children":[
            {"key":"known","type":"field","dataType":"integer","label":"Known"},
            {"key":"total","type":"field","dataType":"integer","label":"Total",
             "initialValue":"=@current.known + @current.missing + $rows[1][1].known"}]}]
    });
    let findings: Vec<_> = lint(&document)
        .diagnostics
        .into_iter()
        .filter(|d| d.code == "E402")
        .collect();
    assert_eq!(findings.len(), 2, "{findings:?}");
    assert!(
        findings
            .iter()
            .any(|d| d.message.contains("@current.missing"))
    );
    assert!(
        findings
            .iter()
            .any(|d| d.message.contains("$rows[1][1].known"))
    );
}

#[test]
fn literal_instance_key_cannot_alias_an_array_subscript_in_schema_lint() {
    let mut doc: Value = serde_json::from_str(include_str!(
        "../../../tests/fixtures/lint/E405-unprojected-path.json"
    ))
    .unwrap();
    doc["instances"]["prior"]["schema"] = json!({"rows[*].code": "string"});

    // Array subscript matches `rows[*].code`.
    doc["items"][0]["initialValue"] = json!("=@instance('prior').rows[1].code");
    assert!(
        !lint(&doc).diagnostics.iter().any(|d| d.code == "E405"),
        "{:?}",
        lint(&doc).diagnostics
    );

    // `instance('prior', 'rows[1].code')` reads literal object key "rows[1]", NOT array `rows`.
    doc["items"][0]["initialValue"] = json!("=instance('prior', 'rows[1].code')");
    let findings: Vec<_> = lint(&doc)
        .diagnostics
        .into_iter()
        .filter(|d| d.code == "E405")
        .collect();
    assert_eq!(findings.len(), 1, "{findings:?}");
    assert_eq!(
        findings[0].message,
        format!(
            "Path {:?} on instance \"prior\" is outside its declared schema",
            "[\"rows[1]\"].code"
        )
    );

    // Declaring the escaped literal key matches the literal read and rejects the array subscript.
    doc["instances"]["prior"]["schema"] = json!({"[\"rows[1]\"].code": "string"});
    assert!(
        !lint(&doc).diagnostics.iter().any(|d| d.code == "E405"),
        "{:?}",
        lint(&doc).diagnostics
    );
    doc["items"][0]["initialValue"] = json!("=@instance('prior').rows[1].code");
    assert!(lint(&doc).diagnostics.iter().any(|d| d.code == "E405"));
}

#[test]
fn indexed_current_row_reads_retain_their_suffixes() {
    let document = json!({
        "$formspec":"1.0","url":"urn:test:current-indexed","version":"1.0.0","status":"draft",
        "title":"Indexed current row",
        "items":[{
            "key":"rows","type":"group","repeatable":true,"label":"Rows",
            "children":[
                {"key":"nested","type":"group","repeatable":true,"label":"Nested","children":[
                    {"key":"code","type":"field","dataType":"string","label":"Code"}
                ]},
                {"key":"check","type":"field","dataType":"string","label":"Check",
                 "initialValue":"=@current.nested[1].code + @current.nested[1].missing + @current[1].nested"}
            ]
        }]
    });
    let findings: Vec<_> = lint(&document)
        .diagnostics
        .into_iter()
        .filter(|d| d.code == "E402")
        .collect();
    assert_eq!(findings.len(), 2, "{findings:?}");
    assert!(
        findings
            .iter()
            .any(|d| d.message.contains("@current.nested[1].missing")),
        "{findings:?}"
    );
    assert!(
        findings
            .iter()
            .any(|d| d.message.contains("@current[1].nested")),
        "{findings:?}"
    );
}

#[test]
fn shape_current_row_follows_the_target_subscripts() {
    let document = json!({
        "$formspec":"1.0","url":"urn:test:shape-scope","version":"1.0.0","status":"draft",
        "title":"Nested repeats",
        "items":[{"key":"outer","type":"group","repeatable":true,"label":"Outer","children":[
            {"key":"sibling","type":"field","dataType":"integer","label":"Sibling"},
            {"key":"inner","type":"group","repeatable":true,"label":"Inner","children":[
                {"key":"child","type":"field","dataType":"integer","label":"Child"}
            ]}
        ]}],
        "shapes":[
            {"id":"collection","target":"outer[*].inner","constraint":"count(@current.inner) > 0",
             "message":"Found {{ count(@current.inner) }} rows"},
            {"id":"child","target":"outer[*].inner[*].child","constraint":"@current.child > 0",
             "message":"Child must be positive"},
            {"id":"row","target":"outer[*].inner[*]","constraint":"@current.child > 0",
             "message":"Child must be positive"},
            {"id":"invalid","target":"outer[*].inner[*].child","constraint":"@current.sibling > 0",
             "message":"Sibling must be positive"}
        ]
    });
    let findings: Vec<_> = lint(&document)
        .diagnostics
        .into_iter()
        .filter(|d| d.code == "E402")
        .collect();
    assert_eq!(findings.len(), 1, "{findings:?}");
    assert_eq!(findings[0].path, "$.shapes[3].constraint");
    assert!(findings[0].message.contains("@current.sibling"));
}

#[test]
fn registry_functions_and_constraints_are_recognized_in_fel_expressions() {
    let registry = json!({
        "$formspec": "1.0",
        "kind": "registry",
        "url": "urn:test:registry",
        "version": "1.0.0",
        "status": "active",
        "entries": [
            {
                "name": "x-formspec-age",
                "category": "function",
                "status": "active",
                "metadata": { "felName": "age_years" },
                "parameters": [
                    { "name": "birthDate", "type": "date" },
                    { "name": "referenceDate", "type": "date" }
                ],
                "returns": "integer"
            },
            {
                "name": "x-formspec-luhn",
                "category": "constraint",
                "status": "active",
                "parameters": [
                    { "name": "value", "type": "string" }
                ],
                "returns": "boolean"
            },
            {
                "name": "check_postal",
                "category": "constraint",
                "status": "active",
                "parameters": [
                    { "name": "value", "type": "string" }
                ],
                "returns": "boolean"
            }
        ]
    });
    let document = json!({
        "$formspec": "1.0",
        "url": "urn:test:registry-fel",
        "version": "1.0.0",
        "status": "draft",
        "title": "Registry callables",
        "items": [
            { "key": "dob", "type": "field", "dataType": "date", "label": "DOB" },
            { "key": "card", "type": "field", "dataType": "string", "label": "Card" },
            {
                "key": "years",
                "type": "field",
                "dataType": "integer",
                "label": "Years",
                "initialValue": "=x_formspec_age($dob)"
            },
            {
                "key": "aliasYears",
                "type": "field",
                "dataType": "integer",
                "label": "Alias Years",
                "initialValue": "=age_years($dob, @today)"
            }
        ],
        "shapes": [
            {
                "id": "card-luhn",
                "target": "card",
                "constraint": "x_formspec_luhn($card) and check_postal($card)",
                "message": "Invalid"
            }
        ]
    });

    let without_registry = lint(&document);
    assert!(
        without_registry
            .diagnostics
            .iter()
            .filter(|d| d.code == "E401")
            .count()
            == 4,
        "{:?}",
        without_registry.diagnostics
    );

    let with_registry = lint_with_options(
        &document,
        &LintOptions {
            registry_documents: vec![registry],
            ..LintOptions::default()
        },
    );
    let unexpected: Vec<_> = with_registry
        .diagnostics
        .iter()
        .filter(|d| matches!(d.code.as_wire_str(), "E401" | "E408" | "E601" | "E602"))
        .collect();
    assert!(unexpected.is_empty(), "{unexpected:?}");
}

#[test]
fn registry_callables_emit_e408_e601_and_e602_in_fel_expressions() {
    let registry = json!({
        "$formspec": "1.0",
        "kind": "registry",
        "url": "urn:test:registry-lifecycle",
        "version": "1.0.0",
        "status": "active",
        "entries": [
            {
                "name": "x-test-legacy",
                "category": "function",
                "status": "deprecated",
                "deprecationNotice": "Use x-test-next instead.",
                "parameters": [
                    { "name": "value", "type": "string" }
                ],
                "returns": "string"
            },
            {
                "name": "x-test-retired",
                "category": "constraint",
                "status": "retired",
                "deprecationNotice": "No longer supported.",
                "parameters": [
                    { "name": "value", "type": "string" }
                ],
                "returns": "boolean"
            },
            {
                "name": "max",
                "category": "function",
                "status": "retired",
                "parameters": [
                    { "name": "onlyOne", "type": "integer" }
                ],
                "returns": "integer"
            }
        ]
    });
    let document = json!({
        "$formspec": "1.0",
        "url": "urn:test:registry-errors",
        "version": "1.0.0",
        "status": "draft",
        "title": "Registry callable checks",
        "items": [
            { "key": "a", "type": "field", "dataType": "string", "label": "A" },
            { "key": "b", "type": "field", "dataType": "integer", "label": "B" },
            { "key": "c", "type": "field", "dataType": "integer", "label": "C" },
            {
                "key": "derived",
                "type": "field",
                "dataType": "string",
                "label": "Derived",
                "initialValue": "=x_test_legacy($a, 'extra')"
            },
            {
                "key": "highest",
                "type": "field",
                "dataType": "integer",
                "label": "Highest",
                "initialValue": "=max($b, $c)"
            }
        ],
        "shapes": [
            {
                "id": "retired-check",
                "target": "a",
                "constraint": "x_test_retired($a)",
                "message": "Invalid"
            }
        ]
    });

    let result = lint_with_options(
        &document,
        &LintOptions {
            registry_documents: vec![registry],
            ..LintOptions::default()
        },
    );
    let e408: Vec<_> = result.diagnostics.iter().filter(|d| d.code == "E408").collect();
    assert_eq!(e408.len(), 1, "{:?}", result.diagnostics);
    assert_eq!(e408[0].path, "$.items[3].initialValue");
    assert!(e408[0].message.contains("x_test_legacy"));

    let e602: Vec<_> = result.diagnostics.iter().filter(|d| d.code == "E602").collect();
    assert_eq!(e602.len(), 1, "{:?}", result.diagnostics);
    assert_eq!(e602[0].path, "$.items[3].initialValue");
    assert!(e602[0].message.contains("Use x-test-next instead."));
    assert!(e602[0].suggested_fix.is_some());
    assert!(e602[0].spec_ref.is_some());

    let e601: Vec<_> = result.diagnostics.iter().filter(|d| d.code == "E601").collect();
    assert_eq!(e601.len(), 1, "{:?}", result.diagnostics);
    assert_eq!(e601[0].path, "$.shapes[0].constraint");
    assert!(e601[0].message.contains("No longer supported."));
    assert!(e601[0].suggested_fix.is_some());
    assert!(e601[0].spec_ref.is_some());
}

#[test]
fn w406_flags_unguarded_inequality_in_active_when_and_required_only() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../tests/fixtures/lint/W406-unguarded-inequality.json"
    ))
    .unwrap();
    for mode in [LintMode::Runtime, LintMode::Authoring, LintMode::Strict] {
        let result = lint_with_options(
            &fixture,
            &LintOptions {
                mode,
                ..LintOptions::default()
            },
        );
        assert!(result.valid, "{mode:?}: {:?}", result.diagnostics);
        let findings: Vec<_> = result
            .diagnostics
            .iter()
            .filter(|d| d.code == "W406")
            .collect();
        assert_eq!(findings.len(), 1, "{mode:?}: {:?}", result.diagnostics);
        assert_eq!(findings[0].path, "$.shapes[0].activeWhen");
        assert!(findings[0].spec_ref.is_some());
        assert!(findings[0].suggested_fix.is_some());
    }

    let make_doc = |active_when: &str, required: &str, relevant: &str| {
        json!({
            "$formspec": "1.0",
            "url": "urn:test:w406-cases",
            "version": "1.0.0",
            "status": "draft",
            "title": "W406 cases",
            "items": [
                { "key": "status", "type": "field", "dataType": "string", "label": "Status" },
                { "key": "choices", "type": "field", "dataType": "multiChoice", "label": "Choices" },
                { "key": "details", "type": "field", "dataType": "string", "label": "Details" }
            ],
            "binds": [
                {
                    "path": "details",
                    "required": required,
                    "relevant": relevant
                }
            ],
            "shapes": [
                {
                    "id": "DETAILS_CHECK",
                    "target": "details",
                    "severity": "error",
                    "activeWhen": active_when,
                    "constraint": "present($details)",
                    "message": "Provide details."
                }
            ]
        })
    };

    // Unguarded in both activeWhen and required; relevant is intentionally allowed.
    let unguarded = make_doc(
        "'no_review' != $status",
        "$status != 'no_review'",
        "$status != 'no_review'",
    );
    let paths: Vec<_> = lint(&unguarded)
        .diagnostics
        .into_iter()
        .filter(|d| d.code == "W406")
        .map(|d| d.path)
        .collect();
    assert_eq!(
        paths,
        vec![
            "$.binds[0].required".to_owned(),
            "$.shapes[0].activeWhen".to_owned()
        ]
    );

    // Guarded and safe expressions must not emit W406.
    for safe in [
        "present($status) and $status != 'no_review'",
        "$status != 'no_review' and present($status)",
        "not(empty($status)) and $status != 'no_review'",
        "!isNull($status) and $status != 'no_review'",
        "$status != null and $status != 'no_review'",
        "$status != '' and $status != 'no_review'",
        "if present($status) then $status != 'no_review' else false",
        "coalesce($status, '') != 'no_review'",
        "($status ?? '') != 'no_review'",
        "$status != null",
        "$status != ''",
        "not($status != 'no_review')",
        "countWhere($choices, $ != 'all_by_state') >= 1",
    ] {
        let doc = make_doc(safe, safe, "$status != 'no_review'");
        let findings: Vec<_> = lint(&doc)
            .diagnostics
            .into_iter()
            .filter(|d| d.code == "W406")
            .collect();
        assert!(
            findings.is_empty(),
            "expected no W406 for `{safe}`, got: {findings:?}"
        );
    }
}
