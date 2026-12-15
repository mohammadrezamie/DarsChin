# Optional DarsChin browser import companion

This unpacked Chromium extension was built for the legacy Educationalyar offering workflow. It is not required for DarsChin planning and has not established compatibility with Me'yar, Golestan, or any live university portal. It does not enroll students or replace their university's official registration process.

## Obtain the supported package

Use the application's download action when the Express API is available, or
build an archive from the current source as described below. Old ZIPs in Git
are historical snapshots, not the current extension. Static frontend builds
do not deliver those snapshots. Manual JSON intake remains available when
there is no extension download.

## Load an unpacked build

1. Build the [repository](https://github.com/mohammadrezamie/DarsChin#local-development) with `bun run build` and extract the generated `build/extension/darschyn-chrome-extension-v*.zip` to a new folder. Use a package you built or trust; do not load an unknown archive.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge, enable **Developer mode**, and choose **Load unpacked**.
3. Choose the extracted folder containing `manifest.json`. The current manifest name is **Darschyn Educationalyar Extension**; the popup remains Persian.
4. Disable or remove this unpacked extension when you no longer need it. This guide does not certify browser-store publication or every Chromium variant.

## Export and review offerings

1. Use only a compatible offering page you are authorized to read. The manifest declares content scripts and host access for the listed Islamic Azad University domains; those permissions do not prove compatibility or authorize data collection.
2. Open the extension popup, start extraction, and review the result. If no compatible offering table is found, stop rather than assuming an empty or complete term.
3. Use the JSON export and inspect it before sharing. Only send authorized offerings through the configured intake workflow. Keep reports, exports, credentials and any personal information out of public GitHub issues, pull requests, and logs.
4. An upload or a sync receipt is not a trusted catalog update. Staged data needs authorized review and approval. The optional popup sync points to a local development API; it is not the public frontend or a supported Me'yar connection. Do not enter live credentials to test the demo.

See the [repository architecture](https://github.com/mohammadrezamie/DarsChin/blob/main/docs/ARCHITECTURE.md) for staging and trust boundaries, or use the [synthetic frontend demo](https://github.com/mohammadrezamie/DarsChin#frontend-demo) to evaluate planning without a university account.
