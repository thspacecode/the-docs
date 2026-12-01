import { execFileSync } from "node:child_process"
import { readFile, readdir } from "node:fs/promises"
import { resolve } from "node:path"

const directory = resolve(process.argv[2] ?? "release-packages")
const packages = new Map()
for (const directory of await readdir(
  new URL("../packages/", import.meta.url)
)) {
  const manifest = JSON.parse(
    await readFile(
      new URL(`../packages/${directory}/package.json`, import.meta.url),
      "utf8"
    )
  )
  if (!manifest.private) packages.set(manifest.name, manifest.version)
}

const seen = new Set()
for (const archive of (await readdir(directory)).filter((name) =>
  name.endsWith(".tgz")
)) {
  const manifest = JSON.parse(
    execFileSync(
      "tar",
      ["-xOf", resolve(directory, archive), "package/package.json"],
      { encoding: "utf8" }
    )
  )
  if (
    packages.get(manifest.name) !== manifest.version ||
    seen.has(manifest.name)
  ) {
    throw new Error(`${archive}: unexpected package, version, or duplicate`)
  }
  for (const field of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ]) {
    for (const [name, version] of Object.entries(manifest[field] ?? {})) {
      if (/^(workspace:|link:|file:)/.test(version)) {
        throw new Error(
          `${archive}: ${field}.${name} has unresolved reference ${version}. Pack with pnpm before publishing.`
        )
      }
    }
  }
  seen.add(manifest.name)
}
for (const name of packages.keys()) {
  if (!seen.has(name)) throw new Error(`Missing packed package: ${name}`)
}
console.log(
  `Validated ${seen.size} packed packages and their dependency references`
)
