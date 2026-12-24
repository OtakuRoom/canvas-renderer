# Releasing the renderer

The shared renderer is distributed as a GitHub Release asset, not through an npm registry. Both consumers pin the same versioned package URL and their package manager lock records the archive integrity. For the initial public version, the intended URL is:

`https://github.com/OtakuRoom/canvas-renderer/releases/download/v1.0.2/otakuroom-canvas-renderer-1.0.2.tgz`

The checksum asset has the same URL with `.sha256` appended. These URLs will exist only after their release is published. No built-in product textures are distributed; the host provides its authorized textures.

For a new release, update the version and lock together, run the normal CI checks, and create the matching `vX.Y.Z` tag on an accepted commit from `main`. The tag workflow uses a clean, locked dependency install, runs tests and the browser fixture build, packs the exact source twice and compares the bytes. It uploads the package and its checksum together to a draft release, then publishes the draft; it does not create a missing tag or overwrite an existing release. A failed draft should be inspected before manual recovery.

Before publishing the first release, enable [immutable releases](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/establish-provenance-and-integrity/prevent-release-changes) in GitHub repository settings. The setting only covers future releases. Github describes locked tags/assets and the resulting release attestation in its [immutable release documentation](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases). Do not assume the setting is active until it has been verified.

To prepare a local release candidate, use Node 24.14.0 and run:
```sh
npm ci --ignore-scripts --registry=https://registry.npmjs.org
npm test
npm run build:test
scripts/pack-release.sh v1.0.2 /tmp/otaku-canvas-release
```

After an actual release, download the versioned archive and its checksum, verify with `sha256sum --check otakuroom-canvas-renderer-1.0.2.tgz.sha256`, and install the exact archive URL with its generated lockfile. Do not depend on "latest", a mutable branch, a private local archive, or a GitHub auto-generated source tarball.
