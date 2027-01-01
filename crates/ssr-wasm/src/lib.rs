mod abi;
mod engine;
mod light_dom;
mod limits;
mod manifest;
mod profile;
mod rewrite;

use engine::{Bundle, Engine};
use limits::{Budget, Limits};
use profile::Profiler;
use rewrite::{rewrite_pass, Renderer};
use serde_json::{Map, Value};
use manifest::Metadata;

pub fn render_html(raw_html: &str, bundle: Bundle, state_json: &str, limits: Limits) -> Result<String, String> {
    render_with_profiler(raw_html, bundle, state_json, limits, Profiler::new(false))
        .map(|(html, _)| html)
}

/// Like `render_html`, and also returns per-stage timings (`{ stage: { ms, count } }`).
pub fn render_html_profiled(
    raw_html: &str,
    bundle: Bundle,
    state_json: &str,
    limits: Limits,
) -> Result<(String, Value), String> {
    render_with_profiler(raw_html, bundle, state_json, limits, Profiler::new(true))
        .map(|(html, profiler)| (html, profiler.into_json()))
}

fn render_with_profiler(
    raw_html: &str,
    bundle: Bundle,
    state_json: &str,
    limits: Limits,
    profiler: Profiler,
) -> Result<(String, Profiler), String> {
    let budget = Budget::start(limits);
    // With no manifest, use the full DOM tier as the zero-config compatibility fallback.
    let loaded = manifest::loaded();
    let empty = Metadata::new();
    let manifest_metadata: &Metadata = loaded.as_deref().unwrap_or(&empty);
    let state: Value = if state_json.trim().is_empty() {
        Value::Object(Map::new())
    } else {
        serde_json::from_str(state_json).map_err(|err| format!("invalid state JSON: {err}"))?
    };
    let rendered = || manifest_metadata.values().filter(|m| m.dom_complexity != manifest::DomComplexity::ClientOnly);
    let track_ancestors = rendered().any(|m| m.needs_ancestor_stack);
    // The ancestor chain is built in the DOM, so components that need it run on the full tier.
    let full_tier = loaded.is_none()
        || rendered().any(|m| m.dom_complexity == manifest::DomComplexity::Full || m.needs_ancestor_stack);
    let engine = Engine::new(bundle, full_tier, profiler, &budget).map_err(|err| budget.explain(err))?;
    let defaults: Metadata = match &loaded {
        Some(_) => Metadata::new(),
        None => engine
            .defined_tags()
            .map_err(|err| budget.explain(err))?
            .into_iter()
            .map(|tag| (tag, manifest::SsrMetadata::default()))
            .collect(),
    };
    let metadata = if loaded.is_some() { manifest_metadata } else { &defaults };
    let renderer = Renderer {
        metadata,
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
