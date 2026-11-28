const form = document.querySelector('#note-form');
const titleInput = document.querySelector('#note-title');
const contentInput = document.querySelector('#note-content');
const saveButton = document.querySelector('#save-note');
const charCount = document.querySelector('#char-count');
const formFeedback = document.querySelector('#form-feedback');
const listFeedback = document.querySelector('#list-feedback');
const list = document.querySelector('#notes-list');
const emptyState = document.querySelector('#empty-state');
const searchInput = document.querySelector('#search');
const noteCount = document.querySelector('#note-count');

let notes = [];
let editingId = null;
let searchTimer = null;

function setFeedback(element, message, kind = '') {
  element.textContent = message || '';
  element.className = `feedback${kind ? ` feedback--${kind}` : ''}`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function updateCount() {
  noteCount.textContent = notes.length === 1 ? '1 nota' : `${notes.length} notas`;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'No se pudo completar la operación');
  }
  return data;
}

async function loadNotes(query = searchInput.value) {
  setFeedback(listFeedback, 'Cargando notas…');
  try {
    const url = query.trim() ? `/api/notes?q=${encodeURIComponent(query.trim())}` : '/api/notes';
    const data = await api(url);
    notes = data.notes || [];
    render();
    setFeedback(listFeedback, '');
  } catch (error) {
    setFeedback(listFeedback, error.message, 'error');
  }
}

function buildNoteItem(note) {
  const item = document.createElement('li');
  item.className = 'note';
  item.dataset.id = note.id;

  if (editingId === note.id) {
    const edit = document.createElement('div');
    edit.className = 'note__edit';

    const titleField = document.createElement('input');
    titleField.type = 'text';
    titleField.value = note.title;
    titleField.maxLength = 200;
    titleField.setAttribute('aria-label', 'Título de la nota');

    const contentField = document.createElement('textarea');
    contentField.rows = 4;
    contentField.value = note.content;
    contentField.maxLength = 20000;
    contentField.setAttribute('aria-label', 'Contenido de la nota');

    const actions = document.createElement('div');
    actions.className = 'note__actions';

    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'btn btn--primary btn--sm';
    save.textContent = 'Guardar cambios';
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        await api(`/api/notes/${note.id}`, {
          method: 'PUT',
          body: JSON.stringify({ title: titleField.value, content: contentField.value }),
        });
        editingId = null;
        await loadNotes();
        setFeedback(listFeedback, 'Nota actualizada.', 'ok');
      } catch (error) {
        setFeedback(listFeedback, error.message, 'error');
        save.disabled = false;
      }
    });

    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn btn--ghost btn--sm';
    cancel.textContent = 'Cancelar';
    cancel.addEventListener('click', () => {
      editingId = null;
      render();
    });

    actions.append(save, cancel);
    edit.append(titleField, contentField, actions);
    item.append(edit);
    return item;
  }

  const head = document.createElement('div');
  head.className = 'note__head';

  const title = document.createElement('h3');
  title.className = 'note__title';
  title.textContent = note.title || 'Sin título';

  head.append(title);

  item.append(head);

  if (note.content) {
    const content = document.createElement('p');
    content.className = 'note__content';
    content.textContent = note.content;
    item.append(content);
  }

  const meta = document.createElement('div');
  meta.className = 'note__meta';

  const stamp = document.createElement('span');
  stamp.textContent = `Editada el ${formatDate(note.updateAt)}`;

  const actions = document.createElement('div');
  actions.className = 'note__actions';

  const editButton = document.createElement('button');
  editButton.type = 'button';
  editButton.className = 'btn btn--ghost btn--sm';
  editButton.textContent = 'Editar';
  editButton.addEventListener('click', () => {
    editingId = note.id;
    render();
  });

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'btn btn--danger btn--sm';
  deleteButton.textContent = 'Eliminar';
  deleteButton.addEventListener('click', async () => {
    if (!window.confirm('¿Eliminar esta nota?')) return;
    deleteButton.disabled = true;
    try {
      await api(`/api/notes/${note.id}`, { method: 'DELETE' });
      await loadNotes();
      setFeedback(listFeedback, 'Nota eliminada.', 'ok');
    } catch (error) {
      setFeedback(listFeedback, error.message, 'error');
      deleteButton.disabled = false;
    }
  });

  actions.append(editButton, deleteButton);
  meta.append(stamp, actions);
  item.append(meta);

  return item;
}

function render() {
  list.replaceChildren(...notes.map(buildNoteItem));
  const noResults = notes.length === 0;
  emptyState.hidden = !noResults;
  emptyState.textContent = searchInput.value.trim()
    ? 'Ninguna nota coincide con la búsqueda.'
    : 'Todavía no hay notas. Escribe la primera arriba y pulsa «Guardar nota».';
  updateCount();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title && !content) {
    setFeedback(formFeedback, 'Escribe un título o un contenido antes de guardar.', 'error');
    contentInput.focus();
    return;
  }

  saveButton.disabled = true;
  setFeedback(formFeedback, 'Guardando…');
  try {
    await api('/api/notes', {
      method: 'POST',
      body: JSON.stringify({ title, content }),
    });
    form.reset();
    charCount.textContent = '0 caracteres';
    editingId = null;
    searchInput.value = '';
    await loadNotes('');
    setFeedback(formFeedback, 'Nota guardada.', 'ok');
    titleInput.focus();
  } catch (error) {
    setFeedback(formFeedback, error.message, 'error');
  } finally {
    saveButton.disabled = false;
  }
});

contentInput.addEventListener('input', () => {
  charCount.textContent = `${contentInput.value.length} caracteres`;
});

searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadNotes(), 220);
});

loadNotes('');
