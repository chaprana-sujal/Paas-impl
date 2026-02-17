const API_BASE_URL = 'http://localhost:8080/api';

// Poll for updates every 2 seconds
setInterval(loadProjects, 2000);

// Fetch and display projects
async function loadProjects() {
    const listElement = document.getElementById('projects-list');
    if (!listElement) return;

    try {
        const [projectsRes, deploymentsRes] = await Promise.all([
            fetch(`${API_BASE_URL}/projects`),
            fetch(`${API_BASE_URL}/deployments`)
        ]);

        if (!projectsRes.ok) throw new Error('Failed to fetch projects');
        const projects = await projectsRes.json();
        const deployments = deploymentsRes.ok ? await deploymentsRes.json() : [];

        // Don't wipe the list if we are just updating, to avoid flicker? 
        // For simplicity, we'll just rebuild for now, or check differences if we had more time.
        // But to prevent cursor jumping if inputs were there, simple replace is okay for read-only cards.
        listElement.innerHTML = '';

        if (projects.length === 0) {
            listElement.innerHTML = '<div class="loading-spinner">No projects found. Create one to get started!</div>';
            return;
        }

        projects.forEach(project => {
            // Find latest deployment for this project
            const projectDeployments = deployments
                .filter(d => d.project.id === project.id)
                .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

            const latestDeployment = projectDeployments[0];
            const status = latestDeployment ? latestDeployment.status : 'NO_DEPLOYMENTS';
            const statusColor = getStatusColor(status);

            const card = document.createElement('div');
            card.className = 'project-card';
            card.innerHTML = `
                <div class="card-header">
                    <h3>${project.name}</h3>
                    <span class="status-badge" style="background-color: ${statusColor}">${status}</span>
                </div>
                <div class="project-meta">
                    <p>🌐 <a href="http://${project.subdomain}.localhost" target="_blank">${project.subdomain}.localhost</a></p>
                    <p>📦 ${project.repositoryUrl || 'N/A'}</p>
                    <p class="deployment-info">${latestDeployment ? 'Last update: ' + new Date(latestDeployment.updatedAt).toLocaleTimeString() : ''}</p>
                </div>
                <div class="project-actions">
                    <button class="btn primary-btn" onclick="deployProject(${project.id})">Deploy</button>
                    <button class="btn secondary-btn" onclick="viewLogs(${project.id})">Logs</button>
                </div>
            `;
            listElement.appendChild(card);
        });

    } catch (error) {
        console.error('Error:', error);
        // Only show error if list is empty to avoid nagging alerts on transient network issues during polling
        if (listElement.children.length === 0) {
            listElement.innerHTML = `<div class="loading-spinner" style="color: #ef4444">Error loading projects: ${error.message}</div>`;
        }
    }
}

function getStatusColor(status) {
    switch (status) {
        case 'RUNNING': return '#10b981'; // Green
        case 'FAILED': return '#ef4444'; // Red
        case 'BUILDING': return '#f59e0b'; // Orange
        case 'CLONING': return '#3b82f6'; // Blue
        case 'PENDING': return '#6366f1'; // Indigo
        default: return '#64748b'; // Gray
    }
}

// Handle project creation

// Handle project creation
async function handleCreateProject(event) {
    event.preventDefault();

    const submitBtn = event.target.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn.innerText;
    submitBtn.innerText = 'Creating...';
    submitBtn.disabled = true;

    const formData = new FormData(event.target);
    const envVarsString = formData.get('env-vars');
    let envVars = {};

    try {
        if (envVarsString && envVarsString.trim()) {
            envVars = JSON.parse(envVarsString);
        }

        const projectData = {
            name: formData.get('name'),
            repositoryUrl: formData.get('repositoryUrl'),
            subdomain: formData.get('subdomain'),
            env: envVars
        };

        const response = await fetch(`${API_BASE_URL}/projects`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(projectData)
        });

        if (!response.ok) throw new Error('Failed to create project');

        const result = await response.json();
        // Redirect back to dashboard
        window.location.href = 'index.html';

    } catch (error) {
        console.error('Error:', error);
        alert(`Error creating project: ${error.message}`);
        submitBtn.innerText = originalBtnText;
        submitBtn.disabled = false;
    }
}

// Trigger deployment
async function deployProject(projectId) {
    if (!confirm('Are you sure you want to trigger a deployment?')) return;

    try {
        const response = await fetch(`${API_BASE_URL}/projects/${projectId}/deploy`, {
            method: 'POST'
        });

        if (!response.ok) throw new Error('Deployment trigger failed');

        const result = await response.json();
        alert(`Deployment started! ID: ${result.id}`);
        // Ideally, we would refresh the status or redirect to a deployment details page
    } catch (error) {
        console.error('Error:', error);
        alert('Failed to trigger deployment');
    }
}

async function viewLogs(projectId) {
    try {
        const response = await fetch(`${API_BASE_URL}/deployments`);
        if (!response.ok) throw new Error('Failed to fetch deployments');

        const deployments = await response.json();
        const projectDeployments = deployments
            .filter(d => d.project.id === projectId)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const latest = projectDeployments[0];
        if (!latest) {
            alert('No deployments found for this project.');
            return;
        }

        const logMessage = latest.logs || 'No logs available yet. The deployment may still be in progress.';
        showLogModal(latest.id, latest.status, logMessage);

    } catch (error) {
        console.error('Error fetching logs:', error);
        alert('Failed to fetch logs');
    }
}

function showLogModal(deploymentId, status, logs) {
    // Remove existing modal if any
    const existing = document.getElementById('log-modal-overlay');
    if (existing) existing.remove();

    const statusColor = getStatusColor(status);

    const overlay = document.createElement('div');
    overlay.id = 'log-modal-overlay';
    overlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0,0,0,0.7); backdrop-filter: blur(4px);
        display: flex; justify-content: center; align-items: center;
        z-index: 1000;
    `;
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

    const modal = document.createElement('div');
    modal.style.cssText = `
        background: #1e1e2e; border: 1px solid #333; border-radius: 12px;
        width: 90%; max-width: 700px; max-height: 80vh;
        display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,0.5);
    `;

    modal.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:16px 20px; border-bottom:1px solid #333;">
            <div>
                <h3 style="margin:0; color:#fff;">Deployment #${deploymentId}</h3>
                <span style="font-size:12px; color:${statusColor}; font-weight:600;">${status}</span>
            </div>
            <button onclick="this.closest('#log-modal-overlay').remove()" style="
                background:none; border:none; color:#888; font-size:24px; cursor:pointer;
            ">&times;</button>
        </div>
        <pre style="
            padding: 16px 20px; margin: 0; overflow: auto; flex: 1;
            font-family: 'Cascadia Code', 'Fira Code', monospace; font-size: 13px;
            color: #cdd6f4; line-height: 1.6; white-space: pre-wrap; word-break: break-word;
        ">${logs.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
}
