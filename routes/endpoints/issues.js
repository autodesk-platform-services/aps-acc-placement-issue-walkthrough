// Copyright (c) Autodesk, Inc. All rights reserved

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const multer = require('multer')
const formidable = require('formidable');

const config = require('../../config');
const { authRefreshMiddleware } = require('../services/oauth');
const issues_services = require('../services/issues');
const admin_services = require('../services/admin');
const upload = multer({ dest: './Image_Files/' });

var issue_def_data_map = {

}
router.get('/api/:containerId/issues', authRefreshMiddleware, async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const { containerId } = req.params;
  
  try {
    const filters = {};
    
    if (req.query.filter && typeof req.query.filter === 'object') {
      Object.assign(filters, req.query.filter);
    } else {
      Object.keys(req.query).forEach(key => {
        if (key.startsWith('filter[')) {
          const filterKey = key.match(/filter\[(.+)\]/)[1];
          filters[filterKey] = req.query[key];
        }
      });
    }
    
    const allIssues = [];
    const issues = await issues_services.getIssues(containerId, allIssues, 0, 100, filters);
    res.json(issues);
  } catch (e) {
    console.error('Error fetching issues:', e.message);
    res.status(500).json({ error: e.message });
  }
});

router.get('/api/issueDataMap/:projectId/:containerId', authRefreshMiddleware, async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const { projectId, containerId } = req.params;

  try {
    var issueTypesIncludeSubtypes = []
    issueTypesIncludeSubtypes = await issues_services.getIssueTypesWithSubtypes(containerId, issueTypesIncludeSubtypes, 0, 100)

    var subTypes = []
    issueTypesIncludeSubtypes.forEach(type => {
      if (type.subtypes && type.subtypes.length > 0) {
        subTypes = subTypes.concat(type.subtypes);
      }
    });

    var rootCauses = []
    rootCauses = await issues_services.getRootCauses(containerId, rootCauses, 0, 100)
    var projectUsers = []
    projectUsers = await admin_services.getProjectUsers(projectId, projectUsers, 0, 100)

    const issueData = {
      subTypes: subTypes,
      issueTypes: issueTypesIncludeSubtypes,
      rootCauses: rootCauses,
      projectUsers: projectUsers
    };

    issue_def_data_map[containerId] = issueData;
    res.json(issueData);
  } catch (e) {
    console.error('Error fetching issue data map:', e.message)
  }
});

router.get('/api/issueSubTypes/:containerId', authRefreshMiddleware, async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const { containerId } = req.params;
  try {
    var subTypes = issue_def_data_map[containerId].subTypes;
    res.json(subTypes)
  } catch (e) {
    console.error('Error fetching issue subtypes:', e.message)
    res.status(500).end()
  }
});

router.post('/api/createIssue/:containerId', authRefreshMiddleware, async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const { containerId } = req.params;
  const payload = req.body.payload;

  try {
    const createdIssue = await issues_services.createIssue(containerId, JSON.stringify(payload));
    if (createdIssue) {
      res.status(200).json(createdIssue);
    } else {
      res.status(500).json({ error: 'Failed to create issue' });
    }
  } catch (e) {
    console.error('Error creating issue:', e.message)
    res.status(500).json({ error: e.message })
  }
});

router.post('/api/createComment/:containerId/:issueId', authRefreshMiddleware, async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const { containerId, issueId } = req.params;
  const comment = req.body.comment;
  const payload = {
    issueId: issueId,
    body: comment
  }
  try {
    const r = await issues_services.addComment(containerId, issueId, JSON.stringify(payload));
    res.status(200).end();
  } catch (e) {
    console.error('Error creating comment:', e.message)
    res.status(500).end()
  }
});

router.post('/api/createAttachment/:containerId/:issueId', authRefreshMiddleware, upload.single('png'), async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const { containerId, issueId } = req.params;

  let arr = []
  const rs = fs.createReadStream(req.file.path);
  const fileName = req.file.originalname;

  rs.on('data', chunk => {
    arr.push(chunk)
  })
  rs.on('end', async chunk => {
    var fileBody = Buffer.concat(arr)
   
    try {
      const r = await issues_services.addAttachment(containerId, issueId, fileName, fileBody);
      if(r == 'succeeded')
         res.status(200).end();
      else
         res.status(500).end();
 
    } catch (err) {
       console.error('Error creating attachment:', err.message)
       res.status(500).end()
    }
  }
  )
});


router.get('/api/downloadAttachment', authRefreshMiddleware, async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const urn = req.query.urn;
  const name = req.query.name;

  try {
    const file_full_path_name = await issues_services.downloadAttachment(urn, name);
    res.download(file_full_path_name);
  } catch (e) {
    console.error('Error downloading attachment:', e.message)
    res.end();
  }
});

router.post('/api/uploadFile',upload.single('png'), async (req, res) => {
  let arr = []
  const rs = fs.createReadStream(req.file.path);

  rs.on('data', chunk => {
    arr.push(chunk)
  })
  rs.on('end', async chunk => {
    var fileBody = Buffer.concat(arr)

    try {
      res.status(200).end();
    } catch (err) {
       console.error('Error uploading file:', err.message)
       res.status(500).end()
    }
  })
});

router.post('/api/pins-batch-get/:containerId', authRefreshMiddleware, async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const { containerId } = req.params;
  const { issueIds, lineageUrns } = req.body;

  try {
    const payload = {
      issueIds: issueIds,
      'filter[placements.lineageUrn]': lineageUrns
    };
    const result = await issues_services.getPinsBatchGet(containerId, payload);
    
    if (result) {
      res.json(result);
    } else {
      res.status(500).json({ error: 'Failed to fetch pins' });
    }
  } catch (e) {
    console.error('Error fetching pins batch:', e.message);
    res.status(500).json({ error: e.message });
  }
});

router.post('/api/:containerId/:issueId/placements:upsert', authRefreshMiddleware, async (req, res) => {
  config.credentials.token_3legged = req.internalOAuthToken.access_token;
  const { containerId, issueId } = req.params;
  const { placements } = req.body;
  
  try {
    if (!placements || !Array.isArray(placements)) {
      return res.status(400).json({ error: 'Placements must be an array' });
    }
    
    const result = await issues_services.upsertPlacements(containerId, issueId, placements);
    
    if (result) {
      res.json(result);
    } else {
      res.status(500).json({ error: 'Failed to upsert placements' });
    }
  } catch (e) {
    console.error('Error in placements:upsert endpoint:', e.message);
    res.status(500).json({ error: e.message });
  }
});

function prepareItemForIssueTree(_id, _text, _type, _children, _data) {
  return {
    id: _id,
    text: _text,
    type: _type,
    children: _children,
    data: _data
  }
}

function getIssueContents(containerId, issueId) {
  var returnJson = [];
  //attributes
  returnJson.push(prepareItemForIssueTree(
    '',
    'Attributes',
    'attributescoll',
    true,
    { containerId: containerId, issueId: issueId }
  ));

  //comments collection
  returnJson.push(prepareItemForIssueTree(
    '',
    'Comments',
    'commentscoll',
    true,
    { containerId: containerId, issueId: issueId }

  ));

  //attachments collection
  returnJson.push(prepareItemForIssueTree(
    '',
    'Attachments',
    'attachmentscoll',
    true,
    { containerId: containerId, issueId: issueId }
  ));

  return returnJson;

}

function getOneComment(commentsData) {
  var returnJson = [];
  returnJson.push(prepareItemForIssueTree(
    '',
    'createdAt: ' + commentsData.createdAt,
    'commentsdata',
    false
  ));

  returnJson.push(prepareItemForIssueTree(
    '',
    'createdBy: ' + commentsData.createdBy,
    'commentsdata',
    false
  ));

  returnJson.push(prepareItemForIssueTree(
    '',
    'body: ' + commentsData.body,
    'commentsdata',
    false
  ));

  returnJson.push(prepareItemForIssueTree(
    '',
    'updated_at: ' + commentsData.updated_at,
    'commentsdata',
    false
  ));
  return returnJson;
}

module.exports = router;
