import { readFile } from "node:fs/promises";

export async function readText(name: string) {
  return typeof Bun !== "undefined" ? Bun.file(name).text() : new TextDecoder().decode(await readFile(name));
}
