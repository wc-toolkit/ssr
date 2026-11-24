mod abi;
mod engine;
mod light_dom;
mod manifest;
mod rewrite;

use engine::Engine;
use rewrite::{rewrite_pass, Renderer};
use serde_json::{Map, Value};

pub fn render_html(
    raw_html: &str,
    manifest_json: &str,
    component_bundle_js: &str,
    state_json: &str,
) -> Result<String, String> {
    let metadata = manifest::parse(manifest_json)?;
    let state: Value = if state_json.trim().is_empty() {
        Value::Object(Map::new())
    } else {
        serde_json::from_str(state_json).map_err(|err| format!("invalid state JSON: {err}"))?
    };
    let rendered = || metadata.values().filter(|m| m.dom_complexity != manifest::DomComplexity::ClientOnly);
    let track_ancestors = rendered().any(|m| m.needs_ancestor_stack);
    // The ancestor chain is built in the DOM, so components that need it run on the full tier.
    let full_tier = rendered().any(|m| {
        m.dom_complexity == manifest::DomComplexity::Full || m.needs_ancestor_stack
    });
    let engine = Engine::new(component_bundle_js, full_tier)?;
    let renderer = Renderer {
        metadata: &metadata,
        engine: &engine,
        state: &state,
        track_ancestors,
    };
    rewrite_pass(raw_html, &renderer, 0, Vec::new())
}
