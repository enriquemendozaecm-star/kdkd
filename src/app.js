import express from 'express';
import path from 'node:path';
import { ValidationError } from './notes-store.js';

export function createApp({ store, publicDir }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, notes: store.list().length });
  });

  app.get('/api/notes', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    res.json({ notes: store.list(query) });
  });

  app.post('/api/notes', async (req, res) => {
    const note = await store.create(req.body ?? {});
    res.status(201).json({ note });
  });

  app.put('/api/notes/:id', async (req, res) => {
    const note = await store.update(req.params.id, req.body ?? {});
    if (!note) {
      res.status(404).json({ error: 'Nota no encontrada' });
      return;
    }
    res.json({ note });
  });

  app.delete('/api/notes/:id', async (req, res) => {
    const removed = await store.remove(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Nota no encontrada' });
      return;
    }
    res.status(204).end();
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Recurso no encontrado' });
  });

  app.use(express.static(publicDir));

  app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.use((error, req, res, next) => {
    if (error instanceof ValidationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido' });
      return;
    }
    if (error?.type === 'entity.too.large') {
      res.status(413).json({ error: 'La nota es demasiado grande' });
      return;
    }
    console.error('Error inesperado:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}
