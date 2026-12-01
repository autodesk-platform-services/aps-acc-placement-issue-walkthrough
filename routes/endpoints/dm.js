const express = require('express');
const {
    authRefreshMiddleware,
    getHubs,
    getProjects,
    getProjectContents,
    getItemVersions,
} = require('../../services/aps.js');

const router = express.Router();

router.use('/api/hubs', authRefreshMiddleware);

router.get('/api/hubs', async (req, res, next) => {
    try {
        const token = req.internalOAuthToken.access_token;
        const hubs = await getHubs(token);
        res.json(hubs);
    } catch (err) {
        next(err);
    }
});

router.get('/api/hubs/:hub_id/projects', async (req, res, next) => {
    try {
        const token = req.internalOAuthToken.access_token;
        const projects = await getProjects(req.params.hub_id, token);
        res.json(projects);
    } catch (err) {
        next(err);
    }
});

router.get('/api/hubs/:hub_id/projects/:project_id/contents', async (req, res, next) => {
    try {
        const token = req.internalOAuthToken.access_token;
        const contents = await getProjectContents(
            req.params.hub_id,
            req.params.project_id,
            req.query.folder_id,
            token
        );
        res.json(contents);
    } catch (err) {
        next(err);
    }
});

router.get('/api/hubs/:hub_id/projects/:project_id/contents/:item_id/versions', async (req, res, next) => {
    try {
        const token = req.internalOAuthToken.access_token;
        const versions = await getItemVersions(req.params.project_id, req.params.item_id, token);
        res.json(versions);
    } catch (err) {
        next(err);
    }
});

module.exports = router;