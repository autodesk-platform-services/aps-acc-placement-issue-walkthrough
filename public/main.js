import { initViewer } from './viewer.js';
import { initTree } from './sidebar.js';
import {
    populateModalSubTypes,
    validateModalForm,
    createIssue,
    startPositionCapture,
    reloadPinsForCurrentDocument,
} from './issues.js';
import { showOperationResult } from './notify.js';

const login = document.getElementById('login');
try {
    const resp = await fetch('/api/auth/profile');
    if (resp.ok) {
        login.innerText = `Logout`;
        login.onclick = () => window.location.replace('/api/auth/logout');
        await initViewer(document.getElementById('forgeViewer'));
        // Issue definitions load when a project node is expanded (see sidebar.js).
        initTree('#projectTree');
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

            const created = await createIssue(payload);
            await reloadPinsForCurrentDocument();

            const label = created?.title || window.pendingIssue?.title || 'Issue';
            const displayId = created?.displayId ? ` (#${created.displayId})` : '';
            showOperationResult({
                success: true,
                operation: 'create',
                message: `"${label}"${displayId} was created with a placement pin.`,
            });

            window.pendingIssue = null;
        } catch (error) {
            console.error('Issue creation failed:', error);
            showOperationResult({
                success: false,
                operation: 'create',
                message: error?.message || 'Issue creation failed. Please try again.',
            });
        }
    });
}
