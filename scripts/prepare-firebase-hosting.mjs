import { mkdir, writeFile } from "node:fs/promises";

const publicDir = ".output/public";
const server = (await import("../.output/server/index.mjs")).default;
const context = { waitUntil() {} };

async function render(path, outputPath) {
  const response = await server.fetch(new Request(`https://finewineproject.app${path}`), {}, context);
  if (!response.ok) throw new Error(`SSR failed for ${path}: ${response.status}`);
  await mkdir(outputPath.substring(0, outputPath.lastIndexOf("/")), { recursive: true });
  await writeFile(outputPath, await response.text());
}

await render("/", `${publicDir}/index.html`);
await render("/compatibility?q=&verdict=&chip=&driver=&sort=recent", `${publicDir}/compatibility/index.html`);
console.log("Prepared Firebase Hosting SSR pages for / and /compatibility");
