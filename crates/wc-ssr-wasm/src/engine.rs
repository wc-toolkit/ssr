use rquickjs::{CatchResultExt, Context, Runtime};

const SHIM: &str = include_str!("../../../packages/ssr-shim/dist/shim.js");

pub struct Engine {
    context: Context,
    _runtime: Runtime,
}

impl Engine {
    pub fn new(component_bundle_js: &str) -> Result<Self, String> {
        let runtime = Runtime::new().map_err(|err| err.to_string())?;
        let context = Context::full(&runtime).map_err(|err| err.to_string())?;
        context.with(|ctx| {
            ctx.eval::<(), _>(SHIM)
                .catch(&ctx)
                .map_err(|err| format!("shim failed to load: {err}"))?;
            ctx.eval::<(), _>(component_bundle_js)
                .catch(&ctx)
                .map_err(|err| format!("component bundle failed: {err}"))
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
        let call = format!(
            "__wcSsr.render({}, {}, {}, {{ ancestors: {} }})",
            serde_json::to_string(tag_name).map_err(|err| err.to_string())?,
            serde_json::to_string(&attributes).map_err(|err| err.to_string())?,
            serde_json::to_string(props).map_err(|err| err.to_string())?,
            serde_json::to_string(ancestors).map_err(|err| err.to_string())?,
        );
        self.context.with(|ctx| {
            let html = ctx
                .eval::<String, _>(call.as_str())
                .catch(&ctx)
                .map_err(|err| format!("render <{tag_name}> failed: {err}"))?;
            while ctx.execute_pending_job() {}
            Ok(html)
        })
    }
}
