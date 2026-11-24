use crate::rewrite::Ancestor;
use rquickjs::module::{Declared, WriteOptions};
use rquickjs::{CatchResultExt, Context, Ctx, Module, Runtime};
use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};

const MINIMAL_SHIM: &str = include_str!("../../../packages/ssr-shim/dist/shim.js");
const FULL_SHIM: &str = include_str!("../../../packages/ssr-shim/dist/full.js");

/// The component's context: the full chain above it (`ancestors` tag names and
/// `elements` with attributes), and `scope`, the part inside its own shadow root,
/// which the DOM ancestor chain is built from.
#[derive(Serialize)]
struct JsContext<'a> {
    ancestors: Vec<&'a str>,
    elements: &'a [Ancestor],
    scope: &'a [Ancestor],
}

impl<'a> JsContext<'a> {
    fn new(elements: &'a [Ancestor], scope: &'a [Ancestor]) -> Self {
        Self {
            ancestors: elements.iter().map(|ancestor| ancestor.tag.as_str()).collect(),
            elements,
            scope,
        }
    }
}

#[derive(Deserialize)]
struct Reply {
    ok: bool,
    id: Option<u32>,
    html: Option<String>,
    error: Option<String>,
}

fn reply(raw: &str) -> Result<Reply, String> {
    serde_json::from_str(raw).map_err(|err| format!("invalid shim reply: {err}"))
}

thread_local! {
    // Compiled bytecode for the shim and component bundle, keyed by tier and bundle hash.
    // Each render still gets a fresh runtime, so no state carries over between renders.
    static BYTECODE: RefCell<HashMap<(bool, u64), (Vec<u8>, Vec<u8>)>> = RefCell::new(HashMap::new());
}

const MAX_CACHED_BUNDLES: usize = 16;

const SHIM_MODULE: &str = "wc-ssr-shim.js";
const BUNDLE_MODULE: &str = "wc-ssr-components.js";

pub struct Engine {
    context: Context,
    _runtime: Runtime,
}

impl Engine {
    pub fn new(component_bundle_js: &str, full_tier: bool) -> Result<Self, String> {
        let runtime = Runtime::new().map_err(|err| err.to_string())?;
        let context = Context::full(&runtime).map_err(|err| err.to_string())?;
        let shim = if full_tier { FULL_SHIM } else { MINIMAL_SHIM };
        let key = (full_tier, hash(component_bundle_js));
        context.with(|ctx| {
            let cached = BYTECODE.with(|cache| cache.borrow().get(&key).cloned());
            let (shim_bytes, bundle_bytes) = match cached {
                Some(bytes) => bytes,
                None => {
                    let bytes = (
                        compile(&ctx, SHIM_MODULE, shim)?,
                        compile(&ctx, BUNDLE_MODULE, component_bundle_js)?,
                    );
                    BYTECODE.with(|cache| {
                        let mut cache = cache.borrow_mut();
                        if cache.len() >= MAX_CACHED_BUNDLES {
                            cache.clear();
                        }
                        cache.insert(key, bytes.clone());
                    });
                    bytes
                }
            };
            load(&ctx, &shim_bytes).map_err(|err| format!("shim failed to load: {err}"))?;
            load(&ctx, &bundle_bytes).map_err(|err| format!("component bundle failed: {err}"))?;
            while ctx.execute_pending_job() {}
            Ok::<(), String>(())
        })?;
        Ok(Self { context, _runtime: runtime })
    }

    pub fn render(
        &self,
        tag_name: &str,
        attributes: &[(String, String)],
        props: &serde_json::Value,
        ancestry: &[Ancestor],
        scope: &[Ancestor],
        light_dom: &str,
    ) -> Result<String, String> {
        let attributes: serde_json::Map<String, serde_json::Value> = attributes
            .iter()
            .map(|(name, value)| (name.clone(), serde_json::Value::String(value.clone())))
            .collect();
        let start_script = format!(
            "globalThis.__wcOut = (() => {{ try {{ return JSON.stringify({{ ok: true, id: __wcSsr.start({}, {}, {}, {}, {}) }}); }} catch (err) {{ return JSON.stringify({{ ok: false, error: String(err && err.message || err) }}); }} }})();",
            serde_json::to_string(tag_name).map_err(|err| err.to_string())?,
            serde_json::to_string(&attributes).map_err(|err| err.to_string())?,
            serde_json::to_string(props).map_err(|err| err.to_string())?,
            serde_json::to_string(&JsContext::new(ancestry, scope)).map_err(|err| err.to_string())?,
            serde_json::to_string(light_dom).map_err(|err| err.to_string())?,
        );
        self.context.with(|ctx| {
            ctx.eval::<(), _>(start_script.as_str())
                .catch(&ctx)
                .map_err(|err| format!("render <{tag_name}> failed: {err}"))?;
            let started = reply(&ctx.eval::<String, _>("globalThis.__wcOut").catch(&ctx).map_err(|err| err.to_string())?)?;
            if !started.ok {
                return Err(started.error.unwrap_or_default());
            }
            let id = started.id.ok_or_else(|| format!("render <{tag_name}> returned no id"))?;

            while ctx.execute_pending_job() {}

            let finish_script = format!(
                "globalThis.__wcOut = (() => {{ try {{ return JSON.stringify({{ ok: true, html: __wcSsr.finish({id}) }}); }} catch (err) {{ return JSON.stringify({{ ok: false, error: String(err && err.message || err) }}); }} }})();"
            );
            ctx.eval::<(), _>(finish_script.as_str()).catch(&ctx).map_err(|err| err.to_string())?;
            let finished = reply(&ctx.eval::<String, _>("globalThis.__wcOut").catch(&ctx).map_err(|err| err.to_string())?)?;
            match (finished.ok, finished.html, finished.error) {
                (true, Some(html), _) => Ok(html),
                (_, _, error) => Err(error.unwrap_or_else(|| format!("render <{tag_name}> failed"))),
            }
        })
    }
}

fn hash(source: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    source.hash(&mut hasher);
    hasher.finish()
}

fn compile(ctx: &Ctx, name: &str, source: &str) -> Result<Vec<u8>, String> {
    let module: Module<Declared> = Module::declare(ctx.clone(), name, source.as_bytes())
        .catch(ctx)
        .map_err(|err| format!("{name} failed to compile: {err}"))?;
    module
        .write(WriteOptions::default())
        .map_err(|err| format!("{name} failed to serialize: {err}"))
}

fn load(ctx: &Ctx, bytes: &[u8]) -> Result<(), String> {
    // SAFETY: the bytes were produced in this process by `compile` with the same QuickJS build.
    let module = unsafe { Module::load(ctx.clone(), bytes) }.catch(ctx).map_err(|err| err.to_string())?;
    let (_evaluated, promise) = module.eval().catch(ctx).map_err(|err| err.to_string())?;
    promise.finish::<()>().catch(ctx).map_err(|err| err.to_string())
}
