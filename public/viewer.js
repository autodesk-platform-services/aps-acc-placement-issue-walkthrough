/// import * as Autodesk from "@types/forge-viewer";
import { fetchIssuesAndPins } from './issues.js';

let viewer = null;
let pushpinData = null;
let currentContainerId = null;
let pinsLoadingInProgress = false; // Flag to prevent duplicate pin loading
async function getAccessToken(callback) {
    try {
        const resp = await fetch('/api/auth/token');
        if (!resp.ok) {
            throw new Error(await resp.text());
        }
        const { access_token, expires_in } = await resp.json();
        callback(access_token, expires_in);
    } catch (err) {
        alert('Could not obtain access token. See the console for more details.');
        console.error(err);
    }
}

export function initViewer(container) {
    return new Promise(function (resolve, reject) {
        Autodesk.Viewing.Initializer({
            env: 'AutodeskProduction2',
            api: 'streamingV2',
            getAccessToken
        }, async function () {
            viewer = new Autodesk.Viewing.GuiViewer3D(container);
            viewer.start();
            resolve(viewer);
        });
    });
}

function onDocumentLoadSuccess(doc) {
    let viewables = doc.getRoot().getDefaultGeometry();
    viewer.loadDocumentNode(doc, viewables).then(i => {
        // documented loaded, any action?
    });
}

function onDocumentLoadFailure(viewerErrorCode) {
    console.error('onDocumentLoadFailure() - errorCode:' + viewerErrorCode);
}

async function onGeometryLoaded(evt) {
    // Prevent duplicate execution
    if (pinsLoadingInProgress) {
        return;
    }
    
    pinsLoadingInProgress = true;
    
    // Load PushPin extension with options to enable editing
    const pushPinOptions = {
        hideRfisButton: false,
        hideFieldIssuesButton: false,
        allowEdit: true,  // Allow editing of pushpins
        enableDragging: true  // Enable dragging functionality
    };
    
    let extension = await viewer.loadExtension('Autodesk.BIM360.Extension.PushPin', pushPinOptions);
    
    try {
        extension.removeAllItems();
        extension.showAll();
    } catch (e) {
        console.warn('PushPin extension not ready:', e.message);
    }

    // Wait for everything to load before fetching pins
    setTimeout(async () => {
        try {
            const model = viewer.model;
            if (!model) {
                console.warn('No model loaded');
                return;
            }
            
            // Get lineageUrn from the loaded model
            const documentNode = model.getDocumentNode();
            const lineageUrn = documentNode.lineageUrn();
            
            // Fetch issues and pins if we have a containerId
            if (currentContainerId && lineageUrn) {
                const { issues, pins } = await fetchIssuesAndPins(currentContainerId, lineageUrn);
                
                if (pins && pins.results && pins.results.length > 0) {
                    // Create a map of issueId -> issue for quick lookup
                    const issueMap = new Map();
                    issues.forEach(issue => {
                        issueMap.set(issue.id, issue);
                    });
                    
                    let loadedPinsCount = 0;

                    // Each item in pins.results is a pin object from the API
                    pins.results.forEach((pin, index) => {
                        try {
                            const issue = issueMap.get(pin.issueId);
                            
                            if (!issue) {
                                console.warn(`Pin ${index + 1}: Could not find issue ${pin.issueId}`);
                                return;
                            }
                            
                            let transformedPosition;
                            if (model.is3d()) {
                                // 3D models: use API position directly (already in world coordinates)
                                transformedPosition = pin.position;
                            } else {
                                // 2D models: API stores normalized coordinates (0-1 range) that need to be converted back to model space
                                transformedPosition = convertUnitToModelPosition(model, pin.position);
                                transformedPosition.z = pin.z || 0;
                            }
                            
                            const pushpinConfig = {
                                id: pin.issueId,
                                issueId: pin.issueId,  // Add issueId explicitly for drag operations
                                label: issue.title || 'Issue',
                                status: issue.status || 'open',
                                position: transformedPosition,  // Use the full transformed position object (includes x, y, z)
                                type: 'issues',
                                objectId: pin.objectId || null,
                                viewerState: pin.viewerState || null,
                                editable: true  // Make pushpin editable/draggable
                            };

                            // For 3D models, also include externalId if available
                            if (model.is3d() && pin.externalId) {
                                pushpinConfig.externalId = pin.externalId;
                            }
                            
                            // Use loadItemsV2 for 3D models, loadItems for 2D
                            if (model.is3d()) {
                                extension.loadItemsV2([pushpinConfig]);
                            } else {
                                extension.loadItems([pushpinConfig]);
                            }
                            loadedPinsCount++;
                        } catch (error) {
                            console.error(`Error loading pin ${index + 1}:`, error);
                        }
                    });
                    
                    try {
                        extension.showAll();
                        
                        // For 2D models, force refresh
                        if (!model.is3d()) {
                            viewer.impl.invalidate(true, true, true);
                        }
                        
                        console.log(`Loaded pins`);
                        
                        await enablePushpinDragging(currentContainerId);
                    } catch (e) {
                        console.warn('Error calling showAll():', e.message);
                    }
                } else {
                    console.log('No pins found for this file');
                }
            } else {
                console.warn('Missing container ID or lineage URN');
            }
        } catch (error) {
            console.error('Error loading pins:', error);
        } finally {
            pinsLoadingInProgress = false;
        }
    }, 2000);
}

export function loadModel(urn, guid) {
    // Remove previous listeners to avoid duplicates BEFORE loading
    viewer.removeEventListener(Autodesk.Viewing.GEOMETRY_LOADED_EVENT, onGeometryLoaded);
    viewer.removeEventListener(Autodesk.Viewing.OBJECT_TREE_CREATED_EVENT, onGeometryLoaded);
    
    // Add listeners for both 3D (GEOMETRY_LOADED_EVENT) and 2D (OBJECT_TREE_CREATED_EVENT) models
    viewer.addEventListener(Autodesk.Viewing.GEOMETRY_LOADED_EVENT, onGeometryLoaded);
    viewer.addEventListener(Autodesk.Viewing.OBJECT_TREE_CREATED_EVENT, onGeometryLoaded);
    
    function onDocumentLoadSuccess(doc) {
        let viewables = (guid ? doc.getRoot().findByGuid(guid) : doc.getRoot().getDefaultGeometry());
        
        viewer.loadDocumentNode(doc, viewables).then(() => {
            // For some 2D files, events might not fire, so call handler directly as backup
            setTimeout(() => {
                if (!viewer.model) {
                    console.warn('Model not loaded after timeout');
                    return;
                }
                onGeometryLoaded({ type: 'manual-trigger' });
            }, 1000);
        }).catch((error) => {
            console.error('Error loading document node:', error);
        });
    }
    
    function onDocumentLoadFailure(code, message) {
        alert('Could not load model. See console for more details.');
        console.error('Document load failure:', message);
    }
    
    Autodesk.Viewing.Document.load('urn:' + urn, onDocumentLoadSuccess, onDocumentLoadFailure);
}

export function setPushpinData(v) {
    pushpinData = v;
}

export function setContainerId(containerId) {
    currentContainerId = containerId;
}
export async function startPositionCapture() {
    return new Promise(async (resolve, reject) => {
        if (!viewer || !viewer.model) {
            alert('Please load a 3D model first');
            reject(new Error('No model loaded'));
            return;
        }

        try {
            let pushPinExtension = await viewer.getExtension('Autodesk.BIM360.Extension.PushPin');

            if (!pushPinExtension) {
                pushPinExtension = await viewer.loadExtension('Autodesk.BIM360.Extension.PushPin');
            }

            try {
                pushPinExtension.pushPinManager.removeEventListener('pushpin.created');
                pushPinExtension.endCreateItem();
            } catch (e) {
                // Ignore if not in creation mode
            }

            const onPushpinCreated = function (e) {
                pushPinExtension.pushPinManager.removeEventListener('pushpin.created', onPushpinCreated);
                pushPinExtension.endCreateItem();

                let issue = e?.value?.data;
                // Required in order to align pushpin positioning values
                if (pushPinExtension?.getLegacyPushPinData) {
                    issue = pushPinExtension.getLegacyPushPinData(e?.value);
                }

                if (issue === null) {
                    reject(new Error('Failed to capture position'));
                    return;
                }

                let placements = setPlacementData(issue);
                console.log('placements:', placements);

                resolve({
                    placements: placements,
                    pushpinId: issue.id
                });
                viewer.container.style.cursor = 'default';
            };

            pushPinExtension.pushPinManager.addEventListener('pushpin.created', onPushpinCreated);

            // Start pushpin creation mode
            pushPinExtension.startCreateItem({
                label: 'issue',
                status: 'open',
                type: 'issues'
            });

            viewer.container.style.setProperty('cursor', 'crosshair', 'important');
        } catch (error) {
            reject(error);
        }
    });
}

export function decodeUrn(urn) {
    urn = urn.replace(/-/g, "+"); // Convert '-' (dash) to '+'
    urn = urn.replace(/_/g, "/"); // Convert '_' (underscore) to '/'
    while (urn.length % 4) {
        urn += "=";
    } // Add padding '='
    return atob(urn);
}

/**
 * Given a model, calculates the transformation needed to map coordinates
 * between Scribble (Markups Backend) coordinates and LMV coordinates.
 *
 * @param model An instance of a `Autodesk.Viewing.Model`
 */
/**
 * Given a model, calculates the transformation needed to map coordinates
 * between Scribble (Markups Backend) coordinates and LMV coordinates.
 *
 * @param model An instance of a `Autodesk.Viewing.Model`
 */
export const calculateLmvToUnitTransformation = (model) => {
    if (!model.getBoundingBox || !model.isPageCoordinates) {
        return new THREE.Matrix4().identity();
    }
    const bbox = model.getBoundingBox(false, true);
    return makeViewTransformation(
        // == LMV ==
        // Point 1:
        0,
        model.isPageCoordinates() ? bbox.max.y : 1,
        // Point 2:
        bbox.max.x,
        bbox.max.y - bbox.max.x,
        // == Scribble ==
        // Point 1:
        0,
        0,
        // Point 2:
        1,
        1
    );
};

/**
 * Uses 2 given known points of two coordinate systems to return a `THREE.Matrix4`
 * object to convert between the two coordinates.
 *
 * See https://tinyurl.com/2d-coordinates-mapping for more details.
 */
export const makeViewTransformation = (
    sx1,
    sy1,
    sx2,
    sy2,
    lx1,
    ly1,
    lx2,
    ly2
) => {
    const xTranslateFactor = (lx2 * sx1 - lx1 * sx2) / (sx1 - sx2);
    const xScalingFactor = (lx2 - lx1) / (sx2 - sx1);

    const yTranslateFactor = (ly2 * sy1 - ly1 * sy2) / (sy1 - sy2);
    const yScalingFactor = (ly2 - ly1) / (sy2 - sy1);

    // USE THE REFERENCE IMPLEMENTATION - this is critical!
    const scale = new THREE.Vector3(xScalingFactor, yScalingFactor, 1);
    const offset = new THREE.Vector3(xTranslateFactor, yTranslateFactor, 0);

    const m = new THREE.Matrix4();
    m.setPosition(offset);
    m.scale(scale);
    return m;
};

/**
 * Converts MODEL coordinates to UNIT/Surface coordinates for Leaflet/rasterized PDFs
 * (where isPageCoordinates() returns false)
 *
 * Leaflet PDF textures are stored rotated 90° in LMV, so we need to:
 * 1. Use pageToModelTransform.invert() to get the rotation
 * 2. Apply axis swap when normalizing
 */
const convertLeafletCoordinates = (model, position) => {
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
        y: Math.abs(pagePos.x) / pageWidth,
    };
};

/**
 * Converts UNIT coordinates (0-1 range) to MODEL coordinates for loading pins
 * This is the inverse of getPositionData()
 */
export function convertUnitToModelPosition(model, unitPosition) {
    if (model.is3d()) {
        // 3D models use direct coordinates
        return unitPosition;
    }

    // 2D models need transformation
    const isPageCoords = model.isPageCoordinates && model.isPageCoordinates();
    
    if (isPageCoords) {
        // Vector PDFs, DWGs: inverse of calculateLmvToUnitTransformation
        const lmvToUnitTransform = calculateLmvToUnitTransformation(model);
        const inverseTransform = lmvToUnitTransform.clone().invert();
        const unitVec = new THREE.Vector3(unitPosition.x, unitPosition.y, 0);
        unitVec.applyMatrix4(inverseTransform);
        return { x: unitVec.x, y: unitVec.y };
    } else {
        // Leaflet/rasterized PDFs: inverse of convertLeafletCoordinates
        const data = model.getData();
        if (!data || !data.pageToModelTransform) {
            return unitPosition;
        }

        const bbox = model.getBoundingBox(false, true);
        const pageToModel = new THREE.Matrix4().fromArray(data.pageToModelTransform.elements);
        const modelToPage = pageToModel.clone().invert();
        
        const bboxMinPage = new THREE.Vector3(bbox.min.x, bbox.min.y, bbox.min.z);
        const bboxMaxPage = new THREE.Vector3(bbox.max.x, bbox.max.y, bbox.max.z);
        bboxMinPage.applyMatrix4(modelToPage);
        bboxMaxPage.applyMatrix4(modelToPage);
        const pageWidth = bboxMaxPage.x - bboxMinPage.x;
        
        // Reverse the axis swap and normalization
        // Forward: unitX = pagePos.y / pageWidth, unitY = Math.abs(pagePos.x) / pageWidth
        // Reverse: pagePos.y = unitX * pageWidth, pagePos.x = -(unitY * pageWidth)
        const pagePos = new THREE.Vector3(
            -(unitPosition.y * pageWidth),  // Negative because Math.abs() was applied in forward direction
            unitPosition.x * pageWidth,
            0
        );
        
        // Convert from page to model space
        pagePos.applyMatrix4(pageToModel);
        return { x: pagePos.x, y: pagePos.y };
    }
}

export function getPositionData(issue) {
    let model = viewer.model;
    let position = {
        x: issue.position.x,
        y: issue.position.y,
        ...(model.is3d() && { z: issue.position.z })
    };

    if (!model.is3d()) {
        const isPageCoords = model.isPageCoordinates && model.isPageCoordinates();
        
        if (isPageCoords) {
            const lmvToUnitTransform = calculateLmvToUnitTransformation(model);
            const transformed = new THREE.Vector3(issue.position.x, issue.position.y, issue.position.z || 0);
            transformed.applyMatrix4(lmvToUnitTransform);
            position = { x: transformed.x, y: transformed.y };
        } else {
            position = convertLeafletCoordinates(model, issue.position);
        }
    }
    
    return position;
}

export function getDocumentVersionUrn(documentNode) {
    let urn = documentNode.getRootNode().urn();

    urn = urn.replace(/-/g, "+"); // Convert '-' (dash) to '+'
    urn = urn.replace(/_/g, "/"); // Convert '_' (underscore) to '/'
    while (urn.length % 4) {
        urn += "=";
    } // Add padding '='
    let documentVersionUrn = atob(urn);

    return documentVersionUrn;
}

export function getCreatedAtVersion(issue, documentNode) {
    // For 3D the issue object contains the seedUrn
    const seedUrn = issue.seedURN || documentNode.getRootNode().urn();
    const decodedSeedUrn = decodeUrn(seedUrn);
    const regex = /urn:adsk\.(\w*):fs\.file:vf\.([^?]*)\?version=(\d*)/;
    const matches = decodedSeedUrn.match(regex);
    const createdAtVersion = parseInt(matches[3], 10);

    return createdAtVersion;
}

export function setPlacementData(issue) {
    let model = viewer.model;
    let documentNode = model.getDocumentNode();

    let documentVersionUrn = getDocumentVersionUrn(documentNode);
    let position = getPositionData(issue);
    const createdAtVersion = getCreatedAtVersion(issue, documentNode);

    // Build pins object
    let pin =
        {
            viewableInfo: {
                documentVersionUrn
            },
            position: position
        };

    // Add 3D specific data
    if (viewer.model.is3d()){
        pin.viewerState = issue.viewerState;
        pin.externalId = issue.externalId || null;
        pin.objectId = issue.objectId ? String(issue.objectId) : null
    }

    // Build placements object
    let placements = [
        {
            type: "file",
            createdAtVersion: createdAtVersion,
            lineageUrn: documentNode.lineageUrn(),
            viewable: {
                guid: documentNode.data.guid,
                viewableId: documentNode.data.viewableID,
                name: documentNode.data.name,
                is3D: viewer.model.is3d()
            },
            pins: [pin],
        }
    ];
    return placements;
}

export async function upsertPlacements(containerId, issueId, placements) {
    try {
        const response = await fetch(`/api/${containerId}/${issueId}/placements:upsert`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ placements: placements })
        });
        
        if (response.ok) {
            const result = await response.json();
            return { success: true, data: result };
        } else {
            const error = await response.text();
            console.error('Failed to upsert placements:', response.status, error);
            return { success: false, error: error, status: response.status };
        }
    } catch (error) {
        console.error('Error calling upsert API:', error);
        return { success: false, error: error.message };
    }
}

export async function enablePushpinDragging(containerId) {
    try {
        const pushPinExtension = await viewer.getExtension('Autodesk.BIM360.Extension.PushPin');
        
        if (!pushPinExtension || !pushPinExtension.pushPinManager) {
            console.warn('PushPin extension or manager not available');
            return;
        }
        
        let currentlyDraggablePushpin = null;
        
        const onPushpinClick = function(event) {
            if (currentlyDraggablePushpin) {
                const prevId = currentlyDraggablePushpin.itemData?.id;
                try {
                    pushPinExtension.setDraggableById(prevId, false);
                } catch (e) {
                    console.warn('Could not disable previous pushpin:', e.message);
                }
            }
            
            if (event && event.value) {
                const clickedId = event.value.itemData?.id || event.value.id;
                const clickedPushpin = event.value;
                
                if (clickedPushpin && clickedId) {
                    try {
                        pushPinExtension.setDraggableById(clickedId, true);
                        currentlyDraggablePushpin = clickedPushpin;
                    } catch (e) {
                        console.error('Error enabling pushpin dragging:', e);
                    }
                }
            }
        };
        
        pushPinExtension.pushPinManager.addEventListener('pushpin.selected', onPushpinClick);
        
        const handlePushpinMoved = async function (event) {
            try {
                let movedPushpin = event?.value?.data;
                
                if (pushPinExtension?.getLegacyPushPinData) {
                    movedPushpin = pushPinExtension.getLegacyPushPinData(event?.value);
                }
                
                if (!movedPushpin) {
                    console.error('Could not get pushpin data from event');
                    return;
                }
                
                const placements = setPlacementData(movedPushpin);
                const issueId = movedPushpin.issueId || movedPushpin.id;
                
                if (!issueId) {
                    console.error('No issue ID found on pushpin');
                    return;
                }
                
                await upsertPlacements(containerId, issueId, placements);
            } catch (error) {
                console.error('Error handling pushpin move:', error);
            }
        };
        
        pushPinExtension.pushPinManager.addEventListener('pushpin.modified', handlePushpinMoved);

    } catch (error) {
        console.error('Failed to enable pushpin dragging:', error);
    }
}

export async function getModelAndPushpinData() {
    if (!viewer || !viewer.model) {
        throw new Error('No model is currently loaded');
    }

    try {
        let pushPinExtension = null;
        const model = viewer.model;
        const documentNode = model.getDocumentNode();
        const rootNode = documentNode.getRootNode();
        let pins = [];
        
        try {
            pushPinExtension = await viewer.getExtension('Autodesk.BIM360.Extension.PushPin');
            
            if (pushpinData) {
                pins = [{
                    position: pushpinData.position || { x: 0, y: 0, z: 0 },
                    viewerState: pushpinData.viewerState || null,
                    viewableInfo: {
                        documentVersionUrn: rootNode.urn()
                    },
                    id: pushpinData.id,
                    label: ext.title,
                    status: pushpinData.status,
                    type: 'issues'
                }];
            }
        } catch (extError) {
            console.warn('Pushpin extension not available:', extError);
            pins = [];
        }

        // Build the complete object
        const modelData = {
            type: "file",
            createdAtVersion: 1,
            lineageUrn: documentNode.lineageUrn(),
            viewable: {
                guid: documentNode.data.guid,
                viewableId: documentNode.data.viewableID,
                name: documentNode.data.name,
                is3D: model.is3d()
            },
            pins: pins,
            metadata: {
                documentUrn: rootNode.urn(),
                modelId: model.id,
                loadTime: new Date().toISOString(),
                viewerState: viewer.getState(),
                hasPushpinExtension: !!pushPinExtension,
                pushpinDataAvailable: !!pushpinData
            }
        };

        return modelData;

    } catch (error) {
        console.error('Error extracting model data:', error);
        throw error;
    }
}

export async function reloadPinsForCurrentDocument() {
    try {
        if (!viewer || !viewer.model) {
            console.warn('No model loaded, cannot reload pins');
            return;
        }
        
        if (!currentContainerId) {
            console.warn('No containerId set, cannot reload pins');
            return;
        }
        
        const model = viewer.model;
        const documentNode = model.getDocumentNode();
        const lineageUrn = documentNode.lineageUrn();
        
        if (!lineageUrn) {
            console.warn('No lineageUrn available');
            return;
        }

        // Fetch issues and pins
        const { issues, pins } = await fetchIssuesAndPins(currentContainerId, lineageUrn);

        // Get the pushpin extension
        const extension = await viewer.getExtension('Autodesk.BIM360.Extension.PushPin');

        // Remove all existing pins
        try {
            extension.removeAllItems();
        } catch (e) {
            console.warn('Error removing existing pins:', e);
        }
        
        // Create a map of issueId -> issue for quick lookup
        const issueMap = new Map();
        issues.forEach(issue => {
            issueMap.set(issue.id, issue);
        });
        
        let loadedPinsCount = 0;
        
        // Reload all pins
        pins.results.forEach((pin, index) => {
            try {
                const issue = issueMap.get(pin.issueId);
                
                if (!issue) {
                    console.warn(`Pin ${index + 1}: Could not find issue ${pin.issueId}`);
                    return;
                }
                
                let transformedPosition;
                if (model.is3d()) {
                    // 3D models: use API position directly (already in world coordinates)
                    transformedPosition = pin.position;
                } else {
                    // 2D models: API stores normalized coordinates (0-1 range) that need to be converted back to model space
                    transformedPosition = convertUnitToModelPosition(model, pin.position);
                    transformedPosition.z = pin.z || 0;
                }
                
                const pushpinConfig = {
                    id: pin.issueId,
                    issueId: pin.issueId,  // Add issueId explicitly
                    label: issue.title || 'Issue',
                    status: issue.status || 'open',
                    position: transformedPosition,
                    type: 'issues',
                    objectId: pin.objectId || null,
                    viewerState: pin.viewerState || null,
                    editable: true
                };
                
                // For 3D models, also include externalId if available
                if (model.is3d() && pin.externalId) {
                    pushpinConfig.externalId = pin.externalId;
                }
                
                // Use loadItemsV2 for 3D models, loadItems for 2D
                if (model.is3d()) {
                    extension.loadItemsV2([pushpinConfig]);
                } else {
                    extension.loadItems([pushpinConfig]);
                }
                loadedPinsCount++;
            } catch (error) {
                console.error(`Error loading pin ${index + 1}:`, error);
            }
        });
        
        console.log(`Reloaded pins`);
        
        try {
            extension.showAll();
        } catch (e) {
            console.warn('Error showing pins:', e);
        }
        
    } catch (error) {
        console.error('Error reloading pins:', error);
    }
}