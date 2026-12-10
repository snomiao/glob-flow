import ignore from "ignore";
import fastGlob from "fast-glob";
import { readText } from "./read-text";
import path from "path";
import { nil, sf } from "sflow";

function scan(pattern: string): AsyncIterable<string> {
  if (typeof Bun !== "undefined") return new Bun.Glob(pattern).scan({ dot: true });
  return scanNode(pattern);
}

async function* scanNode(pattern: string) {
  for await (const file of fastGlob.stream(pattern, { dot: true, onlyFiles: true, followSymbolicLinks: false })) {
    const name = String(file);
    const result = pattern.startsWith("./") && !name.startsWith("./") ? "./" + name : name;
    yield path.sep === "/" ? result : result.replaceAll("/", path.sep);
  }
}

/**
 * globflow
 * @author: snomiao <snomiao@gmail.com>
 */
export default function globFlow(globs: string[]) {
  return sf(getIgnoreFilter())
    .map((ignoreFilter) =>
      sf(globs)
        .map((glob) =>
          sf(scan(glob)).filter((f) =>
            ignoreFilter(f)
          )
        )
        .confluence()
    )
    .confluence();
}

/** emit: [filter()], use  */
async function getIgnoreFilter() {
  const defaultIgnore = ['.git']
  return await sf(scan("./.gitignore"))
    .pMap(async (f) => [f, await readText(f).catch(nil)] as const)
    .reduce(
      (map, [k, v]) => (v ? map.set(k, v) : (map.delete(k), map)),
      new Map<string, string>()
    )
    .tail(1)
    .map((ignoresMap) => {
      const filters = [...ignoresMap.entries()].map(([f, text]) => {
        // each ignore file applies to all sub folder
        const dir = path.dirname(f);
        const ignores = text.split("\n").concat(defaultIgnore);
        const filter = ignore().add(ignores).createFilter();
        return { dir, filter };
      });
      return function filter(f: string) {
        return filters.every(({ dir, filter }) => {
          const rel = path.relative(dir, f);
          if (rel.startsWith("..")) return true;
          return filter(rel);
        });
      };
    })
    .toAtLeastOne();
}
