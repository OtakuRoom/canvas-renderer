# OtakuRoom Canvas Renderer
A browser canvas renderer for both read-only readers and editors. Its host owns texture acquisition and authorization; this library never grants access to scene resources.

The package exports TypeScript source for consumption by a browser bundler, with Pixi 7.2.4 as a peer dependency. The host provides a reference-counted TextureProvider and may opt into editing. Built-in product textures are **not** included. Supply only textures you are entitled to use.

`npm ci` installs the locked standalone dependencies. `npm test` runs the expression unit tests. `npm run build:test` bundles the browser integration fixture under .tmp/shared-renderer. Serve that directory locally and check its PASS result.

MIT; upstream dependency notices are included in NOTICE and third-party/.
