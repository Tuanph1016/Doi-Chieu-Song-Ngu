(function () {
  'use strict';

  const sides = ['source', 'translation'];
  const workspaceKind = 'minimax-projects';
  const noteModes = ['scroll', 'pages'];
  const noteSizes = ['very-small', 'small', 'medium', 'default'];
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const index = value => Number.isSafeInteger(value) && value >= 0;
  const idPattern = /^[a-zA-Z0-9_-]{1,80}$/;
  const require = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const soundTags = [
    '(laughs)', '(chuckle)', '(coughs)', '(clear-throat)', '(groans)', '(breath)',
    '(pant)', '(inhale)', '(exhale)', '(gasps)', '(sniffs)', '(sighs)', '(snorts)',
    '(burps)', '(lip-smacking)', '(humming)', '(hissing)', '(emm)', '(sneezes)',
  ];

  function createSession() {
    return {
      version: 1,
      documents: {
        source: { text: '', showTags: true, plainView: false },
        translation: { text: '', showTags: true, plainView: false },
      },
      annotations: [],
      tags: [],
      noteOrder: [],
    };
  }

  function createNoteView() {
    return { mode: 'scroll', size: 'default', page: 1, scrollTop: 0 };
  }

  function rangeAnchor(text, start, end) {
    return { start, end, text: text.slice(start, end), stale: false };
  }

  function pointAnchor(text, at) {
    const before = text.slice(Math.max(0, at - 32), at).replace(/^[\uDC00-\uDFFF]/u, '');
    const after = text.slice(at, at + 32).replace(/[\uD800-\uDBFF]$/u, '');
    return { at, before, after, stale: false };
  }

  function inferEdit(before, after, hint) {
    if (before === after) return null;

    const delta = after.length - before.length;
    if (hint && !['historyUndo', 'historyRedo', 'insertTranspose'].includes(hint.type)) {
      let { start, end } = hint;
      if (start === end && delta < 0 && hint.type.startsWith('delete')) {
        if (hint.type.endsWith('Backward')) start += delta;
        if (hint.type.endsWith('Forward')) end -= delta;
      }
      const newEnd = end + delta;
      if (start >= 0 && end <= before.length && newEnd >= start &&
          before.slice(0, start) === after.slice(0, start) &&
          before.slice(end) === after.slice(newEnd)) {
        return { start, end, newEnd };
      }
    }

    const limit = Math.min(before.length, after.length);
    let prefix = 0;
    let suffix = 0;
    while (prefix < limit && before[prefix] === after[prefix]) prefix++;
    while (suffix < limit && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;

    // If repeated text permits several edit locations, keep only the unchanged parts common to all.
    const retained = Math.min(limit, prefix + suffix);
    const start = retained - suffix;
    const end = before.length - (retained - prefix);
    return { start, end, newEnd: end + delta };
  }

  function applyEdit(session, side, nextText, edit) {
    const doc = session.documents[side];
    if (doc.text === nextText) return;
    const { start, end, newEnd } = edit ?? inferEdit(doc.text, nextText);
    const shift = newEnd - end;

    for (const annotation of session.annotations) {
      const anchor = annotation[side];
      if (anchor.stale || start >= anchor.end) continue;
      if (end <= anchor.start) {
        anchor.start += shift;
        anchor.end += shift;
      } else {
        anchor.stale = true;
      }
    }

    for (const pair of session.tags) {
      const anchor = pair[side];
      if (!anchor || anchor.stale) continue;
      // A position follows the preceding character. Position zero is the document start.
      if (start < anchor.at && anchor.at <= end) {
        anchor.stale = true;
      } else {
        const at = end < anchor.at ? anchor.at + shift : anchor.at;
        pair[side] = pointAnchor(nextText, at);
      }
    }

    doc.text = nextText;
  }

  function visibleTags(session, side) {
    const { showTags, plainView } = session.documents[side];
    if (!showTags || plainView) return [];
    return session.tags.filter(pair => pair[side] && !pair[side].stale).sort((a, b) => a[side].at - b[side].at);
  }

  function copyText(session, side) {
    const { text } = session.documents[side];
    const parts = [];
    let offset = 0;
    for (const pair of visibleTags(session, side)) {
      const at = pair[side].at;
      parts.push(text.slice(offset, at), pair.tag);
      offset = at;
    }
    parts.push(text.slice(offset));
    return parts.join('');
  }

  function moveNote(order, id, position) {
    const from = order.indexOf(id);
    if (from < 0 || !Number.isInteger(position) || position < 1 || position > order.length) return false;
    if (from === position - 1) return false;
    order.splice(from, 1);
    order.splice(position - 1, 0, id);
    return true;
  }

  function validateRange(anchor, text) {
    require(object(anchor) && index(anchor.start) && index(anchor.end) && anchor.end > anchor.start &&
      typeof anchor.text === 'string' && anchor.text.length === anchor.end - anchor.start &&
      typeof anchor.stale === 'boolean' &&
      (anchor.stale || (anchor.end <= text.length && text.slice(anchor.start, anchor.end) === anchor.text)),
      'Vị trí hoặc trích đoạn của chú thích không hợp lệ.');
    return { start: anchor.start, end: anchor.end, text: anchor.text, stale: anchor.stale };
  }

  function validate(data) {
    require(object(data) && data.version === 1, 'Phiên bản bản sao lưu không được hỗ trợ.');
    require(object(data.documents), 'Thiếu hai bản văn.');
    require(Array.isArray(data.annotations) && Array.isArray(data.tags) && Array.isArray(data.noteOrder),
      'Thiếu dữ liệu chú thích, sound tag hoặc thứ tự note.');

    const session = createSession();
    for (const side of sides) {
      const doc = data.documents[side];
      require(object(doc) && typeof doc.text === 'string' && typeof doc.showTags === 'boolean' &&
        (doc.plainView === undefined || typeof doc.plainView === 'boolean'),
        'Bản văn hoặc chế độ hiển thị không hợp lệ.');
      session.documents[side] = { text: doc.text, showTags: doc.showTags, plainView: doc.plainView ?? false };
    }

    const ids = new Set();
    function idOf(pair) {
      require(object(pair) && typeof pair.id === 'string' && idPattern.test(pair.id) && !ids.has(pair.id),
        'Mã chú thích hoặc sound tag không hợp lệ hay bị trùng.');
      ids.add(pair.id);
      return pair.id;
    }

    for (const pair of data.annotations) {
      const clean = { id: idOf(pair) };
      for (const side of sides) {
        clean[side] = validateRange(pair[side], session.documents[side].text);
      }
      session.annotations.push(clean);
    }

    for (const pair of data.tags) {
      const clean = { id: idOf(pair), tag: pair.tag };
      require(soundTags.includes(pair.tag), 'Có sound tag ngoài danh sách hỗ trợ.');
      for (const side of sides) {
        const anchor = pair[side];
        if (anchor === null) {
          clean[side] = null;
          continue;
        }
        const { text } = session.documents[side];
        require(object(anchor) && index(anchor.at) && typeof anchor.before === 'string' && anchor.before.length <= 32 &&
          typeof anchor.after === 'string' && anchor.after.length <= 32 && typeof anchor.stale === 'boolean' &&
          (anchor.stale || anchor.at <= text.length), 'Vị trí sound tag không hợp lệ.');
        clean[side] = anchor.stale ? { at: anchor.at, before: anchor.before, after: anchor.after, stale: true }
          : pointAnchor(text, anchor.at);
      }
      require(sides.some(side => clean[side]), 'Sound tag cần có ít nhất một vị trí.');
      session.tags.push(clean);
    }

    const annotationIds = new Set(session.annotations.map(pair => pair.id));
    const ordered = new Set();
    for (const id of data.noteOrder) {
      require(annotationIds.has(id) && !ordered.has(id), 'Thứ tự note chứa mục trùng hoặc không tồn tại.');
      ordered.add(id);
      session.noteOrder.push(id);
    }
    return session;
  }

  function validateWorkspace(data) {
    require(object(data) && data.kind === workspaceKind && data.version === 1 &&
      Array.isArray(data.projects) && (data.trash === undefined || Array.isArray(data.trash)),
      'Bản sao lưu dự án không hợp lệ.');
    const ids = new Set();
    function validateProject(project) {
      require(object(project) && typeof project.id === 'string' && idPattern.test(project.id) && !ids.has(project.id),
        'Mã dự án không hợp lệ hoặc bị trùng.');
      require(typeof project.name === 'string' && project.name.trim() && project.name.length <= 80,
        'Tên dự án không hợp lệ.');
      ids.add(project.id);
      const session = validate(project.session);
      let draft = null;
      if (project.draft != null) {
        require(object(project.draft), 'Chú thích đang soạn không hợp lệ.');
        draft = {};
        if (project.draft.id !== undefined) {
          require(session.annotations.some(pair => pair.id === project.draft.id), 'Chú thích đang sửa không tồn tại.');
          draft.id = project.draft.id;
        }
        for (const side of sides) {
          const anchor = project.draft[side];
          draft[side] = anchor == null ? null : validateRange(anchor, session.documents[side].text);
        }
      }
      const editors = project.editors ?? [];
      require(Array.isArray(editors) && editors.every(side => sides.includes(side)) && new Set(editors).size === editors.length,
        'Trạng thái sửa văn bản không hợp lệ.');
      const noteView = project.noteView ?? createNoteView();
      require(object(noteView) && noteModes.includes(noteView.mode) && noteSizes.includes(noteView.size) &&
        index(noteView.page) && noteView.page >= 1 && Number.isFinite(noteView.scrollTop) && noteView.scrollTop >= 0,
        'Chế độ hiển thị note không hợp lệ.');
      const { mode, size, page, scrollTop } = noteView;
      return { id: project.id, name: project.name.trim(), session, draft, editors: [...editors],
        noteView: { mode, size, page, scrollTop } };
    }
    const projects = data.projects.map(validateProject);
    require(projects.length ? ids.has(data.activeId) : data.activeId === null && Array.isArray(data.trash),
      'Dự án đang mở không tồn tại.');
    // Older backups have no trash. A project ID must be unique across both lists.
    const trash = (data.trash ?? []).map(entry => {
      require(object(entry) && index(entry.deletedAt) && entry.deletedAt <= 8640000000000000 &&
        index(entry.position), 'Dữ liệu trong Thùng rác không hợp lệ.');
      return { project: validateProject(entry.project), deletedAt: entry.deletedAt, position: entry.position };
    });
    return { kind: workspaceKind, version: 1, activeId: data.activeId, projects, trash };
  }

  const model = { sides, soundTags, createSession, rangeAnchor, pointAnchor, inferEdit, applyEdit, visibleTags,
    copyText, moveNote, validate, workspaceKind, validateWorkspace, createNoteView, noteModes, noteSizes };
  if (typeof module === 'object' && module.exports) module.exports = model;
  else window.MiniMaxModel = model;
})();
