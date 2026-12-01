use crate::limits::Budget;
use crate::profile::Profiler;
use crate::rewrite::Ancestor;
use rquickjs::module::{Declared, WriteOptions};
use rquickjs::{CatchResultExt, CaughtError, Context, Ctx, Function, Module, Object, Runtime};
use serde::Serialize;
use std::borrow::Cow;
use std::cell::RefCell;
use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};

const MINIMAL_SHIM: &str = include_str!("../../../packages/wc-ssr/shim/dist/shim.js");
const FULL_SHIM: &str = include_str!("../../../packages/wc-ssr/shim/dist/full.js");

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

// The shim's bytecode, compiled at build time by `scripts/build-wasm.mjs`. An empty file means
// the shim was not precompiled, and the engine compiles it from source instead.
const SHIM_BYTECODE: [&[u8]; 2] = [
    include_bytes!("../precompiled/shim-minimal.qjsc"),
    include_bytes!("../precompiled/shim-full.qjsc"),
];

thread_local! {
    // Compiled bytecode for each component bundle, keyed by tier and bundle hash. Each render
    // still gets a fresh runtime, so no state carries over between renders.
    static BYTECODE: RefCell<HashMap<(bool, u64), Vec<u8>>> = RefCell::new(HashMap::new());
    // The bundle bytecode from `load_artifact`, for `Bundle::Artifact` renders.
    static ARTIFACT: RefCell<Option<Vec<u8>>> = RefCell::new(None);
    // Shim bytecode compiled from source, used only when none was embedded.
    static SHIM_FALLBACK: RefCell<[Option<Vec<u8>>; 2]> = RefCell::new([None, None]);
}

const MAX_CACHED_BUNDLES: usize = 16;

const SHIM_MODULE: &str = "wc-ssr-shim.js";
const ARTIFACT_MAGIC: &[u8; 8] = b"WCSSRART";
const ARTIFACT_VERSION: u32 = 1;
const ARTIFACT_HEADER_LEN: usize = 8 + 4 + 8;

/// A component bundle for one render: its source, or the artifact loaded into this instance.
#[derive(Clone, Copy)]
pub enum Bundle<'a> {
    Source(&'a str),
    Artifact,
}
const BUNDLE_MODULE: &str = "wc-ssr-components.js";

pub struct Engine {
    context: Context,
    _runtime: Runtime,
    profiler: Profiler,
}

impl Engine {
    pub fn new(bundle: Bundle, full_tier: bool, profiler: Profiler, budget: &Budget) -> Result<Self, String> {
        let runtime = profiler.time("engine.runtime_create", || Runtime::new().map_err(|err| err.to_string()))?;
        if let Some(bytes) = budget.memory_bytes() {
            runtime.set_memory_limit(bytes);
        }
        if let Some(check) = budget.interrupt_check() {
            runtime.set_interrupt_handler(Some(Box::new(check)));
        }
        let context = profiler.time("engine.context_create", || Context::full(&runtime).map_err(|err| err.to_string()))?;
        context.with(|ctx| {
            let shim_bytes = shim_bytecode(&ctx, full_tier, &profiler)?;
            let bundle_bytes = match bundle {
                Bundle::Source(source) => bundle_bytecode(&ctx, (full_tier, hash(source)), source, &profiler)?,
                Bundle::Artifact => ARTIFACT
                    .with(|artifact| artifact.borrow().clone())
                    .ok_or("no artifact is loaded")?,
            };
            profiler.time("engine.load_shim", || load(&ctx, &shim_bytes, &profiler))
                .map_err(|err| format!("shim failed to load: {err}"))?;
            profiler.time("engine.load_bundle", || load(&ctx, &bundle_bytes, &profiler))
                .map_err(|err| format!("component bundle failed: {err}"))?;
            profiler.time("engine.jobs_after_load", || while ctx.execute_pending_job() {});
            Ok::<(), String>(())
        })?;
        Ok(Self { context, _runtime: runtime, profiler })
    }

    pub fn profiler(&self) -> &Profiler {
        &self.profiler
    }

    pub fn into_profiler(self) -> Profiler {
        self.profiler
    }

    /// Tag names the component bundle passed to `customElements.define`.
    pub fn defined_tags(&self) -> Result<Vec<String>, String> {
        self.context.with(|ctx| {
            let shim: Object = ctx.globals().get("__wcSsr").catch(&ctx).map_err(|err| err.to_string())?;
            let defined: Function = shim.get("defined").catch(&ctx).map_err(|err| err.to_string())?;
            let tags: Vec<String> = defined.call(()).catch(&ctx).map_err(caught_message)?;
            Ok(tags)
        })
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
        let profiler = &self.profiler;
        let (attributes_json, props_json, context_json) = profiler.time("element.encode_args", || -> Result<_, String> {
            let attributes: serde_json::Map<String, serde_json::Value> = attributes
                .iter()
                .map(|(name, value)| (name.clone(), serde_json::Value::String(value.clone())))
                .collect();
            Ok((
                serde_json::to_string(&attributes).map_err(|err| err.to_string())?,
                serde_json::to_string(props).map_err(|err| err.to_string())?,
                serde_json::to_string(&JsContext::new(ancestry, scope)).map_err(|err| err.to_string())?,
            ))
        })?;
        self.context.with(|ctx| {
            let shim: Object = ctx.globals().get("__wcSsr").catch(&ctx).map_err(|err| err.to_string())?;
            let start: Function = shim.get("start").catch(&ctx).map_err(|err| err.to_string())?;
            let finish: Function = shim.get("finish").catch(&ctx).map_err(|err| err.to_string())?;
            let id: u32 = profiler
                .time("element.start", || start.call((tag_name, attributes_json, props_json, context_json, light_dom)))
                .catch(&ctx)
                .map_err(caught_message)?;

            profiler.time("element.drain_jobs", || while ctx.execute_pending_job() {});

            profiler.time("element.finish", || finish.call((id,)))
                .catch(&ctx)
                .map_err(caught_message)
        })
    }
}

/// The message of a JS exception, as the shim's `String(err && err.message || err)` gave it.
fn caught_message(err: CaughtError) -> String {
    match err {
        CaughtError::Exception(exception) => match exception.message().filter(|message| !message.is_empty()) {
            Some(message) => message,
            // `String(err)` for an error with an empty message is just its name.
            None => exception.get::<_, Option<String>>("name").ok().flatten().unwrap_or_else(|| "Error".to_string()),
        },
        CaughtError::Value(value) => value
            .as_string()
            .and_then(|text| text.to_string().ok())
            .unwrap_or_else(|| format!("{value:?}")),
        CaughtError::Error(error) => error.to_string(),
    }
}

/// The shim's bytecode: the copy embedded at build time, or compiled from source if none was embedded.
fn shim_bytecode(ctx: &Ctx, full_tier: bool, profiler: &Profiler) -> Result<Cow<'static, [u8]>, String> {
    let embedded = SHIM_BYTECODE[full_tier as usize];
    if !embedded.is_empty() {
        return Ok(Cow::Borrowed(embedded));
    }
    if let Some(bytes) = SHIM_FALLBACK.with(|cache| cache.borrow()[full_tier as usize].clone()) {
        return Ok(Cow::Owned(bytes));
    }
    let source = if full_tier { FULL_SHIM } else { MINIMAL_SHIM };
    let bytes = profiler.time("engine.bytecode_compile_shim", || compile(ctx, SHIM_MODULE, source, WriteOptions::default()))?;
    SHIM_FALLBACK.with(|cache| cache.borrow_mut()[full_tier as usize] = Some(bytes.clone()));
    Ok(Cow::Owned(bytes))
}

fn bundle_bytecode(ctx: &Ctx, key: (bool, u64), source: &str, profiler: &Profiler) -> Result<Vec<u8>, String> {
    if let Some(bytes) = BYTECODE.with(|cache| cache.borrow().get(&key).cloned()) {
        return Ok(bytes);
    }
    let bytes = profiler.time("engine.bytecode_compile_bundle", || compile(ctx, BUNDLE_MODULE, source, WriteOptions::default()))?;
    BYTECODE.with(|cache| {
        let mut cache = cache.borrow_mut();
        if cache.len() >= MAX_CACHED_BUNDLES {
            cache.clear();
        }
        cache.insert(key, bytes.clone());
    });
    Ok(bytes)
}

/// Compiles a component bundle to an artifact: a header, then the bytecode. The header names the
/// build that compiled it, so `load_artifact` can reject bytecode from a different wasm build.
pub fn compile_artifact(source: &str) -> Result<Vec<u8>, String> {
    let runtime = Runtime::new().map_err(|err| err.to_string())?;
    let context = Context::full(&runtime).map_err(|err| err.to_string())?;
    let bytecode = context.with(|ctx| compile(&ctx, BUNDLE_MODULE, source, WriteOptions::default()))?;
    let mut artifact = Vec::with_capacity(ARTIFACT_HEADER_LEN + bytecode.len());
    artifact.extend_from_slice(ARTIFACT_MAGIC);
    artifact.extend_from_slice(&ARTIFACT_VERSION.to_le_bytes());
    artifact.extend_from_slice(&build_fingerprint().to_le_bytes());
    artifact.extend_from_slice(&bytecode);
    Ok(artifact)
}

/// Checks an artifact's header, then keeps its bytecode for the renders that follow.
pub fn load_artifact(artifact: &[u8]) -> Result<(), String> {
    if artifact.len() < ARTIFACT_HEADER_LEN || &artifact[..8] != ARTIFACT_MAGIC {
        return Err("not a wc-ssr artifact; build one with compileComponents".to_string());
    }
    let version = u32::from_le_bytes(artifact[8..12].try_into().expect("four bytes"));
    if version != ARTIFACT_VERSION {
        return Err(format!("artifact format version {version} is not supported; rebuild it with compileComponents"));
    }
    let fingerprint = u64::from_le_bytes(artifact[12..20].try_into().expect("eight bytes"));
    if fingerprint != build_fingerprint() {
        return Err("artifact was built by a different wc-ssr build; rebuild it with compileComponents".to_string());
    }
    ARTIFACT.with(|slot| *slot.borrow_mut() = Some(artifact[ARTIFACT_HEADER_LEN..].to_vec()));
    Ok(())
}

/// Identifies this wasm build by its embedded shim bytecode, which changes whenever the engine or
/// the shim changes. FNV-1a, so the value doesn't depend on the Rust version.
fn build_fingerprint() -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in SHIM_BYTECODE.iter().flat_map(|bytes| bytes.iter()).chain(ARTIFACT_VERSION.to_le_bytes().iter()) {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

/// Compiles one tier's shim to bytecode, for embedding at build time.
pub fn compile_shim(full_tier: bool) -> Result<Vec<u8>, String> {
    let runtime = Runtime::new().map_err(|err| err.to_string())?;
    let context = Context::full(&runtime).map_err(|err| err.to_string())?;
    let source = if full_tier { FULL_SHIM } else { MINIMAL_SHIM };
    let options = WriteOptions { strip_debug: true, ..WriteOptions::default() };
    context.with(|ctx| compile(&ctx, SHIM_MODULE, source, options))
}

fn hash(source: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    source.hash(&mut hasher);
    hasher.finish()
}

fn compile(ctx: &Ctx, name: &str, source: &str, options: WriteOptions) -> Result<Vec<u8>, String> {
    let module: Module<Declared> = Module::declare(ctx.clone(), name, source.as_bytes())
        .catch(ctx)
        .map_err(|err| format!("{name} failed to compile: {err}"))?;
    module
        .write(options)
        .map_err(|err| format!("{name} failed to serialize: {err}"))
}

fn load(ctx: &Ctx, bytes: &[u8], profiler: &Profiler) -> Result<(), String> {
    // SAFETY: the bytes were produced in this process by `compile` with the same QuickJS build.
    let module = profiler.time("engine.bytecode_read", || unsafe { Module::load(ctx.clone(), bytes) })
        .catch(ctx)
        .map_err(|err| err.to_string())?;
    let (_evaluated, promise) = profiler.time("engine.module_eval", || module.eval()).catch(ctx).map_err(|err| err.to_string())?;
    profiler.time("engine.module_finish", || promise.finish::<()>()).catch(ctx).map_err(|err| err.to_string())
}
