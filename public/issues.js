import { showOperationResult } from './notify.js';

let currentContainerId = null;
let pinsLoadingInProgress = false;

export function setContainerId(containerId) {
    currentContainerId = containerId;
}

export async function initIssueDefs(projectId, containerId) {
    currentContainerId = containerId;
    const res = await fetch(`/api/issueDataMap/${projectId}/${containerId}`);

    if (!res.ok) {
        throw new Error(`Failed to load issue data: ${res.status}`);
    }

    const issueData = await res.json();
    populateModalIssueTypes(issueData.issueTypes);
}

export async function createIssue(payload) {
    const res = await fetch(`/api/createIssue/${currentContainerId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload }),
    });

    if (!res.ok) {
        throw new Error(`Failed to create issue: ${res.status}`);
    }

    return res.json();
}

export function populateModalIssueTypes(issueTypes) {
    $('#modalIssueTypes').empty();
    $('#modalIssueTypes').append($('<option>').val('').text('Select Issue Type'));

    issueTypes.forEach((type) => {
        $('#modalIssueTypes').append($('<option>').val(type.id).text(type.title));
    });

    window.issueTypesData = issueTypes;
}

export function populateModalSubTypes(selectedTypeId) {
    const subtypeDropdown = $('#modalIssueSubTypes');
    const continueButton = $('#continueToPlacement');

    if (!selectedTypeId || !window.issueTypesData) {
        subtypeDropdown.empty();
        subtypeDropdown.append($('<option>').val('').text('Select Subtype'));
        subtypeDropdown.prop('disabled', true);
        continueButton.prop('disabled', true);
        return;
    }

    const selectedType = window.issueTypesData.find((type) => type.id === selectedTypeId);

    if (selectedType?.subtypes?.length > 0) {
        subtypeDropdown.empty();
        subtypeDropdown.append($('<option>').val('').text('Select Subtype'));
        selectedType.subtypes.forEach((subtype) => {
            subtypeDropdown.append($('<option>').val(subtype.id).text(subtype.title));
        });
        subtypeDropdown.prop('disabled', false);
    } else {
        subtypeDropdown.empty();
        subtypeDropdown.append($('<option>').val('').text('No subtypes available'));
        subtypeDropdown.prop('disabled', true);
    }

    validateModalForm();
}

export function validateModalForm() {
    const title = $('#issueTitle').val().trim();
    const typeId = $('#modalIssueTypes').val();
    const subtypeId = $('#modalIssueSubTypes').val();
    const continueButton = $('#continueToPlacement');
    const isFormValid = Boolean(title && typeId && subtypeId);
    continueButton.prop('disabled', !isFormValid);
    return isFormValid;
}

export async function fetchIssuesAndPins(containerId, lineageUrn) {
    try {
        const issuesUrl = `/api/${containerId}/issues?filter[placements.lineageUrn]=${encodeURIComponent(lineageUrn)}`;
        const issuesResponse = await fetch(issuesUrl);
        if (!issuesResponse.ok) {
            console.error(`Failed to fetch issues: ${issuesResponse.status}`);
            return { issues: [], pins: null };
        }

        const issues = await issuesResponse.json();
        if (issues.length === 0) {
            return { issues: [], pins: null };
        }

        const issueIds = issues.map((issue) => issue.id).filter(Boolean);
        if (issueIds.length === 0) {
            return { issues, pins: null };
        }

        const pinsResponse = await fetch(`/api/pins-batch-get/${containerId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                issueIds: issueIds.slice(0, 200),
                lineageUrns: [lineageUrn],
            }),
        });

        if (!pinsResponse.ok) {
            console.error(`Failed to fetch pins: ${pinsResponse.status}`);
            return { issues, pins: null };
        }

        return { issues, pins: await pinsResponse.json() };
    } catch (error) {
        console.error('Error in fetchIssuesAndPins:', error);
        return { issues: [], pins: null };
    }
}

/** Called from viewer.js after Document.load — loads pushpins for the current model. */
export async function loadIssuePin(viewer) {
    if (pinsLoadingInProgress) {
        return;
    }
    pinsLoadingInProgress = true;

    const pushPinOptions = {
        hideRfisButton: false,
        hideFieldIssuesButton: false,
        allowEdit: true,
        enableDragging: true,
    };

    let extension = await viewer.loadExtension('Autodesk.BIM360.Extension.PushPin', pushPinOptions);

    try {
        extension.removeAllItems();
        extension.showAll();
    } catch (e) {
        console.warn('PushPin extension not ready:', e.message);
    }

    setTimeout(async () => {
        try {
            const model = viewer.model;
            if (!model) {
                console.warn('No model loaded');
                return;
            }

            const lineageUrn = model.getDocumentNode().lineageUrn();
            if (!currentContainerId || !lineageUrn) {
                console.warn('Missing container ID or lineage URN');
                return;
            }

            const { issues, pins } = await fetchIssuesAndPins(currentContainerId, lineageUrn);
            if (!pins?.results?.length) {
                console.log('No pins found for this file');
                return;
            }

            const issueMap = new Map(issues.map((issue) => [issue.id, issue]));

            pins.results.forEach((pin, index) => {
                try {
                    const issue = issueMap.get(pin.issueId);
                    if (!issue) {
                        console.warn(`Pin ${index + 1}: Could not find issue ${pin.issueId}`);
                        return;
                    }

                    let transformedPosition;
                    if (model.is3d()) {
                        transformedPosition = pin.position;
                    } else {
                        transformedPosition = convertUnitToModelPosition(model, pin.position);
                        transformedPosition.z = pin.z || 0;
                    }

                    const pushpinConfig = {
                        id: pin.issueId,
                        issueId: pin.issueId,
                        label: issue.title || 'Issue',
                        status: issue.status || 'open',
                        position: transformedPosition,
                        type: 'issues',
                        objectId: pin.objectId || null,
                        viewerState: pin.viewerState || null,
                        editable: true,
                    };

                    if (model.is3d() && pin.externalId) {
                        pushpinConfig.externalId = pin.externalId;
                    }

                    if (model.is3d()) {
                        extension.loadItemsV2([pushpinConfig]);
                    } else {
                        extension.loadItems([pushpinConfig]);
                    }
                } catch (error) {
                    console.error(`Error loading pin ${index + 1}:`, error);
                }
            });

            extension.showAll();
            if (!model.is3d()) {
                viewer.impl.invalidate(true, true, true);
            }

            await enablePushpinDragging(currentContainerId, viewer);
        } catch (error) {
            console.error('Error loading pins:', error);
        } finally {
            pinsLoadingInProgress = false;
        }
    }, 2000);
}

export async function reloadPinsForCurrentDocument() {
    const viewer = window.viewer;
    if (!viewer?.model || !currentContainerId) {
        return;
    }

    await loadIssuePin(viewer);
}

export async function startPositionCapture() {
    const viewer = window.viewer;
    return new Promise(async (resolve, reject) => {
        if (!viewer?.model) {
            alert('Please load a model in the viewer first');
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
            } catch {
                // not in creation mode
            }

            const onPushpinCreated = function (e) {
                pushPinExtension.pushPinManager.removeEventListener('pushpin.created', onPushpinCreated);
                pushPinExtension.endCreateItem();

                let pin = e?.value?.data;
                if (pushPinExtension?.getLegacyPushPinData) {
                    pin = pushPinExtension.getLegacyPushPinData(e?.value);
                }

                if (pin === null) {
                    reject(new Error('Failed to capture position'));
                    return;
                }

                const placements = buildPlacements(pin);
                viewer.container.style.cursor = 'default';
                resolve({ placements, pushpinId: pin.id });
            };

            pushPinExtension.pushPinManager.addEventListener('pushpin.created', onPushpinCreated);
            pushPinExtension.startCreateItem({
                label: window.pendingIssue?.title || 'issue',
                status: window.pendingIssue?.status || 'open',
                type: 'issues',
            });
            viewer.container.style.setProperty('cursor', 'crosshair', 'important');
        } catch (error) {
            reject(error);
        }
    });
}

function decodeUrn(urn) {
    urn = urn.replace(/-/g, '+').replace(/_/g, '/');
    while (urn.length % 4) {
        urn += '=';
    }
    return atob(urn);
}

export const calculateLmvToUnitTransformation = (model) => {
    if (!model.getBoundingBox || !model.isPageCoordinates) {
        return new THREE.Matrix4().identity();
    }
    const bbox = model.getBoundingBox(false, true);
    return makeViewTransformation(0, model.isPageCoordinates() ? bbox.max.y : 1, bbox.max.x, bbox.max.y - bbox.max.x, 0, 0, 1, 1);
};

export const makeViewTransformation = (sx1, sy1, sx2, sy2, lx1, ly1, lx2, ly2) => {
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
};

const convertLeafletCoordinates = (model, position) => {
    const data = model.getData();
    if (!data?.pageToModelTransform) {
        return { x: position.x, y: position.y };
    }

    const pageToModel = new THREE.Matrix4().fromArray(data.pageToModelTransform.elements);
    const modelToPage = pageToModel.clone().invert();
    const pagePos = new THREE.Vector3(position.x, position.y, position.z || 0);
    pagePos.applyMatrix4(modelToPage);

    const bbox = model.getBoundingBox(false, true);
    const bboxMinPage = new THREE.Vector3(bbox.min.x, bbox.min.y, bbox.min.z);
    const bboxMaxPage = new THREE.Vector3(bbox.max.x, bbox.max.y, bbox.max.z);
    bboxMinPage.applyMatrix4(modelToPage);
    bboxMaxPage.applyMatrix4(modelToPage);
    const pageWidth = bboxMaxPage.x - bboxMinPage.x;

    return {
        x: pagePos.y / pageWidth,
        y: Math.abs(pagePos.x) / pageWidth,
    };
};

export function convertUnitToModelPosition(model, unitPosition) {
    if (model.is3d()) {
        return unitPosition;
    }

    const isPageCoords = model.isPageCoordinates?.();
    if (isPageCoords) {
        const inverseTransform = calculateLmvToUnitTransformation(model).clone().invert();
        const unitVec = new THREE.Vector3(unitPosition.x, unitPosition.y, 0);
        unitVec.applyMatrix4(inverseTransform);
        return { x: unitVec.x, y: unitVec.y };
    }

    const data = model.getData();
    if (!data?.pageToModelTransform) {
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

    const pagePos = new THREE.Vector3(-(unitPosition.y * pageWidth), unitPosition.x * pageWidth, 0);
    pagePos.applyMatrix4(pageToModel);
    return { x: pagePos.x, y: pagePos.y };
}

export function getPositionData(issue) {
    const model = window.viewer.model;
    let position = {
        x: issue.position.x,
        y: issue.position.y,
        ...(model.is3d() && { z: issue.position.z }),
    };

    if (!model.is3d()) {
        if (model.isPageCoordinates?.()) {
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

function getDocumentVersionUrn(documentNode) {
    let urn = documentNode.getRootNode().urn();
    urn = urn.replace(/-/g, '+').replace(/_/g, '/');
    while (urn.length % 4) {
        urn += '=';
    }
    return atob(urn);
}

function getCreatedAtVersion(issue, documentNode) {
    const seedUrn = issue.seedURN || documentNode.getRootNode().urn();
    const matches = decodeUrn(seedUrn).match(/urn:adsk\.(\w*):fs\.file:vf\.([^?]*)\?version=(\d*)/);
    return parseInt(matches[3], 10);
}

export function buildPlacements(newIssue) {
    const viewer = window.viewer;
    const model = viewer.model;
    const documentNode = model.getDocumentNode();
    const documentVersionUrn = getDocumentVersionUrn(documentNode);
    const position = getPositionData(newIssue);
    const createdAtVersion = getCreatedAtVersion(newIssue, documentNode);

    const pin = {
        viewableInfo: { documentVersionUrn },
        position,
    };

    if (model.is3d()) {
        pin.viewerState = newIssue.viewerState;
        pin.externalId = newIssue.externalId || null;
        pin.objectId = newIssue.objectId ? String(newIssue.objectId) : null;
    }

    return [
        {
            type: 'file',
            createdAtVersion,
            lineageUrn: documentNode.lineageUrn(),
            viewable: {
                guid: documentNode.data.guid,
                viewableId: documentNode.data.viewableID,
                name: documentNode.data.name,
                is3D: model.is3d(),
            },
            pins: [pin],
        },
    ];
}

async function upsertPlacements(containerId, issueId, placements) {
    const response = await fetch(`/api/${containerId}/${issueId}/placements:upsert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placements }),
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Upsert failed: ${response.status} ${error}`);
    }

    return response.json();
}

async function enablePushpinDragging(containerId, viewer) {
    try {
        const pushPinExtension = await viewer.getExtension('Autodesk.BIM360.Extension.PushPin');
        if (!pushPinExtension?.pushPinManager) {
            return;
        }

        let currentlyDraggablePushpin = null;

        pushPinExtension.pushPinManager.addEventListener('pushpin.selected', (event) => {
            if (currentlyDraggablePushpin) {
                const prevId = currentlyDraggablePushpin.itemData?.id;
                try {
                    pushPinExtension.setDraggableById(prevId, false);
                } catch {
                    // ignore
                }
            }

            const clickedId = event?.value?.itemData?.id || event?.value?.id;
            if (clickedId && event?.value) {
                pushPinExtension.setDraggableById(clickedId, true);
                currentlyDraggablePushpin = event.value;
            }
        });

        pushPinExtension.pushPinManager.addEventListener('pushpin.modified', async (event) => {
            let movedPushpin = event?.value?.data;
            if (pushPinExtension.getLegacyPushPinData) {
                movedPushpin = pushPinExtension.getLegacyPushPinData(event?.value);
            }
            if (!movedPushpin) {
                return;
            }

            const issueId = movedPushpin.issueId || movedPushpin.id;
            if (!issueId) {
                return;
            }

            try {
                await upsertPlacements(containerId, issueId, buildPlacements(movedPushpin));
                showOperationResult({
                    success: true,
                    operation: 'move',
                    message: `Placement for issue ${issueId} was saved.`,
                });
            } catch (err) {
                console.error('Error saving placement after drag:', err);
                showOperationResult({
                    success: false,
                    operation: 'move',
                    message: err?.message || 'Could not save the new pin position.',
                });
            }
        });
    } catch (error) {
        console.error('Failed to enable pushpin dragging:', error);
    }
}