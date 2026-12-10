# globflow

`globflow` is a tool for scanning files in a directory with glob patterns and processing the results.

## Installation

You can install `globflow` using `bun` or `npm`.

### Using bun

```bash
bun install globflow
```

### Using npm

```bash
npm install globflow
```

## Usage

`globflow` provides a command-line interface (CLI) to scan files using glob patterns.

### Basic Usage

To scan files using a glob pattern:

```bash
$ npx globflow "./*.json" 
./tsconfig.json
./package.json
```

### Using with `bun`

You can also use `globflow` directly with `bun`:

```bash
$ bunx globflow "./*.ts"
./cli.ts
./index.ts
```

### Additional Options

- `--md`: Read contents and combine into code-prompt style markdown.
- `-m, --message`: Suffix message of output markdown. You can put a prompt message here for LLM.

### Examples

Scan all `.ts` files:

```bash
bun cli.ts "./*.ts"
```

Scan all `.json` files:

```bash
bunx globflow "./*.json"
```

## Development

### Building the Project

To build the project, run:

```bash
bun run build
```

### Running Tests

To run tests, execute:

```bash
bun run test
```

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for more details.

## Contributing

If you find any issues or have suggestions, feel free to open an issue or create a pull request on the [GitHub repository](https://github.com/snomiao/glob-flow).

## Maintainers

- [snomiao](https://github.com/snomiao)

## Native CLI packaging

The release workflow builds the Rust CLI for macOS, Windows and Linux on x64 and arm64. Rust handles the version and single, flat filename patterns such as `globflow "*.json"` in directories with a supported root `.gitignore`. Recursive patterns, complex ignore rules and Markdown rendering use the bundled JavaScript scanner. As in 0.0.6, the JavaScript scanner expects a root `.gitignore` in its working directory. It uses Bun's glob engine where Bun is available and fast-glob on Node. Set `GLOBFLOW_NO_NATIVE=1` to run that implementation explicitly.

The npm launcher prefers Bun and its postinstall selects Node on a Node-only machine. On a Node-only machine, skipping install scripts leaves a Bun shebang and the CLI fails to start. pnpm 10+ users need to approve globflow’s postinstall. With pnpm 11+, unapproved project installs can fail even where Bun is present. With scripts enabled, Node-only installations can scan, render Markdown and display help, including when the optional native package is unavailable.

To release, configure the npm trusted publisher for this repository and `rust-npm-release.yml`, then use `bun run release`. A stable X.Y.Z version tag starts the build, install checks, npm publication and public-install verification. Pull requests and manual rehearsal runs build and test the package.
