use serde::Deserialize;
use std::cell::RefCell;
use std::collections::BTreeMap;
use std::rc::Rc;

#[derive(Debug, Deserialize, Clone, Copy, Default, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum DomComplexity {
    ClientOnly,
    #[default]
    Minimal,
    Full,
}

#[derive(Debug, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct SsrMetadata {
    #[serde(default)]
    pub dom_complexity: DomComplexity,
    #[serde(default)]
    pub static_styles: Option<String>,
    #[serde(default)]
    pub needs_light_dom_children: bool,
    #[serde(default)]
    pub needs_ancestor_stack: bool,
    #[serde(default)]
    pub dependencies: Vec<String>,
}

/// The SSR manifest: metadata by tag name, `{ "my-card": { ... } }`. A `BTreeMap`, not a `HashMap`: a hash map seeds itself from the
/// platform's random source, which workerd forbids outside a request.
pub type Metadata = BTreeMap<String, SsrMetadata>;

thread_local! {
    // The manifest loaded into this instance by `wc_load_manifest`. `None` means none was given.
    static LOADED: RefCell<Option<Rc<Metadata>>> = const { RefCell::new(None) };
}

/// Parses a manifest and keeps it for the renders that follow. An empty string means no manifest.
pub fn load(manifest_json: &str) -> Result<(), String> {
    let metadata = if manifest_json.trim().is_empty() { None } else { Some(Rc::new(parse(manifest_json)?)) };
    LOADED.with(|slot| *slot.borrow_mut() = metadata);
    Ok(())
}

pub fn loaded() -> Option<Rc<Metadata>> {
    LOADED.with(|slot| slot.borrow().clone())
}

pub fn parse(manifest_json: &str) -> Result<Metadata, String> {
    serde_json::from_str(manifest_json).map_err(|err| format!("invalid manifest: {err}"))
}
