use serde::Deserialize;
use std::collections::HashMap;

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    #[serde(default)]
    modules: Vec<Module>,
}

#[derive(Debug, Deserialize, Default)]
struct Module {
    #[serde(default)]
    declarations: Vec<Declaration>,
}

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct Declaration {
    tag_name: Option<String>,
    #[serde(rename = "x-ssr")]
    x_ssr: Option<SsrMetadata>,
}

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

pub fn parse(manifest_json: &str) -> Result<HashMap<String, SsrMetadata>, String> {
    let manifest: Manifest =
        serde_json::from_str(manifest_json).map_err(|err| format!("invalid manifest: {err}"))?;
    let mut metadata = HashMap::new();
    for declaration in manifest.modules.into_iter().flat_map(|m| m.declarations) {
        if let Some(tag_name) = declaration.tag_name {
            metadata.insert(tag_name, declaration.x_ssr.unwrap_or_default());
        }
    }
    Ok(metadata)
}
