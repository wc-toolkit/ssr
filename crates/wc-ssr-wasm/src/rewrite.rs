use crate::engine::Engine;
use crate::light_dom::{self, LightQueues};
use crate::manifest::{DomComplexity, SsrMetadata};
use lol_html::html_content::{ContentType, Element};
use lol_html::{element, rewrite_str, Settings};
use serde::Serialize;
use serde_json::Value;
use std::cell::RefCell;
use std::collections::{BTreeMap, HashMap};
use std::rc::Rc;

pub const MAX_DEPTH: usize = 15;

const VOID_ELEMENTS: &[&str] = &[
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
    "track", "wbr",
];

/// An element above a component, with the attributes needed to recreate it in the DOM.
#[derive(Clone, Serialize)]
pub struct Ancestor {
    pub tag: String,
    pub attributes: BTreeMap<String, String>,
}

pub struct Renderer<'a> {
    pub metadata: &'a HashMap<String, SsrMetadata>,
    pub engine: &'a Engine,
    pub state: &'a Value,
    pub track_ancestors: bool,
}

/// Renders one HTML pass. `inherited` is the chain above this pass's root: the
/// document has none, and a nested shadow fragment has its host and host ancestors.
pub fn rewrite_pass(
    html: &str,
    renderer: &Renderer,
    depth: usize,
    inherited: Vec<Ancestor>,
) -> Result<String, String> {
    if depth > MAX_DEPTH {
        return Err(format!("maximum nesting depth of {MAX_DEPTH} exceeded"));
    }

    let light_targets: Vec<String> = renderer
        .metadata
        .iter()
        .filter(|(_, m)| m.needs_light_dom_children && m.dom_complexity != DomComplexity::ClientOnly)
        .map(|(tag, _)| tag.clone())
        .collect();
    let light = Rc::new(RefCell::new(if light_targets.is_empty() {
        LightQueues::new()
    } else {
        renderer.engine.profiler().time("rewrite.light_dom_capture", || light_dom::capture(html, &light_targets))?
    }));

    let base = inherited.len();
    let stack = Rc::new(RefCell::new(inherited));
    let error: Rc<RefCell<Option<String>>> = Rc::new(RefCell::new(None));
    let mut handlers = Vec::new();

    if renderer.track_ancestors {
        let stack_for_element = Rc::clone(&stack);
        let error_for_element = Rc::clone(&error);
        handlers.push(element!("*", move |el| {
            let tag = el.tag_name();
            let ancestry = stack_for_element.borrow().clone();
            let host = Ancestor { tag: tag.clone(), attributes: attributes_of(el) };
            if let Err(message) = handle_element(renderer, el, &tag, &ancestry, base, depth, &light) {
                error_for_element.borrow_mut().get_or_insert(message);
                return Ok(());
            }
            if !VOID_ELEMENTS.contains(&tag.as_str()) {
                stack_for_element.borrow_mut().push(host);
                let stack_for_end = Rc::clone(&stack_for_element);
                el.on_end_tag(Box::new(move |_| {
                    stack_for_end.borrow_mut().pop();
                    Ok(())
                }))?;
            }
            Ok(())
        }));
    } else {
        let error_for_tag = Rc::clone(&error);
        for (tag_name, metadata) in renderer.metadata {
            if metadata.dom_complexity == DomComplexity::ClientOnly {
                continue;
            }
            let tag_name = tag_name.clone();
            let error_for_tag = Rc::clone(&error_for_tag);
            let light = Rc::clone(&light);
            handlers.push(element!(tag_name.clone(), move |el| {
                if let Err(message) = handle_element(renderer, el, &tag_name, &[], 0, depth, &light) {
                    error_for_tag.borrow_mut().get_or_insert(message);
                }
                Ok(())
            }));
        }
    }

    let settings = handlers
        .into_iter()
        .fold(Settings::new(), |settings, handler| settings.append_element_content_handler(handler));
    let output = renderer
        .engine
        .profiler()
        .time("rewrite.lol_html_pass", || rewrite_str(html, settings))
        .map_err(|err| err.to_string())?;

    let failure = error.borrow_mut().take();
    match failure {
        Some(message) => Err(message),
        None => Ok(output),
    }
}

fn attributes_of(el: &Element) -> BTreeMap<String, String> {
    el.attributes()
        .iter()
        .map(|attribute| (attribute.name(), attribute.value()))
        .collect()
}

/// `ancestry` is the full chain above `el`; entries from `base` onward lie in the
/// same shadow scope as `el` and form its DOM ancestors.
fn handle_element(
    renderer: &Renderer,
    el: &mut Element,
    tag: &str,
    ancestry: &[Ancestor],
    base: usize,
    depth: usize,
    light: &RefCell<LightQueues>,
) -> Result<(), String> {
    let Some(metadata) = renderer.metadata.get(tag) else {
        return Ok(());
    };
    if metadata.dom_complexity == DomComplexity::ClientOnly {
        return Ok(());
    }

    let attributes: Vec<(String, String)> = attributes_of(el).into_iter().collect();
    let props = renderer.state.get(tag).cloned().unwrap_or_else(|| Value::Object(Default::default()));

    let children = if metadata.needs_light_dom_children {
        light
            .borrow_mut()
            .get_mut(tag)
            .and_then(|queue| queue.pop_front())
            .ok_or_else(|| format!("<{tag}>: light DOM children were not captured"))?
    } else {
        String::new()
    };

    let scope = &ancestry[base.min(ancestry.len())..];
    let mut shadow = renderer
        .engine
        .profiler()
        .time("element.render_total", || renderer.engine.render(tag, &attributes, &props, ancestry, scope, &children))?;
    // Full-tier runtimes emit their own styles, so injecting staticStyles there would duplicate them.
    if let Some(css) = metadata
        .static_styles
        .as_deref()
        .filter(|css| !css.is_empty() && metadata.dom_complexity == DomComplexity::Minimal)
    {
        shadow = format!("<style>{css}</style>{shadow}");
    }
    if !metadata.dependencies.is_empty() {
        let mut nested = ancestry.to_vec();
        nested.push(Ancestor { tag: tag.to_string(), attributes: attributes.into_iter().collect() });
        shadow = rewrite_pass(&shadow, renderer, depth + 1, nested)?;
    }

    el.prepend(
        &format!(r#"<template shadowrootmode="open">{shadow}</template>"#),
        ContentType::Html,
    );
    Ok(())
}
