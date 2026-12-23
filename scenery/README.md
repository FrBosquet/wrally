# Editar Valle en Blender

Abre [Valle.blend](Valle.blend) en Blender 5.3. La escena usa metros. La vista superior (7 del teclado numérico) es la más cómoda para colocar elementos. Puedes activar la vista de materiales del modo sólido para ver los colores.

## Edificios

Selecciona un objeto de la colección **Edificios**. Usa **G, Mayús Z** para moverlo en horizontal, **R, Z** para orientarlo y **Mayús D** para duplicarlo. Con **Alt D** las copias comparten la malla. Usa **Tab** para modelar. El exportador lee las caras trianguladas, los modificadores y el color de visualización de cada material en el visor. No procesa texturas ni nodos de sombreado.

Cada edificio debe ser una sola malla con origen en el suelo y algo de cimentación por debajo. El juego coloca el origen a la altura del terreno y calcula una colisión rectangular a partir de los extremos de la malla, incluidos los aleros. Usa escala positiva y giro solo en Z. No hay interiores transitables. Deja margen alrededor de las carreteras. Si el exportador detecta un edificio demasiado cerca de una vía, indica los nombres y conserva la exportación anterior.

## Bosques

Cada vacío circular de **Bosques** define una zona de pinos. Muévelo en horizontal, usa **S** para cambiar el radio o **Mayús D** para crear otro. El radio es el tamaño de visualización multiplicado por la escala uniforme, entre 1 y 400 m. Las zonas pueden solaparse. Los pinos aparecen en el juego al cargar el chunk. Quedan libres los primeros cinco metros junto a las vías y el espacio alrededor de las construcciones.

## Probar

Guarda el archivo y ejecuta estos comandos desde el worktree de Valle.

```sh
npm run export:valley
npm run dev
```

Si Vite ya está activo, basta con exportar. Abre la dirección de Vite con `?world=valley`. En macOS se busca Blender en Aplicaciones. También puedes definir la variable de entorno `BLENDER` con la ruta del ejecutable. Guarda en Git tanto el archivo de Blender como el resultado generado en [valley-scenery.json](../src/valley-scenery.json).

**Referencia · Valle** es una copia bloqueada del relieve y el trazado para orientarte. La altura del juego sigue definida en [valley-land.ts](../src/valley-land.ts) y las vías en [valley-roads.json](../src/valley-roads.json). Cambiar la referencia en Blender no modifica esos datos. Los cambios de trazado en el juego tampoco actualizan la referencia automáticamente.
