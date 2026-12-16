(() => {
  "use strict";

  const storageKey = "kakera-notes-v1";
  const colors = ["paper", "peach", "lemon", "mint", "sky", "lilac"];
  const views = {
    notes: { title: "メモ", emptyTitle: "ここからメモを作成", emptyDescription: "思いついたことを、気軽に書き留めましょう。" },
    archive: { title: "アーカイブ", emptyTitle: "アーカイブは空です", emptyDescription: "残しておきたいメモを、ここにしまえます。" },
    trash: { title: "ゴミ箱", emptyTitle: "ゴミ箱は空です", emptyDescription: "削除したメモはここに表示されます。" }
  };
  const searchInput = document.querySelector("#search-input");
  const clearSearch = document.querySelector("#clear-search");
  const notesGrid = document.querySelector("#notes-grid");
  const emptyState = document.querySelector("#empty-state");
  const appStatus = document.querySelector("#app-status");
  const editorDialog = document.querySelector("#editor-dialog");
  const noteForm = document.querySelector("#note-form");
  const noteTitle = document.querySelector("#note-title");
  const noteBody = document.querySelector("#note-body");
  const checklistPanel = document.querySelector("#checklist-panel");
  const checklistRows = document.querySelector("#checklist-rows");
  const typeToggle = document.querySelector("#type-toggle");
  const editorHeading = document.querySelector("#editor-heading");
  const noteCount = document.querySelector("#note-count");
  let notes = loadNotes();
  let activeView = "notes";
  let editorType = "text";
  let editorColor = "paper";
  let editingId = null;

  function showStatus(message) {
    appStatus.textContent = message;
  }

  function isValidNote(note) {
    return note
      && typeof note.id === "string"
      && typeof note.title === "string"
      && typeof note.type === "string"
      && (note.type === "text" || note.type === "checklist")
      && typeof note.color === "string"
      && Array.isArray(note.items)
      && note.items.every((item) => item
        && typeof item.text === "string"
        && typeof item.checked === "boolean");
  }

  function loadNotes() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new TypeError("Saved notes must be an array.");
      const validNotes = parsed.filter(isValidNote);
      if (validNotes.length !== parsed.length) showStatus("一部のメモを読み込めませんでした。");
      return validNotes.map((note) => ({
        ...note,
        color: colors.includes(note.color) ? note.color : "paper",
        body: typeof note.body === "string" ? note.body : "",
        pinned: Boolean(note.pinned),
        archived: Boolean(note.archived),
        trashed: Boolean(note.trashed),
        updatedAt: Number.isFinite(note.updatedAt) ? note.updatedAt : Date.now()
      }));
    } catch (error) {
      console.error("Could not load notes from local storage.", error);
      showStatus("保存されたメモを読み込めませんでした。ブラウザーの保存領域を確認してください。");
      return [];
    }
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(notes));
      return true;
    } catch (error) {
      console.error("Could not save notes to local storage.", error);
      showStatus("メモを保存できませんでした。ブラウザーの保存領域を確認してください。");
      return false;
    }
  }

  function makeId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function noteMatches(note, query) {
    if (!query) return true;
    const text = [
      note.title,
      note.body,
      ...note.items.map((item) => item.text)
    ].join(" ").toLocaleLowerCase();
    return text.includes(query.toLocaleLowerCase());
  }

  function notesForView() {
    const query = searchInput.value.trim();
    return notes
      .filter((note) => {
        if (activeView === "trash") return note.trashed;
        if (activeView === "archive") return note.archived && !note.trashed;
        return !note.archived && !note.trashed;
      })
      .filter((note) => noteMatches(note, query))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }

  function makeActionButton(text, action, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.dataset.action = action;
    button.setAttribute("aria-label", label);
    return button;
  }

  function makeChecklistItem(item, note) {
    const row = document.createElement("li");
    row.className = `checklist-item${item.checked ? " is-checked" : ""}`;
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = item.checked;
    checkbox.disabled = note.trashed;
    checkbox.setAttribute("aria-label", `${item.text || "チェック項目"}を${item.checked ? "未完了" : "完了"}にする`);
    checkbox.addEventListener("change", () => {
      item.checked = checkbox.checked;
      note.updatedAt = Date.now();
      if (persist()) render();
    });
    const text = document.createElement("span");
    text.textContent = item.text || "（空の項目）";
    row.append(checkbox, text);
    return row;
  }

  function makeNoteCard(note) {
    const card = document.createElement("article");
    card.className = "note-card";
    card.dataset.color = note.color;
    card.dataset.noteId = note.id;

    const content = document.createElement("div");
    content.className = "note-card-content";
    const heading = document.createElement("div");
    heading.className = "note-card-heading";
    const title = document.createElement("h2");
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "note-title-button";
    editButton.textContent = note.title || "無題のメモ";
    editButton.setAttribute("aria-label", `${note.title || "無題のメモ"}を編集`);
    editButton.addEventListener("click", () => openEditor(note.id));
    title.append(editButton);
    heading.append(title);

    if (!note.trashed) {
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = `pin-button${note.pinned ? " is-pinned" : ""}`;
      pin.textContent = note.pinned ? "◆" : "◇";
      pin.setAttribute("aria-label", note.pinned ? "固定を解除" : "メモを固定");
      pin.dataset.action = "pin";
      heading.append(pin);
    }
    content.append(heading);

    if (note.type === "checklist") {
      const list = document.createElement("ul");
      list.className = "checklist";
      note.items.forEach((item) => list.append(makeChecklistItem(item, note)));
      content.append(list);
    } else if (note.body) {
      const body = document.createElement("p");
      body.className = "note-body";
      body.textContent = note.body;
      content.append(body);
    }

    content.addEventListener("click", (event) => {
      if (event.target.closest("button, input")) return;
      openEditor(note.id);
    });
    card.append(content);

    const actions = document.createElement("div");
    actions.className = "note-actions";
    if (activeView === "trash") {
      actions.append(
        makeActionButton("復元", "restore", "メモを復元"),
        makeActionButton("完全削除", "delete", "メモを完全に削除")
      );
    } else {
      actions.append(makeActionButton(
        activeView === "archive" ? "戻す" : "しまう",
        "archive",
        activeView === "archive" ? "アーカイブから戻す" : "アーカイブに移動"
      ));
      actions.append(makeActionButton("削除", "trash", "ゴミ箱に移動"));
    }
    actions.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (button) handleCardAction(note.id, button.dataset.action);
    });
    card.append(actions);
    return card;
  }

  function render() {
    const view = views[activeView];
    const visibleNotes = notesForView();
    document.querySelector("#view-title").textContent = view.title;
    document.querySelector("#empty-title").textContent = searchInput.value.trim() ? "見つかりませんでした" : view.emptyTitle;
    document.querySelector("#empty-description").textContent = searchInput.value.trim()
      ? "別の言葉で検索してみてください。"
      : view.emptyDescription;
    noteCount.textContent = `${visibleNotes.length} 件`;
    notesGrid.replaceChildren(...visibleNotes.map(makeNoteCard));
    const hasNotes = visibleNotes.length > 0;
    notesGrid.hidden = !hasNotes;
    emptyState.hidden = hasNotes;
    document.querySelector("#compose-trigger").hidden = activeView !== "notes";
    document.querySelectorAll(".nav-item").forEach((item) => {
      const isActive = item.dataset.view === activeView;
      item.classList.toggle("is-active", isActive);
      item.setAttribute("aria-current", isActive ? "page" : "false");
    });
  }

  function updateColorSelection() {
    document.querySelectorAll(".color-swatch").forEach((swatch) => {
      const selected = swatch.dataset.color === editorColor;
      swatch.classList.toggle("is-selected", selected);
      swatch.setAttribute("aria-pressed", String(selected));
    });
  }

  function renderChecklistEditor(items) {
    checklistRows.replaceChildren();
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "check-edit-row";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(item.checked);
      checkbox.setAttribute("aria-label", "項目を完了にする");
      const input = document.createElement("input");
      input.type = "text";
      input.maxLength = 500;
      input.value = item.text || "";
      input.placeholder = "項目";
      input.setAttribute("aria-label", "チェック項目");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-item";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "項目を削除");
      remove.addEventListener("click", () => row.remove());
      row.append(checkbox, input, remove);
      checklistRows.append(row);
    });
  }

  function readChecklistEditor() {
    return [...checklistRows.querySelectorAll(".check-edit-row")].map((row) => ({
      text: row.querySelector('input[type="text"]').value.trim(),
      checked: row.querySelector('input[type="checkbox"]').checked
    })).filter((item) => item.text);
  }

  function setEditorType(type) {
    editorType = type;
    const isChecklist = type === "checklist";
    noteBody.hidden = isChecklist;
    checklistPanel.hidden = !isChecklist;
    typeToggle.setAttribute("aria-label", isChecklist ? "テキストメモに切り替え" : "チェックリストに切り替え");
    typeToggle.textContent = isChecklist ? "▤" : "☷";
  }

  function openEditor(id = null) {
    editingId = id;
    const note = notes.find((item) => item.id === id);
    editorHeading.textContent = note ? "メモを編集" : "新しいメモ";
    noteTitle.value = note ? note.title : "";
    noteBody.value = note ? note.body : "";
    editorColor = note ? note.color : "paper";
    setEditorType(note ? note.type : "text");
    renderChecklistEditor(note && note.type === "checklist" ? note.items : []);
    updateColorSelection();
    editorDialog.showModal();
    noteTitle.focus();
  }

  function handleCardAction(id, action) {
    const note = notes.find((item) => item.id === id);
    if (!note) return;
    if (action === "pin") {
      note.pinned = !note.pinned;
      note.updatedAt = Date.now();
    } else if (action === "archive") {
      note.archived = !note.archived;
      note.pinned = false;
      note.updatedAt = Date.now();
    } else if (action === "trash") {
      note.trashed = true;
      note.archived = false;
      note.pinned = false;
      note.updatedAt = Date.now();
    } else if (action === "restore") {
      note.trashed = false;
      note.updatedAt = Date.now();
    } else if (action === "delete") {
      notes = notes.filter((item) => item.id !== id);
    }
    if (persist()) {
      render();
      if (action === "trash") showStatus("ゴミ箱に移動しました。");
      else if (action === "delete") showStatus("メモを完全に削除しました。");
      else if (action === "restore") showStatus("メモを復元しました。");
    }
  }

  function saveNote(event) {
    event.preventDefault();
    const title = noteTitle.value.trim();
    const body = noteBody.value.trim();
    const items = editorType === "checklist" ? readChecklistEditor() : [];
    if (!title && !(editorType === "checklist" ? items.length : body)) {
      showStatus("タイトルか内容を入力してください。");
      if (editorType === "checklist") checklistRows.querySelector('input[type="text"]')?.focus();
      else noteTitle.focus();
      return;
    }

    const existing = notes.find((item) => item.id === editingId);
    const note = {
      id: existing ? existing.id : makeId(),
      title,
      body: editorType === "text" ? body : "",
      type: editorType,
      items,
      color: editorColor,
      pinned: existing ? existing.pinned : false,
      archived: existing ? existing.archived : false,
      trashed: false,
      updatedAt: Date.now()
    };
    if (existing) notes = notes.map((item) => item.id === existing.id ? note : item);
    else notes.push(note);

    if (persist()) {
      editorDialog.close();
      render();
      showStatus(existing ? "メモを更新しました。" : "メモを保存しました。");
    }
  }

  function toggleEditorType() {
    if (editorType === "text") {
      const lines = noteBody.value.split(/\r?\n/).map((text) => text.trim()).filter(Boolean);
      renderChecklistEditor(lines.length ? lines.map((text) => ({ text, checked: false })) : [{ text: "", checked: false }]);
      setEditorType("checklist");
    } else {
      noteBody.value = readChecklistEditor().map((item) => item.text).join("\n");
      setEditorType("text");
    }
  }

  document.querySelectorAll(".nav-item").forEach((item) => {
    item.addEventListener("click", () => {
      activeView = item.dataset.view;
      document.querySelector("#sidebar").classList.remove("is-open");
      render();
    });
  });
  document.querySelector("#compose-trigger").addEventListener("click", () => openEditor());
  document.querySelector("#header-new-note").addEventListener("click", () => openEditor());
  document.querySelector("#empty-new-note").addEventListener("click", () => openEditor());
  document.querySelector("#menu-button").addEventListener("click", () => {
    document.querySelector("#sidebar").classList.toggle("is-open");
  });
  searchInput.addEventListener("input", () => {
    clearSearch.hidden = searchInput.value.length === 0;
    render();
  });
  clearSearch.addEventListener("click", () => {
    searchInput.value = "";
    clearSearch.hidden = true;
    searchInput.focus();
    render();
  });
  typeToggle.addEventListener("click", toggleEditorType);
  document.querySelector("#add-checklist-item").addEventListener("click", () => {
    renderChecklistEditor([
      ...readChecklistEditor(),
      { text: "", checked: false }
    ]);
    checklistRows.querySelector(".check-edit-row:last-child input[type='text']").focus();
  });
  document.querySelectorAll(".color-swatch").forEach((swatch) => {
    swatch.addEventListener("click", () => {
      editorColor = swatch.dataset.color;
      updateColorSelection();
    });
  });
  noteForm.addEventListener("submit", saveNote);

  render();
})();
