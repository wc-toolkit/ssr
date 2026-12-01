use std::{fs, path::Path};

// `precompiled/` holds the shim bytecode that `scripts/build-wasm.mjs` writes. Create empty
// placeholders when they are missing, so a plain `cargo build` still compiles.
fn main() {
    let dir = Path::new("precompiled");
    fs::create_dir_all(dir).expect("create precompiled dir");
    for name in ["shim-minimal.qjsc", "shim-full.qjsc"] {
        let path = dir.join(name);
        if !path.exists() {
            fs::write(&path, b"").expect("write placeholder");
        }
        println!("cargo:rerun-if-changed={}", path.display());
    }
}
