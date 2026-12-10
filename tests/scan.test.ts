import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { version } from "../package.json";

const binary = process.env.RUSTIFY_BIN_DIR
  ? join(process.env.RUSTIFY_BIN_DIR, "globflow" + (process.platform === "win32" ? ".exe" : ""))
  : process.env.GLOBFLOW_TEST_BINARY;
const root = resolve(import.meta.dir, "..");
const fixture = mkdtempSync(join(tmpdir(), "globflow-parity-"));
const cwd = join(fixture, "project");
const home = join(fixture, "home");
const js = join(root, "bin", "cli.js");

beforeAll(() => {
  for (const dir of [cwd, home]) mkdirSync(dir);
  writeFileSync(join(cwd, ".gitignore"), "*.LOG\n!important.log\nfolder/\n");
  mkdirSync(join(cwd, "folder"));
  for (const f of ["first.txt", "next.txt", ".dot.txt", "ignored.log", "important.log", "notes.md"])
    writeFileSync(join(cwd, f), "test text 🌱\n");
  writeFileSync(join(cwd, "folder", "inner.txt"), "inner");
});
afterAll(() => rmSync(fixture, { recursive: true, force: true }));

type Case = { title: string; args: string[]; native: boolean; expected?: string; contains?: string[]; cwd?: string };
const cases: Case[] = [
  { title: "version", args: ["--version"], native: true, expected: version + "\n" },
  { title: "short version", args: ["-v"], native: true, expected: version + "\n" },
  { title: "literal filename", args: ["scan", "first.txt"], native: true, expected: "first.txt\n" },
  { title: "default command", args: ["notes.md"], native: true, expected: "notes.md\n" },
  { title: "root glob, including dotfiles in scan order", args: ["scan", "*.txt"], native: true, contains: [".dot.txt", "first.txt", "next.txt"] },
  { title: "relative literal follows the platform", args: ["./first.txt"], native: true, contains: ["first.txt"] },
  { title: "preserve relative path", args: ["./*.txt"], native: true, contains: ["first.txt"] },
  { title: "gitignore negation", args: ["scan", "*.log"], native: true, expected: "important.log\n" },
  { title: "literal case follows this volume", args: ["FIRST.TXT"], native: true },
  { title: "explicit help", args: ["scan", "help"], native: false, contains: ["Glob scan current dir"] },
  { title: "empty match", args: ["does-not-exist"], native: true, expected: "" },
  { title: "excluded file", args: ["ignored.log"], native: true, expected: "" },
  { title: "markdown", args: ["scan", "notes.md", "--md"], native: false, contains: ["test text 🌱"] },
  { title: "message", args: ["scan", "notes.md", "-m", "the end"], native: false, contains: ["the end"] },
  { title: "nested patterns", args: ["scan", "**/*.txt"], native: false, contains: ["first.txt"] },
  { title: "multiple globs", args: ["scan", "first.txt", "notes.md"], native: false, contains: ["notes.md", "first.txt"] },
];
for (const c of cases) test(c.title, () => {
  const env = { ...process.env, HOME: home, USERPROFILE: home, GLOBFLOW_PACKAGE_ROOT: root };
  const options = { cwd: c.cwd ?? cwd, env, encoding: "utf8" as const };
  const expected = spawnSync(process.execPath, [js, ...c.args], options);
  expect(expected.error).toBeUndefined();
  expect(expected.status).toBe(0);
  if (c.expected !== undefined) expect(expected.stdout).toBe(c.expected);
  for (const part of c.contains ?? []) expect(expected.stdout).toContain(part);
  if (!binary) return;
  const result = spawnSync(binary, c.args, { ...options, env: { ...env, RUSTIFY_HANDBACK_TRACE: "1" } });
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(expected.status);
  expect(result.stderr).toBe((c.native ? "" : "rustify: handed back to the JavaScript\n") + expected.stderr);
  expect(result.stdout).toBe(expected.stdout);
});
