import { loadModel, setPushpinData } from './viewer.js';
var currentContainerId;

export async function initIssueDefs(projectId, containerId) {
    currentContainerId = containerId;
    const res = await fetch(`/api/issueDataMap/${projectId}/${containerId}`);

    if (!res.ok) {
        throw new Error(`Failed to load issue data: ${res.status}`);
    }

    const issueData = await res.json();
    const typesIncludeSubtypes = issueData.issueTypes;

    populateModalIssueTypes(typesIncludeSubtypes);
}

export async function createIssue(payload) {
    const res = await fetch(`/api/createIssue/${currentContainerId}`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ payload: payload })
        });
    
    if (!res.ok) {
        throw new Error(`Failed to create issue: ${res.status}`);
    }
    
    const createdIssue = await res.json();
    return createdIssue;
}

export function populateModalIssueTypes(issueTypes) {
    $('#modalIssueTypes').empty();
    $('#modalIssueTypes').append($('<option>').val('').text('Select Issue Type'));

    issueTypes.forEach(type => {
        $('#modalIssueTypes').append($('<option>').val(type.id).text(type.title));
    });

    // Store types globally for subtype population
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

    const selectedType = window.issueTypesData.find(type => type.id === selectedTypeId);

    if (selectedType && selectedType.subtypes && selectedType.subtypes.length > 0) {
        subtypeDropdown.empty();
        subtypeDropdown.append($('<option>').val('').text('Select Subtype'));

        selectedType.subtypes.forEach(subtype => {
            subtypeDropdown.append($('<option>').val(subtype.id).text(subtype.title));
        });

        subtypeDropdown.prop('disabled', false);
    } else {
        subtypeDropdown.empty();
        subtypeDropdown.append($('<option>').val('').text('No subtypes available'));
        subtypeDropdown.prop('disabled', true);
    }

    // Check if form is complete to enable continue button
    validateModalForm();
}

export function validateModalForm() {
    const title = $('#issueTitle').val().trim();
    const typeId = $('#modalIssueTypes').val();
    const subtypeId = $('#modalIssueSubTypes').val();
    const continueButton = $('#continueToPlacement');

    const isFormValid = title && typeId && subtypeId;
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
        
        const issueIds = issues.map(issue => issue.id || null).filter(id => id !== null);
        if (issueIds.length === 0) {
            console.warn('No valid issue IDs extracted');
            return { issues, pins: null };
        }
        
        const limitedIssueIds = issueIds.slice(0, 200);
        const pinsUrl = `/api/pins-batch-get/${containerId}`;
        const pinsPayload = {
            issueIds: limitedIssueIds,
            lineageUrns: [lineageUrn]
        };
        
        const pinsResponse = await fetch(pinsUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(pinsPayload)
        });
        if (!pinsResponse.ok) {
            console.error(`Failed to fetch pins: ${pinsResponse.status}`);
            return { issues, pins: null };
        }
        const pinsData = await pinsResponse.json();

        return { issues, pins: pinsData };
        
    } catch (error) {
        console.error('Error in fetchIssuesAndPins:', error);
        return { issues: [], pins: null };
    }
}
