# Forma Placement Issues API Walkthrough (Node.js)

![platforms](https://img.shields.io/badge/platform-windows%20%7C%20osx%20%7C%20linux-lightgray.svg)
[![Node.js](https://img.shields.io/badge/Node.js-LTS-blue.svg)](https://nodejs.org)
[![license](https://img.shields.io/:license-mit-green.svg)](https://opensource.org/licenses/MIT)
[![Forma Issues API](https://img.shields.io/badge/Forma%20Issues%20API-v1-yellowgreen)](https://aps.autodesk.com/en/docs/acc/v1/overview/field-guide/issues/)

Sample [Autodesk Platform Services](https://aps.autodesk.com) web app that walks through the [Forma Issues API](https://aps.autodesk.com/en/docs/acc/v1/overview/field-guide/issues/) **placement (pushpin)** workflow: browse ACC Docs in a folder tree, load models in the [APS Viewer](https://aps.autodesk.com/en/docs/viewer/v7/developers_guide/overview/), list file-linked issues, create issues with new pins, and update placement data by dragging pins.

The server layer follows the open-source sample [aps-acc-issues-tutorial-nodejs-placement](https://github.com/autodesk-platform-services/aps-acc-issues-tutorial-nodejs-placement) (APS Node SDKs, OAuth, `services/aps.js`, beta `pins:batch-get` and `placements:upsert` routes). This repository focuses on a **tree + viewer** client (`public/`) rather than the tutorial’s CSV/table UI.

![Application screenshot](thumbnail.png)

## Overview
This repository demonstrates usage of the Forma Issues API for placement (also called pushpin) issues: loading, creating, and modifying placement data with the PushpinExtension of the APS Viewer.

For an authenticated user in [Autodesk Forma](https://www.autodesk.com/products/autodesk-docs/overview), this sample lets you:

| Capability | Summary |
|------------|---------|
| **Hub & project browse** | List Forma (`b.`) hubs, projects, folders, items, and versions via Data Management |
| **Viewer load** | Open a translated model in the Viewer (Document Browser, regional derivatives) |
| **Load placement issues** | Filter issues by document `lineageUrn`, batch-get pin geometry, render pushpins (2D and 3D) |
| **Create placement issue** | Enter title/type/subtype, place a pin, `POST` create issue with `placements` |
| **Update placement** | Drag a pushpin; client calls `placements:upsert` for the issue |

Pin coordinate transforms for sheets and 3D models run in the browser ([`public/issues.js`](public/issues.js)); the Node server proxies authenticated Issues and Data Management calls through [`services/aps.js`](services/aps.js).

If you want CSV export/import and tabbed issue grids, use the [placement tutorial repository](https://github.com/autodesk-platform-services/aps-acc-issues-tutorial-nodejs-placement) directly. Use this walkthrough to study Viewer-centric placement flows and DM folder navigation.

## Prerequisites

- [APS application credentials](https://aps.autodesk.com/en/docs/oauth/v2/tutorials/create-app) (client ID and secret)
- An Autodesk Forma hub and [provisioned hub access](https://get-started.aps.autodesk.com/#provision-access-in-other-products)
- A [Forma project with Issues enabled](https://help.autodesk.com/view/BUILD/ENU/?guid=Issues_About), with some test issues linked to files (and a few you can create in the UI for comparison)
- [Node.js](https://nodejs.org) (LTS recommended) and a terminal ([PowerShell](https://learn.microsoft.com/en-us/powershell/scripting/overview) or [bash](https://en.wikipedia.org/wiki/Bash_(Unix_shell)))

> [Visual Studio Code](https://code.visualstudio.com) or [Cursor](https://cursor.com) is a convenient choice: integrated terminal, and **F5** debugging via [.vscode/launch.json](.vscode/launch.json).

## Setup and run

1. Clone the repository and install dependencies:
   ```bash
   git clone <your-fork-or-clone-url>
   cd aps-acc-placement-issue-walkthrough
   npm install
   ```
2. Create a `.env` file in the project root (see [.env.example](.env.example)):
   ```bash
   APS_CLIENT_ID="<client-id>"
   APS_CLIENT_SECRET="<client-secret>"
   APS_CALLBACK_URL="http://localhost:8080/api/auth/callback"
   SERVER_SESSION_SECRET="<secret-phrase>"
   PORT=8080
   ```
   - `APS_CALLBACK_URL` is where users return after Autodesk sign-in.
   - `SERVER_SESSION_SECRET` encrypts session cookies (use a long random string).

   Register the same callback URL in the [APS app console](https://aps.autodesk.com/myapps). For a custom host, use `http://<your-domain>/api/auth/callback` or `https://<your-domain>/api/auth/callback`.

3. Start the server:
   ```bash
   npm start
   ```
4. Open [http://localhost:8080](http://localhost:8080) and sign in.

**Debug:** `npm run debug` or the **Debug server** launch config (port `8080`).

## Features

### Create a placement issue
1. Select a project in the left panel tree.
2. Navigate to a file in the project folder tree and click the file node to load the model in the Viewer.
3. Click **Create Issue**, enter a title and issue type, and place the pushpin in the Viewer.
4. Open Autodesk Forma → Docs → Issues to verify that the new issue was created.

### Load placement issues on a document

1. Sign in with a user who can access the target Forma project.
2. In the left tree, expand a **Forma hub** (`b.`), then expand a **project** (issue definitions load for that project).
3. Drill into **folders** → **items** → click a **version** to load the model in the Viewer.
4. The app loads issues filtered by the document `lineageUrn`, calls **`pins:batch-get`**, and displays pushpins. Use the Viewer **Document Browser** to switch viewables; reload the tree version node to refresh pins for another document if needed.
5. Compare with **Forma → Docs → Issues** in the product UI.

### Modify a placement issue
1. After placement issues are loaded, drag a pushpin to update its placement data.
2. Open Autodesk Forma → Docs → Issues to verify that the issue was updated.
3. Reload the document in this sample to verify the placement update.

### Create a placement issue

1. Expand a project and load a model as above.
2. Click **Create Issue**, enter **title**, **issue type**, and **issue subtype**, then **Continue to place pin**.
3. Click a location on the model (crosshair cursor). The client sends issue `placements` with `POST /api/createIssue/:containerId`.
4. Pins refresh in the Viewer; confirm the new issue in Forma Issues.

### Modify placement (upsert)

1. Load a document that already shows placement pushpins.
2. Click a pushpin to enable dragging, then move it.
3. The client calls `POST /api/:containerId/:issueId/placements:upsert` with updated `placements`.
4. Reload the version or compare in Forma Issues to verify the update.

**Notes**

- Only **Forma (`b.`)** hubs appear in the tree (personal and other hub types are filtered out).
- Pin metadata lives on **placements** and **pins**; legacy **linkedDocuments** is not used. See  [Issue Pushpins API Migration Guide](https://aps.autodesk.com/en/docs/acc/v1/overview/migration-guides/pushpins-migration-guide/)
- **GET issues** returns placements but not full pin coordinates for the Viewer; this app uses **`pins:batch-get`** after listing issues by `lineageUrn`.

## Project layout

| Path | Role |
|------|------|
| [`server.js`](server.js) | Express app, static `public/`, routes |
| [`config.js`](config.js) | Environment, scopes, beta REST endpoints |
| [`services/aps.js`](services/aps.js) | APS SDK + placement beta HTTP helpers |
| [`routes/endpoints/`](routes/endpoints/) | OAuth, hubs/contents, issues/placements API |
| [`public/viewer.js`](public/viewer.js) | Viewer init, document load (tutorial pattern) |
| [`public/issues.js`](public/issues.js) | Pushpins, placement math, create/upsert client |
| [`public/sidebar.js`](public/sidebar.js) | Inspire Tree — hubs, projects, DM folders |

## Limitations

- **File** pushpins only (not Forma Build **sheet** placements).
- Issue definition cache is per server session when you expand a project; restart the server to clear it.
- Large projects with many placement issues may require pagination tuning on `GET issues` / `pins:batch-get`.

## References

- [Create Issues With File Pushpins (Beta)](https://aps.autodesk.com/en/docs/acc/v1/tutorials/issues/create-issue-pushpin/)
- [Issue Pushpins API Migration Guide](https://aps.autodesk.com/en/docs/acc/v1/overview/migration-guides/pushpins-migration-guide/)
- [APS ACC Issues placement tutorial (Node.js)](https://github.com/autodesk-platform-services/aps-acc-issues-tutorial-nodejs-placement)


## License

This sample is licensed under the [MIT License](LICENSE). See [LICENSE](LICENSE) for the full text.

## Changelog
- March 24, 2026: ACC to Forma rebrand

| Date | Notes |
|------|--------|
| — | Original ACC placement walkthrough (Viewer + folder tree) |
| 2026-12-01 | APS Node SDKs, tutorial-aligned Viewer client, README refresh |

## Credits

Originally developed by the ACC Issues engineering team (Neta Bavli). Updated by Developer Advocacy (Caroline Gitonga, Xiaodong Liang) and community contributions.