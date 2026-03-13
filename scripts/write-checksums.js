import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

const outputDir = resolve(process.argv[2] || "release");
const outputName = process.argv[3] || "SHA256SUMS.txt";

const entries = await readdir(outputDir, { withFileTypes: true });
const files = entries
  .filter((entry) => entry.isFile() && entry.name !== outputName)
  .map((entry) => entry.name)
  .sort((left, right) => left.localeCompare(right));

const lines = [];

for (const fileName of files) {
  const filePath = join(outputDir, fileName);
  const buffer = await readFile(filePath);
  const hash = createHash("sha256").update(buffer).digest("hex");
  lines.push(`${hash}  ${basename(filePath)}`);
}

await writeFile(join(outputDir, outputName), `${lines.join("\n")}\n`, "utf8");
