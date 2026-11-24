use lol_html::{comments, element, rewrite_str, text, Settings};
use std::cell::RefCell;
use std::collections::{HashMap, VecDeque};
use std::rc::Rc;

const VOID_ELEMENTS: &[&str] = &[
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
    "track", "wbr",
];

/// Light DOM children for each `needsLightDomChildren` host, in document order per tag name.
pub type LightQueues = HashMap<String, VecDeque<String>>;

struct Active {
    id: usize,
    slot: usize,
    buffer: String,
}

#[derive(Default)]
struct State {
    next_id: usize,
    open: Vec<usize>,
    active: Vec<Active>,
    slots: Vec<Option<String>>,
    order: Vec<(String, usize)>,
}

/// Serializes the children of each target element from the token stream, since
/// `lol_html` cannot return raw inner HTML. Output matches the DOM for well-formed
/// markup; the rewriter's own output is discarded.
pub fn capture(html: &str, targets: &[String]) -> Result<LightQueues, String> {
    let state = Rc::new(RefCell::new(State::default()));
    let mut handlers = Vec::new();

    {
        let state = Rc::clone(&state);
        let targets = targets.to_vec();
        handlers.push(element!("*", move |el| {
            let tag = el.tag_name();
            let mut state_ref = state.borrow_mut();
            let id = state_ref.next_id;
            state_ref.next_id += 1;

            if targets.contains(&tag) {
                let slot = state_ref.slots.len();
                state_ref.slots.push(None);
                state_ref.order.push((tag.clone(), slot));
                state_ref.active.push(Active { id, slot, buffer: String::new() });
            } else {
                let start = start_tag(el);
                for active in state_ref.active.iter_mut() {
                    active.buffer.push_str(&start);
                }
            }

            if !VOID_ELEMENTS.contains(&tag.as_str()) {
                state_ref.open.push(id);
                drop(state_ref);
                let state_for_end = Rc::clone(&state);
                el.on_end_tag(Box::new(move |end| {
                    let mut state = state_for_end.borrow_mut();
                    state.open.pop();
                    if state.active.last().map(|a| a.id) == Some(id) {
                        let finished = state.active.pop().expect("active capture");
                        state.slots[finished.slot] = Some(finished.buffer);
                    } else {
                        let close = format!("</{}>", end.name());
                        for active in state.active.iter_mut() {
                            active.buffer.push_str(&close);
                        }
                    }
                    Ok(())
                }))?;
            }
            Ok(())
        }));
    }

    {
        let state = Rc::clone(&state);
        handlers.push(text!("*", move |chunk| {
            for active in state.borrow_mut().active.iter_mut() {
                active.buffer.push_str(chunk.as_str());
            }
            Ok(())
        }));
    }

    {
        let state = Rc::clone(&state);
        handlers.push(comments!("*", move |comment| {
            let text = format!("<!--{}-->", comment.text());
            for active in state.borrow_mut().active.iter_mut() {
                active.buffer.push_str(&text);
            }
            Ok(())
        }));
    }

    let settings = handlers
        .into_iter()
        .fold(Settings::new(), |settings, handler| settings.append_element_content_handler(handler));
    let _ = rewrite_str(html, settings).map_err(|err| err.to_string())?;

    let state = state.borrow();
    let mut queues: LightQueues = HashMap::new();
    for (tag, slot) in &state.order {
        let inner = state.slots[*slot].clone().unwrap_or_default();
        queues.entry(tag.clone()).or_default().push_back(inner);
    }
    Ok(queues)
}

fn start_tag(el: &lol_html::html_content::Element) -> String {
    let mut out = format!("<{}", el.tag_name());
    for attribute in el.attributes() {
        out.push(' ');
        out.push_str(&attribute.name());
        out.push_str("=\"");
        out.push_str(&attribute.value().replace('&', "&amp;").replace('"', "&quot;"));
        out.push('"');
    }
    out.push('>');
    out
}
