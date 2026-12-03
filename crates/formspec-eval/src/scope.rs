//! Resolves FEL names, repeat navigation, and variables at a concrete Item path.

use std::borrow::Cow;
use std::cell::RefCell;
use std::collections::{BTreeSet, HashMap, HashSet};

use fel_core::ast::PathSegment;
use fel_core::error::MissingTimezoneContextError;
use fel_core::{
    Date, Environment, Expr, FieldError, FormspecEnvironment, MipState, Value,
    parse_datetime_literal, resolve_value_path, resolve_value_segments,
};
use rust_decimal::Decimal;

use crate::eval_options::EvalOptions;
use crate::fel_eval::Fel;
use crate::fel_json::{json_to_runtime_fel, json_to_runtime_fel_typed};
use crate::types::{ItemInfo, strip_indices};

pub(crate) type RowCounts = HashMap<String, u64>;
pub(crate) type ScopedVariables = HashMap<String, HashMap<String, Value>>;

/// Structure and declarations shared by all expression sites in one response.
#[derive(Debug, Default)]
pub(crate) struct ScopeIndex {
    pub(crate) counts: RowCounts,
    children: HashMap<String, BTreeSet<String>>,
    declarations: HashSet<String>,
    repeats: HashSet<String>,
    instances: HashMap<String, Vec<String>>,
    paths_by_key: HashMap<String, String>,
    data_types: HashMap<String, String>,
}

fn qualify(parent: &str, key: &str) -> String {
    if parent.is_empty() {
        key.to_owned()
    } else {
        format!("{parent}.{key}")
    }
}

/// Record 0-based flat row indices without scanning all values per repeat.
pub(crate) fn count_flat_rows<'a>(paths: impl Iterator<Item = &'a String>, counts: &mut RowCounts) {
    for path in paths {
        for (open, _) in path.match_indices('[') {
            let Some((index, _)) = path[open + 1..].split_once(']') else {
                continue;
            };
            let Some(count) = index
                .parse::<u64>()
                .ok()
                .and_then(|index| index.checked_add(1))
            else {
                continue;
            };
            let entry = counts.entry(path[..open].to_owned()).or_default();
            *entry = (*entry).max(count);
        }
    }
}

impl ScopeIndex {
    pub(crate) fn for_flat<'a>(
        items: &[ItemInfo],
        paths: impl Iterator<Item = &'a String> + Clone,
    ) -> Self {
        let mut counts = RowCounts::new();
        count_flat_rows(paths.clone(), &mut counts);
        let mut index = Self::new(items, counts);
        for path in paths {
            index.add_value_path(path);
        }
        index
    }

    pub(crate) fn new(items: &[ItemInfo], counts: RowCounts) -> Self {
        let mut index = Self {
            counts,
            ..Self::default()
        };
        index.add_items(items);
        for group in index.counts.keys() {
            Self::add_path(&mut index.children, group);
            index.repeats.insert(strip_indices(group));
        }
        index
    }

    pub(crate) fn add_template_repeats(&mut self, items: &[ItemInfo]) {
        for item in items {
            if item.repeatable {
                self.repeats.insert(strip_indices(&item.path));
            }
            self.add_template_repeats(&item.children);
        }
    }

    pub(crate) fn is_repeat(&self, path: &str) -> bool {
        !path.is_empty()
            && !path.ends_with(']')
            && (self.counts.contains_key(path)
                || self.repeats.contains(strip_indices(path).as_str()))
    }

    pub(crate) fn snapshot(
        counts: RowCounts,
        data_types: &HashMap<String, String>,
        declarations: impl Iterator<Item = String>,
        paths: impl Iterator<Item = String>,
    ) -> Self {
        let mut index = Self::new(&[], counts);
        for path in declarations {
            index.declare(&path);
        }
        for path in data_types.keys() {
            index.declare(path);
        }
        index.data_types.clone_from(data_types);
        for path in paths {
            index.add_value_path(&path);
        }
        index
    }

    pub(crate) fn add_value_path(&mut self, path: &str) {
        Self::add_path(&mut self.children, path);
    }

    fn add_path(children: &mut HashMap<String, BTreeSet<String>>, mut path: &str) {
        while !path.is_empty() {
            let (parent, key) = path.rsplit_once('.').unwrap_or(("", path));
            if let Some((group, _)) = key.split_once('[') {
                children
                    .entry(parent.to_owned())
                    .or_default()
                    .insert(group.to_owned());
            } else {
                children
                    .entry(parent.to_owned())
                    .or_default()
                    .insert(key.to_owned());
            }
            path = parent;
        }
    }

    fn declare(&mut self, mut path: &str) {
        while !path.is_empty() {
            self.declarations.insert(path.to_owned());
            path = path.rsplit_once('.').map_or("", |(parent, _)| parent);
        }
    }

    fn add_items(&mut self, items: &[ItemInfo]) {
        for item in items {
            let template = strip_indices(&item.path);
            self.declare(&template);
            self.paths_by_key
                .entry(item.key.clone())
                .or_insert_with(|| template.clone());
            if let Some(data_type) = &item.data_type {
                self.data_types.insert(template.clone(), data_type.clone());
            }
            if item.repeatable {
                self.repeats.insert(template.clone());
                let count = self.count(&item.path);
                self.instances
                    .entry(template)
                    .or_default()
                    .extend((0..count).map(|row| format!("{}[{row}]", item.path)));
            } else {
                self.instances
                    .entry(template)
                    .or_default()
                    .push(item.path.clone());
            }
            Self::add_path(&mut self.children, &item.path);
            self.add_items(&item.children);
        }
    }

    pub(crate) fn data_type(&self, path: &str) -> Option<&str> {
        if path.contains('[') {
            self.data_types.get(strip_indices(path).as_str())
        } else {
            self.data_types.get(path)
        }
        .map(String::as_str)
    }

    pub(crate) fn count(&self, path: &str) -> usize {
        self.counts.get(path).copied().unwrap_or(0) as usize
    }

    pub(crate) fn variable_sites(&self, scope: &str) -> impl Iterator<Item = &str> {
        let path = self.paths_by_key.get(scope).map_or(scope, String::as_str);
        self.instances
            .get(path)
            .into_iter()
            .flatten()
            .map(String::as_str)
    }

    /// Expand authored wildcard targets using each concrete collection's count.
    pub(crate) fn targets(&self, target: &str) -> Vec<String> {
        fn expand(index: &ScopeIndex, prefix: &str, rest: &str, out: &mut Vec<String>) {
            if let Some((head, tail)) = rest.split_once("[*]") {
                let group = format!("{prefix}{head}");
                for row in 0..index.count(&group) {
                    expand(index, &format!("{group}[{row}]"), tail, out);
                }
            } else {
                out.push(format!("{prefix}{rest}"));
            }
        }
        let mut paths = Vec::new();
        expand(self, "", target, &mut paths);
        paths
    }

    fn declares(&self, path: &str) -> bool {
        if path.contains('[') {
            self.declarations.contains(strip_indices(path).as_str())
        } else {
            self.declarations.contains(path)
        }
    }

    pub(crate) fn contains(&self, path: &str) -> bool {
        self.children.contains_key(path) || self.counts.contains_key(path) || self.declares(path)
    }

    fn repeat_rows<'a>(&self, path: &'a str) -> impl DoubleEndedIterator<Item = Row<'a>> {
        path.match_indices('[').filter_map(|(open, _)| {
            let tail = &path[open + 1..];
            let (index, _) = tail.split_once(']')?;
            let group = &path[..open];
            Some(Row {
                group,
                index: index.parse().ok()?,
                count: *self.counts.get(group)? as usize,
            })
        })
    }
}

#[derive(Debug)]
struct Row<'a> {
    group: &'a str,
    index: usize,
    count: usize,
}

#[derive(Debug)]
struct Aggregate {
    function: String,
    /// Starts at the first wildcard in this concrete collection.
    path: Vec<PathSegment>,
    predicate: Option<Expr>,
    predicate_inputs: Option<Vec<Vec<PathSegment>>>,
    value: Value,
}

impl Aggregate {
    fn reads_write(&self, relative: &str) -> bool {
        match &self.predicate_inputs {
            Some(paths) => paths
                .iter()
                .any(|path| projection_overlaps_write(path, relative)),
            None => projection_overlaps_write(&self.path, relative),
        }
    }
}

fn projection_overlaps_write(path: &[PathSegment], relative: &str) -> bool {
    let mut rest = relative;
    for part in path {
        if rest.is_empty() {
            return true;
        }
        match part {
            PathSegment::Dot(name) => {
                let Some(tail) = rest.strip_prefix('.').and_then(|s| s.strip_prefix(name)) else {
                    return false;
                };
                if !tail.is_empty() && !tail.starts_with(['.', '[']) {
                    return false;
                }
                rest = tail;
            }
            PathSegment::Index(wanted) => {
                let Some((index, tail)) = rest.strip_prefix('[').and_then(|s| s.split_once(']'))
                else {
                    return false;
                };
                if index.parse::<usize>().ok().and_then(|i| i.checked_add(1)) != Some(*wanted) {
                    return false;
                }
                rest = tail;
            }
            PathSegment::Wildcard => {
                let Some((_, tail)) = rest.strip_prefix('[').and_then(|s| s.split_once(']')) else {
                    return false;
                };
                rest = tail;
            }
        }
    }
    true
}

/// A hoisted predicate may only see the array element or literal values.
fn uses_only_predicate_value(expr: &Expr) -> bool {
    match expr {
        Expr::FieldRef { name: None, .. }
        | Expr::Null
        | Expr::Boolean(_)
        | Expr::Number(_)
        | Expr::String(_)
        | Expr::DateLiteral(_)
        | Expr::DateTimeLiteral(_) => true,
        Expr::UnaryOp { operand, .. } | Expr::PostfixAccess { expr: operand, .. } => {
            uses_only_predicate_value(operand)
        }
        Expr::BinaryOp { left, right, .. } | Expr::NullCoalesce { left, right } => {
            uses_only_predicate_value(left) && uses_only_predicate_value(right)
        }
        _ => false,
    }
}

/// Pure aggregate results and their backing values at the end of a phase.
#[derive(Default)]
pub(crate) struct AggregateMemo {
    entries: HashMap<String, Vec<Aggregate>>,
    values: HashMap<String, Value>,
    #[cfg(test)]
    pub(crate) scans: usize,
}

impl AggregateMemo {
    pub(crate) fn has_results(&self) -> bool {
        !self.entries.is_empty()
    }

    /// The typed field value behind the memo saved by the previous phase.
    pub(crate) fn previous_value(&self, path: &str) -> Option<&Value> {
        self.values.get(path)
    }
}

fn invalidate_aggregates(entries: &mut HashMap<String, Vec<Aggregate>>, path: &str) {
    entries.remove(path);
    for (offset, _) in path.match_indices(['.', '[']) {
        if let Some(calls) = entries.get_mut(&path[..offset]) {
            calls.retain(|call| !call.reads_write(&path[offset..]));
        }
    }
}

/// Borrowed site reads share typed values and memoized collections within one evaluation.
#[derive(Default)]
pub(crate) struct ScopeData {
    pub(crate) env: FormspecEnvironment,
    pub(crate) variables: ScopedVariables,
    objects: RefCell<HashMap<String, Value>>,
    aggregates: RefCell<HashMap<String, Vec<Aggregate>>>,
    /// Paths whose validity `valid()` read, so a pass knows which findings it consumed.
    validity_reads: RefCell<HashSet<String>>,
    #[cfg(test)]
    aggregate_scans: std::cell::Cell<usize>,
}

impl ScopeData {
    pub(crate) fn for_values(
        index: &ScopeIndex,
        values: &HashMap<String, fel_core::exact_json::Value>,
        options: &EvalOptions<'_>,
    ) -> Self {
        let mut state = Self::default();
        if let Some(keys) = options.context.subject_keys() {
            state.env.subject_keys.clone_from(keys);
        }
        if let Some(now_iso) = options.context.now_iso.as_deref() {
            state.env.set_now_from_iso(now_iso);
        }
        state.env.locale.clone_from(&options.context.locale);
        state.env.instances = options
            .instances
            .iter()
            .map(|(key, value)| (key.clone(), json_to_runtime_fel(value)))
            .collect();
        state.env.data = values
            .iter()
            .map(|(path, value)| {
                (
                    path.clone(),
                    json_to_runtime_fel_typed(value, index.data_type(path)),
                )
            })
            .collect();
        state
    }

    /// Retain results across phases when their inputs have the same FEL values.
    pub(crate) fn restore_aggregates(&mut self, memo: &mut AggregateMemo) {
        let entries = self.aggregates.get_mut();
        *entries = std::mem::take(&mut memo.entries);
        if entries.is_empty() {
            return;
        }
        let previous = std::mem::take(&mut memo.values);
        for (path, value) in &self.env.data {
            if previous.get(path) != Some(value) {
                invalidate_aggregates(entries, path);
            }
        }
        for path in previous.keys() {
            if !self.env.data.contains_key(path) {
                invalidate_aggregates(entries, path);
            }
        }
    }

    /// Hand the memo and its typed inputs to the next phase.
    /// Paths whose validity `valid()` has read since the last call.
    pub(crate) fn take_validity_reads(&self) -> HashSet<String> {
        std::mem::take(&mut *self.validity_reads.borrow_mut())
    }

    pub(crate) fn save_aggregates(self, memo: &mut AggregateMemo) {
        #[cfg(test)]
        {
            memo.scans += self.aggregate_scans.get();
        }
        memo.entries = self.aggregates.into_inner();
        // Empty buckets can remain after invalidation.
        memo.entries.retain(|_, calls| !calls.is_empty());
        if !memo.entries.is_empty() {
            memo.values = self.env.data;
        }
    }

    /// Write a typed field and report whether its FEL value changed.
    pub(crate) fn set_field(&mut self, path: &str, value: Value) -> bool {
        if self.env.data.get(path) == Some(&value) {
            return false;
        }
        self.env.set_field(path, value);
        let objects = self.objects.get_mut();
        objects.remove(path);
        for (offset, _) in path.match_indices(['.', '[']) {
            objects.remove(&path[..offset]);
        }
        invalidate_aggregates(self.aggregates.get_mut(), path);
        true
    }

    pub(crate) fn site<'a>(&'a self, index: &'a ScopeIndex, path: &'a str) -> Site<'a> {
        Site {
            data: self,
            index,
            path,
            bind_self: true,
            hoist: true,
            now: None,
            locals: None,
        }
    }
}

/// Stack-allocated lexical variable or predicate element binding for explanation reference evaluation.
pub(crate) struct LocalBinding<'a> {
    pub(crate) name: &'a str,
    pub(crate) value: Value,
    pub(crate) parent: Option<&'a LocalBinding<'a>>,
}

/// FEL's view of one site. The underlying data stays borrowed during evaluation.
#[derive(Clone)]
pub(crate) struct Site<'a> {
    data: &'a ScopeData,
    index: &'a ScopeIndex,
    path: &'a str,
    pub(crate) bind_self: bool,
    hoist: bool,
    now: Option<Date>,
    pub(crate) locals: Option<&'a LocalBinding<'a>>,
}

/// A concrete site's scope chain, innermost first.
pub(crate) fn lexical_scopes(site: &str) -> impl Iterator<Item = &str> {
    std::iter::once(site)
        .chain(site.rmatch_indices('.').map(|(dot, _)| &site[..dot]))
        .filter(|scope| !scope.is_empty() && *scope != "#")
}

impl Site<'_> {
    pub(crate) fn set_now(&mut self, iso: &str) {
        self.now = if iso.starts_with('@') {
            parse_datetime_literal(iso)
        } else {
            parse_datetime_literal(&format!("@{iso}"))
        };
    }

    /// Target of a bare self reference, using an empty path for the root.
    pub(crate) fn self_path(&self) -> &str {
        if self.path == "#" { "" } else { self.path }
    }

    /// Whether the path names a repeat collection in this response.
    pub(crate) fn is_repeat(&self, path: &str) -> bool {
        self.index.is_repeat(path)
    }

    pub(crate) fn with_local<'b>(&'b self, binding: &'b LocalBinding<'b>) -> Site<'b> {
        Site {
            data: self.data,
            index: self.index,
            path: self.path,
            bind_self: self.bind_self,
            hoist: false,
            now: self.now.clone(),
            locals: Some(binding),
        }
    }

    pub(crate) fn read_data(&self, base_path: &str, segments: &[PathSegment]) -> Value {
        if base_path.is_empty() && segments.is_empty() {
            self.object("")
        } else {
            self.read(base_path.to_owned(), segments)
                .unwrap_or(Value::Null)
        }
    }

    pub(crate) fn read_variable(&self, scope: &str, name: &str, segments: &[PathSegment]) -> Value {
        let base = self
            .data
            .variables
            .get(scope)
            .and_then(|vars| vars.get(name))
            .unwrap_or(&Value::Null);
        resolve_value_segments(base, segments).unwrap_or(Value::Null)
    }

    pub(crate) fn read_instance(&self, name: &str, segments: &[PathSegment]) -> Value {
        let base = self.data.env.instances.get(name).unwrap_or(&Value::Null);
        resolve_value_segments(base, segments).unwrap_or(Value::Null)
    }

    pub(crate) fn read_subject(&self, key: &str, segments: &[PathSegment]) -> Value {
        let base = self.data.env.subject_key(key);
        resolve_value_segments(&base, segments).unwrap_or(Value::Null)
    }

    /// Lexical declaration supplying a Definition variable at this site.
    pub(crate) fn variable_scope(&self, name: &str) -> Option<&str> {
        lexical_scopes(self.path)
            .chain(std::iter::once("#"))
            .find(|scope| {
                self.data
                    .variables
                    .get(*scope)
                    .is_some_and(|vars| vars.contains_key(name))
            })
    }

    pub(crate) fn head(&self, name: &str) -> String {
        lexical_scopes(self.path)
            .filter(|scope| {
                !scope.is_empty() && *scope != "#" && !self.index.counts.contains_key(*scope)
            })
            .map(|scope| qualify(scope, name))
            .find(|candidate| {
                self.index.declares(candidate)
                    || self.index.declarations.is_empty() && self.index.contains(candidate)
            })
            .unwrap_or_else(|| name.to_owned())
    }

    fn row_path(row: &Row<'_>, index: usize) -> String {
        format!("{}[{index}]", row.group)
    }

    pub(crate) fn current_row_path(&self) -> Option<String> {
        let row = self.index.repeat_rows(self.path).next_back()?;
        Some(Self::row_path(&row, row.index))
    }

    fn object(&self, path: &str) -> Value {
        if let Some(value) = self.data.objects.borrow().get(path) {
            return value.clone();
        }
        let value = if let Some(count) = self
            .index
            .counts
            .get(path)
            .copied()
            .or_else(|| self.index.is_repeat(path).then_some(0))
        {
            Value::Array(
                (0..count)
                    .map(|row| self.object(&format!("{path}[{row}]")))
                    .collect(),
            )
        } else {
            Value::Object(
                self.index
                    .children
                    .get(path)
                    .into_iter()
                    .flatten()
                    .filter_map(|key| {
                        let child = qualify(path, key);
                        self.data
                            .env
                            .data
                            .get(&child)
                            .cloned()
                            .or_else(|| {
                                (self.index.children.contains_key(&child)
                                    || self.index.counts.contains_key(&child))
                                .then(|| self.object(&child))
                            })
                            .map(|value| (key.clone(), value))
                    })
                    .collect(),
            )
        };
        self.data
            .objects
            .borrow_mut()
            .insert(path.to_owned(), value.clone());
        value
    }

    fn read(&self, mut path: String, segments: &[PathSegment]) -> Result<Value, FieldError> {
        for (position, part) in segments.iter().enumerate() {
            let group_count = self
                .index
                .counts
                .get(&path)
                .copied()
                .or_else(|| self.index.is_repeat(&path).then_some(0));
            match (group_count, part) {
                (Some(count), PathSegment::Index(index)) => {
                    if *index == 0 || *index as u64 > count {
                        return Err(FieldError::new(format!(
                            "index {index} out of bounds (len {count})"
                        )));
                    }
                    path.push_str(&format!("[{}]", index - 1));
                }
                (Some(count), PathSegment::Wildcard) => {
                    return (0..count)
                        .map(|row| self.read(format!("{path}[{row}]"), &segments[position + 1..]))
                        .collect::<Result<Vec<_>, _>>()
                        .map(Value::Array);
                }
                (Some(_), PathSegment::Dot(key)) => {
                    return Err(FieldError::new(format!(
                        "repeat '{path}' requires a subscript before '{key}'"
                    )));
                }
                (None, PathSegment::Dot(key)) => {
                    let child = qualify(&path, key);
                    if let Some(value) = self.data.env.data.get(&path)
                        && !self.index.contains(&child)
                        && !self.data.env.data.contains_key(&child)
                    {
                        return resolve_value_segments(value, &segments[position..]);
                    }
                    path = child;
                }
                (None, _) => {
                    let value = self.data.env.data.get(&path).unwrap_or(&Value::Null);
                    return resolve_value_segments(value, &segments[position..]);
                }
            }
        }
        if self.index.counts.contains_key(&path) || self.index.is_repeat(&path) {
            return Ok(self.object(&path));
        }
        if let Some(value) = self.data.env.data.get(&path) {
            return Ok(value.clone());
        }
        if self.index.data_type(&path).is_some() {
            return Ok(Value::Null);
        }
        if self.index.children.contains_key(&path) || path.ends_with(']') {
            return Ok(self.object(&path));
        }
        Ok(Value::Null)
    }

    /// The concrete Item a MIP query names, or `None` when the path names no single Item.
    fn mip_target(&self, path: &[String]) -> Option<Cow<'_, str>> {
        let Some((head, tail)) = path.split_first() else {
            return Some(Cow::Borrowed(self.path));
        };
        // The resolved head already contains 0-based lexical indices. Only
        // translate subscripts from the authored path.
        let (head_key, indices) = head.split_at(head.find('[').unwrap_or(head.len()));
        let mut resolved = self.head(head_key);
        self.append_mip_indices(&mut resolved, indices)?;
        for part in tail {
            let (key, indices) = part.split_at(part.find('[').unwrap_or(part.len()));
            resolved = qualify(&resolved, key);
            self.append_mip_indices(&mut resolved, indices)?;
        }
        Some(Cow::Owned(resolved))
    }

    /// One property of `target`'s state; `null` when the query names no single Item.
    fn mip(&self, target: Option<&str>, select: impl FnOnce(&MipState) -> bool) -> Value {
        target.map_or(Value::Null, |target| {
            Value::Boolean(select(
                self.data
                    .env
                    .mip_states
                    .get(target)
                    .unwrap_or(&MipState::default()),
            ))
        })
    }

    fn append_mip_indices(&self, path: &mut String, mut indices: &str) -> Option<()> {
        while !indices.is_empty() {
            let (index, tail) = indices.strip_prefix('[')?.split_once(']')?;
            // A model-item property describes one item, so a wildcard has no
            // scalar value. Zero and out-of-range indices also have no target.
            let index = index.parse::<usize>().ok()?.checked_sub(1)?;
            if index >= self.index.count(path) {
                return None;
            }
            path.push_str(&format!("[{index}]"));
            indices = tail;
        }
        Some(())
    }

    pub(crate) fn relative_row(&self, offset: isize) -> Option<String> {
        let row = self.index.repeat_rows(self.path).next_back()?;
        let index = row.index.checked_add_signed(offset)?;
        (index < row.count).then(|| Self::row_path(&row, index))
    }

    pub(crate) fn parent_path(&self) -> Option<String> {
        let mut rows = self.index.repeat_rows(self.path).rev();
        let row = rows.next()?;
        if let Some(parent) = rows.next() {
            Some(Self::row_path(&parent, parent.index))
        } else {
            Some(
                row.group
                    .rsplit_once('.')
                    .map_or("", |(parent, _)| parent)
                    .to_owned(),
            )
        }
    }
}

impl Environment for Site<'_> {
    fn resolve_field(&self, root: Option<&str>, path: &[PathSegment]) -> Result<Value, FieldError> {
        let local_key = root.unwrap_or("$");
        let mut cursor = self.locals;
        while let Some(binding) = cursor {
            if binding.name == local_key {
                return resolve_value_segments(&binding.value, path);
            }
            cursor = binding.parent;
        }
        match root {
            Some(name) => self.read(self.head(name), path),
            None if self.bind_self && self.path == "#" && path.is_empty() => Ok(self.object("")),
            None if self.bind_self && !self.path.is_empty() => {
                self.read(self.self_path().to_owned(), path)
            }
            None => Ok(Value::Null),
        }
    }

    fn precomputed(&self, expr: &Expr) -> Option<Value> {
        // Only pure scalar builtins whose dependency is a field projection. FEL
        // bypasses this hook under let bindings and while tracing.
        if !self.hoist || self.locals.is_some() || !self.path.contains('[') {
            return None;
        }
        let Expr::FunctionCall { name, args } = expr else {
            return None;
        };
        let Some((
            Expr::FieldRef {
                name: Some(root),
                path,
            },
            rest,
        )) = args.split_first()
        else {
            return None;
        };
        let predicate = match (name.as_str(), rest) {
            ("sum" | "count" | "avg" | "min" | "max", []) => None,
            (
                "countWhere" | "every" | "some" | "sumWhere" | "avgWhere" | "minWhere" | "maxWhere",
                [predicate],
            ) if uses_only_predicate_value(predicate) => Some(predicate),
            _ => return None,
        };
        let mut group = self.head(root);
        let mut segments = path.as_slice();
        while let Some((part, tail)) = segments.split_first() {
            match part {
                PathSegment::Dot(key) if !self.index.counts.contains_key(&group) => {
                    group = qualify(&group, key);
                }
                PathSegment::Index(index) if *index > 0 && *index <= self.index.count(&group) => {
                    group.push_str(&format!("[{}]", index - 1));
                }
                PathSegment::Wildcard if self.index.counts.contains_key(&group) => break,
                _ => return None,
            }
            segments = tail;
        }
        if name == "count"
            && (segments.is_empty() || matches!(segments, [PathSegment::Wildcard]))
            && let Some(&count) = self.index.counts.get(&group)
        {
            return Some(Value::Number(Decimal::from(count)));
        }
        if segments.is_empty() && self.index.counts.contains_key(&group) {
            segments = &[PathSegment::Wildcard];
        }
        if !matches!(segments.first(), Some(PathSegment::Wildcard)) {
            return None;
        }
        if let Some(value) = self.data.aggregates.borrow().get(&group).and_then(|calls| {
            calls
                .iter()
                .find(|cached| {
                    cached.function == *name
                        && cached.path == segments
                        && cached.predicate.as_ref() == predicate
                })
                .map(|cached| cached.value.clone())
        }) {
            return Some(value);
        }
        #[cfg(test)]
        self.data
            .aggregate_scans
            .set(self.data.aggregate_scans.get() + 1);
        let result = Fel::default().evaluate(
            expr,
            &Self {
                hoist: false,
                ..self.clone()
            },
        );
        if !result.diagnostics.is_empty()
            || matches!(result.value, Value::Array(_) | Value::Object(_))
        {
            return None;
        }
        self.data
            .aggregates
            .borrow_mut()
            .entry(group)
            .or_default()
            .push(Aggregate {
                function: name.clone(),
                path: segments.to_vec(),
                predicate: predicate.cloned(),
                predicate_inputs: predicate
                    .filter(|_| matches!(name.as_str(), "countWhere" | "every" | "some"))
                    .map(|predicate| {
                        formspec_core::dependency_reads::predicate_value_paths(predicate)
                            .into_iter()
                            .map(|path| segments.iter().cloned().chain(path).collect())
                            .collect()
                    }),
                value: result.value.clone(),
            });
        Some(result.value)
    }

    fn resolve_context_path(
        &self,
        name: &str,
        _arg: Option<&str>,
        path: &[PathSegment],
    ) -> Option<Result<Value, FieldError>> {
        if name != "current" {
            return None;
        }
        Some(
            self.current_row_path()
                .map_or(Ok(Value::Null), |row| self.read(row, path)),
        )
    }

    fn resolve_context(&self, name: &str, arg: Option<&str>, tail: &[String]) -> Value {
        match name {
            "current" => self
                .index
                .repeat_rows(self.path)
                .next_back()
                .map_or(Value::Null, |row| {
                    let path = Self::row_path(&row, row.index);
                    let segments: Vec<_> = tail.iter().cloned().map(PathSegment::Dot).collect();
                    self.read(path, &segments).unwrap_or(Value::Null)
                }),
            "index" => self
                .index
                .repeat_rows(self.path)
                .next_back()
                .map_or(Value::Null, |row| {
                    Value::Number(Decimal::from(row.index as u64 + 1))
                }),
            "count" => self
                .index
                .repeat_rows(self.path)
                .next_back()
                .map_or(Value::Null, |row| {
                    Value::Number(Decimal::from(row.count as u64))
                }),
            "instance" => arg
                .and_then(|name| self.data.env.instances.get(name))
                .map_or(Value::Null, |value| resolve_value_path(value, tail)),
            _ => self
                .variable_scope(name)
                .and_then(|scope| self.data.variables.get(scope)?.get(name))
                .map_or(Value::Null, |value| resolve_value_path(value, tail)),
        }
    }

    fn mip_valid(&self, path: &[String]) -> Value {
        let target = self.mip_target(path);
        if let Some(target) = &target {
            self.data
                .validity_reads
                .borrow_mut()
                .insert(target.clone().into_owned());
        }
        self.mip(target.as_deref(), |state| state.valid)
    }
    fn mip_relevant(&self, path: &[String]) -> Value {
        self.mip(self.mip_target(path).as_deref(), |state| state.relevant)
    }
    fn mip_readonly(&self, path: &[String]) -> Value {
        self.mip(self.mip_target(path).as_deref(), |state| state.readonly)
    }
    fn mip_required(&self, path: &[String]) -> Value {
        self.mip(self.mip_target(path).as_deref(), |state| state.required)
    }

    fn repeat_prev(&self) -> Value {
        self.relative_row(-1)
            .map_or(Value::Null, |path| self.object(&path))
    }

    fn repeat_next(&self) -> Value {
        self.relative_row(1)
            .map_or(Value::Null, |path| self.object(&path))
    }

    fn repeat_parent(&self) -> Value {
        self.parent_path()
            .map_or(Value::Null, |path| self.object(&path))
    }

    fn resolve_repeat_path(
        &self,
        name: &str,
        path: &[PathSegment],
    ) -> Option<Result<Value, FieldError>> {
        let row = match name {
            "prev" => self.relative_row(-1),
            "next" => self.relative_row(1),
            "parent" => self.parent_path(),
            _ => return None,
        };
        Some(row.map_or(Ok(Value::Null), |row| self.read(row, path)))
    }

    fn current_date(&self) -> Result<Date, MissingTimezoneContextError> {
        if let Some(dt) = &self.now {
            return Ok(Date::Date {
                year: dt.year(),
                month: dt.month(),
                day: dt.day(),
            });
        }
        self.data.env.current_date()
    }
    fn current_datetime(&self) -> Result<Date, MissingTimezoneContextError> {
        self.now
            .clone()
            .map_or_else(|| self.data.env.current_datetime(), Ok)
    }
    fn locale(&self) -> Option<&str> {
        self.data.env.locale()
    }
    fn date_format(&self, style: &str) -> Option<&str> {
        self.data.env.date_format(style)
    }
    fn runtime_meta(&self, key: &str) -> Value {
        self.data.env.runtime_meta(key)
    }
    fn subject_key(&self, key: &str) -> Value {
        self.data.env.subject_key(key)
    }
}
