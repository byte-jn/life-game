//! With the feature `embedded`, generates the list of JSON data files
//! (`include_str!` of every file in `../java/resources/data/<folder>/`).

use std::env;
use std::fs;
use std::path::{Path, PathBuf};

const FOLDERS: [&str; 8] = [
    "mobs",
    "weapons",
    "enchantments",
    "items",
    "infos",
    "locations",
    "events",
    "initialPlayer",
];

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    if env::var_os("CARGO_FEATURE_EMBEDDED").is_none() {
        return;
    }
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("set by cargo"));
    let data_dir = manifest_dir
        .join("..")
        .join("java")
        .join("resources")
        .join("data");
    let mut code = String::from("pub static FILES: &[(&str, &str, &str)] = &[\n");
    for folder in FOLDERS {
        let dir = data_dir.join(folder);
        println!("cargo:rerun-if-changed={}", dir.display());
        for file in json_files(&dir) {
            println!("cargo:rerun-if-changed={}", file.display());
            let name = file
                .file_name()
                .and_then(|n| n.to_str())
                .expect("UTF-8 file name");
            code.push_str(&format!(
                "    ({folder:?}, {name:?}, include_str!({:?})),\n",
                file.display().to_string()
            ));
        }
    }
    code.push_str("];\n");
    let out = PathBuf::from(env::var("OUT_DIR").expect("set by cargo")).join("embedded_data.rs");
    fs::write(out, code).expect("write embedded_data.rs");
}

fn json_files(dir: &Path) -> Vec<PathBuf> {
    let entries = fs::read_dir(dir)
        .unwrap_or_else(|e| panic!("data folder {} not readable: {e}", dir.display()));
    let mut files: Vec<PathBuf> = entries
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json") && path.is_file())
        .collect();
    files.sort_by(|a, b| a.file_name().cmp(&b.file_name()));
    files
}
