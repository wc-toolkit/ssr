use crate::limits::Limits;
use serde::{Deserialize, Serialize};
use std::mem::ManuallyDrop;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RenderRequest {
    raw_html: String,
    manifest_json: String,
    component_bundle_js: String,
    state_json: String,
    #[serde(default)]
    profile: bool,
    #[serde(default)]
    limits: Limits,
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

/// Takes a JSON request `{rawHtml, manifestJson, componentBundleJs, stateJson, profile?}`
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
            &request.manifest_json,
            &request.component_bundle_js,
            &request.state_json,
            request.limits,
        ) {
            Ok((html, profile)) => RenderResponse { ok: true, html: Some(html), error: None, profile: Some(profile) },
            Err(error) => RenderResponse { ok: false, html: None, error: Some(error), profile: None },
        },
        Ok(request) => match crate::render_html(
            &request.raw_html,
            &request.manifest_json,
            &request.component_bundle_js,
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
