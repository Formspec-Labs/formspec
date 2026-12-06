//! Shared matching for Definition versions and Node-style semantic version ranges.
//!
//! Implemented directly without `regex` so `formspec_wasm_runtime` omits the
//! `regex` crate and its Unicode tables while preserving Node-style SemVer 2.0.0
//! range semantics with `includePrerelease: true`.

// Rust guideline compliant 2026-02-21

use std::cmp::Ordering;

/// Parsed SemVer 2.0.0 version (`major.minor.patch[-prerelease][+build]`).
#[derive(Debug, Clone, Eq)]
pub(crate) struct DefinitionVersion {
    major: u64,
    minor: u64,
    patch: u64,
    pre: Vec<PreIdent>,
}

/// Single dot-separated prerelease identifier.
#[derive(Debug, Clone, PartialEq, Eq)]
enum PreIdent {
    Numeric(String),
    AlphaNumeric(String),
}

impl Ord for PreIdent {
    fn cmp(&self, other: &Self) -> Ordering {
        match (self, other) {
            (Self::Numeric(a), Self::Numeric(b)) => a.len().cmp(&b.len()).then_with(|| a.cmp(b)),
            (Self::Numeric(_), Self::AlphaNumeric(_)) => Ordering::Less,
            (Self::AlphaNumeric(_), Self::Numeric(_)) => Ordering::Greater,
            (Self::AlphaNumeric(a), Self::AlphaNumeric(b)) => a.cmp(b),
        }
    }
}

impl PartialOrd for PreIdent {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl PartialEq for DefinitionVersion {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other) == Ordering::Equal
    }
}

impl Ord for DefinitionVersion {
    fn cmp(&self, other: &Self) -> Ordering {
        self.major
            .cmp(&other.major)
            .then_with(|| self.minor.cmp(&other.minor))
            .then_with(|| self.patch.cmp(&other.patch))
            .then_with(|| match (self.pre.is_empty(), other.pre.is_empty()) {
                (true, true) => Ordering::Equal,
                (true, false) => Ordering::Greater,
                (false, true) => Ordering::Less,
                (false, false) => self.pre.cmp(&other.pre),
            })
    }
}

impl PartialOrd for DefinitionVersion {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl DefinitionVersion {
    fn release(major: u64, minor: u64, patch: u64) -> Self {
        Self {
            major,
            minor,
            patch,
            pre: Vec::new(),
        }
    }

    fn zero_prerelease(major: u64, minor: u64, patch: u64) -> Self {
        Self {
            major,
            minor,
            patch,
            pre: vec![PreIdent::Numeric("0".to_owned())],
        }
    }
}

/// Comparison operator for a normalized comparator.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Op {
    Eq,
    Lt,
    Le,
    Gt,
    Ge,
}

/// Single comparator (`<op><version>`) within an AND comparator set.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Comparator {
    op: Op,
    version: DefinitionVersion,
}

impl Comparator {
    fn matches(&self, candidate: &DefinitionVersion) -> bool {
        match self.op {
            Op::Eq => candidate == &self.version,
            Op::Lt => candidate < &self.version,
            Op::Le => candidate <= &self.version,
            Op::Gt => candidate > &self.version,
            Op::Ge => candidate >= &self.version,
        }
    }
}

/// Parsed Node-style SemVer range (`OR` of `AND` comparator sets, `includePrerelease: true`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct CompatibleRange {
    /// Disjunctive comparator sets; an empty inner `Vec` matches any valid version (`*`).
    sets: Vec<Vec<Comparator>>,
}

impl CompatibleRange {
    /// Tests whether `version` satisfies at least one comparator set.
    pub(crate) fn test(&self, version: &DefinitionVersion) -> bool {
        self.sets
            .iter()
            .any(|set| set.iter().all(|comp| comp.matches(version)))
    }
}

/// Reports whether a Definition version satisfies a range, including prereleases.
///
/// Returns `None` if the range or version cannot be parsed.
///
/// # Examples
///
/// ```
/// use formspec_core::compatible_version_satisfied;
///
/// assert_eq!(compatible_version_satisfied(">=1.0.0 <2.0.0", "2.0.0-rc.1"), Some(true));
/// assert_eq!(compatible_version_satisfied(">=1.0.0 <2.0.0", "2.0.0"), Some(false));
/// assert_eq!(compatible_version_satisfied("*", "1.0"), None);
/// ```
pub fn compatible_version_satisfied(range: &str, version: &str) -> Option<bool> {
    Some(parse_compatible_range(range)?.test(&parse_definition_version(version)?))
}

/// Parses a Node-style range with the prerelease policy used by companion documents.
pub(crate) fn parse_compatible_range(range: &str) -> Option<CompatibleRange> {
    let mut sets = Vec::new();
    for raw_set in range.split("||") {
        sets.push(parse_comparator_set(raw_set)?);
    }
    if sets.is_empty() {
        return None;
    }
    Some(CompatibleRange { sets })
}

/// Parses a concrete version, rejecting empty, partial, and wildcard strings.
pub(crate) fn parse_definition_version(version: &str) -> Option<DefinitionVersion> {
    let trimmed = version.trim();
    let stripped = trimmed
        .strip_prefix('=')
        .or_else(|| trimmed.strip_prefix('v'))
        .or_else(|| trimmed.strip_prefix('V'))
        .unwrap_or(trimmed);
    let partial = parse_partial_version(stripped)?;
    match (partial.major, partial.minor, partial.patch) {
        (Some(major), Some(minor), Some(patch)) => Some(DefinitionVersion {
            major,
            minor,
            patch,
            pre: partial.pre,
        }),
        _ => None,
    }
}

/// Parsed partial version (`major`, `minor`, `patch` may be wildcard/omitted).
struct PartialVersion {
    major: Option<u64>,
    minor: Option<u64>,
    patch: Option<u64>,
    pre: Vec<PreIdent>,
}

fn is_wildcard(part: &str) -> bool {
    matches!(part, "*" | "x" | "X")
}

fn parse_numeric_part(part: &str) -> Option<u64> {
    if part.is_empty() || !part.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if part.len() > 1 && part.starts_with('0') {
        return None;
    }
    part.parse::<u64>().ok()
}

fn parse_prerelease(raw: &str) -> Option<Vec<PreIdent>> {
    if raw.is_empty() {
        return None;
    }
    let mut out = Vec::new();
    for ident in raw.split('.') {
        if ident.is_empty()
            || !ident
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-')
        {
            return None;
        }
        if ident.bytes().all(|b| b.is_ascii_digit()) {
            if ident.len() > 1 && ident.starts_with('0') {
                return None;
            }
            out.push(PreIdent::Numeric(ident.to_owned()));
        } else {
            out.push(PreIdent::AlphaNumeric(ident.to_owned()));
        }
    }
    Some(out)
}

fn validate_build_metadata(raw: &str) -> bool {
    !raw.is_empty()
        && raw.split('.').all(|ident| {
            !ident.is_empty()
                && ident
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-')
        })
}

fn parse_partial_version(input: &str) -> Option<PartialVersion> {
    if input.is_empty() {
        return None;
    }
    let (without_build, build) = match input.split_once('+') {
        Some((head, tail)) => (head, Some(tail)),
        None => (input, None),
    };
    if let Some(meta) = build
        && !validate_build_metadata(meta)
    {
        return None;
    }
    let (core, pre_raw) = match without_build.split_once('-') {
        Some((head, tail)) => (head, Some(tail)),
        None => (without_build, None),
    };
    let mut parts = core.split('.');
    let p0 = parts.next()?;
    let p1 = parts.next();
    let p2 = parts.next();
    if parts.next().is_some() {
        return None;
    }

    let major = if is_wildcard(p0) {
        None
    } else {
        Some(parse_numeric_part(p0)?)
    };
    let minor = match p1 {
        None => None,
        Some(s) if is_wildcard(s) => None,
        Some(s) => Some(parse_numeric_part(s)?),
    };
    let patch = match p2 {
        None => None,
        Some(s) if is_wildcard(s) => None,
        Some(s) => Some(parse_numeric_part(s)?),
    };

    // Wildcards cannot be followed by concrete numbers (e.g. `*.1.0` or `1.*.0`).
    if (major.is_none() && (minor.is_some() || patch.is_some()))
        || (minor.is_none() && patch.is_some())
    {
        return None;
    }

    let pre = match pre_raw {
        Some(raw) => {
            // Prerelease is only valid on concrete `major.minor.patch`.
            if major.is_none() || minor.is_none() || patch.is_none() {
                return None;
            }
            parse_prerelease(raw)?
        }
        None => Vec::new(),
    };

    Some(PartialVersion {
        major,
        minor,
        patch,
        pre,
    })
}

fn parse_comparator_set(raw_set: &str) -> Option<Vec<Comparator>> {
    let trimmed = raw_set.trim();
    if trimmed.is_empty() {
        // Node semver treats an empty comparator set as `*` (matches any valid version).
        return Some(Vec::new());
    }

    let tokens = tokenize_set(trimmed)?;
    if tokens.len() == 3 && tokens[1] == "-" {
        return parse_hyphen_range(&tokens[0], &tokens[2]);
    }

    let mut comparators = Vec::new();
    for token in tokens {
        if token == "-" {
            return None;
        }
        expand_comparator(&token, &mut comparators)?;
    }
    Some(comparators)
}

/// Splits a comparator set into tokens, merging whitespace between operators and versions
/// (e.g. `>= 1.0.0` -> `">=1.0.0"`).
fn tokenize_set(input: &str) -> Option<Vec<String>> {
    let mut raw = input.split_whitespace().peekable();
    let mut tokens = Vec::new();
    while let Some(part) = raw.next() {
        if matches!(part, ">=" | "<=" | ">" | "<" | "=" | "^" | "~" | "~>") {
            let next = raw.next()?;
            tokens.push(format!("{part}{next}"));
        } else {
            tokens.push(part.to_owned());
        }
    }
    Some(tokens)
}

fn parse_hyphen_range(left: &str, right: &str) -> Option<Vec<Comparator>> {
    let lo = parse_partial_version(strip_v_prefix(left))?;
    let hi = parse_partial_version(strip_v_prefix(right))?;
    let mut out = Vec::new();

    if let Some(major) = lo.major {
        let minor = lo.minor.unwrap_or(0);
        let patch = lo.patch.unwrap_or(0);
        out.push(Comparator {
            op: Op::Ge,
            version: DefinitionVersion {
                major,
                minor,
                patch,
                pre: lo.pre,
            },
        });
    }

    match (hi.major, hi.minor, hi.patch) {
        (None, _, _) => {}
        (Some(major), None, _) => {
            out.push(Comparator {
                op: Op::Lt,
                version: DefinitionVersion::zero_prerelease(major.checked_add(1)?, 0, 0),
            });
        }
        (Some(major), Some(minor), None) => {
            out.push(Comparator {
                op: Op::Lt,
                version: DefinitionVersion::zero_prerelease(major, minor.checked_add(1)?, 0),
            });
        }
        (Some(major), Some(minor), Some(patch)) => {
            out.push(Comparator {
                op: Op::Le,
                version: DefinitionVersion {
                    major,
                    minor,
                    patch,
                    pre: hi.pre,
                },
            });
        }
    }

    Some(out)
}

fn strip_v_prefix(s: &str) -> &str {
    s.strip_prefix('v')
        .or_else(|| s.strip_prefix('V'))
        .unwrap_or(s)
}

fn expand_comparator(token: &str, out: &mut Vec<Comparator>) -> Option<()> {
    if let Some(rest) = token.strip_prefix("^") {
        let v = parse_partial_version(strip_v_prefix(rest))?;
        return expand_caret(&v, out);
    }
    if let Some(rest) = token
        .strip_prefix("~>")
        .or_else(|| token.strip_prefix("~"))
    {
        let v = parse_partial_version(strip_v_prefix(rest))?;
        return expand_tilde(&v, out);
    }

    let (op, rest) = if let Some(r) = token.strip_prefix(">=") {
        (Some(Op::Ge), r)
    } else if let Some(r) = token.strip_prefix("<=") {
        (Some(Op::Le), r)
    } else if let Some(r) = token.strip_prefix('>') {
        (Some(Op::Gt), r)
    } else if let Some(r) = token.strip_prefix('<') {
        (Some(Op::Lt), r)
    } else if let Some(r) = token.strip_prefix('=') {
        (Some(Op::Eq), r)
    } else {
        (None, token)
    };

    let v = parse_partial_version(strip_v_prefix(rest))?;
    match op {
        None | Some(Op::Eq) => expand_x_range(&v, out),
        Some(Op::Ge) => {
            if let Some(major) = v.major {
                out.push(Comparator {
                    op: Op::Ge,
                    version: DefinitionVersion {
                        major,
                        minor: v.minor.unwrap_or(0),
                        patch: v.patch.unwrap_or(0),
                        pre: v.pre,
                    },
                });
            }
            Some(())
        }
        Some(Op::Lt) => match (v.major, v.minor, v.patch) {
            (None, _, _) => {
                // `<*` matches nothing.
                out.push(Comparator {
                    op: Op::Lt,
                    version: DefinitionVersion::zero_prerelease(0, 0, 0),
                });
                Some(())
            }
            (Some(major), None, _) => {
                out.push(Comparator {
                    op: Op::Lt,
                    version: DefinitionVersion::zero_prerelease(major, 0, 0),
                });
                Some(())
            }
            (Some(major), Some(minor), None) => {
                out.push(Comparator {
                    op: Op::Lt,
                    version: DefinitionVersion::zero_prerelease(major, minor, 0),
                });
                Some(())
            }
            (Some(major), Some(minor), Some(patch)) => {
                out.push(Comparator {
                    op: Op::Lt,
                    version: DefinitionVersion {
                        major,
                        minor,
                        patch,
                        pre: v.pre,
                    },
                });
                Some(())
            }
        },
        Some(Op::Le) => match (v.major, v.minor, v.patch) {
            (None, _, _) => Some(()),
            (Some(major), None, _) => {
                out.push(Comparator {
                    op: Op::Lt,
                    version: DefinitionVersion::zero_prerelease(major.checked_add(1)?, 0, 0),
                });
                Some(())
            }
            (Some(major), Some(minor), None) => {
                out.push(Comparator {
                    op: Op::Lt,
                    version: DefinitionVersion::zero_prerelease(major, minor.checked_add(1)?, 0),
                });
                Some(())
            }
            (Some(major), Some(minor), Some(patch)) => {
                out.push(Comparator {
                    op: Op::Le,
                    version: DefinitionVersion {
                        major,
                        minor,
                        patch,
                        pre: v.pre,
                    },
                });
                Some(())
            }
        },
        Some(Op::Gt) => match (v.major, v.minor, v.patch) {
            (None, _, _) => {
                out.push(Comparator {
                    op: Op::Lt,
                    version: DefinitionVersion::zero_prerelease(0, 0, 0),
                });
                Some(())
            }
            (Some(major), None, _) => {
                out.push(Comparator {
                    op: Op::Ge,
                    version: DefinitionVersion::release(major.checked_add(1)?, 0, 0),
                });
                Some(())
            }
            (Some(major), Some(minor), None) => {
                out.push(Comparator {
                    op: Op::Ge,
                    version: DefinitionVersion::release(major, minor.checked_add(1)?, 0),
                });
                Some(())
            }
            (Some(major), Some(minor), Some(patch)) => {
                out.push(Comparator {
                    op: Op::Gt,
                    version: DefinitionVersion {
                        major,
                        minor,
                        patch,
                        pre: v.pre,
                    },
                });
                Some(())
            }
        },
    }
}

fn expand_x_range(v: &PartialVersion, out: &mut Vec<Comparator>) -> Option<()> {
    match (v.major, v.minor, v.patch) {
        (None, _, _) => Some(()),
        (Some(major), None, _) => {
            out.push(Comparator {
                op: Op::Ge,
                version: DefinitionVersion::release(major, 0, 0),
            });
            out.push(Comparator {
                op: Op::Lt,
                version: DefinitionVersion::zero_prerelease(major.checked_add(1)?, 0, 0),
            });
            Some(())
        }
        (Some(major), Some(minor), None) => {
            out.push(Comparator {
                op: Op::Ge,
                version: DefinitionVersion::release(major, minor, 0),
            });
            out.push(Comparator {
                op: Op::Lt,
                version: DefinitionVersion::zero_prerelease(major, minor.checked_add(1)?, 0),
            });
            Some(())
        }
        (Some(major), Some(minor), Some(patch)) => {
            out.push(Comparator {
                op: Op::Eq,
                version: DefinitionVersion {
                    major,
                    minor,
                    patch,
                    pre: v.pre.clone(),
                },
            });
            Some(())
        }
    }
}

fn expand_tilde(v: &PartialVersion, out: &mut Vec<Comparator>) -> Option<()> {
    match (v.major, v.minor, v.patch) {
        (None, _, _) => Some(()),
        (Some(major), None, _) => {
            out.push(Comparator {
                op: Op::Ge,
                version: DefinitionVersion::release(major, 0, 0),
            });
            out.push(Comparator {
                op: Op::Lt,
                version: DefinitionVersion::zero_prerelease(major.checked_add(1)?, 0, 0),
            });
            Some(())
        }
        (Some(major), Some(minor), patch) => {
            out.push(Comparator {
                op: Op::Ge,
                version: DefinitionVersion {
                    major,
                    minor,
                    patch: patch.unwrap_or(0),
                    pre: v.pre.clone(),
                },
            });
            out.push(Comparator {
                op: Op::Lt,
                version: DefinitionVersion::zero_prerelease(major, minor.checked_add(1)?, 0),
            });
            Some(())
        }
    }
}

fn expand_caret(v: &PartialVersion, out: &mut Vec<Comparator>) -> Option<()> {
    let Some(major) = v.major else {
        return Some(());
    };
    let lower = DefinitionVersion {
        major,
        minor: v.minor.unwrap_or(0),
        patch: v.patch.unwrap_or(0),
        pre: v.pre.clone(),
    };
    let upper = match (major, v.minor, v.patch) {
        (0, None, _) => DefinitionVersion::zero_prerelease(1, 0, 0),
        (0, Some(0), None) => DefinitionVersion::zero_prerelease(0, 1, 0),
        (0, Some(0), Some(patch)) => DefinitionVersion::zero_prerelease(0, 0, patch.checked_add(1)?),
        (0, Some(minor), _) => DefinitionVersion::zero_prerelease(0, minor.checked_add(1)?, 0),
        (major, _, _) => DefinitionVersion::zero_prerelease(major.checked_add(1)?, 0, 0),
    };
    out.push(Comparator {
        op: Op::Ge,
        version: lower,
    });
    out.push(Comparator {
        op: Op::Lt,
        version: upper,
    });
    Some(())
}

#[cfg(test)]
mod tests {
    use super::compatible_version_satisfied;

    #[test]
    fn caret_tilde_hyphen_union_and_x_ranges_match_node_semver() {
        for (range, version, expected) in [
            ("^1.2.3", "1.2.3", Some(true)),
            ("^1.2.3", "1.9.9", Some(true)),
            ("^1.2.3", "2.0.0", Some(false)),
            ("^1.2.3", "2.0.0-rc.1", Some(false)),
            ("^0.3.0", "0.3.7", Some(true)),
            ("^0.3.0", "0.4.0", Some(false)),
            ("^0.3.0", "0.4.0-alpha.1", Some(false)),
            ("^0.0.3", "0.0.3", Some(true)),
            ("^0.0.3", "0.0.4", Some(false)),
            ("^0.0.x", "0.0.9", Some(true)),
            ("^0.0.x", "0.1.0", Some(false)),
            ("~1.2.3", "1.2.9", Some(true)),
            ("~1.2.3", "1.3.0", Some(false)),
            ("~1.2", "1.2.5", Some(true)),
            ("~1", "1.9.0", Some(true)),
            ("~1", "2.0.0", Some(false)),
            ("1.2.3 - 2.3.4", "1.2.3", Some(true)),
            ("1.2.3 - 2.3.4", "2.3.4", Some(true)),
            ("1.2.3 - 2.3.4", "2.3.5", Some(false)),
            ("1.2 - 2.3", "2.3.9", Some(true)),
            ("1.2 - 2.3", "2.4.0", Some(false)),
            ("1.x || >=3.0.0 <4.0.0", "1.4.2", Some(true)),
            ("1.x || >=3.0.0 <4.0.0", "2.0.0", Some(false)),
            ("1.x || >=3.0.0 <4.0.0", "3.2.0", Some(true)),
            (">= 1.0.0 < 2.0.0", "2.0.0-rc.1", Some(true)),
            (">=1.0.0 <2.0.0", "1.0.0+build.123", Some(true)),
            ("1.0.0-alpha.2", "1.0.0-alpha.2", Some(true)),
            (">1.0.0-alpha.2 <1.0.0-alpha.10", "1.0.0-alpha.9", Some(true)),
            (">1.0.0-alpha.2 <1.0.0-alpha.10", "1.0.0-alpha.10", Some(false)),
            ("*", "0.0.1-alpha.0", Some(true)),
            ("invalid", "1.0.0", None),
            ("1.0.0", "1.0", None),
            ("*", "01.0.0", None),
        ] {
            assert_eq!(
                compatible_version_satisfied(range, version),
                expected,
                "range={range:?} version={version:?}"
            );
        }
    }
}
