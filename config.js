const { Scopes } = require('@aps_sdk/authentication');
require('dotenv').config();

const {
    APS_CLIENT_ID,
    APS_CLIENT_SECRET,
    APS_CALLBACK_URL,
    SERVER_SESSION_SECRET,
    PORT: ENV_PORT,
} = process.env;

if (!APS_CLIENT_ID || !APS_CLIENT_SECRET || !APS_CALLBACK_URL || !SERVER_SESSION_SECRET) {
    console.warn('Missing required environment variables. See .env.example.');
    process.exit(1);
}

/** Scopes for the 3-legged token (data + account + viewer). */
const INTERNAL_TOKEN_SCOPES = [
    Scopes.DataRead,
    Scopes.DataWrite,
    Scopes.AccountRead,
    Scopes.ViewablesRead,
];

function portFromCallbackUrl(callbackUrl) {
    try {
        const { port, protocol } = new URL(callbackUrl);
        if (port) {
            return Number(port);
        }
        return protocol === 'https:' ? 443 : 80;
    } catch {
        return 8080;
    }
}

const PORT = ENV_PORT ? Number(ENV_PORT) : portFromCallbackUrl(APS_CALLBACK_URL);

try {
    const callbackPort = portFromCallbackUrl(APS_CALLBACK_URL);
    if (callbackPort !== PORT) {
        console.warn(
            `PORT (${PORT}) does not match APS_CALLBACK_URL (${APS_CALLBACK_URL}, port ${callbackPort}). ` +
                'OAuth redirect may fail — set PORT to the same port as the callback URL.'
        );
    }
} catch {
    // ignore
}

const APS_BASE_URL = 'https://developer.api.autodesk.com';

/** Construction Issues REST endpoints not wrapped by the Issues SDK yet. */
const betaEndpoints = {
    issuesPage: (projectId) => `${APS_BASE_URL}/construction/issues/v1/projects/${projectId}/issues`,
    pinsBatchGet: (projectId) =>
        `${APS_BASE_URL}/construction/issues/v1/projects/${projectId}/pins:batch-get`,
    placementsUpsert: (projectId, issueId) =>
        `${APS_BASE_URL}/construction/issues/v1/projects/${projectId}/issues/${issueId}/placements:upsert`,
};

module.exports = {
    APS_CLIENT_ID,
    APS_CLIENT_SECRET,
    APS_CALLBACK_URL,
    SERVER_SESSION_SECRET,
    INTERNAL_TOKEN_SCOPES,
    PORT,
    APS_BASE_URL,
    betaEndpoints,
};