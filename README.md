# Ramaje

**La historia de cualquier repositorio de GitHub, como un mapa.** Ramas y merges, quién cambió qué, qué archivos se tocan una y otra vez y una repetición animada de cómo creció el proyecto.

🔗 **Demo:** https://christianivandev.github.io/ramaje/ (o directo al [repositorio de ejemplo](https://christianivandev.github.io/ramaje/?ejemplo))

<a href="https://christianivandev.github.io/ramaje/?ejemplo">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/historia-oscuro.png">
    <img alt="Grafo de commits con ramas de colores que se separan y se unen con merges; a la derecha, el detalle de un commit con sus archivos cambiados." src="docs/historia-claro.png">
  </picture>
</a>

## Qué hace

- **Grafo de commits** como `git log --graph`, con un color por rama, merges dibujados huecos y curvas al cambiar de carril.
- **Detalle de cada commit**: mensaje completo, autor, padres (puedes saltar a ellos) y archivos cambiados con sus líneas.
- **Búsqueda y filtros** por mensaje, autor, SHA, fechas y sin merges. Lo que no coincide se atenúa en vez de desaparecer, para que el grafo siga siendo correcto.
- **Actividad**: mapa por día de la semana y hora, commits por mes y quién ha contribuido.
- **Archivos que más cambian** (hotspots) y su suma por carpeta. Al tocar un archivo, la historia resalta solo sus commits.
- **Repetición animada**: una franja por persona y los commits apareciendo cuando se hicieron.
- **Enlaces compartibles**: la dirección guarda el repo, la rama, la vista y el commit seleccionado.
- **Cualquier forma de escribir el repo**: `usuario/repo`, la URL de GitHub, la de clonar o el enlace a una rama.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/actividad-oscuro.png">
  <img alt="Vista de actividad: mapa de calor por día y hora, commits por mes y personas que han contribuido." src="docs/actividad-claro.png">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/archivos-oscuro.png">
  <img alt="Ranking de los archivos que más cambian con sus commits, personas y líneas, y la suma por carpeta." src="docs/archivos-claro.png">
</picture>

## Decisiones técnicas

### El algoritmo del grafo
`src/lib/graph.ts` primero hace un **orden topológico con montículo**: cada commit va antes que sus padres y, entre los disponibles, el más reciente primero. Así el gráfico es correcto aunque el reloj de algún autor estuviera mal.

Después **asigna carriles** recorriendo la lista con el commit que «espera» cada columna:
- el primer padre hereda la columna y el color;
- cada merge abre una columna nueva o se une a la que ya esperaba a ese padre;
- las columnas que se liberan se reaprovechan.

Un test acomoda 5,000 commits en menos de un segundo.

### Dibujo virtualizado
Solo existen en el DOM las filas visibles, y el grafo se pinta en un canvas del tamaño de la ventana. Se mueve igual con 50 commits que con 10,000.

### Respeto por el cupo de GitHub
Sin cuenta, la API permite 60 consultas por hora. Ramaje las cuida de varias formas:
- Trae los commits de 100 en 100 siguiendo la cabecera `Link`.
- Comparte las peticiones idénticas que estén en curso.
- Guarda las respuestas en IndexedDB y las vuelve a pedir con `If-None-Match`. Con token, las respuestas 304 no gastan cupo (lo comprobé: sin token sí lo gastan).
- Antes de analizar archivos, calcula cuántos commits caben en el cupo que queda.
- El token es opcional, se envía solo a `api.github.com` y se guarda únicamente si se pide.

### Un ejemplo sin red
`src/lib/demo.ts` genera con una semilla una historia de 333 commits, con ramas, merges y cinco personas trabajando en sus zonas horarias. La demo, las capturas y los tests no dependen de la red ni del cupo.

### Lógica probada sin navegador
El grafo, los filtros, la actividad, los hotspots, la repetición, la dirección y el cliente de GitHub (con un `fetch` simulado) se prueban en Node con Vitest.

## Estructura

```
src/
├── lib/
│   ├── graph.ts       # Orden topológico y carriles del grafo
│   ├── github.ts      # Cliente de la API: paginación, cupo, errores, caché
│   ├── cache.ts       # Respuestas en IndexedDB con ETag
│   ├── filter.ts · activity.ts · hotspots.ts · replay.ts
│   ├── url.ts         # Estado en la dirección
│   └── demo.ts        # Repositorio de ejemplo con semilla
└── components/        # Grafo en canvas, paneles y vistas
```

## Desarrollo

```bash
npm install
npm run dev          # servidor local
npm test             # tests con Vitest
npm run typecheck    # TypeScript estricto
npm run build        # build de producción
npm run screenshots  # regenera las capturas del README (con npm run dev activo)
```

Cada push a `main` pasa por GitHub Actions (tipos, tests y build) y se publica en GitHub Pages.

## Stack

React 18 · TypeScript (estricto) · Vite · Canvas 2D · API REST de GitHub · IndexedDB · Vitest · GitHub Actions

---

Hecho por [Christian Ivan Espinoza Gaytan](https://github.com/ChristianIvanDev). Licencia MIT.
