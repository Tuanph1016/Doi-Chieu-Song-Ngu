(() => {
  'use strict';

  const model = window.MiniMaxModel;
  const { sides } = model;
  const sideNames = { source: 'Ngôn ngữ gốc', translation: 'Bản dịch' };
  const sideShort = { source: 'bản gốc', translation: 'bản dịch' };
  const annotationLabels = { source: 'Từ/cụm gốc', translation: 'Dịch thành' };
  const $ = id => document.getElementById(id);
  const dialog = $('dialog');
  const dialogBody = $('dialog-body');
  const tagOptions = $('tag-options');
  const sourceTag = $('source-tag');
  const startAnnotation = $('start-annotation');
  const submitAnnotation = $('submit-annotation');
  const fullView = $('full-view');
  const projectsPanel = document.querySelector('.projects-panel');
  const narrowLayout = matchMedia('(max-width: 920px)');
  const noteList = $('note-list');
  const noteSize = $('note-size');
  const noteModeButtons = [...document.querySelectorAll('[data-note-mode]')];
  const notesPerPage = 5;
  const appPath = location.pathname.replace(/\/index\.html$/i, '/').replace(/\/?$/, '/');
  const legacyKey = `minimax-doi-chieu-v1:${appPath}`;
  const workspaceKey = `minimax-doi-chieu-projects-v1:${appPath}`;
  const panes = Object.fromEntries(sides.map(side => {
    const section = $(`${side}-pane`);
    return [side, {
      section,
      reader: section.querySelector('.reader'),
      empty: section.querySelector('.empty-reader'),
      body: section.querySelector('.pane-body'),
      editor: section.querySelector('.inline-editor'),
      edit: section.querySelector('[data-command="edit"]'),
      erase: section.querySelector('[data-command="erase"]'),
      caret: section.querySelector('.reader-caret'),
      caretAt: null,
      editing: false,
      paste: section.querySelector('.pane-header [data-command="paste"]'),
      tools: section.querySelector('.selection-tools'),
      toggle: section.querySelector('[role="switch"]'),
      plain: section.querySelector('[data-command="plain"]'),
      file: section.querySelector('[type="file"]'),
    }];
  }));

  const sample = {
    source: "I'm an Infectious Diseases doctor. People have to tell me their deepest darkest secrets so I can figure out their infections. Surgeons have to talk to me nice if they need fancy antibiotics.\nI'm a quiet force and I love it",
    translation: "Tôi là bác sĩ Truyền nhiễm. Mọi người buộc phải kể cho tôi nghe những bí mật thầm kín, đen tối nhất của họ để tôi tìm ra căn nguyên nhiễm trùng. Các bác sĩ ngoại khoa phải nói chuyện thật ngọt ngào với tôi nếu muốn xin kháng sinh 'xịn'. Tôi là một thế lực thầm lặng, và tôi yêu điều đó.",
  };

  let session = model.createSession();
  let workspace;
  let openedProject;
  let storedWorkspaceText;
  let storedActiveId;
  const pendingProjects = new Set();
  let capture = null;
  let activePick = null;
  let caretSide = null;
  let pendingTag = null;
  let orderOpen = null;
  let noticeTimer;
  let noteScrollTimer;
  let selecting = false;
  let selectionFrame = 0;

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function button(label, action, style = '') {
    const element = node('button', label, `button ${style}`);
    element.type = 'button';
    element.addEventListener('click', action);
    return element;
  }

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('icon');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
  }

  function changeAction(control, label, name) {
    control.querySelector('span').textContent = label;
    control.querySelector('use').setAttribute('href', `#i-${name}`);
  }

  function actions(...children) {
    const row = node('div', undefined, 'dialog-actions');
    row.append(...children);
    return row;
  }

  function notice(message, undo = null) {
    clearTimeout(noticeTimer);
    $('notice').hidden = false;
    $('notice').textContent = message;
    if (undo) $('notice').append(button('Hoàn tác', undo));
    noticeTimer = setTimeout(() => { $('notice').hidden = true; }, undo ? 8500 : 4200);
  }

  function status(message, error = false) {
    $('save-status').textContent = message;
    $('save-status').title = message;
    $('save-status').toggleAttribute('data-error', error);
  }

  function restore() {
    try {
      storedWorkspaceText = localStorage.getItem(workspaceKey);
      if (storedWorkspaceText !== null) {
        workspace = model.validateWorkspace(JSON.parse(storedWorkspaceText));
        storedActiveId = workspace.activeId;
        showProject(workspace.projects.find(project => project.id === workspace.activeId));
        status('Đã lưu trên thiết bị');
        return;
      }
      const legacy = localStorage.getItem(legacyKey);
      const initial = legacy === null ? newProject('Dự án 1') : newProject('Dự án hiện tại', model.validate(JSON.parse(legacy)));
      workspace = { kind: model.workspaceKind, version: 1, activeId: initial.id, projects: [initial], trash: [] };
      showProject(initial);
      save(undefined, null, { activate: true });
    } catch {
      const initial = newProject('Dự án 1');
      workspace = { kind: model.workspaceKind, version: 1, activeId: initial.id, projects: [initial], trash: [] };
      showProject(initial);
      status('Không đọc được dữ liệu dự án đã lưu', true);
    }
  }

  function writeWorkspace(next, activeId) {
    const contents = JSON.stringify({ ...next, activeId });
    localStorage.setItem(workspaceKey, contents);
    storedWorkspaceText = contents;
    storedActiveId = activeId;
    pendingProjects.clear();
    status('Đã lưu trên thiết bị');
  }

  function save(message, undo = null, { activate = false, replace = false } = {}) {
    clearTimeout(noteScrollTimer);
    noteScrollTimer = undefined;
    snapshotProject();
    if (openedProject) pendingProjects.add(openedProject.id);
    try {
      if (!replace) mergeStoredProjects();
      writeWorkspace(workspace, activate ? workspace.activeId : storedActiveId ?? workspace.activeId);
      if (message) notice(message, undo);
    } catch {
      status('Chưa tự lưu được · hãy xuất JSON', true);
      notice('Dữ liệu đang mở. Xuất JSON để giữ các thay đổi.', undo);
    }
  }

  function newProject(name, projectSession = model.createSession()) {
    return { id: newId(), name, session: projectSession, draft: null, editors: [], noteView: model.createNoteView() };
  }

  function snapshotProject() {
    if (!openedProject) return;
    openedProject.session = session;
    openedProject.editors = sides.filter(side => panes[side].editing);
    if (capture?.kind === 'annotation') {
      const { pair } = capture;
      openedProject.draft = { ...pair, source: pair.source ?? null, translation: pair.translation ?? null };
    } else {
      openedProject.draft = null;
    }
  }

  function mergeStoredProjects() {
    const contents = localStorage.getItem(workspaceKey);
    if (contents === null || contents === storedWorkspaceText) return;
    const saved = model.validateWorkspace(JSON.parse(contents));
    // Another tab may have renamed, trashed or permanently removed a project.
    // Only carry over local edits for IDs that are still in the active list.
    const working = new Map(workspace.projects.map(project => [project.id, project]));
    workspace.projects = saved.projects.map(project => {
      const local = working.get(project.id);
      if (!local || !pendingProjects.has(project.id)) return project;
      local.name = project.name;
      return local;
    });
    workspace.trash = saved.trash;
    storedWorkspaceText = contents;
    storedActiveId = saved.activeId;
    const activeIndex = workspace.projects.findIndex(project => project.id === workspace.activeId);
    const latest = workspace.projects[activeIndex];
    if (!latest) {
      showProject(workspace.projects.find(project => project.id === saved.activeId));
    } else if (latest !== openedProject && JSON.stringify(latest) !== JSON.stringify(openedProject)) {
      showProject(latest);
    } else {
      workspace.projects[activeIndex] = openedProject;
      renderProjects();
    }
  }

  function showProject(project = null) {
    if (dialog.open) dialog.close();
    closeQuickTags();
    clearTimeout(noticeTimer);
    clearTimeout(noteScrollTimer);
    noteScrollTimer = undefined;
    $('notice').hidden = true;
    getSelection().removeAllRanges();
    openedProject = project;
    workspace.activeId = project?.id ?? null;
    session = project?.session ?? model.createSession();
    capture = project?.draft ? { kind: 'annotation', pair: { ...project.draft }, liveSide: null } : null;
    document.body.toggleAttribute('data-no-project', !project);
    $('no-projects').hidden = Boolean(project);
    if (!project) {
      if (document.body.hasAttribute('data-full-view')) setFullView(false);
      projectsPanel.open = true;
      $('trash').open = workspace.trash.length > 0;
    }
    caretSide = null;
    orderOpen = null;
    $('unlisted-notes').open = false;
    for (const side of sides) {
      panes[side].caretAt = null;
      panes[side].reader.scrollTop = 0;
      panes[side].editor.scrollTop = 0;
      panes[side].editor.value = '';
      panes[side].editing = Boolean(!capture && project?.editors.includes(side));
    }
    renderProjects();
    render();
    updateWorkflow();
  }

  function renderProjects(renamingId = null) {
    const list = $('project-list');
    for (const label of [$('current-project'), $('project-summary')]) {
      label.textContent = openedProject?.name ?? '';
      label.title = label.textContent;
    }
    list.replaceChildren(...workspace.projects.map(project => {
      const item = node('li');
      if (project.id === renamingId) {
        item.append(projectRenameForm(project));
        return item;
      }
      const control = button('', () => switchProject(project.id), 'project-open');
      control.id = `project-${project.id}`;
      control.title = project.name;
      const name = node('span', project.name, 'project-label');
      name.prepend(icon('folder'));
      control.append(name);
      if (project.id === workspace.activeId) {
        control.setAttribute('aria-current', 'true');
        control.append(icon('check'));
      }
      const rename = button('', () => {
        renderProjects(project.id);
        const input = $('rename-project');
        input.focus();
        input.select();
      }, 'plain project-action rename');
      rename.append(icon('edit'));
      rename.title = 'Đổi tên dự án';
      rename.setAttribute('aria-label', `Đổi tên dự án “${project.name}”`);
      const remove = button('', () => trashProject(project.id), 'plain project-action delete');
      remove.append(icon('trash'));
      remove.title = 'Chuyển vào Thùng rác';
      remove.setAttribute('aria-label', `Chuyển dự án “${project.name}” vào Thùng rác`);
      item.append(control, rename, remove);
      return item;
    }));
    renderTrash();
  }

  function focusProject(id) {
    if (narrowLayout.matches) {
      projectsPanel.open = false;
      projectsPanel.querySelector('summary').focus({ preventScroll: true });
    } else {
      const active = $(`project-${id}`);
      active.focus({ preventScroll: true });
      active.scrollIntoView({ block: 'nearest' });
    }
  }

  function syncProjectsBeforeSwitch() {
    if (noteScrollTimer !== undefined) save();
    snapshotProject();
    try {
      mergeStoredProjects();
      return true;
    } catch {
      status('Không đọc được dữ liệu dự án mới nhất', true);
      return false;
    }
  }

  function switchProject(id) {
    if (id === workspace.activeId) {
      focusProject(id);
      return;
    }
    syncProjectsBeforeSwitch();
    const project = workspace.projects.find(candidate => candidate.id === id);
    if (!project) return;
    showProject(project);
    focusProject(id);
    save(undefined, null, { activate: true });
  }

  function createProject(event) {
    event.preventDefault();
    const input = $('project-name');
    const name = input.value.trim();
    if (!name) {
      notice('Nhập tên để tạo dự án.');
      input.focus();
      return;
    }
    syncProjectsBeforeSwitch();
    if (nameTaken(name)) {
      notice('Tên dự án đã tồn tại.');
      input.focus();
      return;
    }
    const project = newProject(name);
    workspace.projects.push(project);
    input.value = '';
    showProject(project);
    focusProject(project.id);
    save(`Đã tạo dự án “${name}”.`, null, { activate: true });
  }

  function nameTaken(name, exceptId) {
    const key = value => value.normalize('NFC').toLocaleLowerCase('vi');
    return workspace.projects.some(project => project.id !== exceptId && key(project.name) === key(name));
  }

  // Commit both lists in one write before showing a successful removal or restore.
  function commitProjects(projects, trash, activeId = workspace.activeId) {
    const next = { ...workspace, projects, trash, activeId };
    const keepStored = activeId === workspace.activeId && projects.some(project => project.id === storedActiveId);
    try {
      writeWorkspace(next, keepStored ? storedActiveId : activeId);
    } catch {
      status('Chưa lưu được thay đổi', true);
      notice('Chưa thể cập nhật dự án. Hãy xuất JSON để sao lưu và kiểm tra dung lượng trình duyệt.');
      return false;
    }
    const switched = activeId !== workspace.activeId;
    workspace = next;
    const active = projects.find(project => project.id === activeId);
    if (switched) showProject(active);
    else {
      openedProject = active ?? null;
      renderProjects();
    }
    return true;
  }

  function projectRenameForm(project) {
    const form = node('form', undefined, 'rename-form');
    const input = node('input');
    input.type = 'text';
    input.id = 'rename-project';
    input.maxLength = 80;
    input.value = project.name;
    input.setAttribute('aria-label', 'Tên mới của dự án');
    const error = node('small', '', 'rename-error');
    error.id = 'rename-error';
    error.setAttribute('role', 'alert');
    input.setAttribute('aria-describedby', error.id);
    const submit = node('button', 'Lưu', 'button primary');
    submit.type = 'submit';
    function finish() {
      renderProjects();
      $(`project-${project.id}`)?.focus();
    }
    form.append(input, submit, button('Hủy', finish, 'plain'), error);
    form.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.stopPropagation();
      event.preventDefault();
      finish();
    });
    input.addEventListener('input', () => {
      error.textContent = '';
      input.removeAttribute('aria-invalid');
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const name = input.value.trim();
      if (!syncProjectsBeforeSwitch()) return;
      const current = workspace.projects.find(item => item.id === project.id);
      if (!current || current.name !== project.name) {
        notice('Dự án đã thay đổi ở tab khác. Hãy kiểm tra lại danh sách.');
        return;
      }
      if (!name || nameTaken(name, project.id)) {
        error.textContent = !name ? 'Hãy nhập tên dự án.' : 'Tên dự án đã tồn tại.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      if (name === current.name) return finish();
      const projects = workspace.projects.map(item => item === current ? { ...item, name } : item);
      if (!commitProjects(projects, workspace.trash)) return;
      $(`project-${project.id}`).focus();
      notice('Đã đổi tên dự án.');
    });
    return form;
  }

  function trashProject(id) {
    if (!syncProjectsBeforeSwitch()) return;
    const position = workspace.projects.findIndex(project => project.id === id);
    if (position < 0) return;
    const projects = workspace.projects.slice();
    const [project] = projects.splice(position, 1);
    const entry = { project, deletedAt: Date.now(), position };
    const wasOpen = workspace.activeId === id;
    const neighbor = projects[position] ?? projects[position - 1];
    const activeId = wasOpen ? neighbor?.id ?? null : workspace.activeId;
    if (!commitProjects(projects, [entry, ...workspace.trash], activeId)) return;
    (neighbor ? $(`project-${neighbor.id}`) : $('trash-toggle')).focus({ preventScroll: true });
    notice(`Đã chuyển “${project.name}” vào Thùng rác.`, () => restoreProject(entry, wasOpen));
  }

  function sameDeletion(a, b) {
    return a.project.id === b.project.id && a.deletedAt === b.deletedAt;
  }

  function restoreProject(target, open = true) {
    if (!syncProjectsBeforeSwitch()) return;
    const entry = workspace.trash.find(item => sameDeletion(item, target));
    if (!entry) return notice('Dự án này không còn trong Thùng rác.');
    const original = entry.project.name;
    let name = original;
    for (let n = 2; nameTaken(name); n++) {
      const suffix = ` (${n})`;
      const prefix = original.slice(0, 80 - suffix.length).replace(/[\uD800-\uDBFF]$/u, '').trimEnd();
      name = prefix + suffix;
    }
    const project = { ...entry.project, name };
    const projects = workspace.projects.slice();
    projects.splice(entry.position, 0, project);
    const activeId = open || !openedProject ? project.id : workspace.activeId;
    if (!commitProjects(projects, workspace.trash.filter(item => item !== entry), activeId)) return;
    if (!workspace.trash.length) $('trash').open = false;
    if (activeId === project.id) focusProject(project.id);
    notice(name === original ? `Đã khôi phục “${name}”.` : `Tên cũ đã được dùng. Đã khôi phục thành “${name}”.`);
  }

  function confirmPurge(entry = null) {
    const targets = entry ? [entry] : [...workspace.trash];
    if (!targets.length) return;
    const summary = entry ? `Dự án “${entry.project.name}”` : `Tất cả ${targets.length} dự án trong Thùng rác`;
    const message = node('p', `${summary} cùng toàn bộ văn bản, chú thích và sound tag sẽ bị xóa khỏi trình duyệt này. Bạn không thể hoàn tác.`, 'purge-warning');
    const cancel = button('Hủy', () => dialog.close());
    cancel.setAttribute('data-focus', '');
    const confirm = button('Xóa vĩnh viễn', () => {
      dialog.close();
      if (!syncProjectsBeforeSwitch()) return;
      // Never remove items added to the trash after the confirmation appeared.
      const trash = workspace.trash.filter(item => !targets.some(target => sameDeletion(item, target)));
      const removed = workspace.trash.length - trash.length;
      if (!removed) return notice('Các mục đã chọn không còn trong Thùng rác.');
      if (!commitProjects(workspace.projects, trash)) return;
      $('trash-toggle').focus({ preventScroll: true });
      notice(`Đã xóa vĩnh viễn ${removed} dự án.`);
    }, 'purge');
    showDialog(entry ? 'Xóa vĩnh viễn dự án?' : 'Dọn sạch thùng rác?', message, actions(cancel, confirm));
  }

  function renderTrash() {
    const count = workspace.trash.length;
    $('trash-count').textContent = count;
    $('trash-empty').hidden = count !== 0;
    $('empty-trash').hidden = count === 0;
    $('trash-list').replaceChildren(...workspace.trash.map(entry => {
      const item = node('li');
      const { project, deletedAt } = entry;
      const title = node('strong', project.name);
      const date = new Date(deletedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
      const info = node('small', `Đã xóa ${date} · ${project.session.noteOrder.length} note`);
      const restore = button('Khôi phục', () => restoreProject(entry), 'soft restore-project');
      restore.prepend(icon('restore'));
      restore.setAttribute('aria-label', `Khôi phục dự án “${project.name}”`);
      const purge = button('Xóa vĩnh viễn', () => confirmPurge(entry), 'plain danger purge-project');
      purge.setAttribute('aria-label', `Xóa vĩnh viễn dự án “${project.name}”`);
      const controls = node('div', undefined, 'trash-actions');
      controls.append(restore, purge);
      item.append(title, info, controls);
      return item;
    }));
  }

  function newId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
  }

  function isStale(pair) {
    return sides.some(side => pair[side]?.stale);
  }

  function clearPick() {
    activePick = null;
    for (const { tools } of Object.values(panes)) tools.hidden = true;
  }

  function syncPanes() {
    const awaitingPosition = capture?.kind === 'tag' ? capture.side : null;
    startAnnotation.setAttribute('aria-pressed', String(capture?.kind === 'annotation'));
    for (const side of sides) {
      const pane = panes[side];
      const hasContent = pane.length > 0;
      pane.reader.hidden = pane.editing || (!hasContent && awaitingPosition !== side);
      pane.editor.hidden = !pane.editing;
      pane.empty.hidden = !pane.reader.hidden || pane.editing;
      pane.paste.hidden = !pane.empty.hidden;
      changeAction(pane.edit, pane.editing ? 'Xong' : 'Sửa', pane.editing ? 'check' : 'edit');
      pane.edit.setAttribute('aria-pressed', String(pane.editing));
    }
  }

  function renderPane(side) {
    const pane = panes[side];
    const { text, showTags, plainView } = session.documents[side];
    const breaks = new Map();
    function location(at) {
      if (!breaks.has(at)) breaks.set(at, { opens: [], closes: [], tags: [] });
      return breaks.get(at);
    }

    if (!plainView) {
      for (const annotation of session.annotations) {
        const { start, end, stale } = annotation[side];
        if (stale) continue;
        location(start).opens.push(annotation.id);
        location(end).closes.push(annotation.id);
      }
    }
    for (const pair of model.visibleTags(session, side)) location(pair[side].at).tags.push(pair);
    location(text.length);

    const fragment = document.createDocumentFragment();
    const runs = [];
    let display = 0;
    function add(value, raw, element, sound = false) {
      const textNode = document.createTextNode(value);
      if (element) {
        element.append(textNode);
        fragment.append(element);
      } else {
        fragment.append(textNode);
      }
      runs.push({ textNode, start: display, end: display + value.length, raw, sound });
      display += value.length;
    }

    const opened = new Set();
    let from = 0;
    for (const [at, { opens, closes, tags }] of [...breaks].sort((a, b) => a[0] - b[0])) {
      if (at > from) {
        const value = text.slice(from, at);
        const mark = opened.size ? node('mark', undefined, 'note-mark') : null;
        if (mark) {
          mark.dataset.note = [...opened].join(' ');
          mark.tabIndex = 0;
          mark.setAttribute('role', 'button');
        }
        add(value, from, mark);
      }
      for (const id of closes) opened.delete(id);
      for (const id of opens) opened.add(id);
      for (const pair of tags) {
        const tag = node('span', undefined, 'sound-mark');
        tag.dataset.tag = pair.id;
        tag.tabIndex = 0;
        tag.setAttribute('role', 'button');
        tag.setAttribute('aria-label', `Sửa sound tag ${pair.tag}`);
        add(pair.tag, at, tag, true);
      }
      from = at;
    }
    pane.reader.replaceChildren(fragment);
    pane.runs = runs;
    pane.length = display;
    pane.toggle.checked = showTags;
    pane.toggle.disabled = plainView;
    pane.plain.setAttribute('aria-pressed', String(plainView));
    updateDocumentControls(side);
    if (pane.editing && pane.editor.value !== normalizeLines(text)) pane.editor.value = text;
  }

  function updateDocumentControls(side) {
    const pane = panes[side];
    const { text } = session.documents[side];
    pane.erase.disabled = !text.length && !session.tags.some(pair => pair[side] && !pair[side].stale);
    pane.section.querySelector('[data-command="copy"]').disabled = !text.length && !model.visibleTags(session, side).length;
  }

  function renderSidebar() {
    clearRelated();
    const view = openedProject?.noteView ?? model.createNoteView();
    const count = session.noteOrder.length;
    const totalPages = notePageCount();
    view.page = Math.min(view.page, totalPages);
    const paged = view.mode === 'pages';
    const offset = paged ? (view.page - 1) * notesPerPage : 0;
    const visible = paged ? session.noteOrder.slice(offset, offset + notesPerPage) : session.noteOrder;
    const byId = new Map(session.annotations.map(pair => [pair.id, pair]));
    $('note-count').textContent = count;
    $('empty-notes').hidden = count !== 0;
    noteSize.value = view.size;
    for (const control of noteModeButtons) control.setAttribute('aria-pressed', String(control.dataset.noteMode === view.mode));
    noteList.dataset.mode = view.mode;
    noteList.dataset.size = view.size;
    noteList.start = offset + 1;
    if (!paged && count > 0) noteList.tabIndex = 0;
    else noteList.removeAttribute('tabindex');
    noteList.replaceChildren();

    const cards = document.createDocumentFragment();
    visible.forEach((id, index) => {
      const pair = byId.get(id);
      const position = offset + index + 1;
      const item = node('li');
      item.dataset.pair = id;
      const open = node('button', undefined, 'note-open');
      open.type = 'button';
      open.id = `note-entry-${id}`;
      const copy = node('span', undefined, 'note-copy');
      for (const side of sides) {
        const line = node('span', undefined, 'note-line');
        line.append(node('span', annotationLabels[side], 'note-label'),
          node(side === 'source' ? 'strong' : 'span', pair[side].text, 'note-text'));
        copy.append(line);
      }
      if (isStale(pair)) copy.append(node('small', 'Cần chọn lại đoạn', 'stale'));
      open.append(node('span', position, 'count'), copy);
      open.addEventListener('click', () => openAnnotation(id));
      const controls = node('div', undefined, 'note-controls');
      const order = button('Sắp xếp', () => {
        orderOpen = orderOpen === id ? null : id;
        renderSidebar();
        $(`order-${id}`).focus();
      }, 'plain');
      order.id = `order-${id}`;
      order.disabled = count < 2;
      order.setAttribute('aria-expanded', String(orderOpen === id && count > 1));
      order.prepend(icon('order'));
      const edit = button('Sửa cặp đoạn', () => beginAnnotationEdit(id), 'plain');
      edit.prepend(icon('edit'));
      const remove = button('', () => {
        session.noteOrder.splice(session.noteOrder.indexOf(id), 1);
        renderSidebar();
        save('Đã bỏ mục khỏi danh sách note.');
      }, 'plain danger');
      remove.title = 'Bỏ khỏi danh sách';
      remove.append(icon('remove'), node('span', remove.title, 'visually-hidden'));
      controls.append(order, edit, remove);
      item.append(open, controls);
      if (orderOpen === id && count > 1) item.append(orderControls(id, position, count));
      cards.append(item);
    });
    noteList.append(cards);
    if (!document.body.hasAttribute('data-full-view')) {
      noteList.scrollTop = paged ? 0 : view.scrollTop;
      if (!paged) view.scrollTop = noteList.scrollTop;
    }
    renderNotePagination(totalPages, view);

    const listed = new Set(session.noteOrder);
    const unlisted = session.annotations.filter(pair => !listed.has(pair.id));
    $('unlisted-notes').hidden = unlisted.length === 0;
    $('unlisted-note-list').replaceChildren(...unlisted.map(annotationItem));
  }

  // A passage may belong to several overlapping annotations.
  function clearRelated() {
    for (const element of document.querySelectorAll('[data-related]')) element.removeAttribute('data-related');
  }

  function emphasizePair(event) {
    const target = event.target.closest('[data-pair], [data-note]');
    if (!target || target.contains(event.relatedTarget)) return;
    clearRelated();
    if (event.type === 'pointerout' || event.type === 'focusout') return;
    const ids = target.dataset.pair ?? target.dataset.note;
    for (const id of ids.split(' ')) {
      for (const element of document.querySelectorAll(`[data-note~="${id}"], [data-pair="${id}"]`)) {
        element.setAttribute('data-related', '');
      }
    }
  }

  function notePageCount() {
    return Math.max(1, Math.ceil(session.noteOrder.length / notesPerPage));
  }

  function revealNotePosition(position) {
    const view = openedProject.noteView;
    if (view.mode === 'pages' && position > 0) view.page = Math.ceil(position / notesPerPage);
  }

  function renderNotePagination(total, { mode, page }) {
    const navigation = $('note-pagination');
    const pagesList = $('note-pages');
    navigation.hidden = mode !== 'pages' || total <= 1;
    if (navigation.hidden) {
      pagesList.replaceChildren();
      return;
    }

    $('note-prev').disabled = page === 1;
    $('note-next').disabled = page === total;
    const rangeStart = Math.max(2, Math.min(page - 1, total - 3));
    const pages = total <= 6 ? Array.from({ length: total }, (_, index) => index + 1)
      : [1, rangeStart, rangeStart + 1, rangeStart + 2, total];
    const items = document.createDocumentFragment();
    let previous = 0;
    for (const number of pages) {
      if (number - previous > 1) {
        const gap = node('span', '…', 'note-page-gap');
        gap.setAttribute('aria-hidden', 'true');
        items.append(gap);
      }
      const control = button(number, () => openNotePage(number));
      control.id = `note-page-${number}`;
      control.setAttribute('aria-label', `Trang ${number}`);
      if (number === page) control.setAttribute('aria-current', 'page');
      items.append(control);
      previous = number;
    }
    pagesList.replaceChildren(items);
  }

  function openNotePage(page, focusId = `note-page-${page}`) {
    if (page < 1 || page > notePageCount() || page === openedProject.noteView.page) return;
    openedProject.noteView.page = page;
    renderSidebar();
    const control = $(focusId);
    const focusTarget = control?.disabled ? $(`note-page-${page}`) : control;
    focusTarget?.focus({ preventScroll: true });
    save();
  }

  function rememberNoteScroll() {
    if (!openedProject || document.body.hasAttribute('data-full-view')) return;
    const view = openedProject.noteView;
    if (view.mode !== 'scroll' || view.scrollTop === noteList.scrollTop) return;
    view.scrollTop = noteList.scrollTop;
    clearTimeout(noteScrollTimer);
    noteScrollTimer = setTimeout(() => save(), 240);
  }

  function orderControls(id, position, count) {
    const row = node('div', undefined, 'order-controls');
    function move(to, focusId = `order-${id}`) {
      if (!model.moveNote(session.noteOrder, id, to)) return;
      revealNotePosition(to);
      renderSidebar();
      const control = $(focusId);
      control?.focus({ preventScroll: true });
      control?.scrollIntoView({ block: 'nearest' });
      save(`Đã đưa note về vị trí ${to}.`);
    }
    for (const [label, to] of [['Lên đầu', 1], ['Lên một bậc', position - 1],
      ['Xuống một bậc', position + 1], ['Xuống cuối', count]]) {
      const control = button(label, () => move(to));
      control.disabled = to === position || to < 1 || to > count;
      row.append(control);
    }
    const label = node('label', 'Vị trí');
    const select = node('select');
    select.id = `position-${id}`;
    for (let n = 1; n <= count; n++) {
      const option = node('option', n);
      option.value = n;
      select.append(option);
    }
    select.value = position;
    select.addEventListener('change', () => move(Number(select.value), select.id));
    label.append(select);
    row.append(label);
    return row;
  }

  function render() {
    clearPick();
    for (const side of sides) renderPane(side);
    syncPanes();
    renderSidebar();
    drawCaret();
  }

  function offsetOf(pane, container, offset) {
    if (!container || !pane.reader.contains(container)) return null;
    const range = document.createRange();
    range.selectNodeContents(pane.reader);
    range.setEnd(container, offset);
    return range.toString().length;
  }

  function runAt(pane, offset) {
    let first = 0;
    let last = pane.runs.length;
    while (first < last) {
      const middle = (first + last) >>> 1;
      if (pane.runs[middle].end < offset) first = middle + 1;
      else last = middle;
    }
    return pane.runs[first];
  }

  function rawOffset(pane, offset) {
    const run = runAt(pane, offset);
    return run ? run.raw + (run.sound ? 0 : offset - run.start) : 0;
  }

  function domPoint(pane, offset) {
    const run = runAt(pane, offset);
    return run ? [run.textNode, offset - run.start] : [pane.reader, 0];
  }

  function pointAtRaw(pane, at) {
    const run = pane.runs.find(run => !run.sound && run.raw <= at && at <= run.raw + run.end - run.start);
    return run ? [run.textNode, at - run.raw] : domPoint(pane, 0);
  }

  // Only move the reader being used. The other language stays at its current passage.
  function revealPoint(pane, container, offset) {
    if (pane.reader.hidden || pane.reader.clientHeight >= pane.reader.scrollHeight) return;
    const range = document.createRange();
    range.setStart(container, offset);
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    if (!rect.height) return;
    const frame = pane.reader.getBoundingClientRect();
    if (rect.top < frame.top) pane.reader.scrollTop += rect.top - frame.top - 6;
    else if (rect.bottom > frame.bottom) pane.reader.scrollTop += rect.bottom - frame.bottom + 6;
  }

  function drawCaret() {
    const tagSide = pendingTag ? 'source' : capture?.kind === 'tag' ? capture.side : null;
    for (const side of sides) {
      const pane = panes[side];
      pane.caret.hidden = true;
      if (side !== tagSide || side !== caretSide || pane.reader.hidden || pane.caretAt === null) continue;
      const at = Math.min(pane.caretAt, session.documents[side].text.length);
      const range = document.createRange();
      range.setStart(...pointAtRaw(pane, at));
      range.collapse(true);
      const rect = range.getBoundingClientRect();
      if (!rect.height) continue;
      const frame = pane.reader.getBoundingClientRect();
      if (rect.bottom <= frame.top || rect.top >= frame.bottom) continue;
      const body = pane.body.getBoundingClientRect();
      pane.caret.style.left = `${rect.left - body.left}px`;
      pane.caret.style.top = `${Math.max(rect.top, frame.top) - body.top}px`;
      pane.caret.style.height = `${Math.min(rect.bottom, frame.bottom) - Math.max(rect.top, frame.top)}px`;
      pane.caret.hidden = false;
    }
  }

  function refreshReadingLayout() {
    if (activePick) placeTools(activePick);
    positionQuickTags();
    drawCaret();
  }

  function setFullView(expanded) {
    document.body.toggleAttribute('data-full-view', expanded);
    changeAction(fullView, expanded ? 'Thoát Full' : 'Full', expanded ? 'shrink' : 'expand');
    fullView.title = expanded ? 'Thoát Full (Esc)' : 'Mở rộng hai bảng văn bản';
    fullView.setAttribute('aria-pressed', String(expanded));
    if (!expanded && openedProject?.noteView.mode === 'scroll') noteList.scrollTop = openedProject.noteView.scrollTop;
    refreshReadingLayout();
  }

  function rememberPick(pick) {
    if (!pick) return;
    const { side, start, end } = pick;
    panes[side].caretAt = end;
    const quickSource = pendingTag && side === 'source';
    if (quickSource) pendingTag.position = end;
    caretSide = quickSource || start === end ? side : null;
    drawCaret();
  }

  function pickFromSelection(side, allowCaret) {
    const pane = panes[side];
    const selection = getSelection();
    if (!selection.rangeCount) return null;
    const range = selection.getRangeAt(0);
    const start = offsetOf(pane, range.startContainer, range.startOffset);
    const end = offsetOf(pane, range.endContainer, range.endOffset);
    if (start === null || end === null || (!allowCaret && start === end)) return null;
    return { side, start: rawOffset(pane, start), end: rawOffset(pane, end), range };
  }

  function placeTools(pick) {
    const pane = panes[pick.side];
    const frame = pane.reader.getBoundingClientRect();
    const rects = [...pick.range.getClientRects()].filter(rect => rect.height > 0);
    if (!rects.length) rects.push(frame);
    const rect = rects.find(rect => rect.bottom > Math.max(frame.top, 0) && rect.top < Math.min(frame.bottom, innerHeight));
    if (!rect) {
      pane.tools.hidden = true;
      return;
    }
    pane.tools.hidden = false;
    const { offsetWidth: width, offsetHeight: height } = pane.tools;
    const left = Math.max(8, Math.min(rect.left, innerWidth - width - 8));
    const top = rect.top - height - 8;
    pane.tools.style.left = `${left}px`;
    pane.tools.style.top = `${top > 8 ? top : Math.min(rect.bottom + 8, innerHeight - height - 8)}px`;
  }

  function showPick(pick) {
    if (!pick || dialog.open) return;
    rememberPick(pick);
    if (!capture) return;
    const { side, start, end } = pick;
    if (capture.kind === 'annotation') {
      if (start === end) {
        if (capture.liveSide === side) capture.liveSide = null;
      } else if (!capture.pair[side] || capture.liveSide === side) {
        const previous = capture.pair[side];
        if (previous && previous.start === start && previous.end === end) return;
        capture.pair[side] = model.rangeAnchor(session.documents[side].text, start, end);
        capture.liveSide = side;
        renderAnnotationDraft();
        save();
      }
      return;
    }
    const pane = panes[side];
    if (capture.side !== side) {
      clearPick();
      return;
    }
    const previous = activePick;
    activePick = pick;
    if (!previous || previous.side !== side) {
      for (const { tools } of Object.values(panes)) tools.hidden = true;
      pane.tools.replaceChildren(button('Dùng vị trí này', () => acceptTagPosition(activePick)));
    }
    placeTools(pick);
  }

  function setCaret(side, event, showActions = true) {
    const pane = panes[side];
    const position = document.caretPositionFromPoint?.(event.clientX, event.clientY);
    const legacy = position ? null : document.caretRangeFromPoint?.(event.clientX, event.clientY);
    const container = position?.offsetNode ?? legacy?.startContainer;
    const offset = position?.offset ?? legacy?.startOffset;
    const at = offsetOf(pane, container, offset) ?? pane.length;
    getSelection().collapse(...domPoint(pane, at));
    const pick = pickFromSelection(side, true);
    if (showActions) showPick(pick);
    else rememberPick(pick);
  }

  function closeQuickTags(restoreFocus = false) {
    const wasOpen = Boolean(pendingTag);
    pendingTag = null;
    tagOptions.hidden = true;
    sourceTag.setAttribute('aria-expanded', 'false');
    if (wasOpen) drawCaret();
    if (restoreFocus) sourceTag.focus({ preventScroll: true });
  }

  function positionQuickTags() {
    if (!pendingTag) return;
    const rect = sourceTag.getBoundingClientRect();
    const below = innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const raise = below < 200 && above > below;
    tagOptions.style.maxHeight = `${Math.min(270, Math.max(70, raise ? above : below))}px`;
    tagOptions.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - tagOptions.offsetWidth - 8))}px`;
    tagOptions.style.top = `${Math.max(8, raise ? rect.top - tagOptions.offsetHeight - 5 : rect.bottom + 5)}px`;
  }

  function openQuickTags() {
    if (pendingTag) {
      closeQuickTags(true);
      return;
    }
    const pane = panes.source;
    const { text } = session.documents.source;
    const cursor = pane.editing ? rawIndex(text, pane.editor.selectionEnd) : pane.caretAt ?? text.length;
    const position = Math.min(cursor, text.length);
    if (capture) cancelCapture();
    pendingTag = { position, text };
    pane.caretAt = position;
    caretSide = 'source';
    if (!pane.editing) revealPoint(pane, ...pointAtRaw(pane, position));
    drawCaret();
    tagOptions.hidden = false;
    sourceTag.setAttribute('aria-expanded', 'true');
    positionQuickTags();
    tagOptions.scrollTop = 0;
    tagOptions.querySelector('button').focus({ preventScroll: true });
  }

  function insertQuickTag(tag) {
    if (!pendingTag) return;
    const { text } = pendingTag;
    const pane = panes.source;
    const position = pane.editing ? rawIndex(text, pane.editor.selectionEnd) : pendingTag.position;
    closeQuickTags();
    const doc = session.documents.source;
    if (doc.text !== text) return;
    session.tags.push({ id: newId(), tag, source: model.pointAnchor(text, position), translation: null });
    pane.editing = false;
    pane.caretAt = position;
    doc.showTags = true;
    doc.plainView = false;
    render();
    panes.source.reader.focus({ preventScroll: true });
    getSelection().collapse(...pointAtRaw(panes.source, position));
    revealPoint(pane, ...pointAtRaw(pane, position));
    save(`Đã chèn ${tag}.`);
  }

  function visibleSelection() {
    if (dialog.open || selecting || tagOptions.contains(document.activeElement) ||
        Object.values(panes).some(pane => pane.tools.contains(document.activeElement))) return;
    for (const side of sides) {
      const pick = pickFromSelection(side, false);
      if (pick) {
        showPick(pick);
        return;
      }
    }
  }

  const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;

  function moveSelection(side, event) {
    const pane = panes[side];
    if (event.altKey) return;
    const selection = getSelection();
    let focus = offsetOf(pane, selection.focusNode, selection.focusOffset);
    const anchor = offsetOf(pane, selection.anchorNode, selection.anchorOffset);
    const control = event.ctrlKey || event.metaKey;
    if (control && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      selection.setBaseAndExtent(...domPoint(pane, 0), ...domPoint(pane, pane.length));
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (focus === null) {
        focus = 0;
        selection.collapse(...domPoint(pane, focus));
      }
      const backward = ['ArrowLeft', 'ArrowUp', 'Home'].includes(event.key);
      if (control && ['Home', 'End'].includes(event.key)) {
        selection.setBaseAndExtent(...domPoint(pane, event.shiftKey ? anchor ?? focus : (backward ? 0 : pane.length)),
          ...domPoint(pane, backward ? 0 : pane.length));
      } else if (control || !['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        const unit = ['Home', 'End'].includes(event.key) ? 'lineboundary' : control ? 'word' : 'line';
        selection.modify?.(event.shiftKey ? 'extend' : 'move', backward ? 'backward' : 'forward', unit);
      } else {
        let next = focus;
        const text = pane.reader.textContent;
        if (!event.shiftKey && anchor !== null && anchor !== focus) {
          next = backward ? Math.min(anchor, focus) : Math.max(anchor, focus);
        } else if ((backward && focus > 0) || (!backward && focus < text.length)) {
          const segments = graphemes?.segment(text);
          const segment = segments?.containing(backward ? focus - 1 : focus);
          next = segment ? segment.index + (backward ? 0 : segment.segment.length) : focus + (backward ? -1 : 1);
        }
        selection.setBaseAndExtent(...domPoint(pane, event.shiftKey ? anchor ?? focus : next), ...domPoint(pane, next));
      }
    } else {
      return;
    }
    const pick = pickFromSelection(side, true);
    if (pick) {
      revealPoint(pane, selection.focusNode, selection.focusOffset);
      showPick(pick);
    }
  }

  function updateWorkflow() {
    clearPick();
    $('workflow').hidden = !capture;
    if (capture?.kind === 'tag') {
      if (panes[capture.side].editing) {
        panes[capture.side].editing = false;
        renderPane(capture.side);
      }
      const target = sideShort[capture.side];
      $('workflow-title').textContent = 'Đặt vị trí sound tag';
      $('workflow-help').textContent = `Đặt con trỏ hoặc bôi đen đoạn trong ${target} rồi chọn “Dùng vị trí này”.`;
    }
    syncPanes();
    renderAnnotationDraft();
    drawCaret();
  }

  function renderAnnotationDraft() {
    const annotating = capture?.kind === 'annotation';
    const draft = $('annotation-draft');
    draft.hidden = !annotating;
    submitAnnotation.hidden = !annotating;
    for (const side of sides) {
      panes[side].section.toggleAttribute('data-target', annotating ? !capture.pair[side] : capture?.side === side);
    }
    if (!annotating) return;

    const editing = Boolean(capture.pair.id);
    const missing = sides.filter(side => !capture.pair[side]);
    $('workflow-title').textContent = editing ? 'Sửa chú thích' : 'Ghép chú thích';
    $('workflow-help').textContent = missing.length === 2 ? 'Bôi đen đoạn cần ghép ở mỗi bảng.'
      : missing.length === 1 ? `Bôi đen đoạn trong ${sideShort[missing[0]]}.` : 'Đã chọn đủ hai đoạn.';
    submitAnnotation.textContent = editing ? 'Lưu' : 'Thêm';
    submitAnnotation.disabled = missing.length > 0;
    for (const side of sides) {
      const current = capture.pair[side];
      const text = $(`draft-${side}`);
      text.textContent = current?.text ?? 'Chưa chọn đoạn';
      text.toggleAttribute('data-empty', !current);
      $(`clear-draft-${side}`).disabled = !current;
    }
  }

  function clearAnnotationPart(side) {
    if (capture?.kind !== 'annotation') return;
    capture.pair[side] = null;
    capture.liveSide = null;
    getSelection().removeAllRanges();
    renderAnnotationDraft();
    panes[side].reader.focus({ preventScroll: true });
    save();
  }

  function cancelCapture(persist = true) {
    const hadDraft = capture?.kind === 'annotation';
    capture = null;
    getSelection().removeAllRanges();
    updateWorkflow();
    if (persist && hadDraft) save();
  }

  function beginAnnotation() {
    if (capture?.kind === 'annotation') {
      cancelCapture();
      return;
    }
    if (sides.some(side => !session.documents[side].text.length)) {
      notice('Cần có văn bản ở cả hai bảng để ghép chú thích.');
      return;
    }
    startAnnotationDraft({});
  }

  function beginAnnotationEdit(id, clear = []) {
    const saved = session.annotations.find(pair => pair.id === id);
    if (!saved) return;
    const pair = { ...saved };
    for (const side of clear) pair[side] = null;
    startAnnotationDraft(pair);
    $('workflow').scrollIntoView({ block: 'start' });
  }

  function startAnnotationDraft(pair) {
    closeQuickTags();
    if (dialog.open) dialog.close();
    capture = { kind: 'annotation', pair, liveSide: null };
    for (const side of sides) {
      if (!panes[side].editing) continue;
      panes[side].editing = false;
      renderPane(side);
    }
    getSelection().removeAllRanges();
    updateWorkflow();
    save();
  }

  function beginTagReselect(pair, side) {
    dialog.close();
    capture = {
      kind: 'tag',
      side: side ?? 'source',
      next: side ? null : 'translation',
      pair: { ...pair },
    };
    getSelection().removeAllRanges();
    updateWorkflow();
  }

  function acceptTagPosition(pick) {
    if (capture?.kind !== 'tag' || !pick || pick.side !== capture.side) return;
    capture.pair[pick.side] = model.pointAnchor(session.documents[pick.side].text, pick.end);
    if (capture.next) {
      capture.side = capture.next;
      capture.next = null;
      getSelection().removeAllRanges();
      updateWorkflow();
      return;
    }
    editTag(capture.pair, capture);
  }

  function showDialog(title, ...contents) {
    closeQuickTags();
    clearPick();
    $('dialog-title').textContent = title;
    dialogBody.replaceChildren(...contents);
    if (!dialog.open) dialog.showModal();
    dialogBody.querySelector('[data-focus]')?.focus();
  }

  function excerpt(side, anchor, change, tag) {
    const box = node('section', undefined, 'excerpt');
    const title = node('h3', tag ? sideNames[side] : annotationLabels[side]);
    const content = node('p');
    if (tag) {
      const text = session.documents[side].text;
      content.append((!anchor.stale && anchor.at > anchor.before.length ? '…' : '') + anchor.before,
        node('code', tag), anchor.after + (!anchor.stale && anchor.at + anchor.after.length < text.length ? '…' : ''));
    } else {
      content.textContent = anchor.text;
    }
    box.append(title, content);
    if (anchor.stale) box.append(node('span', tag ? 'Cần chọn lại vị trí' : 'Cần chọn lại đoạn', 'stale'));
    if (change) box.append(change);
    return box;
  }

  function saveAnnotation() {
    if (capture?.kind !== 'annotation' || sides.some(side => !capture.pair[side])) return;
    const { pair } = capture;
    const id = pair.id ?? newId();
    if (pair.id) {
      const index = session.annotations.findIndex(item => item.id === id);
      if (index < 0) {
        cancelCapture();
        notice('Chú thích này đã bị xóa.');
        return;
      }
      session.annotations[index] = pair;
    } else {
      session.annotations.push({ ...pair, id });
      session.noteOrder.push(id);
    }
    revealNotePosition(session.noteOrder.indexOf(id) + 1);
    cancelCapture(false);
    render();
    save(pair.id ? 'Đã sửa cặp đoạn.' : 'Đã thêm cặp từ vào danh sách note.');
    const note = $(`note-entry-${id}`);
    note?.focus({ preventScroll: true });
    note?.scrollIntoView({ block: 'nearest' });
  }

  function openAnnotation(id) {
    const pair = session.annotations.find(item => item.id === id);
    if (!pair) return;
    const controls = actions();
    if (!session.noteOrder.includes(id)) controls.append(button('+ Thêm lại vào danh sách', () => {
      if (session.noteOrder.includes(id)) return;
      session.noteOrder.push(id);
      revealNotePosition(session.noteOrder.length);
      renderSidebar();
      save('Đã thêm lại chú thích vào danh sách note.');
      openAnnotation(id);
    }, 'primary'));
    controls.append(button('Chọn lại cả hai', () => beginAnnotationEdit(id, sides)), button('Xóa chú thích', () => {
      if (!window.confirm('Xóa chú thích này và mục tương ứng trong danh sách note?')) return;
      session.annotations = session.annotations.filter(item => item.id !== id);
      session.noteOrder = session.noteOrder.filter(item => item !== id);
      if (capture?.kind === 'annotation' && capture.pair.id === id) cancelCapture(false);
      dialog.close();
      render();
      save('Đã xóa chú thích.');
    }, 'danger'));
    showDialog('Chú thích', ...sides.map(side => excerpt(side, pair[side],
      button(`Chọn lại đoạn ${side === 'source' ? 'gốc' : 'dịch'}`, () => beginAnnotationEdit(id, [side])))), controls);
  }

  function editTag(pair, completed = null) {
    const anchoredSides = sides.filter(side => pair[side]);
    const paired = anchoredSides.length === 2;
    const field = node('label', 'Sound tag', 'field');
    const select = node('select');
    const hint = node('option', 'Chọn sound tag');
    hint.value = '';
    hint.disabled = true;
    select.append(hint);
    for (const tag of model.soundTags) {
      const option = node('option', tag);
      option.value = tag;
      select.append(option);
    }
    select.value = pair.tag ?? '';
    field.append(select);
    const previews = node('div', undefined, 'dialog-body');
    previews.style.padding = '0';
    const commit = button('Lưu sound tag', () => {
      const index = session.tags.findIndex(item => item.id === pair.id);
      if (index < 0 || !model.soundTags.includes(select.value)) return;
      session.tags[index] = { ...pair, tag: select.value };
      dialog.close();
      cancelCapture();
      render();
      save('Đã cập nhật sound tag.');
    }, 'primary');
    const controls = actions(commit);
    if (completed) {
      controls.append(button('Chọn lại vị trí vừa chọn', () => {
        dialog.close();
        capture = completed;
        capture.pair.tag = select.value || undefined;
        updateWorkflow();
      }));
    } else {
      if (paired) controls.append(button('Chọn lại cả hai', () => beginTagReselect({ ...pair, tag: select.value })));
      controls.append(button(paired ? 'Xóa cặp sound tag' : 'Xóa sound tag', () => {
          if (!window.confirm(paired ? 'Xóa sound tag này ở cả hai bản?' : 'Xóa sound tag này?')) return;
          session.tags = session.tags.filter(item => item.id !== pair.id);
          dialog.close();
          render();
          save('Đã xóa sound tag.');
        }, 'danger'));
    }

    function preview() {
      commit.disabled = !select.value;
      previews.replaceChildren(...anchoredSides.map(side => excerpt(side, pair[side], !completed ?
        button(`Đặt lại vị trí ${sideShort[side]}`, () => beginTagReselect({ ...pair, tag: select.value }, side)) :
        null, select.value || '│')));
    }
    select.addEventListener('change', preview);
    preview();
    showDialog(completed ? 'Xem trước vị trí sound tag' : 'Sửa sound tag', field, previews, controls);
  }

  function openMarker(element) {
    if (element.dataset.tag) {
      const pair = session.tags.find(item => item.id === element.dataset.tag);
      if (pair) editTag(pair);
      return;
    }
    const ids = element.dataset.note.split(' ');
    if (ids.length === 1) openAnnotation(ids[0]);
    else {
      const pairs = session.annotations.filter(pair => ids.includes(pair.id));
      showDialog('Chọn chú thích', ...pairs.map(annotationItem));
    }
  }

  function annotationItem(pair) {
    const item = node('button', undefined, 'library-item');
    item.type = 'button';
    item.append(node('strong', pair.source.text, 'library-item-text'), node('span', pair.translation.text, 'library-item-text'));
    item.addEventListener('click', () => openAnnotation(pair.id));
    if (isStale(pair)) item.append(node('span', 'Cần chọn lại', 'stale'));
    return item;
  }

  function normalizeLines(text) {
    return text.replace(/\r\n?/g, '\n');
  }

  function rawIndex(text, index) {
    let raw = index;
    for (const match of text.matchAll(/\r\n/g)) {
      if (match.index >= raw) break;
      raw++;
    }
    return raw;
  }

  function setEditing(side, editing, range = null) {
    const pane = panes[side];
    const { text } = session.documents[side];
    const position = pane.editing ? rawIndex(text, pane.editor.selectionEnd) : pane.caretAt ?? text.length;
    closeQuickTags();
    cancelCapture();
    pane.editing = editing;
    pane.caretAt = Math.min(position, text.length);
    caretSide = side;
    renderPane(side);
    syncPanes();

    if (editing) {
      const { start, end } = range ?? { start: pane.caretAt, end: pane.caretAt };
      pane.editor.focus({ preventScroll: true });
      pane.editor.setSelectionRange(normalizeLines(text.slice(0, start)).length, normalizeLines(text.slice(0, end)).length);
    } else if (!pane.reader.hidden) {
      pane.reader.focus({ preventScroll: true });
      getSelection().collapse(...pointAtRaw(pane, pane.caretAt));
      revealPoint(pane, ...pointAtRaw(pane, pane.caretAt));
    }
    drawCaret();
    save();
  }

  function bindEditor(side) {
    const { editor } = panes[side];
    let hint;
    let pasted;

    editor.addEventListener('paste', event => { pasted = event.clipboardData?.getData('text/plain'); });
    editor.addEventListener('beforeinput', event => {
      hint = { start: editor.selectionStart, end: editor.selectionEnd, type: event.inputType };
      if (event.inputType !== 'insertFromPaste') pasted = undefined;
    });
    editor.addEventListener('input', () => {
      const raw = session.documents[side].text;
      const edit = model.inferEdit(normalizeLines(raw), editor.value, hint);
      hint = undefined;
      if (edit) {
        const start = rawIndex(raw, edit.start);
        const end = rawIndex(raw, edit.end);
        let inserted = editor.value.slice(edit.start, edit.newEnd);
        if (pasted !== undefined && normalizeLines(pasted) === inserted) inserted = pasted;
        const next = raw.slice(0, start) + inserted + raw.slice(end);
        model.applyEdit(session, side, next, { start, end, newEnd: start + inserted.length });
        closeQuickTags();
        updateDocumentControls(side);
        renderSidebar();
        save();
      }
      pasted = undefined;
    });
  }

  function eraseDocument(side) {
    deleteDocumentRange(side, 0, session.documents[side].text.length, true);
  }

  function deleteDocumentRange(side, start, end, eraseAll = false) {
    const originalSession = session;
    const doc = session.documents[side];
    const { text } = doc;
    const nextText = text.slice(0, start) + text.slice(end);
    const records = [...session.annotations, ...session.tags].filter(pair => pair[side] && !pair[side].stale);
    const backups = new Map(records.map(pair => [pair.id, { before: { ...pair[side] } }]));

    closeQuickTags();
    cancelCapture();
    model.applyEdit(session, side, nextText, { start, end, newEnd: start });
    for (const pair of records) {
      if (!nextText.length && !pair[side].stale) pair[side] = { ...pair[side], stale: true };
      backups.get(pair.id).after = pair[side];
    }
    const pane = panes[side];
    pane.caretAt = eraseAll ? null : start;
    render();
    if (pane.editing) pane.editor.focus({ preventScroll: true });
    else if (!eraseAll) {
      if (pane.reader.hidden) pane.empty.focus({ preventScroll: true });
      else {
        pane.reader.focus({ preventScroll: true });
        getSelection().collapse(...pointAtRaw(pane, start));
      }
    }
    const message = eraseAll ? `Đã xóa hết ${sideShort[side]}.` : 'Đã xóa đoạn đã chọn.';
    save(message, () => {
      if (session !== originalSession || doc.text !== nextText) {
        notice('Văn bản đã thay đổi sau khi xóa.');
        return;
      }
      const restorable = [...session.annotations, ...session.tags].filter(pair => backups.get(pair.id)?.after === pair[side]);
      model.applyEdit(session, side, text, { start, end: start, newEnd: end });
      for (const pair of restorable) pair[side] = backups.get(pair.id).before;
      render();
      save('Đã khôi phục văn bản vừa xóa.');
    });
  }

  function pasteRange(side) {
    const pane = panes[side];
    const { text } = session.documents[side];
    if (pane.editing) return { start: rawIndex(text, pane.editor.selectionStart), end: rawIndex(text, pane.editor.selectionEnd) };
    const pick = pickFromSelection(side, true);
    const end = Math.min(pane.caretAt ?? text.length, text.length);
    return pick ? { start: pick.start, end: pick.end } : { start: end, end };
  }

  function pasteText(side, inserted, { start, end }) {
    if (!inserted) {
      notice('Clipboard chưa có văn bản để dán.');
      return;
    }
    const { text } = session.documents[side];
    const next = text.slice(0, start) + inserted + text.slice(end);
    const newEnd = start + inserted.length;
    closeQuickTags();
    cancelCapture();
    model.applyEdit(session, side, next, { start, end, newEnd });
    const pane = panes[side];
    pane.caretAt = newEnd;
    caretSide = side;
    render();
    save(`Đã dán vào ${sideShort[side]}.`);
    if (pane.editing) {
      pane.editor.focus({ preventScroll: true });
      const offset = normalizeLines(next.slice(0, newEnd)).length;
      pane.editor.setSelectionRange(offset, offset);
    } else {
      pane.reader.focus({ preventScroll: true });
      getSelection().collapse(...pointAtRaw(pane, newEnd));
    }
  }

  async function pasteClipboard(side, range) {
    const doc = session.documents[side];
    const original = doc.text;
    const isCurrent = () => session.documents[side] === doc && doc.text === original && !dialog.open;
    let inserted;
    try {
      inserted = await navigator.clipboard.readText();
    } catch {
      if (isCurrent()) {
        setEditing(side, true, range);
        notice('Nhấn Ctrl+V để dán vào bảng đang sửa.');
      }
      return;
    }
    if (isCurrent()) pasteText(side, inserted, range);
    else notice('Văn bản đã thay đổi. Hãy dán lại vào vị trí bạn chọn.');
  }

  async function utf8(file) {
    return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  }

  async function importText(side, file) {
    if (!file) return;
    const target = openedProject;
    try {
      if (!/\.txt$/i.test(file.name)) throw new Error('Chọn tệp có đuôi .txt.');
      const text = await utf8(file);
      if (target !== openedProject) {
        notice('Đã đổi dự án. Hãy mở lại tệp trong dự án cần nhập.');
        return;
      }
      const current = session.documents[side].text;
      if (current === text) return;
      if (current && !window.confirm(`Thay nội dung ${sideShort[side]} bằng tệp đã chọn?`)) return;
      cancelCapture();
      model.applyEdit(session, side, text);
      render();
      panes[side].reader.scrollTop = 0;
      panes[side].editor.scrollTop = 0;
      panes[side].caretAt = null;
      save('Đã mở văn bản UTF-8.');
    } catch (error) {
      notice(error instanceof TypeError ? 'Tệp .txt cần được mã hóa UTF-8.' : error.message || 'Không đọc được tệp .txt.');
    }
  }

  function exportJson() {
    syncProjectsBeforeSwitch();
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = node('a');
    link.href = url;
    link.download = 'doi-chieu-minimax.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice(workspace.trash.length ? 'Đã xuất tất cả dự án, bao gồm Thùng rác.' : 'Đã xuất bản sao lưu các dự án.');
  }

  async function importJson(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const target = openedProject;
    let restored;
    let restoreAll;
    try {
      const payload = JSON.parse(await utf8(file));
      restoreAll = payload?.kind === model.workspaceKind;
      restored = restoreAll ? model.validateWorkspace(payload) : model.validate(payload);
    } catch (error) {
      const reason = error instanceof SyntaxError || error instanceof TypeError ? 'Cần tệp JSON hợp lệ, mã hóa UTF-8.' : error.message;
      notice(`Không thể nhập bản sao lưu. ${reason}`);
      return;
    }
    if (!restoreAll && target !== openedProject) {
      notice('Đã đổi dự án. Hãy nhập lại bản sao lưu vào dự án cần khôi phục.');
      return;
    }
    const summary = restoreAll
      ? `Bản sao lưu có ${restored.projects.length} dự án và ${restored.trash.length} dự án trong Thùng rác. Khôi phục sẽ thay thế cả danh sách dự án và Thùng rác trên thiết bị này.`
      : target ? `Bản sao lưu cũ có ${restored.noteOrder.length} note. Khôi phục sẽ thay nội dung dự án “${target.name}”.`
        : 'Khôi phục bản sao lưu này vào một dự án mới.';
    showDialog('Khôi phục từ JSON', node('p', summary),
      actions(button(restoreAll ? 'Khôi phục các dự án' : 'Khôi phục dự án', () => {
        if (restoreAll) {
          workspace = restored;
          pendingProjects.clear();
          showProject(workspace.projects.find(project => project.id === workspace.activeId));
        } else if (!target) {
          const project = newProject('Dự án đã nhập', restored);
          workspace.projects.push(project);
          showProject(project);
        } else {
          target.session = restored;
          target.draft = null;
          target.editors = [];
          showProject(target);
        }
        save('Đã khôi phục từ JSON.', null, { activate: true, replace: restoreAll });
      }, 'primary'), button('Hủy', () => dialog.close())));
  }

  async function copyDocument(side) {
    const text = model.copyText(session, side);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const temporary = node('textarea');
      temporary.value = text;
      temporary.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
      const previous = document.activeElement;
      const setPlainText = event => {
        if (!event.clipboardData) return;
        event.clipboardData.setData('text/plain', text);
        event.preventDefault();
      };
      document.body.append(temporary);
      temporary.select();
      document.addEventListener('copy', setPlainText);
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { /* Try manual copy below. */ }
      document.removeEventListener('copy', setPlainText);
      temporary.remove();
      previous?.focus();
      if (!copied) {
        const manual = node('textarea');
        manual.readOnly = true;
        manual.value = text;
        manual.setAttribute('aria-label', 'Văn bản để sao chép');
        showDialog('Sao chép văn bản', node('p', 'Dùng Ctrl+C hoặc ⌘C để sao chép văn bản đã chọn.'), manual);
        manual.select();
        return;
      }
    }
    notice(`Đã sao chép ${sideShort[side]}.`);
  }

  for (const side of sides) {
    const pane = panes[side];
    bindEditor(side);
    pane.edit.addEventListener('click', () => setEditing(side, !pane.editing));
    pane.erase.addEventListener('click', () => eraseDocument(side));
    for (const control of pane.section.querySelectorAll('[data-command="paste"]')) {
      let pointerRange;
      control.addEventListener('pointerdown', () => { pointerRange = pasteRange(side); });
      control.addEventListener('click', event => {
        const range = (event.detail > 0 && pointerRange) || pasteRange(side);
        pointerRange = null;
        pasteClipboard(side, range);
      });
    }
    pane.section.addEventListener('paste', event => {
      if (!event.clipboardData || !event.target.closest('.reader, .empty-reader')) return;
      event.preventDefault();
      pasteText(side, event.clipboardData.getData('text/plain'), pasteRange(side));
    });
    pane.section.querySelector('[data-command="file"]').addEventListener('click', () => pane.file.click());
    pane.section.querySelector('[data-command="copy"]').addEventListener('click', () => copyDocument(side));
    pane.file.addEventListener('change', () => {
      importText(side, pane.file.files[0]);
      pane.file.value = '';
    });
    pane.section.addEventListener('dragover', event => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      pane.section.setAttribute('data-drop', '');
    });
    pane.section.addEventListener('dragleave', event => {
      if (!pane.section.contains(event.relatedTarget)) pane.section.removeAttribute('data-drop');
    });
    pane.section.addEventListener('drop', event => {
      pane.section.removeAttribute('data-drop');
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      const files = event.dataTransfer.files;
      if (files.length !== 1) notice('Hãy thả từng tệp .txt vào bảng cần nhập.');
      else importText(side, files[0]);
    });
    pane.toggle.addEventListener('change', () => {
      clearPick();
      session.documents[side].showTags = pane.toggle.checked;
      renderPane(side);
      syncPanes();
      drawCaret();
      save();
    });
    pane.plain.addEventListener('click', () => {
      const doc = session.documents[side];
      doc.plainView = !doc.plainView;
      clearPick();
      renderPane(side);
      syncPanes();
      drawCaret();
      save();
    });
    pane.tools.addEventListener('mousedown', event => event.preventDefault());
    pane.reader.addEventListener('scroll', () => {
      if (activePick?.side === side) placeTools(activePick);
      if (pendingTag || capture?.kind === 'tag') drawCaret();
    }, { passive: true });
    pane.reader.addEventListener('pointerdown', () => { selecting = true; });
    pane.reader.addEventListener('click', event => {
      const pick = pickFromSelection(side, false);
      if (pick) {
        showPick(pick);
        return;
      }
      const mark = event.target.closest('[data-note], [data-tag]');
      const choosing = capture || (pendingTag && side === 'source');
      setCaret(side, event, !mark || choosing);
      if (mark && !choosing) openMarker(mark);
    });
    pane.reader.addEventListener('keydown', event => {
      const mark = event.target.closest('[data-note], [data-tag]');
      if (event.key === 'Delete' || event.key === 'Backspace') {
        const pick = pickFromSelection(side, false);
        if (pick && pick.start !== pick.end) {
          event.preventDefault();
          deleteDocumentRange(side, pick.start, pick.end);
        }
        return;
      }
      if (event.key === 'Tab' && !event.shiftKey && !pane.tools.hidden) {
        event.preventDefault();
        pane.tools.querySelector('button')?.focus();
        return;
      }
      if (mark && ['Enter', ' '].includes(event.key)) {
        event.preventDefault();
        if (capture || (pendingTag && side === 'source')) {
          getSelection().selectAllChildren(mark);
          showPick(pickFromSelection(side, true));
        } else {
          openMarker(mark);
        }
      } else {
        moveSelection(side, event);
      }
    });
  }

  document.addEventListener('selectionchange', () => {
    cancelAnimationFrame(selectionFrame);
    selectionFrame = requestAnimationFrame(visibleSelection);
  });
  document.addEventListener('pointerup', () => {
    selecting = false;
    visibleSelection();
  });
  document.addEventListener('pointercancel', () => { selecting = false; });
  document.addEventListener('pointerdown', event => {
    if (capture?.kind === 'annotation') capture.liveSide = null;
    if (pendingTag && !tagOptions.contains(event.target) && !sourceTag.contains(event.target) &&
        !panes.source.reader.contains(event.target) && event.target !== panes.source.editor) closeQuickTags();
    if (!event.target.closest('.reader, .selection-tools, #tag-options')) clearPick();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || dialog.open) return;
    if (pendingTag) {
      closeQuickTags(true);
      return;
    }
    const pane = activePick && panes[activePick.side];
    if (pane?.tools.contains(document.activeElement)) pane.reader.focus({ preventScroll: true });
    if (capture) cancelCapture();
    else if (document.body.hasAttribute('data-full-view')) {
      setFullView(false);
      fullView.focus({ preventScroll: true });
    } else clearPick();
  });
  window.addEventListener('scroll', () => {
    if (activePick) placeTools(activePick);
    positionQuickTags();
  }, { passive: true });
  window.addEventListener('resize', refreshReadingLayout);
  for (const event of ['pointerover', 'pointerout', 'focusin', 'focusout']) {
    $('workspace').addEventListener(event, emphasizePair);
  }

  $('cancel-workflow').addEventListener('click', () => cancelCapture());
  fullView.addEventListener('click', () => setFullView(!document.body.hasAttribute('data-full-view')));
  startAnnotation.addEventListener('click', beginAnnotation);
  $('empty-create').addEventListener('click', () => {
    if (capture?.kind !== 'annotation') beginAnnotation();
    (capture ? $('workflow') : $('workspace')).scrollIntoView({ block: 'start' });
  });
  submitAnnotation.addEventListener('click', saveAnnotation);
  for (const side of sides) $(`clear-draft-${side}`).addEventListener('click', () => clearAnnotationPart(side));
  $('close-dialog').addEventListener('click', () => dialog.close());
  $('project-form').addEventListener('submit', createProject);
  $('empty-trash').addEventListener('click', () => confirmPurge());
  for (const control of noteModeButtons) {
    control.addEventListener('click', () => {
      const mode = control.dataset.noteMode;
      if (!model.noteModes.includes(mode) || openedProject.noteView.mode === mode) return;
      openedProject.noteView.mode = mode;
      renderSidebar();
      save();
    });
  }
  noteSize.addEventListener('change', () => {
    if (!model.noteSizes.includes(noteSize.value)) return;
    openedProject.noteView.size = noteSize.value;
    renderSidebar();
    save();
  });
  $('note-prev').addEventListener('click', () => openNotePage(openedProject.noteView.page - 1, 'note-prev'));
  $('note-next').addEventListener('click', () => openNotePage(openedProject.noteView.page + 1, 'note-next'));
  noteList.addEventListener('scroll', rememberNoteScroll, { passive: true });
  window.addEventListener('pagehide', () => {
    if (noteScrollTimer !== undefined) save();
  });
  sourceTag.addEventListener('click', openQuickTags);
  tagOptions.append(...model.soundTags.map(tag => button(tag, () => insertQuickTag(tag), 'plain')));
  tagOptions.addEventListener('keydown', event => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const options = [...tagOptions.querySelectorAll('button')];
    const current = options.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
      : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next].focus();
  });
  $('export').addEventListener('click', exportJson);
  $('import').addEventListener('click', () => $('json-file').click());
  $('json-file').addEventListener('change', importJson);
  $('sample').addEventListener('click', () => {
    if (sides.some(side => session.documents[side].text || session.annotations.length || session.tags.length) &&
        !window.confirm('Thay hai bản văn hiện tại bằng văn bản mẫu?')) return;
    cancelCapture();
    for (const side of sides) model.applyEdit(session, side, sample[side]);
    render();
    save('Đã nạp hai bản văn mẫu.');
  });

  projectsPanel.open = !narrowLayout.matches;
  narrowLayout.addEventListener('change', () => {
    if (!narrowLayout.matches || !openedProject) projectsPanel.open = true;
    else if (!projectsPanel.contains(document.activeElement)) projectsPanel.open = false;
  });

  restore();
})();
