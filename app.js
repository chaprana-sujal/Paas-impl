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
                    <p>📦 ${project.repositoryUrl || project.repourl}</p>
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

function viewLogs(projectId) {
    alert(`To view logs, please check the Docker container output for now. (Project ID: ${projectId})`);
}
