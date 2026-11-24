use rquickjs::{CatchResultExt, Context, Runtime};
use serde::Deserialize;

const MINIMAL_SHIM: &str = include_str!("../../../packages/ssr-shim/dist/shim.js");
const FULL_SHIM: &str = include_str!("../../../packages/ssr-shim/dist/full.js");

#[derive(Deserialize)]
#[serde(tag = "ok", rename_all = "lowercase")]
enum Outcome {
    Ok { html: String },
    Err { error: String },
}

pub struct Engine {
    context: Context,
    _runtime: Runtime,
}

impl Engine {
    pub fn new(component_bundle_js: &str, full_tier: bool) -> Result<Self, String> {
        let runtime = Runtime::new().map_err(|err| err.to_string())?;
        let context = Context::full(&runtime).map_err(|err| err.to_string())?;
        let shim = if full_tier { FULL_SHIM } else { MINIMAL_SHIM };
        context.with(|ctx| {
            ctx.eval::<(), _>(shim)
                .catch(&ctx)
                .map_err(|err| format!("shim failed to load: {err}"))?;
            ctx.eval::<(), _>(component_bundle_js)
                .catch(&ctx)
                .map_err(|err| format!("component bundle failed: {err}"))?;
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
        ancestors: &[String],
    ) -> Result<String, String> {
        let attributes: serde_json::Map<String, serde_json::Value> = attributes
            .iter()
            .map(|(name, value)| (name.clone(), serde_json::Value::String(value.clone())))
            .collect();
        let script = format!(
            "globalThis.__wcOut = null;\
             new Promise((resolve) => resolve(__wcSsr.render({}, {}, {}, {{ ancestors: {} }})))\
             .then((html) => {{ globalThis.__wcOut = JSON.stringify({{ ok: 'ok', html }}); }},\
                   (err) => {{ globalThis.__wcOut = JSON.stringify({{ ok: 'err', error: String(err && err.message || err) }}); }});",
            serde_json::to_string(tag_name).map_err(|err| err.to_string())?,
            serde_json::to_string(&attributes).map_err(|err| err.to_string())?,
            serde_json::to_string(props).map_err(|err| err.to_string())?,
            serde_json::to_string(ancestors).map_err(|err| err.to_string())?,
        );
        self.context.with(|ctx| {
            ctx.eval::<(), _>(script.as_str())
                .catch(&ctx)
                .map_err(|err| format!("render <{tag_name}> failed: {err}"))?;
            while ctx.execute_pending_job() {}
            let raw = ctx
                .eval::<Option<String>, _>("globalThis.__wcOut")
                .catch(&ctx)
                .map_err(|err| err.to_string())?
                .ok_or_else(|| format!("render <{tag_name}> did not complete"))?;
            match serde_json::from_str::<Outcome>(&raw).map_err(|err| err.to_string())? {
                Outcome::Ok { html } => Ok(html),
                Outcome::Err { error } => Err(error),
            }
        })
    }
}
