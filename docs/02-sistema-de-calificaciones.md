# Sistema de calificaciones

> Cómo se califican los luchadores, los combates, las promos y los shows.
> Todas las fórmulas viven en `src/engine/ratings/` y este documento usa los mismos números.
> Para comprobar las fórmulas hay tres herramientas: `npm test`, `npm run calibrate` (genera `docs/calibration-report.md`) y la pestaña **Ratings Lab** del juego.

---

## 1. Escala

| Qué | Escala interna | Cómo se muestra |
|---|---|---|
| Atributos del luchador | 1–99 | Número con color y letra (A+ … F) |
| Calificaciones derivadas (OVR, RING, MIC, STAR, DRAW) | 0–100 | Número y letra |
| Combates | 0–100 | **Estrellas** de 0 a 5 en cuartos (rating ÷ 20). Por debajo de ¼★ es un "DUD" |
| Promos / angles | 0–100 | Número |
| Shows | 0–100 | Número y estrellas |

Colores: **≥85 dorado**, ≥70 verde, ≥55 azul, ≥40 gris, <40 rojo.

---

## 2. Luchadores

### 2.1 Atributos (14 visibles)

| Grupo | Atributos |
|---|---|
| **En el ring** | technical, brawling, aerial, psychology, selling, safety |
| **Físicos** | stamina, strength, agility, toughness |
| **Entretenimiento** | charisma, mic, acting, starQuality |

**Ocultos** (el jugador no los ve con exactitud): potential, consistency, professionalism, ego, injuryProneness.

**Dinámicos** (cambian cada semana): popularidad **por región** (8 regiones), momentum (−100…+100), condición física, moral.

### 2.2 Calificaciones derivadas

| Rating | Fórmula | Para qué sirve |
|---|---|---|
| **RING** (in-ring) | 30 % habilidad principal* + 25 % psychology + 15 % selling + 10 % safety + 20 % acondicionamiento (65 % stamina + 35 % agility) | Calidad de los combates |
| **MIC** (promo) | 45 % mic + 35 % charisma + 20 % acting | Calidad de las promos |
| **STAR** (aura) | 55 % starQuality + 45 % charisma | "Parece una estrella" |
| **OVR** (general) | 50 % RING + 25 % MIC + 25 % STAR | Valor como talento, **sin contar la popularidad** |
| **POP** | Popularidad en la región elegida (o promedio ponderado por tamaño de mercado) | Cuánta gente lo conoce |
| **DRAW** (taquilla) | 70 % POP + 20 % STAR + 10 % momentum | Cuánto vende |

\* **Habilidad principal**: se ordenan technical, brawling, aerial y strength de mayor a menor y se ponderan 55 % / 25 % / 12 % / 8 %. Así, un luchador aéreo excelente no se castiga por ser malo en lo técnico, porque cada estilo cuenta por igual.

> **Decisión de diseño:** el OVR no incluye la popularidad. Un talento indie desconocido puede tener OVR 80 y POP 15. Encontrarlo y hacerlo estrella es parte del juego.

### 2.3 Generación y edad

- Cada luchador nace con un **nivel** (talento base). Sus atributos se tiran alrededor de ese nivel, con un sesgo según el **estilo** (un highflyer tiene +22 en aerial y −12 en strength, por ejemplo) y la región (en México predominan los aéreos, en el Reino Unido los técnicos).
- **Edad**: lo físico baja después de los 34 (−1.6 por año); psychology, selling, mic y safety mejoran con la experiencia (hasta +12).
- La popularidad inicial depende del nivel, la edad y el tamaño de su empresa, y se **contagia** a las regiones cercanas (EE. UU. y Canadá, México y Sudamérica, el Reino Unido y Europa).

---

## 3. Combates

```
raw    = (1 − c) × Performance + c × Crowd + Chemistry + StyleClash + Finish + Luck + Classic − Repeat
rating = SoftCap(raw, DurationCap(minutes))
```

`c` es el **peso del público**, que se elige al crear la partida:

| Estilo | Lucha | Público |
|---|---|---|
| **Workrate** (por defecto) | 70 % | 30 % |
| **Sports entertainment** | 60 % | 40 % |

### 3.1 Performance (qué tan bien se lucha)

1. **Base de cada luchador** = RING, mezclado con habilidades especiales según el tipo de combate (en una escalera pesan aerial, toughness y agility; en un combate de sumisión, technical y selling). Se multiplica por la condición física (0.7 a 1.0).
2. **El mejor lleva el combate**: promedio + 30 % de la distancia al mejor.
3. **Eslabón débil**: si alguien está por debajo de 45, se restan 0.6 puntos por cada punto que le falta.
4. **Psicología**: la mejor psychology del combate suma (psych − 60) × 0.12, a pleno efecto a partir de 15 minutos.
5. **Duración contra stamina**: cada luchador aguanta `6 + stamina × 0.25` minutos antes de que el combate decaiga. Cada minuto de más resta 1.2.
6. **Riesgo**: las estipulaciones espectaculares suman (escalera +4, jaula +3, no DQ +2, battle royal −3).
7. **Gran ocasión**: en los eventos grandes los luchadores rinden más. Suma 0.45 × la atmósfera (ver 3.2).

### 3.2 Crowd (cuánto le importa al público)

`45 % popularidad (65 % el más famoso, 35 % el segundo) + 15 % star power + 20 % heat del feudo + 10 % dinámica face/heel + 10 % prestigio del título + atmósfera`

**Atmósfera** (puntos que se suman al público):

| | Main event | Resto de la card |
|---|---|---|
| TV semanal | 0 | 0 |
| Special mensual | +8 | +3 |
| Flagship anual | +15 | +5 |

La dinámica face/heel vale 75 si hay face contra heel, 62 si hay un tweener y 50 si son del mismo bando.

### 3.3 Modificadores

| Factor | Rango | Notas |
|---|---|---|
| **Chemistry** | −8 … +8 | Oculta y fija por pareja. La mayoría de las parejas son neutras (distribución triangular). Se irá descubriendo al trabajar juntos (fase 2). |
| **Style clash** | −2 … +4 | highflyer contra powerhouse +4, dos highflyers +3, dos técnicos +3, entertainer contra técnico −2… |
| **Finish** | 0 … −8 | Limpio 0, trampa −1.5, interferencia −3, DQ o countout −6, no contest −8. *A cambio*, los finales sucios suben más el heat del feudo. |
| **Luck** | ±σ | σ = 1.5 + (100 − consistency) ÷ 20. Un luchador inconsistente es una lotería. |
| **Repeat** | −5 | Si **ese mismo combate** ya se vio en las últimas 3 semanas. |
| **Instant classic** | +7 | 20 % de probabilidad si se cumplen **todas** estas condiciones: main event de special o flagship, RING promedio ≥ 72 y nadie por debajo de 60, heat ≥ 40, y 20 minutos o más. Es la forma de buscar un 5★ a propósito. |

### 3.4 Tope por duración (suave)

`DurationCap = 25 + 80 × (1 − e^(−min/7))`

| Minutos | 3 | 5 | 10 | 15 | 20 | 25 | 30 |
|---|---|---|---|---|---|---|---|
| Tope | 53 | 64 | 86 | 96 | 100 | 103 | 104 |

El tope es **suave**: hasta 8 puntos por debajo no hace nada. A partir de ahí la nota se curva y se acerca al tope sin llegar nunca a él (`tope − 8·e^(−exceso/8)`). Antes, con un tope duro, todos los grandes combates se amontonaban justo en el límite, y como con 25 minutos ese límite era 97.9 (que ya es 5★), había tantos combates de 5★ como de 4¾★.

Un combate de 4 minutos nunca será un clásico. Para llegar a 5★ hacen falta más de 20 minutos **y** todo lo demás.

### 3.4.1 La escala de estrellas en la práctica

Medido en 10 mundos simulados de un año cada uno (unos 3,200 combates por año en todo el mundo):

| Por año, en todo el mundo | 4★ | 4¼★ | 4½★ | 4¾★ | 5★ |
|---|---|---|---|---|---|
| Workrate | ~150 | ~47 | ~16 | ~2.7 | ~1.6 |
| Sports entertainment | ~93 | ~27 | ~7 | ~2.2 | ~1.6 |

Cada cuarto de estrella es claramente más raro que el anterior, y el 5★ sale una o dos veces al año. Las cifras se recalculan con `npm run calibrate` (sección 4 de `docs/calibration-report.md`).

### 3.5 Escenarios de calibración (verificados)

Son los objetivos de diseño. `npm test` falla si alguno se sale de su rango.

| Escenario | Promedio | Estrellas | Objetivo |
|---|---|---|---|
| Main event soñado (90 contra 90, POP 85, feudo caliente, título, 25 min) | 91 | ★★★★½ | 82–95 |
| Excelentes pero desconocidos (88, POP 25, 20 min) | 75 | ★★★¾ | 66–78 |
| Estrellas que no saben luchar (RING 45, POP 85, 15 min) | 51 | ★★½ | 50–64 |
| Midcard sólido (60, POP 50, 12 min) | 55 | ★★¾ | 50–62 |
| Relleno del undercard (40, POP 20, 8 min) | 32 | ★½ | 28–42 |
| Novatos a 20 minutos (30, stamina 30) | 12 | ½★ | 0–22 |
| Élite carga a un novato (90 + 35, 12 min) | 61 | ★★★ | 48–62 |
| Élite con prisa (4 min) | 59.7 | ★★★ | 54–60 |
| Squash de una estrella (3 min) | 50 | ★★½ | 44–53 |
| Buen combate, final por DQ (72, 15 min) | 61 | ★★★ | 56–68 |

### 3.6 Lo que dejan los combates

- **Popularidad**: un combate solo **construye** a un luchador si supera lo que el público espera de alguien de su fama: `esperado = 35 + 0.4 × POP`. Una estrella con POP 80 necesita más de 67 para crecer; un desconocido con POP 20 crece con 43. Además: ganar suma (más si es una sorpresa), perder resta y un squash castiga al perdedor. Todo se multiplica por la exposición de cada región (público en vivo, alcance de la cadena de TV, PPV) y por el tamaño del evento (special ×1.5, flagship ×2, main event ×1.3). Los rendimientos son decrecientes cerca de 0 y de 100.
- **Momentum**: ganar +6, perder −5, y se reduce un 15 % cada semana.
- **Feudo**: cada combate suma heat. **Repetir el mismo combate en menos de 3 semanas resta heat y 5 puntos de nota**, porque el público se cansa. Un final limpio en un special **cierra** el feudo (blow-off); un final sucio pide revancha.
- **Lesiones**: la probabilidad depende de los minutos, de injuryProneness, del safety de los rivales, de la estipulación y del cansancio.
- **Títulos**: un buen combate titular sube el prestigio del título y uno malo lo baja.

---

## 4. Promos y angles

```
raw = 0.60 × Talk + 0.40 × Crowd − LengthPenalty + Luck(σ 3)
```

- **Talk**: en una promo cuenta MIC; en un angle, 50 % acting + 30 % charisma + 20 % mic. El mejor orador lleva el segmento.
- **Crowd**: 55 % POP + 20 % STAR + 25 % heat.
- **Duración ideal de 3 a 8 minutos.** Pasado ese tiempo resta 1 por minuto si Talk es al menos 70, y 2.5 por minuto si no. Menos de 2 minutos resta 4.

---

## 5. Shows

- **Promedio ponderado por minutos.** El **main event pesa ×2** y el **opener ×1.25**, porque la primera y la última impresión importan.
- **Flujo**: 3 segmentos hablados seguidos restan 3. Terminar sin combate resta 2.
- **Tiempo**: se espera usar alrededor del 75 % del tiempo del show en segmentos (el resto son entradas, anuncios y resúmenes). Un show demasiado corto resta 4 y uno que se pasa resta 3.

---

## 6. Storylines

- Los feudos **solo los crea el booker**: tú (pantalla de booking) o el planificador de la IA. Un combate cualquiera ya no crea un feudo.
- La IA mantiene un feudo por cada título (campeón contra un aspirante de su mismo género, preferiblemente del bando contrario) y completa con feudos entre estrellas (local 2, regional 3, nacional 4, global 5 en total).
- Calendario de un feudo: empieza con heat 20 → en la TV los rivales **hablan** (promos y angles: +4 a +10 de heat cada uno) y luchan contra otros → el combate se guarda para el **special**, donde se resuelve.
- Cada semana el heat baja un 10 %. Un feudo con menos de 8 se apaga solo.

## 7. Calendario, eventos y TV

| Concepto | Funcionamiento |
|---|---|
| **Día a día** | El juego avanza un día a la vez. Cada día se simulan los shows de **todas** las empresas. El juego se detiene cuando te toca un show sin card. |
| **TV semanal** | Cada show tiene día y duración fijos (60, 120 o 180 min) y puede tener contrato de TV. |
| **Specials mensuales** | El último domingo o sábado del mes. Venden PPV / streaming. |
| **Flagship anual** | Sustituye al special de ese mes: más largo, en un recinto mayor, con más hype y el doble de impacto. |
| **Semana** | El sábado por la noche se paga la nómina, baja el momentum, se erosiona la popularidad sin exposición y se enfrían los feudos. |
| **Audiencia de TV** | `viewers = Σ hogares × alcance% × 6 % × (POP empresa)^1.5 × calidad reciente`. El rating es viewers ÷ hogares alcanzables. |
| **Contratos de TV** | Pagan una cuota por episodio y tienen un **rating objetivo**. 4 semanas antes del final, la cadena compara: si el promedio cae por debajo del 60 % del objetivo, cancela. Si no, ofrece renovar con más o menos dinero (de ×0.7 a ×1.5). |
| **Nuevas cadenas** | El día 1 de cada mes, las cadenas pueden ofrecer un contrato a tus shows que no tienen TV. |
| **PPV** | `compras = Σ hogares × (POP/100)^4 × 0.83 %`. La cuarta potencia hace del PPV un negocio de empresas grandes. |
| **Taquilla** | Asistencia = capacidad × ocupación, con ocupación según POP empresa + DRAW de las 3 estrellas principales (+15 % en specials, +30 % en el flagship). |

---

## 8. Cosas que la verificación encontró y se corrigieron

La primera versión de las fórmulas **no pasó** la calibración:

1. **Combates demasiado buenos**: el 27 % eran de 4★ o más. Se bajó el talento medio de los rosters, se redujo el efecto "carry" y se castigó más al eslabón débil. **Ahora: 7 % de 4★ o más, 0.2 % de 4½★ o más.**
2. **Inflación de popularidad**: todas las empresas y estrellas subían sin parar. Ahora el cambio se mide **contra lo esperado** según la fama de cada uno.
3. **La IA repetía el mismo main event cada semana** y el heat llegaba a 100. Ahora hay variedad en el booking y penalización por repetir.
4. **Economía demasiado generosa**: una empresa regional ganaba millones con PPV. Ahora el PPV usa la potencia 4, hay costes de operación por evento y salarios según la región (México 0.4×, Japón 0.8×…).
5. **No había casi nada por encima de 4½★** y el 5★ se amontonaba en el tope: se cambió a tope suave, se añadieron la atmósfera y el instant classic.
6. **Cada combate creaba un "feudo"**: había decenas de feudos basura con heat de 10–20 y los main events llegaban fríos a los specials. Ahora los feudos son historias de verdad que llegan al special con heat de 50 a 95.
7. **La popularidad se comprimía**: las estrellas grandes caían (97 → 81 en un año) y las de una empresa regional se volvían estrellas nacionales. Ahora la exposición en vivo depende del recinto, solo se erosiona quien no sale en pantalla y hay un **techo de plataforma** (hasta 25 puntos por encima de la popularidad de tu empresa en esa región).

## 9. Decisiones tomadas

| Pregunta | Decisión |
|---|---|
| ¿Qué tan raro es el 5★? | 1–2 al año en el mundo, con 4½★ y 4¾★ escalonados por debajo. |
| ¿Puede un luchador élite cargar a un novato hasta ~3★? | Sí. |
| ¿Peso del público? | Opción de partida: Workrate 70/30 o Sports entertainment 60/40. |
| ¿Endurecer la economía? | En la fase 2, junto con los contratos y el staff. |
