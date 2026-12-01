const express = require('express');
const {
    authRefreshMiddleware,
    getIssues,
    createIssue,
    getIssueTypesWithSubtypes,
    getRootCauses,
    getProjectUsers,
    getPlacementIssuePins,
    upsertPinToIssue,
} = require('../../services/aps.js');

const router = express.Router();

const issueDefCache = {};

function parseIssueFilters(query) {
    if (query.filter && typeof query.filter === 'object') {
        return { ...query.filter };
    }
    const filters = {};
    Object.keys(query).forEach((key) => {
        const match = key.match(/^filter\[(.+)\]$/);
        if (match) {
            filters[match[1]] = query[key];
        }
    });
    return filters;
}

router.get('/api/:containerId/issues', authRefreshMiddleware, async (req, res, next) => {
    const { containerId } = req.params;
  try {
    const filters = parseIssueFilters(req.query);
    const token = req.internalOAuthToken.access_token;
    const issues = await getIssues(containerId, token, filters);
    res.json(issues);
  } catch (err) {
    next(err);
  }
});

router.get('/api/issueDataMap/:projectId/:containerId', authRefreshMiddleware, async (req, res, next) => {
    const { projectId, containerId } = req.params;
  try {
    const token = req.internalOAuthToken.access_token;

    const issueTypes = await getIssueTypesWithSubtypes(containerId, token);

    const subTypes = issueTypes.flatMap((type) => type.subtypes ?? []);

    const rootCauses = await getRootCauses(containerId, token);
    const projectUsers = await getProjectUsers(projectId, token);

    const issueData = {
      subTypes,
      issueTypes,
      rootCauses,
      projectUsers,
    };

    issueDefCache[containerId] = issueData;
    res.json(issueData);
  } catch (err) {
    next(err);
  }
});

router.get('/api/issueSubTypes/:containerId', authRefreshMiddleware, async (req, res, next) => {
  try {
    const cached = issueDefCache[req.params.containerId];
    if (!cached) {
      res.status(404).json({ error: 'Load a project first to cache issue subtypes.' });
      return;
    }
    res.json(cached.subTypes);
  } catch (err) {
    next(err);
  }
});

router.post('/api/createIssue/:containerId', authRefreshMiddleware, async (req, res, next) => {
    const { containerId } = req.params;
  try {
    const token = req.internalOAuthToken.access_token;
    const payload = req.body.payload;
    const createdIssue = await createIssue(containerId, payload, token);
    res.status(201).json(createdIssue);
  } catch (err) {
    next(err);
  }
});

router.post('/api/pins-batch-get/:containerId', authRefreshMiddleware, async (req, res, next) => {
    const { containerId } = req.params;
    const { issueIds, lineageUrns } = req.body;
  try {
    const token = req.internalOAuthToken.access_token;
    const payload = {
      issueIds,
      'filter[placements.lineageUrn]': lineageUrns,
    };
    const result = await getPlacementIssuePins(containerId, token, payload);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/api/:containerId/:issueId/placements:upsert', authRefreshMiddleware, async (req, res, next) => {
    const { containerId, issueId } = req.params;
    const { placements } = req.body;
  try {
    if (!placements || !Array.isArray(placements)) {
      res.status(400).json({ error: 'Placements must be an array' });
      return;
    }
    const token = req.internalOAuthToken.access_token;
    const result = await upsertPinToIssue(containerId, issueId, { placements }, token);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;