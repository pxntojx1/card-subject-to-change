# Card Subject To Change: análisis y pipeline de funciones

> Documento de diseño, versión 0.1. Queda pendiente de aprobación antes de escribir código.

---

## Parte 1: análisis de los juegos de referencia

### 1.1 Football Manager (Sports Interactive)

| Área | Funciones clave | Qué nos sirve para la lucha libre |
|---|---|---|
| **Base de datos** | Miles de personas reales y ficticias, atributos de 1 a 20, atributos ocultos (consistencia, partidos importantes, profesionalismo), editor de BD | Una BD editable de luchadores con atributos visibles y ocultos |
| **Plantilla** | Moral, condición física, forma, química, jerarquía en el vestuario, "dinámicas", líderes | Moral del vestuario, grupos y líderes en el backstage |
| **Entrenamiento** | Calendarios, desarrollo por edad y potencial (CA/PA), mentoría | Centro de desarrollo (escuela de lucha), mentores, potencial oculto |
| **Táctica** | Instrucciones, roles, familiaridad | Química de parejas, familiaridad entre rivales, estilo de la empresa |
| **Partido** | Motor 2D/3D, texto, cambios en directo, charlas | Simulación de combates con texto en vivo y decisiones durante el show |
| **Fichajes** | Ojeadores, conocimiento por región, cláusulas, agentes, negociación, cesiones | Ojeo de talento indie, negociación de contratos, cesiones o intercambios con otras empresas |
| **Finanzas** | Presupuesto salarial, ingresos por TV, taquilla y patrocinio; junta directiva con expectativas | Dueño o junta, derechos de TV, taquilla, merchandising |
| **Prensa** | Ruedas de prensa, interacciones con jugadores, promesas | Entrevistas, promesas a luchadores ("te daré un push") |
| **Mundo vivo** | Otras ligas simuladas, noticias, premios, historial | Otras empresas simuladas, premios anuales, Salón de la Fama |
| **Carrera** | Reputación del mánager, despidos, ofertas de otros clubes | Reputación del booker, despidos y ofertas de otras empresas |
| **UX** | Bandeja de entrada como eje central, perfiles con mucha información, comparadores, filtros y vistas personalizables | La bandeja de entrada como bucle principal de la interfaz |

### 1.2 Football GM / Basketball GM (ZenGM)

| Área | Funciones clave | Qué nos sirve |
|---|---|---|
| **Tecnología** | Web, se ejecuta en el navegador, IndexedDB, Web Workers, sin servidor, código abierto | **Modelo técnico ideal**: juego web local y ligero |
| **Generación aleatoria** | Ligas, jugadores, nombres y caras (facesjs) generados al azar | Universo de lucha aleatorio e infinito |
| **Progresión** | Desarrollo por edad, varianza aleatoria, picos y declives | Curvas de carrera: subida, pico y declive |
| **Draft y agencia libre** | Draft, agentes libres con "estado de ánimo" (rasgos: dinero, victorias, lealtad, fama) | Agentes libres con prioridades: dinero, push, fecha libre, ciudad |
| **Gestión** | Tope salarial, intercambios con IA, simulación por días, semanas o temporadas | Simulación rápida de semanas o años |
| **Historia** | Historial completo, récords, Salón de la Fama, estadísticas de por vida | Historial de títulos, mejores combates, récords |
| **Modding** | Exportar e importar ligas en JSON, modo Dios, editor en vivo | Exportar e importar universos en JSON y modo Dios |
| **Multiliga** | Muchas partidas guardadas | Varios universos guardados |

### 1.3 Total Extreme Wrestling (Grey Dog Software)

Es la referencia directa del género.

| Área | Funciones clave |
|---|---|
| **Universo** | Mundo ficticio (CornellVerse) o bases de datos de mods; empresas de distintos tamaños (Global, Cult, Regional…), regiones y "zonas" de popularidad |
| **Luchadores** | Habilidades de combate (Brawling, Puroresu, Hardcore, Technical, Aerial, Psychology…), de rendimiento (Charisma, Microphone, Acting, Star Quality, Sex Appeal, Menace), físicas (Stamina, Toughness, Athleticism, Power, Resilience) y otros atributos (Safety, Selling, Consistency, Respect, Reputation) |
| **Popularidad** | Popularidad por región, que sube o baja según el booking y la exposición en TV |
| **Gimmicks** | Gimmicks con ratings (de Fresh a Legendary), alineación (Face, Heel, Tweener), cambio de bando |
| **Roles** | Posición en la card (Main Eventer, Upper Midcard, Midcard, Lower Midcard, Opener, Enhancement Talent), roles extra (mánager, comentarista, árbitro, road agent) |
| **Booking** | Crear cards por segmentos: combates, promos y angles; duración; tipo de combate; road agent; notas ("debe ganar limpio", "squash") |
| **Angles** | Plantillas de angle (ataque, promo, entrevista, celebración…), quién domina, impacto en el feudo |
| **Ratings** | Nota de cada segmento y del show (de 0 a 100 / letras), evaluación de química y overness |
| **Storylines** | Rivalidades con "heat", progresión, peso narrativo, ventana de clímax |
| **Combates** | Tipos de combate (singles, tag, triple threat, escalera, jaula, gauntlet, battle royal…) con riesgos y requisitos |
| **Títulos** | Títulos con prestigio, historial y defensas |
| **Equipos** | Parejas y stables con experiencia y química |
| **Contratos** | Por aparición, escritos o de desarrollo; exclusividad, cláusulas (creative control, merchandising, tiempo libre), fecha de fin y renovaciones |
| **Vestuario** | Moral, líderes, grupos, conflictos ("backstage", "Locker Room Leader"), quejas, escándalos (drogas, arrestos) |
| **Lesiones** | Severidad, tiempo de baja, riesgo según el estilo y la seguridad del combate |
| **Producción** | Contrato de TV, cadena, horario, PPV, eventos en casa (house shows), tours, recintos y capacidad, producción (pirotecnia…) |
| **Finanzas** | Taquilla, merchandising, TV, PPV, patrocinadores, salarios, costes de producción |
| **Dueño** | Dueño y booker separados; si juegas como booker, el dueño tiene preferencias y puede despedirte |
| **IA** | Empresas rivales con su propio booking, guerras de empresas, crecimiento y caída de empresas |
| **Desarrollo** | Territorios de desarrollo, escuelas de lucha, entrenadores, nuevos talentos que se gradúan |
| **Notas y noticias** | Feed de "dirt sheets", noticias de la industria, rumores |
| **Otros** | Comentaristas, árbitros, staff, eventos históricos, "momentum", "overness", lo que dejan ver los atributos ocultos |
| **Editor** | Editor completo de la BD |

### 1.4 Conclusiones del análisis

1. **El bucle principal** de TEW (planificar la card → simular → leer las notas → ajustar) es el corazón del género. Hay que hacerlo **rápido y satisfactorio**, porque TEW es potente pero tiene una interfaz densa y lenta.
2. **De FM tomamos** la bandeja de entrada como hilo narrativo, las promesas y la gestión de personas.
3. **De Football GM tomamos** la arquitectura web ligera, la generación aleatoria, la simulación rápida de años, el JSON para mods y el modo Dios.
4. **Huecos que podemos aprovechar**: una UX moderna (arrastrar y soltar la card), historias emergentes visibles, un buen sistema de rivalidades, una curva de aprendizaje suave (tutorial y asistentes) y versión móvil.

---

## Parte 2: pipeline completo de funciones

La prioridad indica cuándo entra cada función: **P0** = MVP jugable, **P1** = juego completo, **P2** = profundidad, **P3** = extras y post-lanzamiento.

### Módulo A: núcleo y motor
| # | Función | Prioridad |
|---|---|---|
| A1 | Calendario semanal con avance de días o semanas | P0 |
| A2 | Partidas guardadas (IndexedDB), con varias partidas | P0 |
| A3 | Generador de números aleatorios con semilla (reproducible para depurar) | P0 |
| A4 | Simulación en un Web Worker para no bloquear la interfaz | P1 |
| A5 | Simulación rápida de N semanas o años con la IA haciendo de booker | P1 |
| A6 | Exportar e importar el universo en JSON | P1 |
| A7 | Modo Dios / editor en vivo | P2 |
| A8 | Sistema de eventos aleatorios (scripting de eventos) | P2 |

### Módulo B: universo y base de datos
| # | Función | Prioridad |
|---|---|---|
| B1 | Generador procedural de luchadores (nombre, apodo, atributos, estilo, edad, nacionalidad) | P0 |
| B2 | Generador de empresas (tamaño, región, estilo de producto) | P0 |
| B3 | Regiones del mundo (México, EE. UU., Japón, Reino Unido…) con popularidad por región | P1 |
| B4 | Avatares generados (al estilo de facesjs) con máscaras y trajes | P2 |
| B5 | Editor de BD (crear y editar luchadores, empresas y títulos) | P2 |
| B6 | Universos prediseñados / "escenarios" de inicio | P3 |

### Módulo C: luchadores
| # | Función | Prioridad |
|---|---|---|
| C1 | Atributos in-ring: técnica, brawling, aéreo, potencia, psicología, selling, seguridad | P0 |
| C2 | Atributos de carisma: micrófono, carisma, star quality, actuación, apariencia | P0 |
| C3 | Atributos físicos: resistencia, dureza, atletismo | P0 |
| C4 | Overness (popularidad) y momentum | P0 |
| C5 | Alineación Face / Heel / Tweener y cambio de bando | P0 |
| C6 | Posición en la card (Main Event → Jobber) | P0 |
| C7 | Atributos ocultos: profesionalismo, ego, lealtad, consistencia, potencial | P1 |
| C8 | Gimmick con rating, desgaste y cambio de gimmick | P1 |
| C9 | Estilo de lucha (Lucha Libre, Strong Style, Sports Entertainment, Hardcore, Técnico, High-flyer) | P1 |
| C10 | Envejecimiento y curva de carrera, retiro | P1 |
| C11 | Personalidad (rasgos que afectan la moral y la negociación) | P1 |
| C12 | Máscaras y cabelleras (apuestas en luchas de apuestas), identidad oculta | P2 |
| C13 | Rasgos especiales ("Big Match Player", "Injury Prone", "Workhorse") | P2 |
| C14 | Movimientos finales y movimientos característicos | P2 |
| C15 | Familias / dinastías / legados | P3 |

### Módulo D: booking de shows (el corazón)
| # | Función | Prioridad |
|---|---|---|
| D1 | Constructor de la card: añadir segmentos (combate, promo, angle) y ordenarlos | P0 |
| D2 | Elegir participantes, ganador y tipo de final (limpio, trampa, DQ, count-out, no contest) | P0 |
| D3 | Duración del segmento con límite de tiempo del show | P0 |
| D4 | Tipos de combate: singles, tag, triple threat, fatal 4-way | P0 |
| D5 | Tipos especiales: escalera, jaula, mesas, sin descalificación, Royal Rumble, relevos australianos (trios) | P1 |
| D6 | Luchas de apuestas (máscara contra máscara, cabellera) | P1 |
| D7 | Promos con tono (insulto, desafío, celebración, emotiva) | P1 |
| D8 | Plantillas de angles (ataque por la espalda, traición, regreso sorpresa, firma de contrato) | P1 |
| D9 | Notas para el road agent ("hacer que X se vea fuerte", "squash", "spot fest") | P1 |
| D10 | Interferencias, debuts sorpresa, regresos | P2 |
| D11 | Plantillas de cards reutilizables | P2 |
| D12 | Asistente de booking (sugiere la card) | P2 |
| D13 | Interfaz de arrastrar y soltar | P1 |

### Módulo E: simulación y ratings
| # | Función | Prioridad |
|---|---|---|
| E1 | Fórmula de calidad del combate (habilidad, química, estilo, duración, tipo) | P0 |
| E2 | Rating del segmento (0-100 / estrellas) y del show | P0 |
| E3 | Reacción del público (pop, heat, silencio, abucheos al face) | P0 |
| E4 | Cambio de overness y momentum según el resultado | P0 |
| E5 | Química entre luchadores (se descubre con el tiempo) | P1 |
| E6 | Comentario textual "play-by-play" del combate | P1 |
| E7 | Riesgo de lesión según el estilo, la seguridad y el tipo de combate | P1 |
| E8 | Botches y momentos inesperados | P2 |
| E9 | Fatiga y sobreexposición del público (repetir el mismo combate) | P2 |
| E10 | Show en "vivo" paso a paso con decisiones en directo | P3 |

### Módulo F: storylines y rivalidades
| # | Función | Prioridad |
|---|---|---|
| F1 | Crear un feudo entre luchadores o equipos | P0 |
| F2 | Heat del feudo que crece con segmentos y decae por inactividad | P1 |
| F3 | Fases del feudo: inicio, construcción, clímax, cierre | P1 |
| F4 | Evaluación del pago (combate de clímax en el PPV) | P1 |
| F5 | Storylines con varios capítulos y un tablero visual (línea de tiempo) | P2 |
| F6 | Historias emergentes sugeridas por el sistema ("X y Y tienen química, ¿feudo?") | P2 |

### Módulo G: títulos
| # | Función | Prioridad |
|---|---|---|
| G1 | Crear títulos (mundial, secundario, parejas, femenil, crucero, trios) | P0 |
| G2 | Prestigio del título según los campeones y las defensas | P1 |
| G3 | Historial de reinados y estadísticas | P1 |
| G4 | Torneos (eliminación, round robin, al estilo G1) | P2 |
| G5 | Títulos vacantes, unificaciones | P2 |

### Módulo H: equipos y stables
| # | Función | Prioridad |
|---|---|---|
| H1 | Parejas con experiencia y química | P1 |
| H2 | Stables / facciones con líder | P1 |
| H3 | Mánagers y valets | P2 |
| H4 | Traiciones y disoluciones | P2 |

### Módulo I: roster y contratos
| # | Función | Prioridad |
|---|---|---|
| I1 | Lista del roster con filtros y orden | P0 |
| I2 | Contratos: salario, duración, por aparición o semanal | P0 |
| I3 | Agentes libres y ofertas | P1 |
| I4 | Negociación con prioridades del luchador (dinero, push, fechas, creative control) | P1 |
| I5 | Renovaciones, fin de contrato, liberaciones | P1 |
| I6 | Cláusulas: exclusividad, creative control, porcentaje de merchandising, viajes | P2 |
| I7 | Ojeadores, scouting y talento desconocido (atributos con niebla) | P2 |
| I8 | Intercambios o préstamos entre empresas (al estilo de AAA/CMLL/NJPW) | P3 |

### Módulo J: vestuario y personas
| # | Función | Prioridad |
|---|---|---|
| J1 | Moral individual (afectada por el push, las derrotas, el salario y el tiempo en TV) | P1 |
| J2 | Relaciones (amigos, enemigos, pareja) | P2 |
| J3 | Líder del vestuario, grupos o "kliques" | P2 |
| J4 | Quejas, peticiones y promesas (al estilo de FM) | P2 |
| J5 | Incidentes en el backstage (peleas, escándalos, arrestos, no presentarse) | P2 |
| J6 | Negarse a perder (ego y creative control) | P2 |

### Módulo K: lesiones y salud
| # | Función | Prioridad |
|---|---|---|
| K1 | Lesiones con gravedad y tiempo de baja | P1 |
| K2 | Luchar lesionado (más riesgo) | P2 |
| K3 | Equipo médico y presupuesto de recuperación | P3 |

### Módulo L: negocio y producción
| # | Función | Prioridad |
|---|---|---|
| L1 | Finanzas: ingresos (taquilla) y gastos (salarios) | P0 |
| L2 | Programa semanal de TV más eventos especiales (PPV) | P0 |
| L3 | Recintos según el tamaño (arena, gimnasio, estadio) y venta de entradas | P1 |
| L4 | Contrato de TV / streaming, audiencia (ratings de TV) | P1 |
| L5 | Merchandising por luchador | P1 |
| L6 | Patrocinadores | P2 |
| L7 | House shows y tours | P2 |
| L8 | Producción (pirotecnia, entradas, escenario) con coste y bonus | P2 |
| L9 | Crecimiento de la empresa (Local → Regional → Nacional → Global) | P1 |

### Módulo M: dueño y carrera del booker
| # | Función | Prioridad |
|---|---|---|
| M1 | Objetivos del dueño o la junta (rating, dinero, popularidad) | P1 |
| M2 | Satisfacción del dueño y despido | P1 |
| M3 | Modo carrera: tu reputación como booker y ofertas de trabajo de otras empresas | P2 |
| M4 | Modo "dueño-booker" (control total) frente a "booker contratado" | P2 |
| M5 | Logros | P3 |

### Módulo N: mundo vivo / IA
| # | Función | Prioridad |
|---|---|---|
| N1 | Empresas rivales simuladas (shows, resultados, campeones) | P1 |
| N2 | La IA ficha talento y compite por agentes libres | P1 |
| N3 | Guerras de empresas (shows el mismo día, robar estrellas) | P2 |
| N4 | Empresas que nacen y quiebran | P2 |
| N5 | Escena indie generada (para el scouting) | P2 |

### Módulo O: desarrollo de talento
| # | Función | Prioridad |
|---|---|---|
| O1 | Progresión de atributos por edad, experiencia y entrenamiento | P1 |
| O2 | Escuela / territorio de desarrollo propio | P2 |
| O3 | Mentores (veteranos que enseñan) | P2 |
| O4 | Generación anual de novatos | P1 |

### Módulo P: medios, noticias e historia
| # | Función | Prioridad |
|---|---|---|
| P1 | Bandeja de entrada (eventos, quejas, ofertas, lesiones) | P0 |
| P2 | Reseña del show (reporte con notas al estilo de un "dirt sheet") | P0 |
| P3 | Noticias de la industria y rumores | P2 |
| P4 | Premios anuales (luchador del año, combate del año, feudo del año) | P2 |
| P5 | Salón de la Fama | P2 |
| P6 | Récords y estadísticas históricas | P2 |
| P7 | Redes sociales simuladas (reacción de los fans) | P3 |

### Módulo Q: interfaz y experiencia
| # | Función | Prioridad |
|---|---|---|
| Q1 | Panel principal (dashboard): próximo show, finanzas, bandeja de entrada, top del roster | P0 |
| Q2 | Perfil completo del luchador | P0 |
| Q3 | Comparador de luchadores | P2 |
| Q4 | Tutorial y ayudas contextuales | P2 |
| Q5 | Diseño adaptable (móvil y tablet) | P1 |
| Q6 | Idiomas: español e inglés (i18n) | P1 |
| Q7 | Tema oscuro y claro | P2 |
| Q8 | Gráficas (evolución de la overness, finanzas, ratings) | P2 |

---

## Parte 3: fases de construcción

```
FASE 0: fundaciones                                       (base técnica)
  └─ Proyecto, motor de calendario, RNG, guardado, modelos de datos
FASE 1: MVP "Primer show"                                 (todo P0)
  └─ Universo generado → roster → booking de la card → simulación → ratings → reseña
     → la overness cambia → finanzas básicas → siguiente semana
FASE 2: "Temporada completa"                              (P1 núcleo)
  └─ Feudos, títulos con historial, PPV, contratos, agentes libres, lesiones,
     moral, rivales con IA, progresión y envejecimiento, dueño con objetivos
FASE 3: "Mundo vivo"                                      (P1 restante + P2)
  └─ Vestuario profundo, guerras de empresas, torneos, stables, scouting,
     escuela, premios, Salón de la Fama, editor, modo Dios
FASE 4: pulido y extras                                   (P3)
  └─ Shows en vivo, redes sociales, escenarios, logros, dinastías
```

**Criterio de cierre del MVP (Fase 1):** puedo crear un universo, ver mi roster, armar una card de 5 o 6 segmentos, simularla, leer una reseña con notas, ver cambiar la popularidad y el dinero, y avanzar 10 semanas sin errores.

---

## Parte 4: propuesta técnica (para validar)

| Decisión | Propuesta | Por qué |
|---|---|---|
| Plataforma | **Juego web** (navegador), instalable como PWA | Sin servidor, multiplataforma, igual que Football GM |
| Lenguaje | **TypeScript** | Tipado para modelos de datos complejos |
| Interfaz | **React + Vite** | Rápido, con un ecosistema enorme |
| Estado | Zustand | Simple |
| Persistencia | IndexedDB (Dexie) | Partidas grandes en local |
| Simulación | Motor en TypeScript puro, independiente de la interfaz, en un Web Worker | Probado y rápido |
| Pruebas | Vitest | Pruebas del motor de simulación |
| Estilos | Tailwind | Interfaz rápida y consistente |

**Arquitectura:** `engine/` (lógica pura, sin interfaz) · `data/` (modelos y generadores) · `ui/` (React) · `workers/`.

---

## Preguntas para aprobar

1. **¿Plataforma?** Juego web (recomendado) o escritorio o algo distinto.
2. **¿Idioma del juego?** Español, inglés o ambos desde el inicio.
3. **¿Ambientación?** Universo 100 % ficticio y generado (recomendado: evita problemas de derechos de imagen) o base de datos ficticia diseñada a mano.
4. **¿Enfoque cultural?** Lucha libre mexicana (máscaras, apuestas, trios, rudos y técnicos) como sabor principal, o un mundo global equilibrado.
5. **¿Alcance?** ¿Empezamos por la Fase 0 y la Fase 1 (MVP)? ¿Quieres mover alguna función de prioridad?
