# Alojamiento de Contenido H5P en Psicoeduca Academy (GitHub Pages)

Esta carpeta está preparada para alojar contenidos interactivos **H5P** de forma 100% estática en **GitHub Pages**, sin necesidad de servidor backend.

## Estructura de Carpetas

```text
h5p/
├── README.md
├── h5p-player.html               # Reproductor universal H5P + puente xAPI
├── neuroeducacion-quiz/          # Contenido H5P de ejemplo (Aprende / Pedagogía)
│   ├── h5p.json
│   └── content/
│       └── content.json
└── objeciones-comerciales/       # Contenido H5P de ejemplo (Laboratorio comercial)
    ├── h5p.json
    └── content/
        └── content.json
```

## Cómo agregar un nuevo contenido `.h5p` a GitHub

### Opción 1: Subir un paquete `.h5p` descomprimido al repositorio (Recomendado)
Un archivo `.h5p` es un archivo `.zip`. Para alojarlo en GitHub Pages:
1. Cambia la extensión `.h5p` a `.zip` (o ábrelo con 7-Zip / WinRAR / Explorer) y descomprímelo en una nueva subcarpeta dentro de `h5p/`, por ejemplo:
   `h5p/mi-nuevo-curso/`
2. Verifica que dentro existan `h5p.json` y `content/content.json`.
3. Regístralo en `js/h5p_host.js` dentro del arreglo `DEFAULT_H5P_CATALOG`:
   ```js
   {
       id: 'mi-nuevo-curso',
       title: 'Título de tu H5P',
       description: 'Descripción breve del recurso interactivo.',
       section: 'aprende', // 'aprende' | 'practica' | 'comercial'
       sourceType: 'repo',
       path: 'h5p/mi-nuevo-curso',
       h5pLibrary: 'H5P.QuestionSet',
       competency: 'Neuroeducación / Ventas / Didáctica',
       xpReward: 40,
       duration: '5 min'
   }
   ```
4. Haz `git add`, `git commit` y `git push` a `main`. GitHub Actions publicará el contenido automáticamente.

### Opción 2: Probar o importar directamente desde la App
Desde las secciones **Aprende**, **Laboratorio Experimental** o **Laboratorio comercial**, abre el **Gestor H5P**:
- Puedes **arrastrar un archivo `.h5p`** directamente en el navegador para previsualizarlo al instante (descompresión nativa en el navegador).
- O puedes **pegar la URL / iframe embed** de un H5P alojado en H5P.org, Moodle, Lumi o WordPress.
- El gestor también genera el fragmento listo para copiar en `js/h5p_host.js`.

### Opción 3: Librerías `h5p-standalone` locales (Opcional)
Si deseas usar tipos H5P complejos 100% offline con todas sus dependencias JS/CSS originales de librería, descarga `h5p-standalone` (`main.bundle.js` y `styles/h5p.css`) en `h5p/vendor/h5p-standalone/`. El reproductor `h5p/h5p-player.html` los detectará automáticamente antes de usar CDN o el motor nativo de respaldo.
