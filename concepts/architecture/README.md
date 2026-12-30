# Inventario de arquitectura de Wrally

Las nueve vistas de conjunto sugieren **18 tipos de edificio pendientes**, agrupados por lo que hay que poder colocar. Una fila representa una familia o una pieza singular, no un archivo Blender por variante. La lámina de villas griegas desarrolla la primera familia. Las plazas, obras civiles y piezas de calle se cuentan aparte.

## Qué podemos reutilizar

El [catálogo de arquitectura](../../scenery/architecture/README.md) y la [escena exportada de Valle](../../src/valley-scenery.json) contienen cuatro familias y doce instancias.

| Familia existente | En Valle | Qué aprovechar |
| --- | ---: | --- |
| Masía | 4 Caseríos | Seis modelos de catálogo, contraventanas, pérgolas, chimeneas, buganvilla, jardín y variación por semilla. El nombre Caserío en Valle corresponde a la masía mediterránea. Falta el caserío vasco. |
| Posada | 3 | Galería, mesas, sillas, parra y farol. La interacción y el interior corresponden a la posada original. |
| Pajar | 4 | Variante abandonada, aperos, portones y vegetación. |
| Asistencia | 1 | Puesto y equipo de rally. |

Ya hay puentes de piedra con arcos, hormigón, hierro y madera. Probar primero el generador de [puentes de Valle](../../scenery/README.md#bridges) en el arroyo, la ría y el estuario. Revisar la luz de los arcos y la longitud antes de encargar modelos especiales.

## Vivienda y bloques pendientes

| ID | Referencia | Variantes que debe permitir la familia |
| --- | --- | --- |
| V01 | [Pueblo griego](Pueblo-griego.png) · [lámina](Villa-griega.png) | Casa encalada de azotea plana. Cubo sencillo, ala abovedada, planta alta retranqueada con escalera exterior, pérgola, patio y galería. Adosar y escalonar en ladera. |
| V02 | [Costa Azul](Pueblo-costa-azul.png) | Casa estrecha entre medianeras, de dos a cuatro plantas. Revoco pastel, persianas de librillo, balcones de hierro, cubierta de teja. Frente recto, esquina y paso bajo arco. |
| V03 | [Pueblo blanco](Pueblo-blanco.png) | Casa andaluza de una o dos alturas con tejado inclinado, rejas, puertas oscuras y chimenea. Variar zócalo y acceso para calles en cuesta. |
| V04 | [Puerto cantábrico](Pueblo-cantabrico.png) | Casa marinera de fachada estrecha. Galería acristalada blanca de uno o dos pisos, balcón abierto y bajo con o sin soportal. Encadenar los arcos a lo largo del muelle. |
| V05 | [Aldea asturiana](Pueblo-asturiano.png) | Casa de piedra o revocada con recercados, corredor de madera y cubierta de teja. Versión compacta y casa larga con anexo y leñera. |
| V06 | [Villa vasca](Pueblo-vasco.png) | Caserío ancho aislado y casa urbana estrecha adosada. Hastial a la calle, entramado rojo o verde, alero profundo, balconada y portal de piedra. |
| V07 | [Paseo marítimo de los 60](Ciudad-vacaciones-60.png) | Bloque lineal blanco sobre pilares. Tramo recto, esquina curva y testero. Balcones corridos, caja de escalera de mosaico, toldos de rayas y bajos porticados. |
| V08 | [Urbanización de los 70](Ciudad-vacaciones-70.png) | Torre exenta con alas retranqueadas, terrazas profundas, celosía vertical y casetón de cubierta. Variar altura, número de alas y acceso desde bancal. |
| V09 | [Barrio de los 80](Ciudad-vacaciones-80.png) | Bloque de manzana en ladrillo visto. Medianera, esquina en chaflán, miradores cerrados, balcones abiertos, garajes y bajos comerciales. |

## Edificios singulares pendientes

| ID | Edificio | Rasgo que se debe reconocer desde el coche |
| --- | --- | --- |
| S01 | Capilla griega | Espadaña blanca, bóveda baja y puerta azul junto al mar. |
| S02 | Torre del reloj de la Costa Azul | Cuerpo ocre y remate metálico calado sobre el caserío. |
| S03 | Fortaleza andaluza | Torre del homenaje y lienzos almenados que sigan la cresta rocosa. |
| S04 | Iglesia cantábrica | Nave de sillería, contrafuertes, ventanales apuntados y torre cuadrada sobre el puerto. |
| S05 | Nave portuaria | Almacén bajo de varios portones frente a la zona de carga del muelle cantábrico. |
| S06 | Hórreo asturiano | Caja de madera elevada sobre cuatro pegollos con muelas, escalera separada y tejado a cuatro aguas. |
| S07 | Ermita asturiana | Fábrica de piedra, tejado a dos aguas y espadaña doble. Comparte piezas con S01. |
| S08 | Iglesia vasca | Nave entre edificios y campanario de piedra con remate barroco visible desde la ría. Puede compartir la nave base con S04. |
| S09 | Quiosco de helados | Puesto independiente con mostrador y toldo junto al paseo marítimo. |

La taberna griega, el café provenzal, los locales del paseo y la frutería del barrio son variantes de planta baja. Preparar módulos de portal, escaparate, persiana metálica, toldo y terraza. No se presupone que tengan interiores jugables.

## Plazas irregulares y taludes

**Pendiente de implementar.** Una plaza es una superficie independiente que puede servir a varios edificios y recibir varias calles. El [aparcamiento actual](../../src/yards.ts) es rectangular, se asocia a un edificio y puede activar [acciones](../../src/places.ts). Conservar ese uso por separado.

### Propuesta de edición y terreno

1. En Blender, dibujar en una colección `Plazas` el contorno cerrado de cada plaza. Poder mover, insertar y quitar vértices, admitir polígonos cóncavos y rechazar cruces, aristas degeneradas y contornos abiertos. Mantener el relieve original al mover o borrar la plaza.
2. Elegir la cota de la plataforma, con opción de pendiente uniforme para una plaza inclinada. Triangular el interior respetando las concavidades. Elegir pavimento y usar su altura tanto para la malla como para el coche. Separar el pavimento de los obstáculos colocados a mano.
3. En los bordes libres, medir la distancia al segmento o vértice más cercano del perímetro real. Aplicar los parámetros compartidos de [earthworks.ts](../../src/earthworks.ts). Hoy son berma de 1 m, desmonte de 1 m vertical por 1 m horizontal y terraplén de 1 m vertical por 1,5 m horizontales. Resolver el encuentro con el relieve y redondearlo igual que en carretera. En un entrante donde confluyan dos taludes, formar una sola superficie sin sumar alturas.
4. En cada acceso, acordar la cota con la calzada y abrir el talud en todo el ancho de conexión. Mantener el firme de la carretera donde se solapen. Si dos accesos exigen cotas incompatibles, identificar plaza y calles al exportar. No ocultar el salto bajo el pavimento.
5. Previsualizar el movimiento de tierras en Blender. Compartir la altura resultante entre [terreno](../../src/valley-ground.ts), física, edificios y mobiliario. Excluir vegetación y rocas automáticas del pavimento y los taludes. Comprobar invasiones de agua, edificios, aparcamientos y vías ajenas en la [validación](../../scripts/valley-roads.ts).
6. Permitir más adelante sustituir tramos de talud por muros de contención con pretil. Resulta útil donde el terraplén ocuparía la calle inferior o el muelle. Es una pieza distinta del talud automático.

### Pruebas de aceptación propuestas

| Escena | Qué comprobar |
| --- | --- |
| Plaza triangular de la Costa Azul | El borde oblicuo sigue la curva. El coche pasa de la calzada a la plaza sin escalón ni doble superficie. |
| Plaza griega en ladera | La misma plataforma desmonta por arriba y rellena por abajo. Una sección perpendicular a un borde recto reproduce el perfil de carretera. |
| Plaza vasca en L con dos accesos | El entrante queda fuera del pavimento. Las dos bocacalles están despejadas. El talud no tapa la ría. |
| Plaza de barrio junto a edificios | La plaza funciona sin edificio asociado ni troncos de aparcamiento. Bancos y árboles manuales apoyan a la cota correcta. |
| Edición y regresión | Mover, elevar y borrar la plaza actualiza terreno y colisiones, incluso entre teselas. Sin plazas, Valle conserva carreteras, puentes y aparcamientos. |

## Otras piezas por escenario

| Escena | Obra civil y espacio público | Mobiliario y detalles |
| --- | --- | --- |
| Griega | Embarcadero, escalinatas, callejones y terrazas | Barcas, nasas, mesas y toldos |
| Costa Azul | Paso bajo arco, calle escalonada y fuente circular | Plátano de sombra, bolardos y terraza de café |
| Blanca | Bancales de piedra, pretiles encalados y escaleras | Rejas, geranios de pared, chumberas y pitas |
| Cantábrica | Muelle de trabajo, soportales y puente largo | Pesqueros, grúa, redes, cajas y noráis |
| Asturiana | Puente corto, cercas y muros de finca | Manzanos, hortensias, maíz y ganado |
| Vasca | Frontón, escaleras a la ría, paseo y puente | Cadenas entre postes, bancos, fuente y botes |
| Años 60 | Paseo marítimo, balaustrada, playa y soportales | Palmeras, farolas de globo, sombrillas y mesas |
| Años 70 | Piscina comunitaria, solárium, celosías y accesos escalonados | Tumbonas, sombrillas, jardineras y antenas |
| Años 80 | Aceras, pasos de peatones, parque infantil y vados | Columpios, bancos, tendederos, persianas y coches aparcados |

## Primer prototipo recomendado

Empezar con la plaza triangular de la Costa Azul, una hilera de V02 y el paso bajo arco. Repetir la prueba en una ladera con una plaza en L antes de multiplicar las fachadas. El [colisionador rectangular actual](../../scenery/README.md#buildings) incluye los aleros y cerraría el arco. Separar los apoyos y comprobar el gálibo, las esquinas y la visibilidad de la cámara al pasar. Para los bloques altos, comprobar también si la fachada oculta el coche en la salida de una curva.
