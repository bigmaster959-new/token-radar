// Token Radar — entrypoint.
// Builds the radar from a sealed DefiLlama snapshot: ranks every pre-token
// protocol by the implied value its launch would carry, then emits the
// bundle the grader and the judge read — board.json, the dashboard data
// script, the dashboard and its screenshots, and the dossier.
// Standard library only. Runs on Node 22 by type stripping; there is no
// build step and nothing is installed before it runs.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MODEL,
  boardIssue,
  buildRadar,
  dataScript,
  parseSnapshot,
} from "./lib/model.ts";
import type { BoardRow, RadarData, Snapshot } from "./lib/model.ts";
import { buildDossier } from "./vendor/makefun-board.ts";

// Default locations. The grader box mounts the sealed snapshot at
// /input/snapshot.json and expects the bundle at /output; both can be
// overridden — --input for the snapshot, MAKEFUN_OUTPUT_DIR for the bundle.
const FALLBACK_SNAPSHOT = "/input/snapshot.json";
const FALLBACK_OUTDIR = "/output";
// Cap on the dashboard source text the dossier may carry.
const DOSSIER_TEXT_CAP = 65536;

// The folder this file lives in: the repository root, where dashboard/ and
// screenshots/ sit beside it. Resolved from the module URL so the program
// works no matter which directory it is launched from.
function sourceRoot(): string {
  return fileURLToPath(new URL(".", import.meta.url));
}

// Command-line shape: --input <snapshot file or directory> plus the
// optional --validate flag, which re-reads the outputs and checks them.
interface Cli {
  input: string | undefined;
  validate: boolean;
}

function parseCli(argv: string[]): Cli {
  const cli: Cli = { input: undefined, validate: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--input" && i + 1 < argv.length) {
      cli.input = argv[++i];
    } else if (arg === "--validate") {
      cli.validate = true;
    }
  }
  return cli;
}

// Resolve the snapshot location. A directory means its snapshot.json;
// anything else is taken as the file itself.
function snapshotFile(inputArg: string | undefined): string {
  const target = inputArg ?? FALLBACK_SNAPSHOT;
  if (existsSync(target) && statSync(target).isDirectory()) {
    return join(target, "snapshot.json");
  }
  return target;
}

// Output directory: the environment wins, otherwise the grader's /output.
function outDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR ?? FALLBACK_OUTDIR;
}

// Read the snapshot file and parse it into the model input.
function loadSnapshot(path: string): Snapshot {
  return parseSnapshot(readFileSync(path, "utf8"));
}

// Copy a whole directory tree (dashboard/, screenshots/) into the output,
// replacing any previous copy so re-runs never leave stale files behind.
function mirrorTree(src: string, dst: string): void {
  if (existsSync(dst)) rmSync(dst, { recursive: true, force: true });
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
}

// Run the model and write every output. Returns the board and the radar data
// so the caller can log them and (with --validate) self-check them.
function emitBundle(
  snapshot: Snapshot,
  root: string,
  out: string,
): { board: BoardRow[]; radar: RadarData } {
  const { board, radar } = buildRadar(snapshot, MODEL);

  // Fail loudly on an invalid board instead of writing a bundle the gate
  // would refuse.
  const issue = boardIssue(board, snapshot);
  if (issue !== null) throw new Error(`board invalid: ${issue}`);

  mkdirSync(out, { recursive: true });

  // board.json: the ranked board the gate reads.
  writeFileSync(
    join(out, "board.json"),
    JSON.stringify({ rows: board }, null, 2) + "\n",
    "utf8",
  );

  // data.js: the dashboard's data, exposed as a window global.
  writeFileSync(join(out, "data.js"), dataScript(radar), "utf8");

  // dashboard + screenshots, copied in whole.
  mirrorTree(join(root, "dashboard"), join(out, "dashboard"));
  mirrorTree(join(root, "screenshots"), join(out, "screenshots"));

  // dossier.json: built from the output tree just written.
  const dossier = buildDossier(out, { text_max_bytes: DOSSIER_TEXT_CAP });
  writeFileSync(join(out, "dossier.json"), dossier);

  return { board, radar };
}

// Self-check (only with --validate): re-read the board, confirm the model
// found no issue, and confirm the dossier, data script and screenshots
// all landed in the output.
function selfCheck(
  out: string,
  board: BoardRow[],
  snapshot: Snapshot,
): string[] {
  const problems: string[] = [];
  const issue = boardIssue(board, snapshot);
  if (issue !== null) problems.push(`board: ${issue}`);
  const parsed = JSON.parse(readFileSync(join(out, "board.json"), "utf8")) as {
    rows?: unknown[];
  };
  const rows = Array.isArray(parsed.rows) ? parsed.rows.length : 0;
  if (rows !== board.length) {
    problems.push(`board.json holds ${rows} rows, expected ${board.length}`);
  }
  if (!existsSync(join(out, "data.js"))) problems.push("data.js missing");
  if (!existsSync(join(out, "dossier.json"))) {
    problems.push("dossier.json missing");
  }
  const shotDir = join(out, "screenshots");
  const shots = existsSync(shotDir) ? readdirSync(shotDir).length : 0;
  if (shots < 3 || shots > 4) {
    problems.push(`screenshots holds ${shots} files, expected 3 or 4`);
  }
  return problems;
}

// One-line summary for the run log.
function summarize(snapshot: Snapshot, board: BoardRow[]): string {
  return (
    `token-radar: ${snapshot.protocols.length} protocols, ` +
    `${snapshot.watchlist.length} on watchlist, ${board.length} board rows`
  );
}

function main(): void {
  const cli = parseCli(process.argv.slice(2));
  const root = sourceRoot();
  const input = snapshotFile(cli.input);
  const out = outDir();

  const snapshot = loadSnapshot(input);
  const { board } = emitBundle(snapshot, root, out);

  console.log(summarize(snapshot, board));

  if (cli.validate) {
    const problems = selfCheck(out, board, snapshot);
    if (problems.length > 0) {
      for (const problem of problems) console.error(`validate: ${problem}`);
      process.exitCode = 1;
    } else {
      console.log(
        `validate: ok (${board.length} rows, dossier + screenshots present)`,
      );
    }
  }
}

main();
