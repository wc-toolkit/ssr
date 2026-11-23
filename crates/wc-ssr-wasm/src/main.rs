use rquickjs::{CatchResultExt, Context, Runtime};
use std::io::Read;

const SHIM: &str = include_str!("../../../packages/ssr-shim/dist/shim.js");

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let (tag, attributes, props) = match args.as_slice() {
        [tag] => (tag.as_str(), "{}", "{}"),
        [tag, attributes] => (tag.as_str(), attributes.as_str(), "{}"),
        [tag, attributes, props] => (tag.as_str(), attributes.as_str(), props.as_str()),
        _ => fail("usage: wc-ssr-wasm <tag> [attributes-json] [props-json] < component-bundle.js"),
    };

    let mut bundle = String::new();
    std::io::stdin().read_to_string(&mut bundle).expect("read component bundle from stdin");

    let call = format!(
        "__wcSsr.render({}, {attributes}, {props})",
        serde_json::to_string(tag).expect("tag is a string")
    );

    let runtime = Runtime::new().expect("create QuickJS runtime");
    let context = Context::full(&runtime).expect("create QuickJS context");
    context.with(|ctx| {
        ctx.eval::<(), _>(SHIM)
            .catch(&ctx)
            .unwrap_or_else(|err| fail(&format!("shim failed to load: {err}")));
        ctx.eval::<(), _>(bundle.as_str())
            .catch(&ctx)
            .unwrap_or_else(|err| fail(&format!("component bundle failed: {err}")));
        match ctx.eval::<String, _>(call.as_str()).catch(&ctx) {
            Ok(html) => println!("{html}"),
            Err(err) => fail(&format!("render failed: {err}")),
        }
    });
}

fn fail(message: &str) -> ! {
    eprintln!("{message}");
    std::process::exit(1)
}
