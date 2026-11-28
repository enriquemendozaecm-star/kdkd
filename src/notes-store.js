import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const MAX_TITLE = 200;
const MAX_CONTENT = 20000;

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

function normaliseText(value, limit, field) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new ValidationError(`El campo "${field}" debe ser texto`);
  }
  const trimmed = value.trim();
  if (trimmed.length > limit) {
    throw new ValidationError(`El campo "${field}" supera el máximo de ${limit} caracteres`);
  }
  return trimmed;
}

export class NotesStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.notes = [];
    this.ready = false;
    this.queue = Promise.resolve();
  }

  async init() {
    if (this.ready) return this;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      this.notes = Array.isArray(parsed) ? parsed.filter((note) => note && typeof note === 'object') : [];
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      this.notes = [];
    }
    this.ready = true;
    return this;
  }

  #enqueue(task) {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => {});
    return run;
  }

  async #flush() {
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(this.notes, null, 2), 'utf8');
    await fs.rename(tmp, this.filePath);
  }

  list(query = '') {
    const needle = String(query || '').trim().toLowerCase();
    const sorted = [...this.notes].sort((a, b) => b.updateAt - a.updateAt);
    if (!needle) return sorted;
    return sorted.filter(
      (note) =>
        String(note.title || '').toLowerCase().includes(needle) ||
        String(note.content || '').toLowerCase().includes(needle)
    );
  }

  get(id) {
    return this.notes.find((note) => note.id === id) || null;
  }

  async create(payload = {}) {
    const title = normaliseText(payload.title, MAX_TITLE, 'título');
    const content = normaliseText(payload.content, MAX_CONTENT, 'contenido');
    if (!title && !content) {
      throw new ValidationError('La nota necesita un título o un contenido');
    }
    const now = Date.now();
    const note = {
      id: randomUUID(),
      title: title || content.split('\n')[0].slice(0, 80),
      content,
      createAt: now,
      updateAt: now,
    };
    return this.#enqueue(async () => {
      this.notes.push(note);
      await this.#flush();
      return note;
    });
  }

  async update(id, payload = {}) {
    return this.#enqueue(async () => {
      const note = this.get(id);
      if (!note) return null;
      if ('title' in payload) {
        note.title = normaliseText(payload.title, MAX_TITLE, 'título');
      }
      if ('content' in payload) {
        note.content = normaliseText(payload.content, MAX_CONTENT, 'contenido');
      }
      if (!note.title && !note.content) {
        throw new ValidationError('La nota necesita un título o un contenido');
      }
      if (!note.title) note.title = note.content.split('\n')[0].slice(0, 80);
      note.updateAt = Date.now();
      await this.#flush();
      return note;
    });
  }

  async remove(id) {
    return this.#enqueue(async () => {
      const index = this.notes.findIndex((note) => note.id === id);
      if (index === -1) return false;
      this.notes.splice(index, 1);
      await this.#flush();
      return true;
    });
  }
}
