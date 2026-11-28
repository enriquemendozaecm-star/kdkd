# Mis notas

App web básica para cargar notas: crear, listar, editar, buscar y eliminar.

## Cómo funciona

- **Servidor**: Node + Express (`server.js`) que sirve la API y el cliente estático de `public/` en el mismo puerto (`PORT`, por defecto 3000), escuchando en `0.0.0.0`.
- **Persistencia**: las notas se guardan en un archivo JSON (`data/notes.json`) mediante `src/notes-store.js`, con escritura atómica y cola de escrituras. La carpeta se puede cambiar con la variable `DATA_DIR`.
- **Cliente**: HTML/CSS/JS sin build (`public/`), con formulario de alta, edición en línea, borrado con confirmación y búsqueda por título o contenido.

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/notes?q=texto` | Lista las notas (más recientes primero) y filtra por texto |
| `POST` | `/api/notes` | Crea una nota: `{ "title": "…", "content": "…" }` |
| `PUT` | `/api/notes/:id` | Actualiza título y/o contenido |
| `DELETE` | `/api/notes/:id` | Elimina una nota |
| `GET` | `/api/health` | Estado del servicio y número de notas |

Validaciones: el título admite hasta 200 caracteres y el contenido hasta 20 000; se exige al menos uno de los dos.

## Uso local

```bash
npm install
npm start        # http://localhost:3000
npm test         # tests de la API, persistencia y servido del cliente
```

## Despliegue

El `Dockerfile` instala dependencias de producción, ejecuta el servidor como usuario sin privilegios y expone el puerto 3000.

En el plan Free de AppJet no hay disco persistente: el archivo `data/notes.json` vive en el sistema de archivos del contenedor, así que las notas se conservan mientras la instancia no se recree. Para conservarlas entre despliegues hace falta un disco persistente (planes Starter o Pro).
