######################
Create an Issue With 3D File Pushpin
######################

This tutorial demonstrates how to use the `Viewer SDK </en/docs/viewer/v7>`_ to create pushpin issues in your app.
Pushpins are visual markers that denote the location of an issue in a document.
The Viewer SDK includes an extension that renders pushpin issues, or collects payload data for creating pushpin issues.

This tutorial demonstrates how to use the Viewer SDK to load Autodesk Construction Cloud (ACC) documents and create an issue from data specified by the end user.
The steps include initializing the Viewer, loading the document you want to add the pushpins to, enabling the end user to select a position and object and creating the pushpin issue.


****************
Before You Begin
****************

* `Register an app </myapps>`_
* Acquire a `3-legged OAuth token </en/docs/oauth/v2/tutorials/get-3-legged-token/>`_ with ``data:write`` scope.
* Verify that you have access to the relevant account and ACC project.
* Find the relevant project ID for the project you want to create an issue in by following the `Retrieve an Account ID and Project ID </en/docs/acc/v1/tutorials/getting-started/retrieve-account-and-project-id/>`_ tutorial. In this example, assume the account ID is ``g5s4e3b5-vbta-6b02-d23a-5d55f36ba876``, and the project ID is ``f6a1e3b5-abaa-4b01-b33a-5d55f36ba047``.


******************************
Step 1: Verify the User's Permissions
******************************

We recommend that you call `GET users/me </en/docs/acc/v1/reference/http/issues-users-me-GET/>`_ to verify that the user has permissions to create issues for the account.
The user can create issues if the ``issues.new`` object appears in the response. See the `Permissions Table <https://help.autodesk.com/view/BUILD/ENU/?guid=Issues_Permissions>`_ for more information about permissions.


Request
=======

.. code-block:: shell

  curl -v 'https://developer.api.autodesk.com/construction/issues/v1/projects/f6a1e3b5-abaa-4b01-b33a-5d55f36ba047/users/me' \
    -H 'Authorization: Bearer AuIPTf4KYLTYGVnOHQ0cuolwCW2a'

Response
========

.. code-block:: json

  {
    "id": "BXQXL7646C2R",
    "isProjectAdmin": true,
    "canManageTemplates": "",
    "issues": {
      "new": {
        "permittedActions": [
          "add_comment"
        ],
        "permittedAttributes": [
          "title"
        ],
        "permittedStatuses": [
          "open"
        ],
        "permitted_actions": [
          "add_comment"
        ],
        "permitted_attributes": [
          "title"
        ],
        "permitted_statuses": [
          "open"
        ]
      }
    },
    "permissionLevels": [
      "read",
      "write",
      "create"
    ]
  }

The user can create issues if the ``issues.new`` object appears in the response.
The user has Manage Issue permissions (``read``, ``write``, ``create``).
See `GET users/me </en/docs/acc/v1/reference/http/issues-users-me-GET/>`_ for information about how the API permission level values map to the UI permission levels.


******************************
Step 2: Find the Issue Type (``subtype``) ID
******************************

To create an issue you need to specify the issue type (``subtype``) ID. Note that the API terminology for issue type is issue ``subtype``, and the API terminology for category is ``type``. For more details about issue types, see the `Issue Type <https://help.autodesk.com/view/BUILD/ENU/?guid=Issues_Types_Categories>`_ documentation.

To retrieve the issue type (``subtype``) ID call `GET issue-types </en/docs/acc/v1/reference/http/issues-issue-types-GET/>`_ using the project ID (``f6a1e3b5-abaa-4b01-b33a-5d55f36ba047``). Note that by default this endpoint does not return types (``subtypes``). To return types (``subtypes``), you need to add the ``include=subtypes`` query string parameter.

Request
=======

.. code-block:: shell

  curl -v 'https://developer.api.autodesk.com/construction/issues/v1/projects/f6a1e3b5-abaa-4b01-b33a-5d55f36ba047/issue-types?include=subtypes' \
    -H 'Authorization: Bearer AuIPTf4KYLTYGVnOHQ0cuolwCW2a'

Response
========

.. code-block:: json

    {
    "pagination": {
      "limit": 10,
      "offset": 100,
      "totalResults": 25
    },
    "results": [
      {
        "id": "1110f111-6c54-4b01-90e6-d701748f1111",
        "containerId": "a5f49f04-59bb-477c-97e6-6833cb50bdac",
        "title": "Coordination",
        "isActive": true,
        "orderIndex": 2,
        "permittedActions": [
          "edit"
        ],
        "permittedAttributes": [
          "title"
        ],
        "subtypes": [
          {
            "id": "2220f222-6c54-4b01-90e6-d701748f0222",
            "issueTypeId": "1110f111-6c54-4b01-90e6-d701748f1111",
            "title": "Clash",
            "code": "exo",
            "isActive": true,
            "orderIndex": 5,
            "isReadOnly": false,
            "permittedActions": [
              "edit"
            ],
            "permittedAttributes": [
              "title"
            ],
            "createdBy": "A3RGM375QTZ7",
            "createdAt": "2018-07-22T15:05:58.033Z",
            "updatedBy": "A3RGM375QTZ7",
            "updatedAt": "2018-07-22T15:05:58.033Z",
            "deletedBy": "A3RGM375QTZ7",
            "deletedAt": "2018-07-22T15:05:58.033Z"
          }
        ],
        "statusSet": "gg",
        "createdBy": "A3RGM375QTZ7",
        "createdAt": "2018-07-22T15:05:58.033Z",
        "updatedBy": "A3RGM375QTZ7",
        "updatedAt": "2018-07-22T15:05:58.033Z",
        "deletedBy": "A3RGM375QTZ7",
        "deletedAt": "2018-07-22T15:05:58.033Z"
      }
    ]
  }

Find the issue type (``subtype``) - ``results[subtypes.[title]]`` (``Clash``), and note the type ID (subtype ID) - ``results[subtypes.[id]]`` (``2220f222-6c54-4b01-90e6-d701748f0222``).
The issueSubtypeId (``2220f222-6c54-4b01-90e6-d701748f0222``) will be used in Step 8 when creating the issue.


******************************
Step 3: Initialize the Viewer
******************************

Initialize the Viewer.

..  code-block:: javascript

    let viewer;

    function initViewer() {
        return new Promise(function (resolve, reject) {
            Autodesk.Viewing.Initializer({
                env: 'AutodeskProduction2',
                api: 'streamingV2',
                // Replace <YOUR_ACCESS_TOKEN> with a 3-legged access token.
                getAccessToken: <YOUR_ACCESS_TOKEN>
            }, async function () {
                viewer = new Autodesk.Viewing.GuiViewer3D(document.getElementById('forgeViewer'));
                viewer.start();
                resolve(viewer);
            });
        });
    }


*****************************************
Step 4: Get the document Base64-encoded URN for loading the model
*****************************************

To load a model in the viewer, you need the **Base64-encoded URN** of the file version. This URN points to the translated derivatives that the Viewer can render.

Use the project ID (``b.f6a1e3b5-abaa-4b01-b33a-5d55f36ba047``) and the folder ID (``urn:adsk.wipprod:dm.lineage:7_5NcbL1Q1GSjRLJe9ffvw``) of the folder that contains the document to call `GET projects/:project_id/folders/:folder_id/contents </en/docs/data/v2/reference/http/projects-project_id-folders-folder_id-contents-GET>`_ with a 3-legged token.

.. note::
   You need to add a ``b.`` prefix to the project ID to match the Data Management API format. For example, a project ID of ``f6a1e3b5-abaa-4b01-b33a-5d55f36ba047`` becomes ``b.f6a1e3b5-abaa-4b01-b33a-5d55f36ba047``.

Request
=======

..  code-block:: shell

    curl -X GET \
      -H "Authorization: Bearer YOUR_3_LEGGED_TOKEN" \
      "https://developer.api.autodesk.com/data/v1/projects/b.f6a1e3b5-abaa-4b01-b33a-5d55f36ba047/folders/urn:adsk.wipprod:dm.lineage:7_5NcbL1Q1GSjRLJe9ffvw/contents"

Response
========

..  code-block:: json

  {
    "jsonapi": {
        "version": "1.0"
    },
    "data": [
        {
            "type": "items",
            "id": "urn:adsk.wip:dm.lineage:7_5NcbL1Q1GSjRLJe9ffvw",
            "attributes": {
                "displayName": "My First Document",
                "createTime": "2017-10-02T11:25:57.0000000Z",
                "createUserId": "X9WYLGPNCHVK",
                "createUserName": "John Smith",
                "lastModifiedTime": "2017-10-02T11:27:22.0000000Z",
                "lastModifiedUserId": "X9WYLGPNCHVK",
                "lastModifiedUserName": "John Smith",
                "hidden": false,
                "extension": {
                    "type": "items:autodesk.bim360:File",
                    "version": "1.0"
                }
            },
            "relationships": {
                "tip": {
                    "data": {
                        "type": "versions",
                        "id": "urn:adsk.wipprod:fs.file:vf.7_5NcbL1Q1GSjRLJe9ffvw?version=1"
                    }
                }
            }
        }
    ],
    "included": [
        {
            "type": "versions",
            "id": "urn:adsk.wipprod:fs.file:vf.7_5NcbL1Q1GSjRLJe9ffvw?version=1",
            "attributes": {
                "name": "My First Document",
                "displayName": "My First Document",
                "createTime": "2017-10-02T11:25:57.0000000Z",
                "createUserId": "X9WYLGPNCHVK",
                "createUserName": "John Smith",
                "versionNumber": 1,
                "storageSize": 12345678,
                "fileType": "rvt",
                "extension": {
                    "type": "versions:autodesk.bim360:File",
                    "version": "1.0",
                    "data": {
                        "processState": "PROCESSING_COMPLETE",
                        "extractionState": "SUCCESS",
                        "splittingState": "NOT_SPLIT",
                        "reviewState": "NOT_IN_REVIEW",
                        "revisionDisplayLabel": "1"
                    }
                }
            },
            "relationships": {
                "item": {
                    "data": {
                        "type": "items",
                        "id": "urn:adsk.wip:dm.lineage:7_5NcbL1Q1GSjRLJe9ffvw"
                    }
                },
                "derivatives": {
                    "data": {
                        "type": "derivatives",
                        "id": "dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLjdfNU5jYkwxUTFHU2pSTEplOWZmdnc"
                    },
                    "meta": {
                        "link": {
                            "href": "https://developer.api.autodesk.com/modelderivative/v2/designdata/dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLjdfNU5jYkwxUTFHU2pSTEplOWZmdnc/manifest"
                        }
                    }
                }
            }
        }
    ]
  }

Extracting the Base64-Encoded URN
==================================

The response contains both the file items in the ``data`` array and their detailed version information in the ``included`` array. To find the Base64-encoded URN for loading in the Viewer:

1. Locate your file in the ``data`` array by its ``displayName``. In this example, the document is called **My First Document** with an item ID of ``urn:adsk.wip:dm.lineage:7_5NcbL1Q1GSjRLJe9ffvw``.

2. Note the version URN from ``relationships.tip.data.id``, which indicates the latest version:

   ``urn:adsk.wipprod:fs.file:vf.7_5NcbL1Q1GSjRLJe9ffvw?version=1``

   This is the plain version URN used for Data Management API calls.

3. Find the matching version object in the ``included`` array where the ``id`` field matches the version URN above.

4. Within that version object, locate the Base64-encoded URN at ``relationships.derivatives.data.id``:

   ``dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLjdfNU5jYkwxUTFHU2pSTEplOWZmdnc``

   **This is the URN you need to load the model in the Viewer.**

.. note::
   - The Base64-encoded URN is **already encoded** and ready to use - no additional encoding is required
   - Pass it directly to the Viewer's ``loadModel()`` function
   - It points to the **translated derivatives** (the processed geometry that the Viewer can render)
   - If ``relationships.derivatives`` is not present in the response, the file may not have been translated yet. Before attempting to load a file in the Viewer, verify that the file has been successfully translated by checking that ``extension.data.processState`` is ``PROCESSING_COMPLETE`` and ``extension.data.extractionState`` is ``SUCCESS``.


Summary
=======

For the document **My First Document**:

- **Plain version URN**: ``urn:adsk.wipprod:fs.file:vf.7_5NcbL1Q1GSjRLJe9ffvw?version=1``
- **Base64-encoded URN**: ``dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLjdfNU5jYkwxUTFHU2pSTEplOWZmdnc``
- **Version number**: ``1``

Use the Base64-encoded URN (``dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLjdfNU5jYkwxUTFHU2pSTEplOWZmdnc``) when loading the model in the Viewer in Step 5.



******************************
Step 5: Load the Document
******************************

Load the document in the Viewer using the Base64-encoded URN extracted in Step 4. The Viewer SDK requires the Base64-encoded derivative URN to fetch and render the translated model geometry.

In this example, use the Base64-encoded URN ``dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLjdfNU5jYkwxUTFHU2pSTEplOWZmdnc`` obtained from Step 4.

..  code-block:: javascript

    function onDocumentLoadSuccess(viewerDocument) {
        let viewables = (viewerDocument.getRoot().getDefaultGeometry());
        viewer.loadDocumentNode(viewerDocument, viewables);
    }
    function onDocumentLoadFailure(code, message) {
        alert('Could not load model. See console for more details.');
        console.error(message);
    }
    function loadModel(urn) {
        Autodesk.Viewing.Document.load('urn:' + urn, onDocumentLoadSuccess, onDocumentLoadFailure);
    }


******************************
Step 6: Create the Pushpin
******************************

We recommend adding a Create Pushpin button to start the pushpin creation process. The pushpin creation workflow involves three key parts:

1. Set up the event listener for ``pushpin.created``
2. Start the creation mode
3. Extract the pushpin data from the event

First, set up an event listener for the ``pushpin.created`` event. This event fires when the user clicks on the model to place the pushpin:

..  code-block:: javascript

  async function startPositionCapture() {
      return new Promise(async (resolve, reject) => {
          try {
              let pushPinExtension = await viewer.getExtension('Autodesk.BIM360.Extension.PushPin');

              const onPushpinCreated = function (e) {
                // Extract the pushpin data from the event
                let pushpin = e.value.itemData;

                // End creation mode
                pushPinExtension.endCreateItem();
                pushPinExtension.pushPinManager.removeEventListener('pushpin.created', onPushpinCreated);

                // Fetch placement data using the setPlacementData function (defined in Step 7)
                let placements = setPlacementData(pushpin);
                resolve({ placements: placements });
              };

              pushPinExtension.pushPinManager.addEventListener('pushpin.created', onPushpinCreated);

              // Start pushpin creation mode
              pushPinExtension.startCreateItem({
                  label: 'New',
                  status: 'open',
                  type: 'issues'
              });
          } catch (error) {
              reject(error);
          }
      });
  }

When ``startCreateItem`` is called, the user can place the pushpin in the document. The ``pushpin.created`` event fires when the user clicks to place it. Extract the pushpin data from ``e.value.itemData``, then call ``endCreateItem`` to complete the pinning process.

******************************
Step 7: Prepare the Placement Object
******************************

Before creating the issue, you need to extract and structure the placement data from the Viewer.

The ``setPlacementData`` function builds the placement structure required by the Issues API:

..  code-block:: javascript

    function setPlacementData(pushpin) {
        let model = viewer.model;
        let documentNode = model.getDocumentNode();

        // Get the Base64-encoded document version URN
        let documentVersionUrn = getDocumentVersionUrn(documentNode);

        // Get the position data (handles 2D and 3D coordinates)
        let position = getPositionData(pushpin);

        // Extract the version number from the URN
        const createdAtVersion = getCreatedAtVersion(pushpin, documentNode);

        // Build pins object
        let pin = {
            viewableInfo: {
                documentVersionUrn
            },
            position: position
        };

        // Add 3D-specific data if the model is 3D
        if (viewer.model.is3d()) {
            pin.viewerState = pushpin.viewerState;  // Camera angle, zoom, etc.
            pin.externalId = pushpin.externalId || null;
            pin.objectId = pushpin.objectId ? String(pushpin.objectId) : null;
        }

        // Build placements array
        let placements = [{
            type: "file",
            createdAtVersion: createdAtVersion,  // Version number (e.g., 1, 2, 3)
            lineageUrn: documentNode.lineageUrn(),  // document lineage URN
            viewable: {
                guid: documentNode.data.guid,
                viewableId: documentNode.data.viewableID,
                name: documentNode.data.name,
                is3D: viewer.model.is3d()
            },
            pins: [pin]
        }];

        return placements;
    }

Helper Functions
================

**getDocumentVersionUrn** - Converts the Base64-encoded URN back to the plain URN format:

..  code-block:: javascript

    function getDocumentVersionUrn(documentNode) {
        let urn = documentNode.getRootNode().urn();

        // Convert URL-safe Base64 back to standard Base64
        urn = urn.replace(/-/g, "+");
        urn = urn.replace(/_/g, "/");

        // Add padding
        while (urn.length % 4) {
            urn += "=";
        }

        // Decode from Base64 to get the plain URN
        let documentVersionUrn = atob(urn);

        return documentVersionUrn;
    }

**getPositionData** - Extracts and transforms pin coordinates based on document type:

..  code-block:: javascript

    function getPositionData(pushpin) {
        let model = viewer.model;
        let position = {
            x: pushpin.position.x,
            y: pushpin.position.y,
            ...(model.is3d() && { z: pushpin.position.z })
        };

        // Handle 2D document coordinate transformations
        if (!model.is3d()) {
            if (model.isPageCoordinates && model.isPageCoordinates()) {
                // Vector PDFs, DWGs: use standard transformation
                const lmvToUnitTransform = calculateLmvToUnitTransformation(model);
                const transformed = new THREE.Vector3(pushpin.position.x, pushpin.position.y, pushpin.position.z || 0);
                transformed.applyMatrix4(lmvToUnitTransform);
                position = { x: transformed.x, y: transformed.y };
            } else {
                // Leaflet/rasterized PDFs: custom transformation
                position = convertLeafletCoordinates(model, pushpin.position);
            }
        }

        return position;
    }

**getCreatedAtVersion** - Extracts the version number from the URN:

..  code-block:: javascript

    function getCreatedAtVersion(pushpin, documentNode) {
        // For 3D models, the pushpin object may contain the seedUrn
        const seedUrn = pushpin.seedURN || documentNode.getRootNode().urn();
        const decodedSeedUrn = decodeUrn(seedUrn);

        // Extract version number from URN format: urn:adsk.wipprod:fs.file:vf.xxx?version=1
        const regex = /urn:adsk\.(\w*):fs\.file:vf\.([^?]*)\?version=(\d*)/;
        const matches = decodedSeedUrn.match(regex);
        const createdAtVersion = parseInt(matches[3], 10);

        return createdAtVersion;
    }


**decodeUrn** - Decodes a Base64-encoded URN to plain text:

..  code-block:: javascript

    function decodeUrn(urn) {
        // Convert URL-safe Base64 back to standard Base64
        urn = urn.replace(/-/g, "+");
        urn = urn.replace(/_/g, "/");

        // Add padding
        while (urn.length % 4) {
            urn += "=";
        }

        // Decode from Base64
        return atob(urn);
    }

**calculateLmvToUnitTransformation** - Calculates transformation matrix for vector PDFs and DWGs:

..  code-block:: javascript

    function calculateLmvToUnitTransformation(model) {
        if (!model.getBoundingBox || !model.isPageCoordinates) {
            return new THREE.Matrix4().identity();
        }
        const bbox = model.getBoundingBox(false, true);
        return makeViewTransformation(
            // LMV coordinates
            0,
            model.isPageCoordinates() ? bbox.max.y : 1,
            bbox.max.x,
            bbox.max.y - bbox.max.x,
            // Unit coordinates
            0,
            0,
            1,
            1
        );
    }

**makeViewTransformation** - Creates transformation matrix from two known points:

..  code-block:: javascript

    function makeViewTransformation(sx1, sy1, sx2, sy2, lx1, ly1, lx2, ly2) {
        const xTranslateFactor = (lx2 * sx1 - lx1 * sx2) / (sx1 - sx2);
        const xScalingFactor = (lx2 - lx1) / (sx2 - sx1);

        const yTranslateFactor = (ly2 * sy1 - ly1 * sy2) / (sy1 - sy2);
        const yScalingFactor = (ly2 - ly1) / (sy2 - sy1);

        const scale = new THREE.Vector3(xScalingFactor, yScalingFactor, 1);
        const offset = new THREE.Vector3(xTranslateFactor, yTranslateFactor, 0);

        const m = new THREE.Matrix4();
        m.setPosition(offset);
        m.scale(scale);
        return m;
    }

**convertLeafletCoordinates** - Converts coordinates for rasterized PDFs (Leaflet):

..  code-block:: javascript

    function convertLeafletCoordinates(model, position) {
        const data = model.getData();
        if (!data || !data.pageToModelTransform) {
            return { x: position.x, y: position.y };
        }

        // Convert from MODEL to PAGE space (includes 90° rotation)
        const pageToModel = new THREE.Matrix4().fromArray(data.pageToModelTransform.elements);
        const modelToPage = pageToModel.clone().invert();

        const pagePos = new THREE.Vector3(position.x, position.y, position.z || 0);
        pagePos.applyMatrix4(modelToPage);

        // Get page dimensions for normalization
        const bbox = model.getBoundingBox(false, true);
        const bboxMinPage = new THREE.Vector3(bbox.min.x, bbox.min.y, bbox.min.z);
        const bboxMaxPage = new THREE.Vector3(bbox.max.x, bbox.max.y, bbox.max.z);
        bboxMinPage.applyMatrix4(modelToPage);
        bboxMaxPage.applyMatrix4(modelToPage);
        const pageWidth = bboxMaxPage.x - bboxMinPage.x;

        // Axis swap required because Leaflet textures are rotated 90°
        return {
            x: pagePos.y / pageWidth,
            y: Math.abs(pagePos.x) / pageWidth
        };
    }

.. note::
   - **3D models** include ``z`` coordinate, ``objectId``, and ``viewerState``
   - **2D documents** do not include ``z`` coordinate, ``objectId``, and ``viewerState``
   - For **2D documents**, coordinate transformation is required because the Viewer uses different coordinate systems than ACC Issues API expects:
      - **Vector PDFs/DWGs** use ``calculateLmvToUnitTransformation()`` and ``makeViewTransformation()``
      - **Rasterized PDFs** (Leaflet) use ``convertLeafletCoordinates()`` which also handles 90° texture rotation

******************************
Step 8: Create the Issue with Placement
******************************

Call the ``startPositionCapture`` function from Step 6 to capture the pushpin placement, then build the complete issue payload and send it to the Issues API.

..  code-block:: javascript

    // Capture the pushpin placement
    const { placements } = await startPositionCapture();

    // Build the complete issue payload
    let payload = {
        title: "Door missing a screw",  // Replace with your actual issue title
        status: "open",
        issueSubtypeId: "2220f222-6c54-4b01-90e6-d701748f0222",  // From Step 2
        placements: placements  // Placement data from Step 6
    };

    // Send this payload to the ACC Issues API to create the issue
    createIssue(payload);

On your server, implement the `POST issues </en/docs/acc/v1/reference/http/issues-issues-POST/>`_ endpoint:


Request
=======

.. code-block:: shell

  curl -v 'https://developer.api.autodesk.com/construction/issues/v1/projects/f6a1e3b5-abaa-4b01-b33a-5d55f36ba047/issues' \
    -X 'POST' \
    -H 'Authorization: Bearer AuIPTf4KYLTYGVnOHQ0cuolwCW2a' \
    -H 'Content-Type: application/json' \
    -d '{
          "title": "Door missing a screw",
          "issueSubtypeId": "2220f222-6c54-4b01-90e6-d701748f0222",
          "status": "open",
          "placements": [
            {
              "type": "file",
              "lineageUrn": "urn:adsk.wip:dm.lineage:7_5NcbL1Q1GSjRLJe9ffvw",
              "createdAtVersion": 1,
              "viewable": {
                "viewableId": "daa07551-081c-45d0-adb3-e49069b2ba85",
                "guid": "1234567890abcdef1234567890abcdef",
                "name": "My First Document",
                "is3D": true
              },
              "pins": [
                {
                  "position": {
                    "x": 100.5,
                    "y": 200.3,
                    "z": 50.0
                  },
                  "viewableInfo": {
                    "documentVersionUrn": "urn:adsk.wipprod:fs.file:vf.7_5NcbL1Q1GSjRLJe9ffvw?version=1"
                  },
                  "objectId": "988",
                  "viewerState": {
                    "seedURN": "dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLjdfNU5jYkwxUTFHU2pSTEplOWZmdnc",
                    "objectSet": [
                      {
                        "id": [988],
                        "hidden": [],
                        "idType": "lmv",
                        "isolated": [],
                        "explodeScale": 0,
                        "explodeOptions": {
                          "magnitude": 4,
                          "depthDampening": 0
                        }
                      }
                    ],
                    "viewport": {
                      "name": "",
                      "eye": [62.24, -65.96, 61.18],
                      "target": [0.34, -3.46, 2.94],
                      "up": [-0.39, 0.39, 0.83],
                      "worldUpVector": [0, 0, 1],
                      "pivotPoint": [0.34, -3.46, 2.94],
                      "distanceToOrbit": 105.5,
                      "aspectRatio": 1.21,
                      "projection": "orthographic",
                      "isOrthographic": true,
                      "orthographicHeight": 105.5
                    },
                    "renderOptions": {
                      "toneMap": {
                        "method": 1,
                        "exposure": -7,
                        "lightMultiplier": -1e-20
                      },
                      "appearance": {
                        "ghostHidden": true,
                        "antiAliasing": true,
                        "displayLines": true,
                        "ambientShadow": true,
                        "displayPoints": true,
                        "swapBlackAndWhite": false,
                        "progressiveDisplay": true
                      },
                      "environment": "Boardwalk",
                      "ambientOcclusion": {
                        "radius": 13.12,
                        "enabled": true,
                        "intensity": 1
                      }
                    },
                    "cutplanes": []
                  }
                }
              ]
            }
          ]
        }'


Response
========

.. code-block:: json

  {
    "id": "3570f222-6c54-4b01-90e6-e701749f0222",
    "containerId": "f6a1e3b5-abaa-4b01-b33a-5d55f36ba047",
    "deleted": false,
    "displayId": 7,
    "title": "Door missing a screw",
    "issueTypeId": "1110f111-6c54-4b01-90e6-d701748f1111",
    "issueSubtypeId": "2220f222-6c54-4b01-90e6-d701748f0222",
    "status": "open",
    "ownerId": "A3RGM375QTZ7",
    "permittedStatuses": ["draft", "open", "pending", "in_progress", "completed", "in_review", "not_approved", "in_dispute", "closed"],
    "permittedAttributes": ["title"],
    "published": true,
    "commentCount": 0,
    "attachmentCount": 0,
    "createdBy": "A3RGM375QTZ7",
    "createdAt": "2022-07-22T15:05:58.033Z",
    "updatedBy": "A3RGM375QTZ7",
    "updatedAt": "2022-07-22T15:05:58.033Z",
    "placements": [
      {
        "type": "file",
        "lineageUrn": "urn:adsk.wip:dm.lineage:7_5NcbL1Q1GSjRLJe9ffvw",
        "createdAtVersion": 1,
        "viewable": {
          "viewableId": "daa07551-081c-45d0-adb3-e49069b2ba85",
          "guid": "1234567890abcdef1234567890abcdef",
          "name": "My First Document",
          "is3D": true
        },
        "pins": [
          {
            "position": {
              "x": 100.5,
              "y": 200.3,
              "z": 50.0
            },
            "objectId": "988",
            "externalId": "70a72f3d-1f2d-4d8d-810a-a90b1ed999fc-00052325",
            "viewableInfo": {
              "documentVersionId": "74249bd0-b6d6-402c-b73d-0f74ebfe100e",
              "documentVersionUrn": "urn:adsk.wipprod:fs.file:vf.7_5NcbL1Q1GSjRLJe9ffvw?version=1"
            },
            "viewerState": {
              "seedURN": "dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLjdfNU5jYkwxUTFHU2pSTEplOWZmdnc",
              "objectSet": [
                {
                  "id": [988],
                  "hidden": [],
                  "idType": "lmv",
                  "isolated": [],
                  "explodeScale": 0
                }
              ],
              "viewport": {
                "eye": [62.24, -65.96, 61.18],
                "target": [0.34, -3.46, 2.94],
                "up": [-0.39, 0.39, 0.83],
                "worldUpVector": [0, 0, 1],
                "pivotPoint": [0.34, -3.46, 2.94],
                "distanceToOrbit": 105.5,
                "aspectRatio": 1.21,
                "projection": "orthographic",
                "isOrthographic": true,
                "orthographicHeight": 105.5
              }
            },
            "createdAt": "2022-07-22T15:05:58.033Z",
            "createdBy": "637f642e2fc6e2a5c516c3f7",
            "updatedAt": "2022-07-22T15:05:58.033Z",
            "updatedBy": "637f642e2fc6e2a5c516c3f7",
            "deleted": false,
            "deletedAt": null,
            "deletedBy": null,
            "issueId": "3570f222-6c54-4b01-90e6-e701749f0222"
          }
        ]
      }
    ]
  }

Congratulations! You have successfully created an issue with a 3D file placement in Autodesk Construction Cloud.
