use crate::engine::Engine;
use crate::light_dom::{self, LightQueues};
use crate::manifest::{DomComplexity, SsrMetadata};
use lol_html::html_content::{ContentType, Element};
use lol_html::{element, rewrite_str, Settings};
use serde_json::Value;
use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

pub const MAX_DEPTH: usize = 15;

const VOID_ELEMENTS: &[&str] = &[
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
    "track", "wbr",
];

pub struct Renderer<'a> {
    pub metadata: &'a HashMap<String, SsrMetadata>,
    pub engine: &'a Engine,
    pub state: &'a Value,
    pub track_ancestors: bool,
}

pub fn rewrite_pass(
    html: &str,
    renderer: &Renderer,
    depth: usize,
    ancestors: Vec<String>,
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
        light_dom::capture(html, &light_targets)?
    }));

    let stack = Rc::new(RefCell::new(ancestors));
    let error: Rc<RefCell<Option<String>>> = Rc::new(RefCell::new(None));
    let mut handlers = Vec::new();

    if renderer.track_ancestors {
        let stack_for_element = Rc::clone(&stack);
        let error_for_element = Rc::clone(&error);
        handlers.push(element!("*", move |el| {
            let tag = el.tag_name();
            let ancestors_before = stack_for_element.borrow().clone();
            if let Err(message) = handle_element(renderer, el, &tag, &ancestors_before, depth, &light) {
                error_for_element.borrow_mut().get_or_insert(message);
                return Ok(());
            }
            if !VOID_ELEMENTS.contains(&tag.as_str()) {
                stack_for_element.borrow_mut().push(tag);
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
                if let Err(message) = handle_element(renderer, el, &tag_name, &[], depth, &light) {
                    error_for_tag.borrow_mut().get_or_insert(message);
                }
                Ok(())
            }));
        }
    }

    let settings = handlers
        .into_iter()
        .fold(Settings::new(), |settings, handler| settings.append_element_content_handler(handler));
    let output = rewrite_str(html, settings).map_err(|err| err.to_string())?;

    let failure = error.borrow_mut().take();
    match failure {
        Some(message) => Err(message),
        None => Ok(output),
    }
}

fn handle_element(
    renderer: &Renderer,
    el: &mut Element,
    tag: &str,
    ancestors: &[String],
    depth: usize,
    light: &RefCell<LightQueues>,
) -> Result<(), String> {
    let Some(metadata) = renderer.metadata.get(tag) else {
        return Ok(());
    };
    if metadata.dom_complexity == DomComplexity::ClientOnly {
        return Ok(());
    }

    let attributes: Vec<(String, String)> = el
        .attributes()
        .iter()
        .map(|attribute| (attribute.name(), attribute.value()))
        .collect();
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

    let mut shadow = renderer.engine.render(tag, &attributes, &props, ancestors, &children)?;
    // Full-tier runtimes emit their own styles, so injecting staticStyles there would duplicate them.
    if let Some(css) = metadata
        .static_styles
        .as_deref()
        .filter(|css| !css.is_empty() && metadata.dom_complexity == DomComplexity::Minimal)
    {
        shadow = format!("<style>{css}</style>{shadow}");
    }
    if !metadata.dependencies.is_empty() {
        let mut nested_ancestors = ancestors.to_vec();
        nested_ancestors.push(tag.to_string());
        shadow = rewrite_pass(&shadow, renderer, depth + 1, nested_ancestors)?;
    }

    el.prepend(
        &format!(r#"<template shadowrootmode="open">{shadow}</template>"#),
        ContentType::Html,
    );
    Ok(())
}
