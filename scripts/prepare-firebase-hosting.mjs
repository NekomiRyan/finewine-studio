import { readdir, writeFile } from "node:fs/promises";

const publicDir = ".output/public";
const assets = await readdir(`${publicDir}/assets`);
const clientBundle = assets.find((file) => /^index-.*\.js$/.test(file));
const stylesheet = assets.find((file) => /^styles-.*\.css$/.test(file));

if (!clientBundle || !stylesheet) {
  throw new Error("Firebase hosting assets were not found; run vite build first.");
}

await writeFile(
  `${publicDir}/index.html`,
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>FineWine — Windows games on Apple Silicon</title>
    <meta name="description" content="FineWine is a standalone Mac menu bar app with its own Wine runtime. Run Windows games on Apple Silicon." />
    <link rel="canonical" href="https://finewineproject.app/" />
    <link rel="stylesheet" href="/assets/${stylesheet}" />
  </head>
  <body>
    <script type="module" src="/assets/${clientBundle}"></script>
  </body>
</html>
`,
);

console.log(`Prepared Firebase Hosting shell with ${clientBundle}`);
