use rquickjs::{CatchResultExt, Context, Runtime};
use serde::Deserialize;

const MINIMAL_SHIM: &str = include_str!("../../../packages/ssr-shim/dist/shim.js");
const FULL_SHIM: &str = include_str!("../../../packages/ssr-shim/dist/full.js");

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
        let start_script = format!(
            "globalThis.__wcOut = (() => {{ try {{ return JSON.stringify({{ ok: true, id: __wcSsr.start({}, {}, {}, {{ ancestors: {} }}) }}); }} catch (err) {{ return JSON.stringify({{ ok: false, error: String(err && err.message || err) }}); }} }})();",
            serde_json::to_string(tag_name).map_err(|err| err.to_string())?,
            serde_json::to_string(&attributes).map_err(|err| err.to_string())?,
            serde_json::to_string(props).map_err(|err| err.to_string())?,
            serde_json::to_string(ancestors).map_err(|err| err.to_string())?,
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
