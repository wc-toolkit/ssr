use serde::{Deserialize, Serialize};
use std::mem::ManuallyDrop;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RenderRequest {
    raw_html: String,
    manifest_json: String,
    component_bundle_js: String,
    state_json: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RenderResponse {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    html: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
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

/// Takes a JSON request `{rawHtml, manifestJson, componentBundleJs, stateJson}` and
/// returns a packed `(ptr << 32) | len` pointing at a JSON response
/// `{ok, html}` or `{ok, error}`. The caller must free it with `wc_free`.
///
/// # Safety
/// `ptr` and `len` must describe a readable buffer, such as one from `wc_alloc`.
#[no_mangle]
pub unsafe extern "C" fn wc_render(ptr: *const u8, len: usize) -> u64 {
    let input = std::slice::from_raw_parts(ptr, len);
    let response = match serde_json::from_slice::<RenderRequest>(input) {
        Ok(request) => match crate::render_html(
            &request.raw_html,
            &request.manifest_json,
            &request.component_bundle_js,
            &request.state_json,
        ) {
            Ok(html) => RenderResponse { ok: true, html: Some(html), error: None },
            Err(error) => RenderResponse { ok: false, html: None, error: Some(error) },
        },
        Err(err) => RenderResponse { ok: false, html: None, error: Some(format!("invalid request: {err}")) },
    };
    let bytes = serde_json::to_vec(&response).expect("response serializes").into_boxed_slice();
    let len = bytes.len() as u64;
    let ptr = Box::into_raw(bytes) as *mut u8 as u64;
    (ptr << 32) | len
}
