# <span style="color:red">Draft Version</span>

# Forma Issue Placement API Walkthrough
 
[![NodeJs](https://img.shields.io/badge/nodejs-14.15.4-yellow.svg)](https://nodejs.org)
[![NPM](https://img.shields.io/badge/npm-6.14.10-green.svg)](https://www.npmjs.com/)
[![Visual Studio Code](https://img.shields.io/badge/visual%20code-1.78.2-orange.svg)](https://code.visualstudio.com)

[![Authentication v2](https://img.shields.io/badge/Authentication-v2-green.svg)](https://aps.autodesk.com/en/docs/oauth/v2/overview/)
[![Data Management API](https://img.shields.io/badge/Data%20Management-v1-green.svg)](https://aps.autodesk.com/en/docs/data/v2/overview/)
[![ACC Admin API](https://img.shields.io/badge/BIM360%20Admin%20API-v1-green.svg)](https://aps.autodesk.com/en/docs/bim360/v1/reference/http/admin-v1-projects-projectId-users-GET/)
[![Viewer 7](https://img.shields.io/badge/Viewer-v7-green.svg)](https://aps.autodesk.com/en/docs/viewer/v7/overview/)
[![ACC Issue API](https://img.shields.io/badge/Forma%20Issues-v1-green.svg)](https://aps.autodesk.com/en/docs/acc/v1/reference/http/issues-users-me-GET/)

![Intermediate](https://img.shields.io/badge/Level-Intermediate-blue.svg)


## Description
This repository demonstrates the usages of Forma Issues API of Placement (also called Pushpin Issue):  loading, creating, modifying (upsert) placement issue with PushpinExtension of APS Viewer.

## Thumbnail
(TBD)

## Demo
(TBD) 

## Prerequisites

- [APS credentials](https://aps.autodesk.com/en/docs/oauth/v2/tutorials/create-app)
- [Autodesk Forma hub](https://fieldofviewblog.wordpress.com/2017/08/31/bim-360-acc-account-for-development/)
- Provisioned access to [Autodesk Forma](https://get-started.aps.autodesk.io/#provision-access-in-other-products)
- [Node.js](https://nodejs.org) (Long Term Support version is recommended)
- Command-line terminal such as [PowerShell](https://learn.microsoft.com/en-us/powershell/scripting/overview)
or [bash](https://en.wikipedia.org/wiki/Bash_(Unix_shell)) (should already be available on your system)
- Prepare a [Forma Project with Issue Module Activated](https://help.autodesk.com/view/BUILD/ENU/?guid=Issues_About). Create some demo placement issues manually.
> We recommend using [Visual Studio Code](https://code.visualstudio.com) which, among other benefits,
> provides an [integrated terminal](https://code.visualstudio.com/docs/terminal/basics) as well.
 
## Running locally
In [.env](./env) file, input the information below 
```text 
    APS_CLIENT_ID = "your id here",
    APS_CLIENT_SECRET =  "your secret here",
    APS_CALLBACK_URL = "http://localhost:3000/api/auth/callback",
    SERVER_SESSION_SECRET = "your server session secrete"
```

 Via command line, navigate to the folder where this repository was cloned and use the following:

    npm install 
    node start.js

Open the browser: [http://localhost:3000](http://localhost:3000). 
 

## Usage

### Load Placement Issue
1. Select one project in the left panel tree.
2. Navigate to a file in the project folder tree, click the file node to load the model in viewer. 
3. All placements issues with this default viewable (document) will be loaded. The pushpin will be placed at their position. 
4. Switch to other viewable (document) by DocumentBrowser, the placements with this document will be loaded. 
5. Go to Autodesk Forma >> Docs >> Issues, to compare if the issues are correctly loaded as UI does.


### Create Placement Issue
1. Select one project in the left panel tree.
2. Navigate to a file in the project folder tree, click the file node to load the model in viewer. 
3. Click the **Create Issue** form button to open the create issue form. Input title and issue type. 
4. Place the pushpin in the viewer to create the issue with placement. 
5. Go to Autodesk Forma >> Docs >> Issues to check if the new issue is created.


### Modify Placement Issue
1. Select one project in the left panel tree.
2. Navigate to a file in the project folder tree, click the file node to load the model in viewer. 
3. After the placement issues are loaded, drag any of them, their placement data will be updated accordingly. 
4. Go to Autodesk Forma >> Docs >> Issues to check if the new issue is updated. 
5. Load the document again in this sample to verify they are updated.

## Documentation

- [Forma APIs](TBD)
- [App Provisioning](TBD)
- [Data Management API](TBD)
- [Viewer](TBD)
- [Retrieve Placement Issues](TBD)
- [Create Issues](TBD)
 

## License

This sample is licensed under the terms of the [MIT License](http://opensource.org/licenses/MIT). Please see the [LICENSE](LICENSE) file for full details.

## Change Log
- March 24, 2026: ACC to Forma Rebrand

# Written by
Neta Bavli in ACC Issue engineer team

Polished by Caroline Gitonga and Xiaodong Liang in Developer Advocate team
