use crate::engine::Bundle;
use crate::limits::Limits;
use serde::{Deserialize, Serialize};
use std::mem::ManuallyDrop;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RenderRequest {
    raw_html: String,
    component_bundle_js: String,
    state_json: String,
    #[serde(default)]
    profile: bool,
    #[serde(default)]
    limits: Limits,
    /// Render the artifact loaded by `wc_load_artifact` instead of compiling `component_bundle_js`.
    #[serde(default)]
    artifact: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RenderResponse {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    html: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    profile: Option<serde_json::Value>,
}

/// Compiles one tier's shim to QuickJS bytecode and returns it as a packed `(ptr << 32) | len`.
/// The caller must free it with `wc_free`. Build-time only: `scripts/build-wasm.mjs` embeds the result.
#[no_mangle]
pub extern "C" fn wc_compile_shim(full_tier: u32) -> u64 {
    let bytes = crate::engine::compile_shim(full_tier != 0).expect("shim compiles");
    let len = bytes.len() as u64;
    let ptr = Box::into_raw(bytes.into_boxed_slice()) as *mut u8 as u64;
    (ptr << 32) | len
}

#[no_mangle]
pub extern "C" fn wc_alloc(len: usize) -> *mut u8 {
    let mut buffer = ManuallyDrop::new(Vec::<u8>::with_capacity(len));
    buffer.as_mut_ptr()
}

/// # Safety
/// `ptr` and `len` must come from a previous `wc_alloc(len)` or `wc_render` result.
#[no_mangle]
pub unsafe extern "C" fn wc_free(ptr: *mut u8, len: usize) {
    drop(Vec::from_raw_parts(ptr, 0, len));
}

fn bundle_of(request: &RenderRequest) -> Bundle<'_> {
    if request.artifact {
        Bundle::Artifact
    } else {
        Bundle::Source(&request.component_bundle_js)
    }
}

/// Returns a status byte and then the payload, packed as `(ptr << 32) | len`. Status 0 is success,
/// with the artifact as the payload; status 1 is failure, with the error message. The caller must
/// free it with `wc_free`.
fn envelope(result: Result<Vec<u8>, String>) -> u64 {
    let mut bytes = Vec::new();
    match result {
        Ok(payload) => {
            bytes.push(0);
            bytes.extend(payload);
        }
        Err(message) => {
            bytes.push(1);
            bytes.extend(message.into_bytes());
        }
    }
    let len = bytes.len() as u64;
    let ptr = Box::into_raw(bytes.into_boxed_slice()) as *mut u8 as u64;
    (ptr << 32) | len
}

/// Compiles UTF-8 component source to an artifact (see `envelope`). Build-time: the artifact is
/// bytecode from this wasm build, so it's loaded by the same build with `wc_load_artifact`.
///
/// # Safety
/// `ptr` and `len` must describe a readable buffer, such as one from `wc_alloc`.
#[no_mangle]
pub unsafe extern "C" fn wc_compile_artifact(ptr: *const u8, len: usize) -> u64 {
    let input = std::slice::from_raw_parts(ptr, len);
    let result = std::str::from_utf8(input)
        .map_err(|err| format!("components are not UTF-8: {err}"))
        .and_then(crate::engine::compile_artifact);
    envelope(result)
}

/// Loads an artifact (see `envelope`) into this instance, for renders with `artifact: true`.
/// Fails if the artifact was built by a different wasm build.
///
/// # Safety
/// `ptr` and `len` must describe a readable buffer, such as one from `wc_alloc`.
#[no_mangle]
pub unsafe extern "C" fn wc_load_artifact(ptr: *const u8, len: usize) -> u64 {
    let input = std::slice::from_raw_parts(ptr, len);
    envelope(crate::engine::load_artifact(input).map(|()| Vec::new()))
}

/// Parses a manifest (an empty string means none) and keeps it for this instance's renders, as
/// `wc_load_artifact` does for artifacts. See `envelope`.
///
/// # Safety
/// `ptr` and `len` must describe a readable buffer, such as one from `wc_alloc`.
#[no_mangle]
pub unsafe extern "C" fn wc_load_manifest(ptr: *const u8, len: usize) -> u64 {
    let input = std::slice::from_raw_parts(ptr, len);
    let result = std::str::from_utf8(input)
        .map_err(|err| format!("manifest is not UTF-8: {err}"))
        .and_then(crate::manifest::load);
    envelope(result.map(|()| Vec::new()))
}

/// Takes a JSON request `{rawHtml, componentBundleJs, stateJson, profile?, limits?, artifact?}`
/// and returns a packed `(ptr << 32) | len` pointing at a JSON response `{ok, html}` or
/// `{ok, error}`. With `profile: true` the response also has `profile` (stage timings).
/// The caller must free it with `wc_free`.
///
/// # Safety
/// `ptr` and `len` must describe a readable buffer, such as one from `wc_alloc`.
#[no_mangle]
pub unsafe extern "C" fn wc_render(ptr: *const u8, len: usize) -> u64 {
    let input = std::slice::from_raw_parts(ptr, len);
    let response = match serde_json::from_slice::<RenderRequest>(input) {
        Ok(request) if request.profile => match crate::render_html_profiled(
            &request.raw_html,
            bundle_of(&request),
            &request.state_json,
            request.limits,
        ) {
            Ok((html, profile)) => RenderResponse { ok: true, html: Some(html), error: None, profile: Some(profile) },
            Err(error) => RenderResponse { ok: false, html: None, error: Some(error), profile: None },
        },
        Ok(request) => match crate::render_html(
            &request.raw_html,
            bundle_of(&request),
            &request.state_json,
            request.limits,
        ) {
            Ok(html) => RenderResponse { ok: true, html: Some(html), error: None, profile: None },
            Err(error) => RenderResponse { ok: false, html: None, error: Some(error), profile: None },
        },
        Err(err) => RenderResponse { ok: false, html: None, error: Some(format!("invalid request: {err}")), profile: None },
    };
    let bytes = serde_json::to_vec(&response).expect("response serializes").into_boxed_slice();
    let len = bytes.len() as u64;
    let ptr = Box::into_raw(bytes) as *mut u8 as u64;
    (ptr << 32) | len
}
