"""Write one platform's slice of the updater manifest.

Each build job holds only its own signature, so each job writes its own fragment and
`verify` merges them into `latest.json`. Keeping this in a file rather than a heredoc
inside the workflow means it can be run and checked locally.

Usage:
    updater-fragment.py <tag> <platform-id> <asset-name> <signature-file>

`<platform-id>` is Tauri's spelling - windows-x86_64, darwin-aarch64, darwin-x86_64,
linux-x86_64 - not the asset's. The URL is pinned to the tag rather than
`/latest/download/`: this manifest is regenerated per release, so the URL it names can
be immutable, and a client that read it just before a new release cannot be handed the
wrong bytes.
"""

import json
import os
import sys


def main() -> int:
    if len(sys.argv) != 5:
        print(__doc__.strip(), file=sys.stderr)
        return 2

    tag, platform, payload, sig_path = sys.argv[1:5]

    with open(sig_path, encoding="utf-8") as handle:
        signature = handle.read().strip()

    if not signature:
        print(f"error: {sig_path} is empty", file=sys.stderr)
        return 1

    repo = os.environ["GITHUB_REPOSITORY"]
    json.dump(
        {
            "platforms": {
                platform: {
                    "signature": signature,
                    "url": f"https://github.com/{repo}/releases/download/{tag}/{payload}",
                }
            }
        },
        sys.stdout,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
