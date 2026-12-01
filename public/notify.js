/**
 * Shows a centered modal for create / move placement outcomes.
 * @param {{ success: boolean, operation: 'create' | 'move', message?: string }} options
 */
export function showOperationResult({ success, operation, message }) {
    const titles = {
        create: {
            success: 'Issue created',
            failure: 'Could not create issue',
        },
        move: {
            success: 'Placement updated',
            failure: 'Could not update placement',
        },
    };

    const copy = titles[operation] ?? {
        success: 'Success',
        failure: 'Operation failed',
    };

    const modalEl = document.getElementById('operationResultModal');
    const titleEl = document.getElementById('operationResultTitle');
    const bodyEl = document.getElementById('operationResultBody');
    const headerEl = document.getElementById('operationResultHeader');

    titleEl.textContent = success ? copy.success : copy.failure;
    bodyEl.textContent =
        message ||
        (success
            ? 'The operation completed successfully.'
            : 'Something went wrong. See the browser console for details.');

    headerEl.classList.remove(
        'operation-result-header--success',
        'operation-result-header--failure'
    );
    headerEl.classList.add(
        success ? 'operation-result-header--success' : 'operation-result-header--failure'
    );

    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();
}