import { initViewer, loadModel, startPositionCapture } from './viewer.js';
import { initTree } from './sidebar.js';
import {
    initIssueDefs, populateModalSubTypes, validateModalForm, createIssue
} from './issues.js';
const { reloadPinsForCurrentDocument } = await import('./viewer.js');

const login = document.getElementById('login');
try {
    const resp = await fetch('/api/auth/profile');
    if (resp.ok) {
        login.innerText = `Logout`;
        login.onclick = () => window.location.replace('/api/auth/logout');
        const viewer = await initViewer(document.getElementById('forgeViewer'));
        initTree('#projectTree', async (projectId, containerId) => {
            try {
                $('#dropdownIssueTypes').empty();
                $('#dropdownIssueTypes').append($('<option>').val('').text('Loading issue types...'));

                await initIssueDefs(projectId, containerId);

                const optionsCount = $('#dropdownIssueTypes option').length;
                if (optionsCount <= 1) {
                    $('#dropdownIssueTypes').empty();
                    $('#dropdownIssueTypes').append($('<option>').val('').text('No issue types available'));
                }
            } catch (error) {
                console.error('Failed to load project data:', error);
                $('#dropdownIssueTypes').empty();
                $('#dropdownIssueTypes').append($('<option>').val('').text('Failed to load issue types'));
            }
        });
    } else {
        login.innerText = 'Login';
        login.onclick = () => window.location.replace('/api/auth/login');
    }
    login.style.visibility = 'visible';
    init();
} catch (err) {
    alert('Could not initialize the application. See console for more details.');
    console.error(err);
}

async function init() {
    feather.replace()

    // Modal event handlers
    $('#modalIssueTypes').change(function() {
        const selectedTypeId = $(this).val();
        populateModalSubTypes(selectedTypeId);
    });

    $('#modalIssueSubTypes').change(function() {
        validateModalForm();
    });

    $('#issueTitle').on('input', function() {
        validateModalForm();
    });

    // Main create issue button - opens modal
    $('#btnCreateIssue').click(function() {
        // Reset form
        $('#createIssueForm')[0].reset();
        $('#modalIssueSubTypes').prop('disabled', true);
        $('#continueToPlacement').prop('disabled', true);

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('createIssueModal'));
        modal.show();
    });

    // Continue to placement button - starts position capture
    $('#continueToPlacement').click(async function() {
        const title = $('#issueTitle').val().trim();
        const issueSubtypeId = $('#modalIssueSubTypes').val();

        // Store form data globally for later use
        window.pendingIssue = {
            title: title,
            issueSubtypeId: issueSubtypeId
        };

        // Close modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('createIssueModal'));
        modal.hide();
        await new Promise(resolve => setTimeout(resolve, 300));

        try {
            const { placements } = await startPositionCapture();

            const payload = {
                title: window.pendingIssue.title,
                issueSubtypeId: window.pendingIssue.issueSubtypeId,
                status: 'open',
                published: true,
                placements: placements
            };

            await createIssue(payload);
            await reloadPinsForCurrentDocument();
            
            window.pendingIssue = null;
        } catch (error) {
            console.error('Issue creation failed:', error);
            alert('Issue creation failed. Please try again.');
        }
    });
}
