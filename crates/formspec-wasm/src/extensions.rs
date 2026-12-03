//! JavaScript-backed FEL extension functions (Core §3.12) for the engine bridge.
//!
//! The TypeScript engine keeps its registrations and hands evaluating exports a
//! `FelExtensionHost`: the `fel_core::ExtensionFunctions` port shaped for JS
//! (`arity` lookup plus `invoke`). Arguments and results cross as JSON text. Arity
//! bounds, null propagation, and a throw becoming a diagnostic stay in the evaluator
//! (`fel_core::call_extension`); `checkFELExtensionName` keeps the built-in and
//! reserved-word rule in `fel-core` for registration.

use fel_core::{ExtensionFunctions, Value, check_extension_name};
use formspec_eval::{ExtensionConstraintEvaluator, ExtensionConstraintOutcome};
use wasm_bindgen::JsCast;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(typescript_custom_section)]
const EXTENSION_CONSTRAINT_HOST_TS: &str = r#"
/** Host-supplied evaluators for Registry 1.1 `constraint` extensions (Core §8.1). */
export interface ExtensionConstraintHost {
    /** Returns whether this host evaluator handles `extensionName`. */
    supports(extensionName: string): boolean;
    /**
     * Evaluate `extensionName` against JSON `valueJson` and optional JSON `configJson` at `itemPath`.
     * Returns JSON `{ status: "pass" | "fail" | "unsupported", message?: string }`.
     */
    evaluate(
        extensionName: string,
        valueJson: string,
        configJson: string | undefined,
        itemPath: string,
    ): string;
}
"#;

#[wasm_bindgen]
extern "C" {
    /// JS object implementing `ExtensionConstraintHost`.
    #[wasm_bindgen(typescript_type = "ExtensionConstraintHost")]
    pub type ExtensionConstraintHost;

    #[wasm_bindgen(method, catch, js_name = "supports")]
    fn js_supports(this: &ExtensionConstraintHost, extension_name: &str) -> Result<JsValue, JsValue>;

    #[wasm_bindgen(method, catch, js_name = "evaluate")]
    fn js_evaluate(
        this: &ExtensionConstraintHost,
        extension_name: &str,
        value_json: &str,
        config_json: Option<&str>,
        item_path: &str,
    ) -> Result<JsValue, JsValue>;
}

impl ExtensionConstraintEvaluator for ExtensionConstraintHost {
    fn supports(&self, extension_name: &str) -> Result<bool, String> {
        match self.js_supports(extension_name) {
            Ok(val) => val.as_bool().ok_or_else(|| {
                format!(
                    "extension constraint host supports('{extension_name}') must return a boolean"
                )
            }),
            Err(thrown) => Err(thrown_message(&thrown)),
        }
    }

    fn evaluate_constraint(
        &self,
        extension_name: &str,
        value: &fel_core::exact_json::Value,
        config: Option<&fel_core::exact_json::Value>,
        item_path: &str,
    ) -> ExtensionConstraintOutcome {
        let value_json = value.to_string();
        let config_json = config.map(ToString::to_string);
        let raw = match self.js_evaluate(
            extension_name,
            &value_json,
            config_json.as_deref(),
            item_path,
        ) {
            Ok(js_val) => match js_val.as_string() {
                Some(text) => text,
                None => {
                    return ExtensionConstraintOutcome::Error(
                        "extension constraint host must return a JSON string".into(),
                    );
                }
            },
            Err(thrown) => return ExtensionConstraintOutcome::Error(thrown_message(&thrown)),
        };

        let parsed = match fel_core::exact_json::from_str(&raw) {
            Ok(val) => val,
            Err(err) => {
                return ExtensionConstraintOutcome::Error(format!(
                    "extension constraint result is not valid JSON: {err}"
                ));
            }
        };

        let Some(obj) = parsed.as_object() else {
            return ExtensionConstraintOutcome::Error(
                "extension constraint result must be a JSON object".into(),
            );
        };
        let Some(status) = obj.get("status").and_then(fel_core::exact_json::Value::as_str) else {
            return ExtensionConstraintOutcome::Error(
                "extension constraint result must include a string 'status'".into(),
            );
        };
        match status {
            "pass" => ExtensionConstraintOutcome::Pass,
            "fail" => ExtensionConstraintOutcome::Fail(
                obj.get("message")
                    .and_then(fel_core::exact_json::Value::as_str)
                    .map(str::to_owned),
            ),
            "unsupported" => ExtensionConstraintOutcome::Unsupported,
            other => ExtensionConstraintOutcome::Error(format!(
                "unknown extension constraint status '{other}'"
            )),
        }
    }
}

#[wasm_bindgen(typescript_custom_section)]
const FEL_EXTENSION_HOST_TS: &str = r#"
/** Host extension functions (Core §3.12), shaped like fel-core's `ExtensionFunctions`. */
export interface FelExtensionHost {
    /** Arity bounds for a registered name; `undefined` when `name` is not an extension. */
    arity(name: string): { minArgs: number; maxArgs?: number } | undefined;
    /** Calls `name` with a JSON array of non-null arguments; returns the result as JSON. */
    invoke(name: string, argsJson: string): string;
}
"#;

#[wasm_bindgen]
extern "C" {
    /// JS object implementing `FelExtensionHost`.
    #[wasm_bindgen(typescript_type = "FelExtensionHost")]
    pub type FelExtensionHost;

    #[wasm_bindgen(method, catch, js_name = "arity")]
    fn js_arity(this: &FelExtensionHost, name: &str) -> Result<JsValue, JsValue>;

    #[wasm_bindgen(method, catch, js_name = "invoke")]
    fn js_invoke(this: &FelExtensionHost, name: &str, args_json: &str) -> Result<JsValue, JsValue>;
}

/// Throws when `name` may not be registered: a FEL built-in or reserved word (Core §3.12 rule 1).
#[wasm_bindgen(js_name = "checkFelExtensionName")]
pub fn check_fel_extension_name(name: &str) -> Result<(), JsError> {
    check_extension_name(name).map_err(|e| JsError::new(&e.to_string()))
}

impl ExtensionFunctions for FelExtensionHost {
    fn arity(&self, name: &str) -> Option<(usize, Option<usize>)> {
        let bounds = self.js_arity(name).ok().filter(JsValue::is_object)?;
        let count = |key: &str| {
            js_sys::Reflect::get(&bounds, &JsValue::from_str(key))
                .ok()
                .and_then(|value| value.as_f64())
                .filter(|n| n.is_finite() && *n >= 0.0)
                .map(|n| n as usize)
        };
        Some((count("minArgs").unwrap_or(0), count("maxArgs")))
    }

    fn invoke(&self, name: &str, args: &[Value]) -> Result<Value, String> {
        let args_json = fel_core::exact_json::Value::Array(
            args.iter().map(fel_core::exact_json::from_fel).collect(),
        );
        let result = self
            .js_invoke(name, &args_json.to_string())
            .map_err(|thrown| thrown_message(&thrown))?;
        let result_json = result
            .as_string()
            .ok_or("extension host must return a JSON string")?;
        fel_core::exact_json::from_str(&result_json)
            .map_err(|e| format!("extension result is not JSON: {e}"))
            .and_then(|json| {
                fel_core::exact_json::check_decimal_range(&json)?;
                // Extension results use the explicit host protocol, which admits
                // typed money/date returns. Ordinary form data never uses this adapter.
                Ok(fel_core::exact_json::to_fel_wire(&json))
            })
    }
}

/// Message of a thrown JavaScript value.
pub(crate) fn thrown_message(thrown: &JsValue) -> String {
    thrown
        .dyn_ref::<js_sys::Error>()
        .map(|error| String::from(error.message()))
        .or_else(|| thrown.as_string())
        .unwrap_or_else(|| "extension function threw a non-Error value".to_string())
}
