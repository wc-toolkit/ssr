mod abi;
mod engine;
mod light_dom;
mod limits;
mod manifest;
mod profile;
mod rewrite;

use engine::Engine;
use limits::{Budget, Limits};
use profile::Profiler;
use rewrite::{rewrite_pass, Renderer};
use serde_json::{Map, Value};
use std::collections::HashMap;

pub fn render_html(
    raw_html: &str,
    manifest_json: &str,
    component_bundle_js: &str,
    state_json: &str,
    limits: Limits,
) -> Result<String, String> {
    render_with_profiler(raw_html, manifest_json, component_bundle_js, state_json, limits, Profiler::new(false))
        .map(|(html, _)| html)
}

/// Like `render_html`, and also returns per-stage timings (`{ stage: { ms, count } }`).
pub fn render_html_profiled(
    raw_html: &str,
    manifest_json: &str,
    component_bundle_js: &str,
    state_json: &str,
    limits: Limits,
) -> Result<(String, Value), String> {
    render_with_profiler(raw_html, manifest_json, component_bundle_js, state_json, limits, Profiler::new(true))
        .map(|(html, profiler)| (html, profiler.into_json()))
}

fn render_with_profiler(
    raw_html: &str,
    manifest_json: &str,
    component_bundle_js: &str,
    state_json: &str,
    limits: Limits,
    profiler: Profiler,
) -> Result<(String, Profiler), String> {
    let budget = Budget::start(limits);
    // An empty manifest means none was given: every element the bundle defines renders as minimal.
    let has_manifest = !manifest_json.trim().is_empty();
    let mut metadata = if has_manifest {
        profiler.time("render.manifest_parse", || manifest::parse(manifest_json))?
    } else {
        HashMap::new()
    };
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
    let engine = Engine::new(component_bundle_js, full_tier, profiler, &budget).map_err(|err| budget.explain(err))?;
    if !has_manifest {
        for tag in engine.defined_tags().map_err(|err| budget.explain(err))? {
            metadata.insert(tag, manifest::SsrMetadata::default());
        }
    }
    let renderer = Renderer {
        metadata: &metadata,
        engine: &engine,
        state: &state,
        track_ancestors,
    };
    let html = engine
        .profiler()
        .time("render.rewrite_total", || rewrite_pass(raw_html, &renderer, 0, Vec::new()))
        .map_err(|err| budget.explain(err))?;
    drop(renderer);
    Ok((html, engine.into_profiler()))
}
