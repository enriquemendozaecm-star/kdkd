import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { NotesStore } from '../src/notes-store.js';

const publicDir = path.join(process.cwd(), 'public');

async function startServer() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'notas-test-'));
  const dataFile = path.join(dir, 'notes.json');
  const store = await new NotesStore(dataFile).init();
  const app = createApp({ store, publicDir });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  return {
    base,
    dataFile,
    store,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await rm(dir, { recursive: true, force: true });
    },
  };
}

async function json(base, url, options) {
  const response = await fetch(base + url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  return { status: response.status, body };
}

test('crea, lista, edita, busca y elimina notas', async (t) => {
  const app = await startServer();
  t.after(() => app.close());

  const created = await json(app.base, '/api/notes', {
    method: 'POST',
    body: JSON.stringify({ title: 'Lista de la compra', content: 'Leche, pan y café' }),
  });
  assert.equal(created.status, 201);
  assert.ok(created.body.note.id);
  assert.equal(created.body.note.title, 'Lista de la compra');

  const second = await json(app.base, '/api/notes', {
    method: 'POST',
    body: JSON.stringify({ content: 'Solo contenido sin título' }),
  });
  assert.equal(second.status, 201);
  assert.equal(second.body.note.title, 'Solo contenido sin título');

  const listed = await json(app.base, '/api/notes');
  assert.equal(listed.status, 200);
  assert.equal(listed.body.notes.length, 2);
  assert.equal(listed.body.notes[0].id, second.body.note.id, 'la más reciente va primero');

  const searched = await json(app.base, '/api/notes?q=caf%C3%A9');
  assert.equal(searched.body.notes.length, 1);
  assert.equal(searched.body.notes[0].id, created.body.note.id);

  const updated = await json(app.base, `/api/notes/${created.body.note.id}`, {
    method: 'PUT',
    body: JSON.stringify({ title: 'Compra semanal', content: 'Leche, pan, café y fruta' }),
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.note.title, 'Compra semanal');
  assert.ok(updated.body.note.updateAt >= updated.body.note.createAt);

  const empty = await json(app.base, '/api/notes', {
    method: 'POST',
    body: JSON.stringify({ title: '   ', content: '   ' }),
  });
  assert.equal(empty.status, 400);

  const missing = await json(app.base, '/api/notes/no-existe', {
    method: 'PUT',
    body: JSON.stringify({ title: 'x' }),
  });
  assert.equal(missing.status, 404);

  const deleted = await json(app.base, `/api/notes/${second.body.note.id}`, { method: 'DELETE' });
  assert.equal(deleted.status, 204);

  const afterDelete = await json(app.base, '/api/notes');
  assert.equal(afterDelete.body.notes.length, 1);
  assert.equal(afterDelete.body.notes[0].id, created.body.note.id);

  const deleteMissing = await json(app.base, '/api/notes/no-existe', { method: 'DELETE' });
  assert.equal(deleteMissing.status, 404);
});

test('las notas sobreviven a un reinicio del servidor', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'notas-persist-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dataFile = path.join(dir, 'notes.json');

  const first = await new NotesStore(dataFile).init();
  await first.create({ title: 'Persistente', content: 'Sigo aquí después de reiniciar' });

  const raw = JSON.parse(await readFile(dataFile, 'utf8'));
  assert.equal(raw.length, 1);
  assert.equal(raw[0].title, 'Persistente');

  const second = await new NotesStore(dataFile).init();
  const notes = second.list();
  assert.equal(notes.length, 1);
  assert.equal(notes[0].content, 'Sigo aquí después de reiniciar');
});

test('la interfaz se sirve y el estado de salud responde', async (t) => {
  const app = await startServer();
  t.after(() => app.close());

  const page = await fetch(`${app.base}/`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Mis notas/);
  assert.match(html, /id="note-form"/);

  const health = await json(app.base, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  assert.equal(health.body.notes, 0);
});
