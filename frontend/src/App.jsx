import React from "react";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CircleHelp, ClipboardList, FolderKanban, LogOut, Plus, Search, Users, X } from "lucide-react";
import { api } from "./api.js";

const emptyStats = { total_projects: 0, active_projects: 0, total_tasks: 0, completed_tasks: 0, pending_tasks: 0 };

function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem("projecthub-session")); } catch { return null; }
  });
  const [projects, setProjects] = useState([]);
  const [stats, setStats] = useState(emptyStats);
  const [selectedId, setSelectedId] = useState(null);
  const [tasksPage, setTasksPage] = useState({ items: [], total: 0, page: 1, page_size: 10 });
  const [filters, setFilters] = useState({ search: "", status: "", priority: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [showProjectEdit, setShowProjectEdit] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [showMembers, setShowMembers] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!session?.access_token) return;
    setBusy(true);
    setError("");
    try {
      const [projectData, dashboard] = await Promise.all([
        api("/api/projects", { token: session.access_token }),
        api("/api/dashboard", { token: session.access_token }),
      ]);
      setProjects(projectData);
      setStats(dashboard);
      if (selectedId && !projectData.some((project) => project.id === selectedId)) setSelectedId(null);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }, [session, selectedId]);

  const loadTasks = useCallback(async (page = 1) => {
    if (!selectedId || !session?.access_token) return;
    const params = new URLSearchParams({ page, page_size: 10 });
    Object.entries(filters).forEach(([key, value]) => value && params.set(key, value));
    try {
      const result = await api(`/api/projects/${selectedId}/tasks?${params}`, { token: session.access_token });
      setTasksPage(result);
    } catch (e) { setError(e.message); }
  }, [selectedId, session, filters]);

  useEffect(() => { loadWorkspace(); }, [loadWorkspace]);
  useEffect(() => { loadTasks(1); }, [loadTasks]);

  function saveSession(data) {
    localStorage.setItem("projecthub-session", JSON.stringify(data));
    setSession(data);
    setSelectedId(null);
  }

  async function logout() {
    try { await api("/api/auth/logout", { token: session.access_token, method: "POST" }); } catch { /* local sign-out remains available */ }
    localStorage.removeItem("projecthub-session");
    setSession(null);
    setProjects([]);
  }

  async function createProject(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const project = await api("/api/projects", {
        token: session.access_token, method: "POST",
        body: JSON.stringify({ name: form.get("name"), description: form.get("description") }),
      });
      setProjects((current) => [project, ...current]);
      setSelectedId(project.id);
      setShowProjectForm(false);
      formElement.reset();
      loadWorkspace();
    } catch (e) { setError(e.message); }
  }

  async function createTask(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await api(`/api/projects/${selectedId}/tasks`, {
        token: session.access_token, method: "POST",
        body: JSON.stringify({
          title: form.get("title"), description: form.get("description"),
          priority: form.get("priority"), due_date: form.get("due_date") || null,
          assignee_id: form.get("assignee_id") ? Number(form.get("assignee_id")) : null,
        }),
      });
      setShowTaskForm(false);
      formElement.reset();
      await Promise.all([loadTasks(1), loadWorkspace()]);
    } catch (e) { setError(e.message); }
  }

  async function addMember(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const result = await api(`/api/projects/${selectedId}/members`, {
        token: session.access_token, method: "POST",
        body: JSON.stringify({ email: form.get("email") }),
      });
      setProjects((current) => current.map((p) => p.id === result.id ? result : p));
      setShowMemberForm(false);
      formElement.reset();
    } catch (e) { setError(e.message); }
  }

  async function updateProject(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const project = await api(`/api/projects/${selectedId}`, {
        token: session.access_token, method: "PATCH",
        body: JSON.stringify({ name: form.get("name"), description: form.get("description") }),
      });
      setProjects((current) => current.map((item) => item.id === project.id ? project : item));
      setShowProjectEdit(false);
    } catch (e) { setError(e.message); }
  }

  async function removeMember(member) {
    if (!window.confirm(`Remove ${member.name} from this project?`)) return;
    try {
      const project = await api(`/api/projects/${selectedId}/members/${member.id}`, {
        token: session.access_token, method: "DELETE",
      });
      setProjects((current) => current.map((item) => item.id === project.id ? project : item));
    } catch (e) { setError(e.message); }
  }

  async function updateStatus(task, status) {
    try {
      await api(`/api/tasks/${task.id}`, {
        token: session.access_token, method: "PATCH", body: JSON.stringify({ status }),
      });
      await Promise.all([loadTasks(tasksPage.page), loadWorkspace()]);
    } catch (e) { setError(e.message); }
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    try {
      await api(`/api/tasks/${task.id}`, { token: session.access_token, method: "DELETE" });
      await Promise.all([loadTasks(tasksPage.page), loadWorkspace()]);
    } catch (e) { setError(e.message); }
  }

  async function deleteProject(project) {
    if (!window.confirm(`Delete project "${project.name}" and its tasks?`)) return;
    try {
      await api(`/api/projects/${project.id}`, { token: session.access_token, method: "DELETE" });
      setProjects((current) => current.filter((p) => p.id !== project.id));
      setSelectedId(null);
      loadWorkspace();
    } catch (e) { setError(e.message); }
  }

  if (!session) return <AuthPage onAuthenticated={saveSession} />;
  const selectedProject = projects.find((project) => project.id === selectedId);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setSelectedId(null)}><span className="brand-mark"><Check size={18} /></span>project<span>hub</span></a>
        <div className="workspace-label">WORKSPACE</div>
        <button className={`nav-link ${!selectedId ? "active" : ""}`} onClick={() => setSelectedId(null)}><FolderKanban size={18} /> Overview</button>
        <div className="side-section">
          <div className="section-title"><span>YOUR PROJECTS</span><button aria-label="Create project" onClick={() => setShowProjectForm(true)}><Plus size={16} /></button></div>
          {projects.map((project) => <button key={project.id} className={`project-link ${selectedId === project.id ? "active" : ""}`} onClick={() => setSelectedId(project.id)}><span className="project-dot" />{project.name}</button>)}
          {!projects.length && <p className="sidebar-empty">No projects yet</p>}
        </div>
        <div className="sidebar-bottom">
          <div className="avatar">{session.user.name.slice(0, 1).toUpperCase()}</div>
          <div className="user-label"><strong>{session.user.name}</strong><small>{session.user.email}</small></div>
          <button className="icon-button" onClick={logout} title="Sign out"><LogOut size={17} /></button>
        </div>
      </aside>
      <main className="main-panel">
        <header className="topbar"><span className="breadcrumb">Workspace <span>/</span> {selectedProject?.name || "Overview"}</span><div className="topbar-actions"><span className="online-dot" /> All changes saved</div></header>
        <div className="content">
          {error && <div className="alert"><CircleHelp size={17} />{error}<button onClick={() => setError("")}><X size={16} /></button></div>}
          {selectedProject
            ? <ProjectView project={selectedProject} user={session.user} tasksPage={tasksPage} filters={filters} setFilters={setFilters} onBack={() => setSelectedId(null)}
              onEditProject={() => setShowProjectEdit(true)} onManageMembers={() => setShowMembers(true)}
              onAddTask={() => setShowTaskForm(true)} onAddMember={() => setShowMemberForm(true)}
              onDeleteProject={() => deleteProject(selectedProject)} onUpdateStatus={updateStatus}
              onDeleteTask={deleteTask} onPage={loadTasks} />
            : <Dashboard stats={stats} projects={projects} busy={busy} onSelect={setSelectedId} onCreate={() => setShowProjectForm(true)} />}
        </div>
      </main>
      {showProjectForm && <Modal title="Create a project" onClose={() => setShowProjectForm(false)}><form className="form-stack" onSubmit={createProject}><label>Project name<input name="name" required maxLength="160" placeholder="e.g. Website redesign" /></label><label>Description <span className="optional">Optional</span><textarea name="description" rows="3" maxLength="5000" placeholder="What are you building?" /></label><button className="primary-button">Create project</button></form></Modal>}
      {showProjectEdit && selectedProject && <Modal title="Edit project" onClose={() => setShowProjectEdit(false)}><form className="form-stack" onSubmit={updateProject}><label>Project name<input name="name" required maxLength="160" defaultValue={selectedProject.name} /></label><label>Description<textarea name="description" rows="3" maxLength="5000" defaultValue={selectedProject.description} /></label><button className="primary-button">Save changes</button></form></Modal>}
      {showTaskForm && selectedProject && <Modal title="Add a task" onClose={() => setShowTaskForm(false)}><form className="form-stack" onSubmit={createTask}><label>Task title<input name="title" required maxLength="200" placeholder="What needs to be done?" /></label><label>Description<textarea name="description" rows="3" placeholder="Add helpful details" /></label><div className="form-row"><label>Priority<select name="priority"><option>Medium</option><option>Low</option><option>High</option></select></label><label>Due date<input name="due_date" type="date" /></label></div><label>Assignee<select name="assignee_id"><option value="">Unassigned</option>{selectedProject.members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}</select></label><button className="primary-button">Create task</button></form></Modal>}
      {showMemberForm && selectedProject && <Modal title="Invite a member" onClose={() => setShowMemberForm(false)}><form className="form-stack" onSubmit={addMember}><p className="form-hint">Add an existing ProjectHub account by email.</p><label>Email address<input name="email" type="email" required placeholder="teammate@example.com" /></label><button className="primary-button">Add to project</button></form></Modal>}
      {showMembers && selectedProject && <Modal title="Project members" onClose={() => setShowMembers(false)}><div className="member-list">{selectedProject.members.map((member) => <div className="member-row" key={member.id}><span className="mini-avatar">{member.name[0].toUpperCase()}</span><div className="member-details"><strong>{member.name}</strong><small>{member.email}</small></div>{member.id === selectedProject.owner_id ? <span className="owner-pill">Owner</span> : <button className="text-danger" onClick={() => removeMember(member)}>Remove</button>}</div>)}<button className="secondary-button" onClick={() => { setShowMembers(false); setShowMemberForm(true); }}><Plus size={15} /> Invite member</button></div></Modal>}
    </div>
  );
}

function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError(""); setLoading(true);
    const data = new FormData(event.currentTarget);
    const payload = { email: data.get("email"), password: data.get("password") };
    if (mode === "register") payload.name = data.get("name");
    try {
      const result = await api(`/api/auth/${mode === "register" ? "register" : "login"}`, { method: "POST", body: JSON.stringify(payload) });
      onAuthenticated(result);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }
  return <div className="auth-page"><div className="auth-card"><a className="brand auth-brand"><span className="brand-mark"><Check size={18} /></span>project<span>hub</span></a><div className="auth-copy"><h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1><p>{mode === "login" ? "Sign in to pick up where you left off." : "Bring your team's work together in one place."}</p></div>{error && <div className="alert">{error}</div>}<form className="form-stack" onSubmit={submit}>{mode === "register" && <label>Your name<input name="name" required minLength="1" maxLength="120" placeholder="Alex Morgan" /></label>}<label>Email address<input name="email" type="email" required placeholder="you@company.com" /></label><label>Password<input name="password" type="password" required minLength={mode === "register" ? 8 : undefined} maxLength="128" placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"} /></label><button className="primary-button" disabled={loading}>{loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={17} /></button></form><p className="auth-switch">{mode === "login" ? "New to ProjectHub?" : "Already have an account?"} <button onClick={() => { setError(""); setMode(mode === "login" ? "register" : "login"); }}>{mode === "login" ? "Create an account" : "Sign in"}</button></p></div><p className="auth-foot">A calmer way to get work done.</p></div>;
}

function Dashboard({ stats, projects, busy, onSelect, onCreate }) {
  const cards = [
    { label: "Total projects", value: stats.total_projects, icon: <FolderKanban size={18} />, tint: "purple" },
    { label: "Active projects", value: stats.active_projects, icon: <Users size={18} />, tint: "blue" },
    { label: "Total tasks", value: stats.total_tasks, icon: <ClipboardList size={18} />, tint: "orange" },
    { label: "Completed tasks", value: stats.completed_tasks, icon: <Check size={18} />, tint: "green" },
    { label: "Pending tasks", value: stats.pending_tasks, icon: <ClipboardList size={18} />, tint: "blue" },
  ];
  return <><div className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Good work starts here.</h1><p>Here's what's happening across your projects.</p></div><button className="primary-button compact" onClick={onCreate}><Plus size={17} /> New project</button></div><div className="stats-grid">{cards.map((card) => <div className="stat-card" key={card.label}><div className={`stat-icon ${card.tint}`}>{card.icon}</div><div className="stat-label">{card.label}</div><div className="stat-value">{busy ? "—" : card.value}</div></div>)}</div><section className="projects-section"><div className="section-heading"><div><h2>Your projects</h2><p>Projects you own or collaborate on</p></div><span className="count-pill">{projects.length}</span></div>{projects.length ? <div className="project-grid">{projects.map((project, index) => <button className="project-card" key={project.id} onClick={() => onSelect(project.id)}><div className="project-card-top"><div className={`project-icon icon-${index % 4}`}><FolderKanban size={19} /></div><ArrowRight size={17} className="card-arrow" /></div><h3>{project.name}</h3><p>{project.description || "No description yet."}</p><div className="project-card-footer"><span><Users size={15} /> {project.members.length} members</span><span>{new Date(project.updated_at).toLocaleDateString()}</span></div></button>)}</div> : <div className="empty-state"><div className="empty-icon"><FolderKanban size={23} /></div><h3>Your next big thing starts with a project</h3><p>Create a project to organize tasks and bring your team together.</p><button className="secondary-button" onClick={onCreate}><Plus size={16} /> Create your first project</button></div>}</section><div className="tip-banner"><span className="tip-icon">✦</span><span><strong>Small steps add up.</strong> Create tasks, set priorities, and keep your team moving forward.</span></div></>;
}

function ProjectView({ project, user, tasksPage, filters, setFilters, onBack, onEditProject, onManageMembers, onAddTask, onAddMember, onDeleteProject, onUpdateStatus, onDeleteTask, onPage }) {
  const isOwner = project.owner_id === user.id;
  return (
    <>
      <div className="page-heading project-heading">
        <div>
          <button className="back-link" onClick={onBack}><ArrowLeft size={15} /> Project workspace</button>
          <div className="title-line">
            <h1>{project.name}</h1>
            {isOwner && <>
              <button className="text-danger" onClick={onEditProject}>Edit</button>
              <button className="text-danger" onClick={onDeleteProject}>Delete</button>
            </>}
          </div>
          <p>{project.description || "Keep your team aligned and work moving."}</p>
        </div>
        <button className="primary-button compact" onClick={onAddTask}><Plus size={17} /> Add task</button>
      </div>
      <div className="project-summary">
        <div className="summary-item"><span className="summary-number">{tasksPage.total}</span><span>Tasks</span></div>
        <div className="summary-item"><span className="summary-number">{tasksPage.items.filter((task) => task.status === "Completed").length}</span><span>Completed on this page</span></div>
        <div className="members-summary">
          <div className="avatar-stack">{project.members.slice(0, 4).map((member, index) => <span className={`mini-avatar avatar-${index % 4}`} title={member.name} key={member.id}>{member.name[0].toUpperCase()}</span>)}</div>
          <button className="subtle-button" onClick={onManageMembers}><Users size={14} /> {project.members.length} members</button>
          {isOwner && <button className="subtle-button" onClick={onAddMember}><Plus size={14} /> Invite</button>}
        </div>
      </div>
      <section className="task-section">
        <div className="task-toolbar">
          <div><h2>Tasks</h2><p>Track progress and keep the details in one place.</p></div>
          <div className="filters">
            <label className="search-box"><Search size={16} /><input placeholder="Search tasks" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} /></label>
            <select aria-label="Filter by status" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option><option>Todo</option><option>In Progress</option><option>Completed</option></select>
            <select aria-label="Filter by priority" value={filters.priority} onChange={(event) => setFilters({ ...filters, priority: event.target.value })}><option value="">All priorities</option><option>Low</option><option>Medium</option><option>High</option></select>
          </div>
        </div>
        {tasksPage.items.length ? <div className="task-list">{tasksPage.items.map((task) => (
          <article className="task-row" key={task.id}>
            <div className="task-main">
              <div className={`task-check ${task.status === "Completed" ? "checked" : ""}`}>{task.status === "Completed" && <Check size={13} />}</div>
              <div className="task-copy"><h3>{task.title}</h3><p>{task.description || "No description"}</p><div className="task-meta"><span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority} priority</span>{task.due_date && <span>Due {new Date(task.due_date).toLocaleDateString()}</span>}</div></div>
            </div>
            <div className="task-actions">
              <select aria-label={`Status for ${task.title}`} value={task.status} disabled={task.creator_id !== user.id && task.assignee_id !== user.id} onChange={(event) => onUpdateStatus(task, event.target.value)}><option>Todo</option><option>In Progress</option><option>Completed</option></select>
              {task.assignee_id && <span className="assignee-chip">{project.members.find((member) => member.id === task.assignee_id)?.name?.[0] || "?"}</span>}
              {isOwner && task.status === "Todo" && <button className="icon-button task-delete" aria-label="Delete task" onClick={() => onDeleteTask(task)}><X size={16} /></button>}
            </div>
          </article>
        ))}</div> : <div className="task-empty"><ClipboardList size={22} /><h3>No tasks found</h3><p>{filters.search || filters.status || filters.priority ? "Try changing your filters." : "Add a task to get this project moving."}</p>{!filters.search && !filters.status && !filters.priority && <button className="secondary-button" onClick={onAddTask}><Plus size={16} /> Add a task</button>}</div>}
        <div className="pagination">
          <span>{tasksPage.total ? `Showing ${(tasksPage.page - 1) * tasksPage.page_size + 1}–${Math.min(tasksPage.page * tasksPage.page_size, tasksPage.total)} of ${tasksPage.total}` : "No results"}</span>
          <div><button aria-label="Previous page" disabled={tasksPage.page <= 1} onClick={() => onPage(tasksPage.page - 1)}><ArrowLeft size={16} /></button><span>Page {tasksPage.page}</span><button aria-label="Next page" disabled={tasksPage.page * tasksPage.page_size >= tasksPage.total} onClick={() => onPage(tasksPage.page + 1)}><ArrowRight size={16} /></button></div>
        </div>
      </section>
    </>
  );
}

function Modal({ title, onClose, children }) {
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="modal"><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>{children}</section></div>;
}

export default App;
