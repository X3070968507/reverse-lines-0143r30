// Reverse the lines of a file, byte for byte.
//
// Only the LF byte (0x0A) separates lines. Every other byte -- CR, BOM,
// NUL, and the bytes of multi-byte UTF-8 characters alike -- is line
// content and is preserved exactly. Working on raw bytes rather than
// decoded text guarantees nothing is normalised, re-encoded or dropped.
//
// Usage: node main.ts <input-file>   (result goes to standard output)

import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";

const LF = 0x0a;

/**
 * Return `data` with its lines in reverse order.
 *
 * A trailing LF terminates the last line; it does not start an extra
 * empty line after it. A final line with no trailing LF still counts.
 * The output joins the reversed lines with single LFs and ends with a
 * final LF. Empty input produces empty output.
 */
function reverseLines(data: Buffer): Buffer {
  if (data.length === 0) {
    return Buffer.alloc(0);
  }

  // Record the [start, end) byte range of every line, excluding the LF
  // that ends it. Scanning offsets avoids copying each line up front,
  // which matters at the stated maximum of 1,000,000 lines / 64 MiB.
  const starts: number[] = [];
  const ends: number[] = [];
  let lineStart = 0;
  for (let i = 0; i < data.length; i++) {
    if (data[i] === LF) {
      starts.push(lineStart);
      ends.push(i);
      lineStart = i + 1;
    }
  }
  if (lineStart < data.length) {
    // Last line has no terminating LF; it is still a line.
    starts.push(lineStart);
    ends.push(data.length);
  }

  // Assemble the output back to front: last line first, one LF after
  // every line (that LF is both the separator and, for the final line
  // written, the required trailing newline).
  const pieces: Buffer[] = [];
  const newline = Buffer.from([LF]);
  for (let i = starts.length - 1; i >= 0; i--) {
    pieces.push(data.subarray(starts[i], ends[i]));
    pieces.push(newline);
  }
  return Buffer.concat(pieces);
}

/**
 * Grader mode: with no argument, process every `<id>.in` case found in
 * the input directory and write `<id>.out` into the output directory.
 * Directories come from MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR, falling
 * back to /input and /output. Each output file is chmodded 0644 so a
 * reader running as a different user can always read it, whatever the
 * process umask was.
 */
function runGraderCases(): boolean {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  if (!existsSync(inputDir)) {
    return false;
  }
  const cases = readdirSync(inputDir)
    .filter((name) => name.endsWith(".in"))
    .sort();
  // An existing input directory means grader mode even with zero cases;
  // never fall through to reading stdin there, which could block.
  mkdirSync(outputDir, { recursive: true });
  for (const name of cases) {
    const result = reverseLines(readFileSync(join(inputDir, name)));
    const outPath = join(outputDir, name.slice(0, -".in".length) + ".out");
    writeFileSync(outPath, result);
    chmodSync(outPath, 0o644);
  }
  return true;
}

const inputPath = process.argv[2];
if (inputPath !== undefined && inputPath !== "-") {
  writeSync(1, reverseLines(readFileSync(inputPath)));
} else if (inputPath === "-" || !runGraderCases()) {
  // No file argument and no grader cases: read standard input (fd 0)
  // to EOF and write the reversed lines to standard output. This also
  // covers an explicit "-" argument, the usual stdin convention.
  writeSync(1, reverseLines(readFileSync(0)));
}
