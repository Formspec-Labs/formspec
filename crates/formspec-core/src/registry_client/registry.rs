//! `Registry` inherent API and `RegistryLookup` bridge.

use std::collections::{BTreeSet, HashMap};

use serde_json::Value;

use crate::extension_analysis::{RegistryEntryInfo, RegistryEntryStatus, RegistryLookup};

use super::name::is_valid_extension_name;
use super::parse::{parse_entry, parse_publisher};
use super::types::{
    ExtensionCategory, Registry, RegistryEntry, RegistryError, ResolvedVocabulary,
    VocabularyFilter, VocabularyResolutionError,
};
use super::version::{compare_versions, version_satisfies};

impl Registry {
    /// Parse a registry document from a JSON value.
    pub fn from_json(value: &Value) -> Result<Self, RegistryError> {
        let obj = value
            .as_object()
            .ok_or_else(|| RegistryError::InvalidField("root must be an object".into()))?;

        // publisher
        let pub_val = obj
            .get("publisher")
            .ok_or_else(|| RegistryError::MissingField("publisher".into()))?;
        let (publisher, warnings) = parse_publisher(pub_val)?;

        // published
        let published = obj
            .get("published")
            .and_then(|v| v.as_str())
            .ok_or_else(|| RegistryError::MissingField("published".into()))?
            .to_string();

        // entries
        let entries_val = obj
            .get("entries")
            .and_then(|v| v.as_array())
            .ok_or_else(|| RegistryError::MissingField("entries".into()))?;

        let mut entries = Vec::with_capacity(entries_val.len());
        let mut by_name: HashMap<String, Vec<usize>> = HashMap::new();

        for (i, entry_val) in entries_val.iter().enumerate() {
            let entry = parse_entry(entry_val, i)?;
            by_name.entry(entry.name.clone()).or_default().push(i);
            entries.push(entry);
        }

        Ok(Registry {
            publisher,
            published,
            warnings,
            entries,
            by_name,
        })
    }

    /// Return a slice of all parsed entries in document order.
    pub fn entries(&self) -> &[RegistryEntry] {
        &self.entries
    }

    /// Find all entries matching `name`, optionally filtered by a version constraint.
    /// Results are sorted by version descending (highest first).
    pub fn find(&self, name: &str, version_constraint: Option<&str>) -> Vec<&RegistryEntry> {
        let Some(indices) = self.by_name.get(name) else {
            return vec![];
        };
        let mut matches: Vec<&RegistryEntry> = indices
            .iter()
            .map(|&i| &self.entries[i])
            .filter(|e| {
                version_constraint
                    .map(|c| version_satisfies(&e.version, c))
                    .unwrap_or(true)
            })
            .collect();
        matches.sort_by(|a, b| compare_versions(&b.version, &a.version));
        matches
    }

    /// Find the highest-version entry matching `name` and optional constraint.
    pub fn find_one(&self, name: &str, version_constraint: Option<&str>) -> Option<&RegistryEntry> {
        self.find(name, version_constraint).into_iter().next()
    }

    /// List all entries in a given category.
    pub fn list_by_category(&self, category: ExtensionCategory) -> Vec<&RegistryEntry> {
        self.entries
            .iter()
            .filter(|e| e.category == category)
            .collect()
    }

    /// List all entries with a given lifecycle status.
    pub fn list_by_status(&self, status: RegistryEntryStatus) -> Vec<&RegistryEntry> {
        self.entries.iter().filter(|e| e.status == status).collect()
    }

    /// Find the active/highest-version vocabulary entry matching `vocabularySystem`.
    ///
    /// Returns `Ok(None)` when no `vocabulary` entry matches `system`.
    ///
    /// # Errors
    ///
    /// Returns [`VocabularyResolutionError::EmptySystem`] if `system` is blank, or
    /// [`VocabularyResolutionError::AmbiguousVocabulary`] when multiple distinct entry names
    /// or duplicate highest versions claim the same `system` (§2.2 fail-closed rule).
    pub fn find_vocabulary_by_system(
        &self,
        system: &str,
    ) -> Result<Option<&RegistryEntry>, VocabularyResolutionError> {
        if system.trim().is_empty() || system.trim() != system {
            return Err(VocabularyResolutionError::EmptySystem);
        }
        let mut matches: Vec<&RegistryEntry> = self
            .entries
            .iter()
            .filter(|e| {
                e.category == ExtensionCategory::Vocabulary
                    && e.vocabulary_system.as_deref() == Some(system)
            })
            .collect();
        if matches.is_empty() {
            return Ok(None);
        }
        let distinct_names: BTreeSet<&str> = matches.iter().map(|e| e.name.as_str()).collect();
        if distinct_names.len() > 1 {
            return Err(VocabularyResolutionError::AmbiguousVocabulary {
                system: system.to_owned(),
                entries: distinct_names.into_iter().map(str::to_owned).collect(),
            });
        }
        matches.sort_by(|a, b| compare_versions(&b.version, &a.version));
        if matches.len() > 1
            && compare_versions(&matches[0].version, &matches[1].version)
                == std::cmp::Ordering::Equal
        {
            return Err(VocabularyResolutionError::AmbiguousVocabulary {
                system: system.to_owned(),
                entries: matches.iter().map(|e| e.name.clone()).collect(),
            });
        }
        Ok(Some(matches[0]))
    }

    /// Resolve a terminology binding by merging Ontology overrides over Registry defaults (§7.9).
    ///
    /// # Errors
    ///
    /// Returns [`VocabularyResolutionError`] on empty `system` or ambiguous Registry declarations.
    pub fn resolve_vocabulary(
        &self,
        system: &str,
        ontology_version: Option<&str>,
        ontology_filter: Option<&VocabularyFilter>,
    ) -> Result<ResolvedVocabulary, VocabularyResolutionError> {
        let entry = self.find_vocabulary_by_system(system)?;
        Ok(merge_resolved_vocabulary(
            system,
            entry,
            ontology_version,
            ontology_filter,
        ))
    }

    /// Validate registry entries against structural rules.
    /// Returns a list of human-readable validation messages.
    pub fn validate(&self) -> Vec<String> {
        let mut messages = Vec::new();

        for (i, entry) in self.entries.iter().enumerate() {
            if !is_valid_extension_name(&entry.name) {
                messages.push(format!(
                    "entry[{i}]: name '{}' does not match x-prefixed pattern",
                    entry.name
                ));
            }

            if entry.status == RegistryEntryStatus::Deprecated && entry.deprecation_notice.is_none()
            {
                messages.push(format!(
                    "entry[{i}]: deprecated entry '{}' missing deprecationNotice",
                    entry.name
                ));
            }

            if entry.category == ExtensionCategory::DataType && entry.base_type.is_none() {
                messages.push(format!(
                    "entry[{i}]: dataType entry '{}' missing baseType",
                    entry.name
                ));
            }

            if entry.category == ExtensionCategory::Function {
                if entry.parameters.is_none() {
                    messages.push(format!(
                        "entry[{i}]: function entry '{}' missing parameters",
                        entry.name
                    ));
                }
                if entry.returns.is_none() {
                    messages.push(format!(
                        "entry[{i}]: function entry '{}' missing returns",
                        entry.name
                    ));
                }
            }

            if entry.category == ExtensionCategory::Constraint && entry.parameters.is_none() {
                messages.push(format!(
                    "entry[{i}]: constraint entry '{}' missing parameters",
                    entry.name
                ));
            }

            if entry.category == ExtensionCategory::Vocabulary
                && entry
                    .vocabulary_system
                    .as_deref()
                    .is_none_or(|s| s.trim().is_empty())
            {
                messages.push(format!(
                    "entry[{i}]: vocabulary entry '{}' missing vocabularySystem",
                    entry.name
                ));
            }

            if entry.category == ExtensionCategory::Concept
                && entry
                    .concept_uri
                    .as_deref()
                    .is_none_or(|s| s.trim().is_empty())
            {
                messages.push(format!(
                    "entry[{i}]: concept entry '{}' missing conceptUri",
                    entry.name
                ));
            }
        }

        messages
    }
}

/// Merge an optional Ontology vocabulary binding over optional Registry defaults (§7.9).
fn merge_resolved_vocabulary(
    system: &str,
    entry: Option<&RegistryEntry>,
    ontology_version: Option<&str>,
    ontology_filter: Option<&VocabularyFilter>,
) -> ResolvedVocabulary {
    ResolvedVocabulary {
        system: system.to_owned(),
        version: ontology_version
            .map(str::to_owned)
            .or_else(|| entry.and_then(|e| e.vocabulary_version.clone())),
        filter: ontology_filter
            .cloned()
            .or_else(|| entry.and_then(|e| e.filter.clone())),
        registry_entry: entry.map(|e| e.name.clone()),
        metadata: entry.and_then(|e| e.metadata.clone()),
    }
}

/// Resolve a terminology binding across multiple loaded Registry documents (§2.2, §7.9).
///
/// Fails closed if more than one loaded Registry document declares a vocabulary for `system`
/// instead of choosing a winner by document order.
///
/// # Errors
///
/// Returns [`VocabularyResolutionError::EmptySystem`] if `system` is blank, or
/// [`VocabularyResolutionError::AmbiguousVocabulary`] when multiple declarations match `system`.
pub fn resolve_vocabulary_across(
    registries: &[Registry],
    system: &str,
    ontology_version: Option<&str>,
    ontology_filter: Option<&VocabularyFilter>,
) -> Result<ResolvedVocabulary, VocabularyResolutionError> {
    if system.trim().is_empty() || system.trim() != system {
        return Err(VocabularyResolutionError::EmptySystem);
    }
    let mut matches: Vec<&RegistryEntry> = Vec::new();
    for registry in registries {
        if let Some(entry) = registry.find_vocabulary_by_system(system)? {
            matches.push(entry);
        }
    }
    if matches.len() > 1 {
        let mut names: BTreeSet<String> = matches.iter().map(|e| e.name.clone()).collect();
        if names.len() == 1 {
            // Preserve count visibility when identical entry names collide across documents.
            let name = matches[0].name.clone();
            return Err(VocabularyResolutionError::AmbiguousVocabulary {
                system: system.to_owned(),
                entries: vec![name; matches.len()],
            });
        }
        return Err(VocabularyResolutionError::AmbiguousVocabulary {
            system: system.to_owned(),
            entries: std::mem::take(&mut names).into_iter().collect(),
        });
    }
    Ok(merge_resolved_vocabulary(
        system,
        matches.first().copied(),
        ontology_version,
        ontology_filter,
    ))
}

impl RegistryLookup for Registry {
    fn lookup(&self, extension_name: &str) -> Option<RegistryEntryInfo> {
        let entry = self.find_one(extension_name, None)?;
        let display_name = entry
            .metadata
            .as_ref()
            .and_then(|meta| meta.get("displayName"))
            .and_then(Value::as_str)
            .map(str::to_owned)
            .or_else(|| Some(entry.description.clone()));
        Some(RegistryEntryInfo {
            name: entry.name.clone(),
            status: entry.status,
            display_name,
            deprecation_notice: entry.deprecation_notice.clone(),
        })
    }
}
