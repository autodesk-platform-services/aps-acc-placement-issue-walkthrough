const APS = require('forge-apis');
const { APS_CLIENT_ID, APS_CLIENT_SECRET, APS_CALLBACK_URL, INTERNAL_TOKEN_SCOPES, PUBLIC_TOKEN_SCOPES } = require('../../config');

const internalAuthClient = new APS.AuthClientThreeLegged(APS_CLIENT_ID, APS_CLIENT_SECRET, APS_CALLBACK_URL, INTERNAL_TOKEN_SCOPES);

const service = module.exports = {};

service.getHubs = async (token) => {
    console.log('Has token?', !!token);
    console.log('Has access_token?', !!token?.access_token);
    console.log('Token expires_in:', token?.expires_in);
    console.log('Scopes used:', INTERNAL_TOKEN_SCOPES);

    try {
        const resp = await new APS.HubsApi().getHubs(null, internalAuthClient, token);
        return resp.body.data;
    } catch (error) {
        console.error('getHubs FAILED');
        console.error('Status code:', error.statusCode);
        console.error('Error message:', error.message);
        console.error('Response body:', JSON.stringify(error.response?.body || error.body, null, 2));
        throw error;
    }
};


service.getProjects = async (hubId, token) => {
    const resp = await new APS.ProjectsApi().getHubProjects(hubId, null, internalAuthClient, token);
    return resp.body.data;
};

service.getProjectContents = async (hubId, projectId, folderId, token) => {
    if (!folderId) {
        const resp = await new APS.ProjectsApi().getProjectTopFolders(hubId, projectId, internalAuthClient, token);
        return resp.body.data;
    } else {
        const resp = await new APS.FoldersApi().getFolderContents(projectId, folderId, null, internalAuthClient, token);
        return resp.body.data;
    }
};

service.getItemVersions = async (projectId, itemId, token) => {
    const resp = await new APS.ItemsApi().getItemVersions(projectId, itemId, null, internalAuthClient, token);
    return resp.body.data;
};