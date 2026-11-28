import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './src/app.js';
import { NotesStore } from './src/notes-store.js';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 3000;
const dataDir = process.env.DATA_DIR || path.join(rootDir, 'data');

const store = await new NotesStore(path.join(dataDir, 'notes.json')).init();
const app = createApp({ store, publicDir: path.join(rootDir, 'public') });

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`App de notas escuchando en el puerto ${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
