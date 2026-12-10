mod js_fallback;

use js_fallback::HandBack;
use std::{env, fs, io::Write, path::Path};

/// The native scanner handles one filename pattern within the current directory.
/// More expressive globs and gitignore rules go to the original scanner.
struct Pattern<'a> {
    start: &'a str,
    end: Option<&'a str>,
}

impl<'a> Pattern<'a> {
    fn parse(pattern: &'a str) -> Result<Self, HandBack> {
        if pattern.is_empty()
            || !pattern
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-* ".contains(&b))
        {
            return Err(HandBack);
        }
        let (start, end) = match pattern.split_once('*') {
            Some((start, end)) if !end.contains('*') => (start, Some(end)),
            Some(_) => return Err(HandBack),
            None => (pattern, None),
        };
        Ok(Self { start, end })
    }

    fn matches(&self, name: &str) -> bool {
        match self.end {
            Some(end) => name
                .strip_prefix(self.start)
                .is_some_and(|rest| rest.ends_with(end)),
            None => name == self.start,
        }
    }
}

fn ignore_rules(text: &str) -> Result<Vec<(bool, Pattern<'_>)>, HandBack> {
    let mut rules = Vec::new();
    for line in text.lines() {
        if line.is_empty() || line.starts_with('#') || line.ends_with('/') {
            continue;
        }
        let (ignore, rule) = match line.strip_prefix('!') {
            Some(rule) => (false, rule),
            None => (true, line),
        };
        let rule = rule.strip_prefix('/').unwrap_or(rule);
        if rule != rule.trim() {
            return Err(HandBack);
        }
        rules.push((ignore, Pattern::parse(rule)?));
    }
    Ok(rules)
}

fn scan(arg: &str) -> Result<String, HandBack> {
    let (prefix, glob) = if let Some(glob) = arg.strip_prefix("./") {
        (if cfg!(windows) { ".\\" } else { "./" }, glob)
    } else {
        ("", arg)
    };
    // yargs interprets numbers, switches and command names itself.
    if matches!(glob, "." | "..")
        || arg == "help"
        || glob.starts_with('-')
        || arg.parse::<f64>().is_ok()
    {
        return Err(HandBack);
    }
    let pattern = Pattern::parse(glob)?;
    // The JS scanner reads the root .gitignore, including outside git worktrees.
    // Give it missing/unreadable files and complex rules to preserve its diagnostics.
    let ignores = fs::read_to_string(".gitignore")
        .map_err(|_| HandBack)?
        .to_ascii_lowercase();
    let rules = ignore_rules(&ignores)?;
    let included = |name: &str| {
        if name.starts_with("..") {
            return true;
        }
        let folded = name.to_ascii_lowercase();
        (ignores.is_empty() || folded != ".git")
            && !rules
                .iter()
                .rev()
                .find(|(_, r)| r.matches(&folded))
                .is_some_and(|(ignore, _)| *ignore)
    };
    if pattern.end.is_none() {
        // Bun uses the requested spelling for a literal on a case-insensitive volume.
        return match fs::symlink_metadata(arg) {
            Ok(meta) if meta.is_file() && included(glob) => Ok(format!("{prefix}{glob}\n")),
            Ok(meta) if meta.is_file() || meta.is_dir() => Ok(String::new()),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
            _ => Err(HandBack),
        };
    }
    let mut output = String::new();
    for entry in fs::read_dir(Path::new(".")).map_err(|_| HandBack)? {
        let entry = entry.map_err(|_| HandBack)?;
        let name = entry.file_name().into_string().map_err(|_| HandBack)?;
        if !pattern.matches(&name) {
            continue;
        }
        let kind = entry.file_type().map_err(|_| HandBack)?;
        if kind.is_dir() {
            continue;
        }
        if !kind.is_file() || !name.is_ascii() || name.contains(['\r', '\n']) {
            return Err(HandBack);
        }
        if !included(&name) {
            continue;
        }
        output.push_str(prefix);
        output.push_str(&name);
        output.push('\n');
    }
    Ok(output)
}

fn answer(args: &[String]) -> Result<String, HandBack> {
    match args {
        [version] if version == "--version" || version == "-v" => {
            Ok(format!("{}\n", env!("CARGO_PKG_VERSION")))
        }
        [command, glob] if command == "scan" => scan(glob),
        [glob] if !matches!(glob.as_str(), "scan" | "help") => scan(glob),
        _ => Err(HandBack),
    }
}

fn main() {
    let args: Option<Vec<_>> = env::args_os()
        .skip(1)
        .map(|arg| arg.into_string().ok())
        .collect();
    if env::var_os("GLOBFLOW_NO_NATIVE").is_none() {
        if let Some(text) = args.and_then(|args| js_fallback::attempt(|| answer(&args))) {
            let _ = std::io::stdout().lock().write_all(text.as_bytes());
            return;
        }
    }
    js_fallback::run("bin/cli.js")
}
