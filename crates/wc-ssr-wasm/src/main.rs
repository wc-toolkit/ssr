use rquickjs::{Context, Runtime};
use std::io::Read;

fn main() {
    let mut source = String::new();
    std::io::stdin().read_to_string(&mut source).expect("read stdin");

    let runtime = Runtime::new().expect("runtime");
    let context = Context::full(&runtime).expect("context");
    context.with(|ctx| match ctx.eval::<String, _>(source.as_str()) {
        Ok(out) => println!("{out}"),
        Err(err) => {
            eprintln!("js error: {err}");
            std::process::exit(1);
        }
    });
}
