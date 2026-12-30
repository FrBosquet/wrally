# De la costa a un rally abierto

**Decisión propuesta.** Cargar primero dos escenarios independientes, Costa y Valle. En Valle, permitir elegir entre un puerto y una pista por el fondo del valle que vuelven a unirse. Usar ese mismo mapa para explorar, correr una especial por el puerto y dar vueltas subiendo por el puerto y bajando por la pista. Así se prueba el sistema con una sola bifurcación y una sola confluencia.

Esta investigación incluye una [referencia editable](coast.blend) y [pruebas de diseño](probe.js). Lo que sigue es un plan de implementación. El juego sigue arrancando en Costa.

## 1. Cambiar de escenario antes de dividir el mundo

El primer ensayo puede ser un valle gris, cargado entero, con un tramo recto entre dos curvas. Elegirlo mediante `?world=valley` y mantener Costa por defecto. Un rally selecciona un mundo y una lista de pruebas. Cambiar de prueba dentro del mismo mundo conserva el terreno.

| Responsabilidad | Cambio concreto |
| --- | --- |
| Aplicación | Mantener renderer, cámara, coches, sonido, garaje e input en la aplicación. Extraer de [scene.ts](../../src/scene.ts) la construcción de costa, vegetación, luces y carretera a una fábrica. |
| Mundo | Un registro de importaciones dinámicas devuelve un grupo visual, entorno, posición inicial, consultas de suelo y colisión, actualización de zonas y una función de descarga. Costa adapta las funciones actuales. Valle usa sus propios datos. |
| Física | [drive.ts](../../src/drive.ts) importa la costa directamente y busca el centro solo entre cinco muestras. Inyectar las consultas en arranque, paso, recuperación, contactos y cámara. Revisar también las importaciones indirectas de postes, troncos y efectos. Mantener el integrador a 120 Hz. |
| Sesión | En [main.ts](../../src/main.ts) separar exploración, especial y vueltas. Cambiar de mundo reinicia coche, interpolación, huellas, efectos, postes, cronómetro y fantasma. El garaje debe recibir el nuevo entorno. |

Para cambiar en caliente, pausar, preparar el destino y validar suelo, colisiones y salida. Montarlo entre pasos de simulación, actualizar niebla, reflejos y sombras y retirar el anterior. Si falla, conservar el anterior y mostrar reintento. Identificar las cargas por generación para descartar respuestas tardías. Liberar geometrías, materiales y texturas propios al descargar y contar referencias a recursos compartidos. Quitar un grupo de la escena deja recursos de GPU pendientes.

**Prueba de salida** — Costa → Valle → Costa diez veces. Comprobar que se estabilizan los contadores de geometrías y texturas tras el calentamiento, que desaparecen las colisiones antiguas y que siguen pasando la vuelta automática y las pruebas de saltos. Verificar que arrancar en Valle evita inicializar la tabla de alturas de Costa.

## 2. Qué editar en Blender

Abrir [coast.blend](coast.blend). La curva seleccionada `ROAD_Coast` contiene 894 puntos, ancho de 10 m y los dos saltos. `START` marca la salida. Ocultar las mallas de referencia para trabajar solo con el eje. `REF_Road` y `REF_Terrain` son instantáneas estáticas. Mover el eje todavía no reconstruye esas mallas ni modifica el juego.

He reabierto el archivo en Blender 5.3.1 y comparado los 894 puntos con los de Three.js. Error máximo de posición de 0,0083 mm. La carretera tiene 8.940 caras. El terreno se remuestrea cada 2 m en un recorte con 30 m de margen. Puede atravesar la calzada localmente. No incluye mar, vegetación, muros, arcenes ni materiales originales. La medición solo cubre el eje.

Para regenerar desde la raíz con Node 24 y Blender en macOS, usar un destino nuevo para proteger los cambios manuales.

```sh
work=$(mktemp -d)
node scripts/coast-reference.js > "$work/data.json"
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
  -P scripts/blender/coast_reference.py -- "$work/data.json" "$work/coast.blend"
echo "$work/coast.blend"
```

[El extractor](../../scripts/coast-reference.js) usa las mismas funciones de altura y borde que el juego. [El importador](../../scripts/blender/coast_reference.py) convierte (x,y,z) a (x,−z,y) en metros. Se conservan las muestras porque reconstruir la curva de Catmull-Rom a partir de sus controles con otro interpolador podría desplazar las curvas y los saltos.

**Flujo propuesto para Valle**

1. Mantener un .blend maestro para el prototipo. En una colección de carreteras, una curva abierta por conexión, con identificador estable, nodos inicial y final, anchura y firme. Usar objetos vacíos para nodos, salidas y puntos de señalización. Separar terreno, decoración y colisionadores simples. Validar identificadores únicos, escala, extremos y alturas de unión.
2. En Blender sin interfaz, evaluar las curvas en coordenadas mundiales, muestrearlas por longitud y producir un grafo JSON. Generar calzada y arcenes, recortar los extremos y triangular un parche común en cada cruce. Ajustar el terreno bajo la calzada. Compartir alturas y diagonales entre malla y colisión. La costa actual distingue interior y exterior con un polígono cerrado en [terrain.ts](../../src/terrain.ts). Ese criterio deja de servir en una Y.
3. Cortar por cuadrícula después de construir los cruces. Compartir vértices de borde y normales calculadas antes del corte. Exportar GLB visual por zona con origen local, colisiones por separado y un manifiesto con límites, versiones y dependencias. Los GLB usan la conversión de ejes del exportador. Aplicar la conversión manual solo al JSON. Conservar el identificador de carretera al cortarla.
4. Validar la vuelta a Three.js con tres referencias asimétricas, la altura de ambos saltos y una rueda a cada lado de una junta. Una vez adoptado Blender como fuente, regenerar los derivados desde él y conservar el extractor como herramienta de migración.

## 3. Carga bajo demanda

Probar **5 × 5 zonas de 300 m** (1,5 km de lado). Situar un cruce en una frontera y la confluencia cerca de una esquina. Mantener disponibles el grafo, las pruebas y un relieve lejano sencillo. Las mallas detalladas, objetos y colisiones se activan según la posición. Para el objetivo de **25 × 25 zonas de 1.024 m** (25,6 km de lado, 655,36 km²), probar subdivisiones de 256 m en las zonas densas. Dividir archivos permite cargar partes de una zona si descargarla entera produce picos.

**Dimensionamiento inicial.** La niebla actual termina a 290 m. A 180 km/h se recorren 100 m en dos segundos. Con un supuesto de dos segundos para descargar, decodificar y activar, ensayar un radio de 390 m alrededor del coche. Añadir el desplazamiento de la cámara si se conserva esa distancia de vista. Recalcular con velocidad máxima y latencia medida en frío. La niebla por sí sola no evita dibujar objetos.

`node docs/open-world/probe.js` recorre posiciones a intervalos de 1 m dentro de una celda y cuenta cuadrados que solapan el disco, sin contar tangencias, bordes de mapa ni retención.

| Lado | Zonas solicitadas | Consecuencia |
| --- | ---: | --- |
| 300 m | 9–14 | Una ventana fija de 3 × 3 puede dejar huecos. |
| 1.024 m | 1–4 | Cada carga puede traer mucho contenido fuera de vista. |
| 256 m | 11–16 | Más peticiones, con menor superficie por archivo. |

Estos recuentos son geométricos. Falta medir bytes, CPU, GPU y tiempos reales. A igualdad de densidad, cuatro zonas grandes cubren 4 km² aproximadamente frente a 1 km² para dieciséis pequeñas.

- Calcular la celda con división redondeada hacia abajo también para coordenadas negativas. Priorizar suelo y obstáculos cercanos, anticipar la dirección de marcha y cubrir ambos ramales. Mantener una banda adicional de descarga para evitar oscilaciones.
- Activar colisiones en un límite de paso. Si falta suelo por delante, detener la simulación antes del borde seguro y mostrar carga. Invalidar la tentativa competitiva ante una pausa técnica que pudiera dar ventaja. Al recuperar el coche, esperar a que el destino esté listo.
- Indexar segmentos y obstáculos en una cuadrícula local. Consultar vecinos en las juntas y deduplicar por identificador. Combinar distancia, altura, continuidad y rumbo para elegir carretera. El agarre de cada rueda depende del pavimento real. Para el MVP, limitar los cruces a una misma cota.
- En exploración, sustituir el retorno automático a 13 m por recuperación manual al último punto seguro y rescate ante caída o salida del mapa. Mantener el comportamiento de Costa. Recentrar la sombra solar al cambiar de zona e invalidarla al cambiar los objetos que proyectan sombra. La actual está fija en Costa.
- Medir en navegador con caché fría y caliente, ida y vuelta a máxima velocidad y giros de 180°. Registrar tiempo hasta suelo listo, fotogramas p95/p99, memoria, llamadas de dibujo y zonas activas. Comparar con Costa en el mismo equipo. Exigir cero huecos, obstáculos duplicados o caídas por falta de suelo. Para 60 Hz usar 16,7 ms como presupuesto objetivo.

## 4. Del grafo al tramo

**Guardar una secuencia ordenada de carreteras con sentido.** La lista de cruces A, B, C, D es ambigua si puerto y valle conectan B con C. El grafo admite ambas conexiones. Un recorrido puede repetir una carretera y empezar o terminar entre cruces.

```json
{
  "world": "valley",
  "id": "hillclimb",
  "revision": 1,
  "steps": [
    {"road": "approach", "reverse": false},
    {"road": "pass", "reverse": false},
    {"road": "exit", "reverse": false}
  ],
  "start": {"step": 0, "metres": 20},
  "finish": {"step": 2, "metres": 80}
}
```

Las distancias se miden desde el inicio de cada paso en el sentido elegido. Validar continuidad, permisos de circulación y distancias. Para un circuito usar puerto de B a C y valle de C a B, exigir cierre y contar vueltas. Para la especial inversa invertir orden y sentidos y transformar cada distancia a longitud menos distancia.

**Señalización.** Al activar la prueba, calcular el giro con las tangentes de entrada y salida. Colocar flechas antes del cruce, vallas en las bocas descartadas y una puerta de control tras la bifurcación, antes de que los ramales vuelvan a juntarse. Permitir ajustes manuales en Blender. Si se visita el mismo cruce con salidas diferentes, cambiar la señalización según el paso activo antes de llegar al cruce. Descargar señales y sus colisiones al volver a exploración.

**Tiempos.** Armar salida, controles y meta en orden. En cada paso de 1/120 s comprobar que el segmento recorrido atraviesa la puerta esperada en sentido válido, dentro del ancho y la tolerancia de altura. Interpolar el instante con la distancia firmada anterior dividida por la diferencia entre la anterior y la actual, como en [laps.ts](../../src/laps.ts). Registrar parciales desde la salida. Exigir también continuidad por los segmentos previstos para impedir atajos. Un teletransporte no cruza puertas. Una recuperación invalida el récord. Separar récords y fantasmas por mundo, revisión del trazado, prueba, sentido, firme y modelo. Migrar los registros históricos a Costa.

La [prueba ejecutable](probe.js) distingue los dos ramales, rechaza una ruta desconectada, comprueba el regreso inverso y ensaya una puerta en 2D con cruce válido al 25 % del paso, paso lateral y marcha atrás. Queda por probar dentro del juego la secuencia completa, los atajos y los cambios de zona.

## Referencias técnicas

- [Blender · glTF 2.0](https://docs.blender.org/manual/en/5.0/addons/import_export/scene_gltf2.html) — exportación de mallas y propiedades personalizadas. El JSON propuesto conserva la lógica de curvas y conexiones.
- [Three.js · Cleanup](https://threejs.org/manual/pages/cleanup.html) — gestión explícita de recursos al retirar zonas.
- [Three.js · GLTFExporter](https://threejs.org/docs/pages/GLTFExporter.html) — alternativa para capturar una referencia visual de objetos de la escena. El extractor de esta prueba conserva directamente el eje editable.
