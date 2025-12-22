import { loadModel, setContainerId } from './viewer.js';
import { initIssueDefs } from './issues.js';

async function getJSON(url) {
    const resp = await fetch(url);
    if (!resp.ok) {
        alert('Could not load tree data. See console for more details.');
        console.error(await resp.text());
        return [];
    }
    return resp.json();
}

function createTreeNode(id, text, icon, children = false) {
    return { id, text, children, itree: { icon } };
}

async function getHubs() {
    const hubs = await getJSON('/api/hubs');
    return hubs.map(hub => createTreeNode(`hub|${hub.id}`, hub.attributes.name, 'icon-hub', true));
}

async function getProjects(hubId) {
    const projects = await getJSON(`/api/hubs/${hubId}/projects`);
    return projects.map(project => createTreeNode(`project|${hubId}|${project.id}|${project.relationships.issues.data.id}`, project.attributes.name, 'icon-project', true));
}

async function getContents(hubId, projectId, folderId = null) {
    const contents = await getJSON(`/api/hubs/${hubId}/projects/${projectId}/contents` + (folderId ? `?folder_id=${folderId}` : ''));
    return contents.map(item => {
        if (item.type === 'folders') {
            return createTreeNode(`folder|${hubId}|${projectId}|${item.id}`, item.attributes.displayName, 'icon-my-folder', true);
        } else {
            return createTreeNode(`item|${hubId}|${projectId}|${item.id}`, item.attributes.displayName, 'icon-item', true);
        }
    });
}

async function getVersions(hubId, projectId, itemId) {
    const versions = await getJSON(`/api/hubs/${hubId}/projects/${projectId}/contents/${itemId}/versions`);
    return versions.map(version => {
        const versionUrn = version.relationships?.derivatives?.data?.id || version.id;
        return createTreeNode(`version|${versionUrn}`, version.attributes.createTime, 'icon-version');
    });
}

export function initTree(selector, onSelectionChanged) {
    // See http://inspire-tree.com
    const tree = new InspireTree({
        data: async function (node) {
            if (!node || !node.id) {
                return await getHubs();
            } else {
                const tokens = node.id.split('|');
                switch (tokens[0]) {
                    case 'hub':
                        return await getProjects(tokens[1]);
                    case 'project':
                        return getContents(tokens[1], tokens[2]);
                    case 'folder':
                        return getContents(tokens[1], tokens[2], tokens[3]);
                    case 'item':
                        return getVersions(tokens[1], tokens[2], tokens[3]);
                    default:
                        return [];
                }
            }
        },
        selection: {
            allow: true
        }
    });

    tree.on('node.expanded', function(event, node) {
        if (!node) {
            const expandedNodes = tree.expanded();
            if (expandedNodes.length > 0) {
                node = expandedNodes[expandedNodes.length - 1];
            }
        }

        if (node && node.id) {
            const tokens = node.id.split('|');
            
            if (tokens[0] === 'project') {
                const projectId = tokens[2];
                const containerId = tokens[3];
                
                setContainerId(containerId);
                
                initIssueDefs(projectId, containerId)
                    .then(() => {
                        onSelectionChanged(projectId, containerId);
                    })
                    .catch(error => {
                        console.error('Failed to load issue types:', error);
                    });
            }
        }
    });

    tree.on('node.click', function(event, node) {
        if (node && node.id) {
            const tokens = node.id.split('|');

            if (tokens[0] === 'version') {
                try {
                    loadModel(tokens[1], null);
                } catch (error) {
                    console.error('Failed to load model:', error);
                    alert('Could not load this file in the 3D viewer. It may not be a supported 3D model or may need processing.');
                }
            }
        }
    });

    try {
        const treeDOM = new InspireTreeDOM(tree, { target: selector });
        return treeDOM;
    } catch (error) {
        console.error('Failed to create InspireTreeDOM:', error);
        return null;
    }
}
