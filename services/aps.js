const { SdkManagerBuilder } = require('@aps_sdk/autodesk-sdkmanager');
const { AuthenticationClient, ResponseType } = require('@aps_sdk/authentication');
const { DataManagementClient } = require('@aps_sdk/data-management');
const { IssuesClient } = require('@aps_sdk/construction-issues');
const { AdminClient } = require('@aps_sdk/construction-account-admin');
const { get, post } = require('./fetch_common');

const {
    APS_CLIENT_ID,
    APS_CLIENT_SECRET,
    APS_CALLBACK_URL,
    INTERNAL_TOKEN_SCOPES,
    betaEndpoints,
} = require('../config.js');

const service = module.exports = {};

const sdk = SdkManagerBuilder.create().build();
const sdkClientOptions = { sdkManager: sdk };

const authenticationClient = new AuthenticationClient(sdkClientOptions);
const dataManagementClient = new DataManagementClient(sdkClientOptions);
const issuesClient = new IssuesClient(sdkClientOptions);
const adminClient = new AdminClient(sdkClientOptions);

async function fetchAllPages(requestPage) {
    const allResults = [];
    let offset = 0;
    let totalResults = 0;

    do {
        const resp = await requestPage(offset);
        const page = resp.results ?? [];
        allResults.push(...page);
        const limit = resp.pagination?.limit ?? page.length ?? 100;
        offset += limit;
        totalResults = resp.pagination?.totalResults ?? allResults.length;
    } while (offset < totalResults);

    return allResults;
}

function bearerHeaders(token, json = false) {
    const headers = { Authorization: `Bearer ${token}` };
    if (json) {
        headers['Content-Type'] = 'application/json';
    }
    return headers;
}

// --- Authentication ---

service.getAuthorizationUrl = () =>
    authenticationClient.authorize(APS_CLIENT_ID, ResponseType.Code, APS_CALLBACK_URL, INTERNAL_TOKEN_SCOPES);

service.authCallbackMiddleware = async (req, res, next) => {
    const internalCredentials = await authenticationClient.getThreeLeggedToken(
        APS_CLIENT_ID,
        req.query.code,
        APS_CALLBACK_URL,
        { clientSecret: APS_CLIENT_SECRET }
    );

    req.session.internal_token = internalCredentials.access_token;
    req.session.refresh_token = internalCredentials.refresh_token;
    req.session.expires_at = Date.now() + internalCredentials.expires_in * 1000;
    next();
};

service.authRefreshMiddleware = async (req, res, next) => {
    const { refresh_token, expires_at } = req.session;
    if (!refresh_token) {
        res.status(401).end();
        return;
    }

    if (expires_at < Date.now()) {
        const internalCredentials = await authenticationClient.refreshToken(refresh_token, APS_CLIENT_ID, {
            clientSecret: APS_CLIENT_SECRET,
            scopes: INTERNAL_TOKEN_SCOPES,
        });

        req.session.internal_token = internalCredentials.access_token;
        req.session.refresh_token = internalCredentials.refresh_token;
        req.session.expires_at = Date.now() + internalCredentials.expires_in * 1000;
    }

    req.internalOAuthToken = {
        access_token: req.session.internal_token,
        expires_in: Math.round((req.session.expires_at - Date.now()) / 1000),
    };
    next();
};

service.getUserProfile = (accessToken) => authenticationClient.getUserInfo(accessToken);

// --- Data Management ---

service.getHubs = async (accessToken) => {
    const resp = await dataManagementClient.getHubs({ accessToken });
    // ACC / BIM 360 hubs use the "b." account prefix (exclude personal "a." and other hub types).
    return (resp.data ?? []).filter((hub) => hub.id?.startsWith('b.'));
};

service.getProjects = async (hubId, accessToken) => {
    const resp = await dataManagementClient.getHubProjects(hubId, { accessToken });
    return resp.data;
};

service.getProjectContents = async (hubId, projectId, folderId, accessToken) => {
    if (!folderId) {
        const resp = await dataManagementClient.getProjectTopFolders(hubId, projectId, { accessToken });
        return resp.data;
    }
    const resp = await dataManagementClient.getFolderContents(projectId, folderId, { accessToken });
    return resp.data;
};

service.getItemVersions = async (projectId, itemId, accessToken) => {
    const resp = await dataManagementClient.getItemVersions(projectId, itemId, { accessToken });
    return resp.data;
};

// --- Issues ---

service.getIssues = (containerId, token, filters = {}) =>
    fetchAllPages(async (offset) => {
        let url = `${betaEndpoints.issuesPage(containerId)}?offset=${offset}&limit=100`;
        Object.keys(filters).forEach((key) => {
            url += `&filter[${encodeURIComponent(key)}]=${encodeURIComponent(filters[key])}`;
        });
        return get(url, bearerHeaders(token));
    });

service.getIssueTypesWithSubtypes = (containerId, token) =>
    fetchAllPages((offset) =>
        issuesClient.getIssuesTypes(containerId, { accessToken: token, include: 'subtypes', offset })
    );

service.getRootCauses = async (containerId, token) => {
    const categories = await fetchAllPages((offset) =>
        issuesClient.getRootCauseCategories(containerId, { accessToken: token, include: 'rootcauses', offset })
    );
    return categories.flatMap((item) => item.rootCauses ?? []);
};

service.createIssue = (containerId, payload, token) =>
    issuesClient.createIssue(containerId, payload, { accessToken: token });

service.getProjectUsers = (projectId, token) =>
    fetchAllPages((offset) => adminClient.getProjectUsers(projectId, { accessToken: token, offset }));

// --- Placements / pins (beta REST) ---

service.getPlacementIssuePins = async (containerId, token, payload) => {
    const endpoint = betaEndpoints.pinsBatchGet(containerId);
    return post(endpoint, bearerHeaders(token, true), JSON.stringify(payload));
};

service.upsertPinToIssue = async (containerId, issueId, payload, token) => {
    const endpoint = betaEndpoints.placementsUpsert(containerId, issueId);
    return post(endpoint, bearerHeaders(token, true), JSON.stringify(payload));
};