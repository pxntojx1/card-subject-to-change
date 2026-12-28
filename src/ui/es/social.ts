import type { SOCIAL_LINES } from '../../engine/social';

/**
 * Posts in Spanish. Each block follows the English bank of the same name in engine/social.ts,
 * line by line; a test checks that both have the same number of lines and the same names.
 */
const RAW = String.raw`
@matchGreat
{a} vs {b} fue INCREÍBLE. {stars} y no acepto discusión.
Necesito un minuto después de {a} vs {b}. ¿Qué acabamos de ver?
{a} y {b} se robaron {show}. Repítanla en un escenario más grande.
Esa lucha de {a} vs {b} entra en mi lista de fin de año.
Aplaudiendo de pie en mi sala por {a} y {b}.
Los conteos de dos en {a} vs {b}. Me levanté del sillón tres veces.
{a} vs {b} contó una historia desde el primer agarre hasta el último conteo. Eso es lucha.
Alguien recorte los últimos cinco minutos de {a} vs {b} y mándeselos a todo el mundo.
En mi grupo no paran de hablar de {a} vs {b}.
Cada vez que creí que {a} vs {b} se acababa, subía otra marcha.
Vine por la estelar. De {show} voy a recordar {a} vs {b}.
{w} y {l} no le deben nada a nadie después de eso. Los dos lados parecían estrellas.
Ya vi {a} vs {b} dos veces más. El ritmo fue perfecto.
{a} vs {b} es la lucha que le enseñas a quien dice que esto es falso.
Denles una serie a {a} y {b}. Al mejor de cinco. Las veo todas.
{stars} para {a} vs {b}. Y a lo mejor me quedo corto.
NO MANCHEEEEEN????????? HERMANO QUÉEEEEEEE. {a} vs {b} FUE UNA LOCURAAAAA
Nunca, pero nunca, me voy a cansar de ver a {a} y {b}. Nacieron para luchar entre sí.
Si me dices que hay dioses entre nosotros después de {a} vs {b}, te creo.
{a} v {b}\n{show}\n{stars}\nMuy buenos contraataques y golpes de verdad. Me gustó mucho.
{w} estuvo enorme en esta lucha. La hizo sentir todavía más grande.
Concentración. Misión. Electricidad pura. {w} es la definición de aura. TREMENDO.
¡Eso es lucha!
{w} ES DIOS Y NO ME CALLO
{a} vs {b} me tuvo gritándole a la tele. Para bien.
HERMANO. {a}. {b}. QUÉ.
{w} y {l} lucharon como si les fuera la vida.
cómo puede ser TAN buena {a} vs {b}
{a} vs {b} es mi nueva lucha para los días malos
Cada movimiento en {a} vs {b} significó algo. Hermoso.
el público en {a} vs {b} estaba ELÉCTRICO
{stars}. {a} vs {b}. Esa es la reseña.
{w} cerrando la lucha a la perfección. Piel de gallina.
Alguien vea cómo está {l}, lo dejó TODO en esa lucha
@matchGood
Muy buen trabajo de {a} y {b} esta noche.
{a} vs {b} cumplió. Buena lucha.
Disfruté {a} vs {b} más de lo que esperaba.
{w} se vio fuerte hoy. Que siga así.
Linda lucha entre {a} y {b}. Hizo justo lo que tenía que hacer.
{a} vs {b} tuvo un gran cierre.
Buena química entre {a} y {b}. Vería una revancha.
Esa {a} vs {b} fue mejor de lo que tenía derecho a ser.
Limpia, ágil y divertida. {a} vs {b} estuvo muy bien.
Que ganara {w} fue la decisión correcta.
Nada del otro mundo de {a} y {b}, solo buena lucha.
Sin hacer ruido, una de las mejores de {show}: {a} vs {b}.
{l} perdió, pero se vio de lujo.
Denles cinco minutos más a {a} y {b} la próxima y es un lujo.
{a} v {b}\n{show}\n{stars}\nCorta y divertida. Quiero ver hacia dónde van sus próximas luchas.
{w} y {l} hicieron cosas muy duras ahí. Buena lucha.
{a} vs {b} estuvo bien. Sin quejas.
Muy entretenido lo de {a} y {b}.
{w} viene en racha. Que no pare.
{a} vs {b} fue sólida. No me molestaría una revancha.
Buena lucha a golpes entre {a} y {b}.
{a} y {b} tienen algo. Constrúyanlo.
No fue un clásico, pero {a} vs {b} se dejó ver muy bien.
{l} quedó bien en la derrota. Respeto.
@matchMeh
{a} vs {b} estuvo bien. Solo bien.
Lucha correcta de {a} y {b}. Nada memorable.
Ni mala ni buena. A {a} vs {b} le faltó algo.
A {a} vs {b} le faltó el tercer acto.
Vi {a} vs {b}. No podría contarte ni un solo movimiento.
Correcto lo de {a} y {b}, pero el público nunca se metió.
Lucha de relleno. Ganó {w}. A otra cosa.
{a} vs {b} fue una lucha que ocurrió.
Buenos momentos en {a} vs {b}, y mucho descanso entre ellos.
Era {a} vs {b}. Y fue lo que pensé que sería.
Ojalá {a} y {b} hubieran llegado con una historia. Cuesta que te importe.
{a} vs {b}. Bueno.
{a} vs {b} fue... una lucha.
Me distraje durante {a} vs {b} y no me perdí nada.
Ganó {w}. Es todo lo que tengo que decir.
Lucha correcta, lucha olvidable. {a} vs {b}.
{a} y {b} hicieron lo suyo. Nadie hizo nada nuevo.
A {a} vs {b} le sobraban cinco minutos o le faltaba mucho fuego.
Lucha para tener de fondo. {a} vs {b}.
No fue mala. No fue nada. {a} vs {b}.
{a} vs {b} parecía de gira sin cámaras, pero en la tele.
@matchBad
{a} vs {b} me durmió.
Lucha para ir al baño. Perdón, {a} y {b}.
¿A quién se le ocurrió que {a} vs {b} era buena idea?
Esa lucha tuvo al público mirando el teléfono.
Qué difícil. {a} y {b} nunca estuvieron en la misma página.
Se oía a la gente decidir dónde cenar durante {a} vs {b}.
Varios movimientos de {a} vs {b} pasaron a kilómetros.
{a} vs {b} fueron los {min} minutos más largos de mi semana.
Voy a ser amable: {a} y {b} lo intentaron.
No sé cuál era el plan con {a} vs {b}. Por lo visto, nadie lo sabía.
Público muerto, trabajo descuidado. {a} vs {b} no fue.
Si vuelven a poner {a} vs {b}, cambio de canal.
De verdad creo que {a} vs {b} es de las peores luchas que he visto en vivo. Lo que hacen es ridículo.
Enséñame una secuencia de {a} vs {b} que no parezca un número de circo ensayado y te doy mi casa. Esto no es lucha.
{a} v {b}\n{show}\n{stars}\nNunca encajó. Mucho salto, nada de historia.
{a} vs {b} fue dolorosa
Dudo que {a} y {b} se conocieran antes de hoy. Cero química.
El público se quedó en silencio con {a} vs {b}. Con razón.
{a} vs {b}. Quiero que me devuelvan esos {min} minutos.
Error tras error. {a} vs {b} fue un desastre.
hermano, qué fue {a} vs {b}
Por favor, no vuelvan a programar {a} vs {b}. Por favor.
{a} vs {b} tuvo la energía de una junta de martes por la mañana.
@longBad
Hace ocho minutos que estaba dispuesto a confesar cualquier crimen con tal de que terminara esta tortura de lucha.
@classic
LUCHA DEL AÑO. {a} y {b} tiraron la casa en {show}.
Llevo 20 años viendo lucha y {a} vs {b} está a la altura de cualquiera.
Cuéntales a tus amigos que viste {a} vs {b} en vivo. Eso fue historia.
Se va a hablar de {a} vs {b} en {show} durante una década.
Estoy temblando. {a} vs {b}. Cinco estrellas. Seis si pudiera.
Eso no fue una lucha. Fue arte. {a} vs {b}, gracias.
Guarden {a} vs {b} en la cápsula del tiempo. Para esto existe este negocio.
{a} vs {b} fue de otro planeta, hermano
me da igual lo que digan, {a} vs {b} es LEGENDARIA
AAAAAAY DIOS MÍOOOOO. {a}. {b}. NO TENGO PALABRAS
@screwy
Otro final raro. Dennos un final limpio por una vez.
¿Un final por {finish}? ¿En serio? El público merecía más.
Con ese final se metieron en un callejón. Vamos, {promo}.
Tanto construir para terminar en {finish}. Clásico de {promo}.
Entiendo proteger a la gente, pero ¿{finish}? ¿Otra vez?
El público abucheó ese final por {finish} y tenía razón.
Veinte minutos de historia y el premio es un final por {finish}. Brutal.
@heelCheat
{w} hizo trampa OTRA VEZ. No lo soporto.
¿Cómo se sale {w} con la suya cada semana?
El réferi necesita lentes. {w} le robó a {l}.
Alguien bórrele esa sonrisita a {w}. {l} se merecía ganar.
{w} es lo peor de la lucha, y lo digo como un cumplido.
Le aventé un cojín a la tele. {w} se robó otra.
Justicia para {l}. Esa no fue una pelea limpia.
@repeat
¿No acabamos de ver {a} vs {b}? Dennos algo nuevo.
¿{a} vs {b} otra vez? Esta ya la vi.
Repetir {a} vs {b} tan pronto fue un error. El público se sabía cada movimiento.
Me encantan {a} y {b}, pero acabamos de ver esta lucha.
Misma lucha, mismos movimientos, menos calor. Dejen descansar {a} vs {b}.
@tooShort
¡La próxima denles a {a} y {b} más de {min} minutos!
Esa lucha se estaba poniendo buena y se acabó.
¿{min} minutos para {a} vs {b}? Eso es un crimen.
Sentí que vimos el tráiler de {a} vs {b}, no la lucha.
Alguien deles a {a} y {b} un tiempo de verdad.
@squash
{w} aplastó a {l}. Mensaje enviado.
Pobre {l}. {w} es una bestia.
Se acabó antes de que estuviera lista mi botana. {w} va en serio.
{w} ni sudó.
Alguien vea cómo está {l}. {w} no tuvo piedad.
Toda división necesita una bola de demolición. Es {w}.
{w} pasó por encima de {l} como si no hubiera nadie.
Eso fue una paliza. {w} es una bestia.
@upset
¡SORPRESA! ¡{w} acaba de vencer a {l}!
Nadie tenía a {w} sobre {l} en sus pronósticos. Victoria enorme.
¿De verdad pasó? ¡{w} le ganó a {l}!
¿{w} sobre {l}? No lo vi venir para nada.
La victoria más grande en la carrera de {w}, y por mucho.
A {l} le van a recordar esa derrota un buen rato.
Nunca den por perdida la causa de {w}. Nunca.
¿¿{w} LE GANÓ a {l}?? No lo vi venir.
Candidata a sorpresa del año: {w} sobre {l}.
{l} perdió con {w}. Mis pronósticos, a la basura.
@newChamp
¡Y EL {title} CAMBIA DE MANOS: {w}!
{w} por fin lo logró. El {title} es suyo. Escalofríos.
Esta noche empieza una nueva era. Felicidades, {w}.
El {title} tiene nuevo hogar. {w}, te lo ganaste.
Grité. {w} se lleva el {title}.
¡Cambio de título! {l} pierde el {title} ante {w}.
Ya era hora. {w} con el {title}. Momento perfecto.
Y NUEVOOOOOOOO
¡¡¡Y NUEVOOOOO!!! EL {title} ES DE {w}
Imagínate terminar así tu reinado. Respeto para {l}, muy poca gente se va de esa forma.
{w} tiene el oro y no estoy llorando, tú estás llorando
POR FIN. {w} con el {title}.
@retains
{w} retiene el {title}. ¿Quién le puede ganar?
Sigue con el oro. {w} siempre encuentra la manera.
{w} sobrevive otra vez. El {title} no se va a ninguna parte.
Creí que {l} ya le había ganado a {w}. No. El oro sigue en su sitio.
{w} está armando un reinado tremendo.
Otra defensa para {w}. La fila de retadores se está quedando corta.
{w} conserva el {title}. ¿Quién sigue?
{l} estuvo cerca, pero el oro sigue con {w}.
{w} retiene. Ese reinado se está poniendo serio.
@injury
Ojalá {n} esté bien. No se vio nada bien.
Que te mejores pronto, {n}.
Esa caída se vio horrible. Pensando en {n}.
Mucha fuerza para {n}. Los médicos salieron muy rápido.
{n} se fue sosteniéndose el brazo todo el camino. Mala señal.
Odio ver esto. A recuperarse, {n}.
@injuryInsider
Me dicen que {n} podría estar fuera un tiempo después de {show}. Más en cuanto sepamos.
Entre bastidores se dice que {n} tiene una lesión. La cartelera puede cambiar.
Primeros reportes: están evaluando a {n} después de {show}. {promo} aún no dice mucho.
Fuentes dicen que {n} se lastimó en {show} y se perderá las próximas fechas.
@promoMeh
Ese segmento de {a} estuvo bien. A lo que sigue.
Promo pasable de {a}. No hay mucho más que decir.
{a} dijo unas palabras. Algunas eran buenas.
No fue mala promo de {a}, solo que no llegó a ningún lado.
El público fue amable durante ese segmento de {a}. Y ya.
La promo de {a} estuvo bien. Le faltó colmillo.
{a} dijo palabras. Las oí. Las voy a olvidar.
No fue la mejor noche de {a} con el micrófono.
{a} se fue un poco por las ramas.
@promoGreat
Lo de {a} con el micrófono esta noche fue otra cosa.
Cada palabra de {a} dio en el blanco. Denle un micrófono cada semana.
Esa promo me puso la piel de gallina.
No se oía ni una mosca mientras hablaba {a}. Eso es control.
{a} acaba de dar la promo del año y no exagero.
Quien le escriba a {a} merece un aumento. Espera, ¿todo fue de {a}? Todavía mejor.
El público se colgó de cada palabra. {a} nació para esto.
A estas alturas pagaría por oír a {a} leer la guía telefónica.
{a} hizo que me importara esta historia en cinco minutos.
Estoy en un punto de mi vida en que solo veo promos y aura. {a} tiene las dos.
me da igual lo que digan, {a} con el micrófono es LEGENDARIO
{a} al micrófono esta noche. Escalofríos.
Cada palabra que dijo {a} hoy pegó.
{a} le vendería hielo a un pingüino con esa promo.
Alguien dele un micrófono a {a} cada semana.
Cuando habla {a}, hay que ver la tele.
Esa promo de {a} se va a citar durante semanas
@angleGreat
Ese segmento de {a} fue un caos, del bueno.
ESO no lo vi venir. {a}, qué momento.
El lugar enloqueció cuando {a} hizo eso.
{a} me hizo necesitar el próximo show ya mismo.
@fallKickout
{on} SE LEVANTÓ DE {fin}. Yo estaba en el suelo.
Nadie se levanta de {fin}. NADIE. Y {on} lo hizo.
Pensé que ya era todo. Y {on} levantó el hombro. Mi corazón.
Cómo se levantó {on}. Cuiden {fin} para siempre, para que vuelva a sentirse así.
@fallKickoutMeh
Todo el mundo sobrevive a {fin} ahora. Antes significaba algo.
Otra persona que aguanta {fin}. Claro.
{fin} ya es un movimiento de transición.
@fallEscape
{on} SALIÓ DE {fin}. Ya no tengo voz.
Cada centímetro que {on} se arrastró hasta las cuerdas me quitó un año de vida.
Nadie sale de {fin}. Y {on} lo hizo.
@fallStolen
{by} venció a {on} con {fin}. QUÉ FALTA DE RESPETO.
Imagínate perder con tu propio remate. {on} no lo va a superar nunca.
{by} haciendo {fin} en la cara de {on}. Este feudo no se ha acabado.
@fallRollup
¡Atraparon a {on}! {by} salió corriendo como quien roba algo, porque eso hizo.
¿Un paquete? Repítanla. {on} iba ganando esa lucha.
{by} vence a {on} de la nada. Parpadeé y me lo perdí.
@endBetray
{w} TRAICIONÓ A {l}. No estoy bien.
Años con {l}, y {w} lo tiró todo en diez segundos.
Lo sabía. SABÍA que {w} le iba a hacer eso a {l}.
Nunca le voy a perdonar esto a {w}. Nunca.
@endSave
{s} CORRIENDO POR LA RAMPA. Grité.
El ruido cuando salió {s} a salvar a {l}. Piel de gallina.
{s} se ganó un enemigo esta noche, y aquí estoy para verlo.
@endSneak
¿Por la ESPALDA, {w}? Cobardía pura. Necesito que {l} se vengue.
{w} es lo peor de la lucha y no puedo dejar de mirar.
Alguien vea cómo está {l}. Eso fue asqueroso.
@endBrawl
Seguridad no tuvo NINGUNA oportunidad con {a} y {b}.
{a} y {b} se van a matar. Programen la lucha ya.
Hizo falta todo el vestuario para parar a {a} y {b}. Eso es un feudo.
@endStand
{w} de pie sobre {l}. Qué imagen.
{l} no va a dejar pasar eso. Más vale que {w} duerma con un ojo abierto.
@afterStand
La lucha YA HABÍA TERMINADO, {w}. ¿Qué le estás haciendo a {l}?
{w} siguió como si nada después de la campana. {l} necesita ayuda, no una repetición.
Olvida la lucha, solo puedo pensar en {w} de pie sobre {l}.
@afterWeapon
Ese silletazo de {w}. {l} no se merecía eso.
{w} sacó una SILLA después de la lucha. {l} va a querer revancha.
Escuché esa silla contra {l} desde la fila 30.
@afterBrawl
La campana sonó hace rato y {a} y {b} SIGUEN peleando.
Seguridad no tuvo NINGUNA oportunidad con {a} y {b}. Que se repita.
@endStare
Nadie tocó a nadie y fue lo mejor de {show}. {a} y {b}, guau.
{a} y {b}, nariz con nariz. No hizo falta ni una palabra.
@endWalk
{a} SE FUE. Y {b} ahí, con cara de no entender nada.
@angleMeh
El ángulo de {a} estuvo bien, supongo.
Ok, {a}. Anotado. A lo que sigue.
@angleBad
Ese segmento de {a} se vio lento y ensayado.
Nadie se creyó ese segmento de {a}.
Se notaba que {a} esperaba su señal.
Ese ángulo de {a} no funcionó. Público muerto.
@promoBad
Qué dura esa promo de {a}. ¿Quizá con tarjetas?
El botón de adelantar trabajó mucho en ese segmento.
Perdí el hilo de lo que decía {a}.
Alguien quítele el micrófono a {a}, con cuidado.
A mitad del discurso de {a} el público empezó con sus propios cánticos. Mala señal.
Ese segmento duró una eternidad y no dijo nada.
Creo que a {a} se le olvidó una línea. En fin, uf.
A {a} se le olvidó lo que tenía que decir y el público se dio cuenta.
Qué pena ajena esa promo de {a}. Perdón.
{a} perdió al público a los treinta segundos.
Por favor, consíganle un portavoz a {a}. En serio.
@showGreat
Qué show de {promo} esta noche. Funcionó cada segmento.
{show} fue una maravilla de principio a fin.
{promo} viene en racha. El mejor show que he visto en mucho tiempo.
{show} se pasó volando. Es el mejor elogio que puedo hacer.
Si te saltaste {show}, vuelve y míralo. En serio.
Ni una sola ida al baño durante {show}. Eso no pasa nunca.
{promo} dio cátedra esta noche. Cada lucha tenía un propósito.
Quien armó {show} sabía exactamente lo que hacía.
Daría lo que fuera por volver a vivir {show} en persona.
QUÉEEEEEEEEE HERMANO {promo} ES LA EMPRESA NÚMERO 1
¡Eso es lucha! {show} cumplió.
{show} fue el mejor show de {promo} en mucho tiempo.
Gran noche, {promo}. {show} la sacó del parque.
Cada segmento de {show} funcionó. Pocas veces pasa.
{promo} salió a jugar esta noche.
Si te saltaste {show}, ve a verlo. Ya.
@showMixed
{show} tuvo cosas muy altas y otras muy bajas.
Noche irregular para {promo}. Cuando fue buena, fue muy buena.
{show} se deja ver, pero nadie lo va a llamar imperdible.
Quítenle 30 minutos a {show} y es un gran show.
Episodio correcto de {show}. Parecía que preparaban algo para después.
Sentimientos encontrados con {show}. Pregúntenme después del próximo.
La mitad de {show} fue una joya. La otra mitad no.
{show} fue un siete. Está bien.
Buena estelar, medio pesado. {show} en resumen.
No decido si me gustó {show}. No es muy buena señal.
@showBad
{show} se hizo larguísimo. Qué noche.
No fue lo mejor de {promo}.
Quiero que me devuelvan mis tres horas. {show} falló.
Algo tiene que cambiar en {promo}. {show} no tuvo vida.
Hasta el público se rindió con {show} al final.
¿Quién arma estos shows? {show} no tuvo nada.
Quiero mucho a {promo}, pero {show} fue difícil de aguantar.
El equipo creativo de {promo} está acabadísimo.
Vi {show} completo para que tú no tengas que hacerlo. De nada.
{show} era para saltárselo.
{promo} dio un petardo esta noche.
Noche dura para quienes seguimos a {promo}.
{show}: no funcionó nada y todo el mundo lo sabía.
@motn
La lucha de la noche: {a} vs {b}. Sin discusión.
La mejor de la noche es {a} vs {b}. Lo demás peleaba por el segundo lugar.
{show} fue de {a} y {b}.
Si solo vas a ver una cosa de {show}, que sea {a} vs {b}.
Fácil elegir lo mejor de la noche: {a} vs {b}.
Lucha de la noche: {a} vs {b}. Elección fácil.
{a} vs {b} se robó {show}.
{a} vs {b} es la razón por la que vi {show}.
@mainGood
La estelar de {show} cumplió. Todo el mundo a casa con una sonrisa.
{a} vs {b} fue una estelar de verdad. Ambiente de gran pelea.
Así se cierra un show. {w} con el brazo en alto.
La estelar estuvo a la altura. Bien hecho, {a} y {b}.
{a} vs {b} cerró {show} como se debe.
Gran estelar. {w} pareció una estrella.
Estelar de {show}: cumplida.
@mainBad
La estelar de {show} no funcionó. Mala forma de cerrar la noche.
Qué raro cerrar {show} con {a} vs {b}. No funcionó.
La estelar de {show} debió ser la primera lucha, la verdad.
El show se cayó al final. {a} vs {b} no pudo con el peso de la estelar.
Esa estelar no estuvo a la altura de lo que prometía.
{a} vs {b} no era para una estelar esta noche.
{show} se apagó al final.
@worst
Lo más bajo de {show}: {x}. Sáltatelo en la repetición.
Todo iba bien menos {x}. Eso se hizo eterno.
{x} le quitó el impulso a {show}.
{x} fue lo peor de {show}, y por mucho.
{show} iba bien hasta {x}.
Adelanta {x}. Hazme caso.
@backstageGood
Me dicen que la oficina quedó muy contenta con {x} en {show}.
Cuentan que a {x} le aplaudieron de pie entre bastidores en {show}.
Fuentes internas dicen que {x} se ganó mucha confianza de la gerencia esta noche.
@backstageBad
Me dicen que hubo frustración entre bastidores después de {x} en {show}.
Fuentes dicen que {x} no salió como estaba planeado y que hubo gente molesta.
No todo el vestuario quedó contento con cómo salió {x}.
@tvNumbers
{show} tuvo {viewers} espectadores en {network}, un rating de {tv}.
Llegaron los números: {show} hizo {tv} con {viewers} espectadores.
Números de {network} para {show}: {viewers} espectadores ({tv}).
Datos de anoche: {show} hizo {tv} en {network}.
{show} tuvo {viewers} espectadores en {network} ({tv}). Estable.
Números: {show} reunió {viewers} en {network}, un {tv}.
@attendance
{promo} llevó a {att} aficionados en {region} para {show}.
Asistencia reportada de {show}: {att}.
{att} personas en el lugar para {show}, según nuestro conteo.
Gente en {show}: unas {att}.
{show} llevó a {att} en {region}.
{att} aficionados en {show}. Buena entrada para {promo}.
@winnerFace
{l} me exigió más de lo que nadie me había exigido en mucho tiempo.
Nadie daba un peso por mí contra {l}. Curioso cómo funciona esto.
Hielo en todo el cuerpo esta noche. Y una sonrisa.
Gracias a toda la gente de {region} que no dejó de gritar.
Le gané a {l}. Ahora quiero el siguiente nombre de la lista.
Esta fue para mi familia, que la vio desde casa.
Con golpes, sin fuerzas y feliz.
¡Gracias, {region}! Lo de esta noche fue para ustedes.
El trabajo duro da frutos. A lo que sigue.
Agradezco a cada persona que creyó en mí. Qué noche.
Respeto para {l}. Dura pelea. Me quedo con la victoria.
Cada madrugada en el gimnasio fue para noches como esta.
Los oí fuerte y claro. Gracias.
Un paso más cerca. No voy a parar ahora.
Me duele todo. Valió la pena.
Otra noche, otra victoria. Gracias, {region}.
Respeto para {l}. De lo más duro que hay.
No lo habría logrado sin ustedes. {region}, qué ruido.
{l} me hizo ganarme cada segundo de esa lucha.
Mañana, a trabajar. Esta noche, a sonreír.
Los oí a todos en {region}. A cada persona.
@winnerHeel
{l} rogó por esto. Yo solo respondí.
Anótenlo: le gané a {l} y casi ni lo intenté.
Otra noche, otra victoria que nadie quería ver. Delicioso.
El público coreaba por {l}. El réferi contó por mí.
¿A {l} le dicen estrella? Yo le digo escalón.
Sin derrotas en mi mente y en el papel.
Se los dije. En ese vestuario nadie está a mi nivel.
Abucheen lo que quieran. Gané. Otra vez.
Otra víctima. ¿Quién sigue? ¿Nadie?
{l} debería darme las gracias por la lección.
Tu favorito nunca me va a ganar. Acostúmbrate.
Diría que estuvo reñido, pero yo no miento.
Esta noche saqué la basura en {region}.
Recuerda esta sensación, {region}. Perder. Acostúmbrate.
{l} debería agradecerme. Hice que pareciera importante.
Qué fácil. Siguiente.
{region}, llora todo lo que quieras.
Alguien dígale a {l} que no pasa nada por retirarse.
Justo como dije que pasaría. Nadie escucha.
Diría buena lucha, {l}, pero yo no miento.
@loserFace
{w} me ganó esta noche. La próxima es mía.
Duele. Pero volveré a esa lona antes de lo que creen.
Cabeza en alto. Más trabajo. Otra vez.
Gracias por cada grito, incluso en la derrota.
No era mi noche. Volveré con más fuerza.
Respeto para {w}. Esto no ha terminado.
Me quedé corto. Mañana, a trabajar.
Voy a aprender de esta. Gracias por seguir conmigo.
Las derrotas duelen. También enseñan. Nos vemos pronto, {w}.
No era mi noche. {w} fue mejor. Volveré.
Perdí con {w}. También tomé nota.
Dolor, enojo, motivación. En ese orden.
Perdí con {w}. La próxima no la pierdo.
Gracias por estar conmigo esta noche. Vale más que el resultado.
@loserHeel
Qué curioso que {w} solo gane cuando no estoy al 100%.
Revisen el video. Mi hombro estaba arriba.
Eso no fue una derrota. Fue un tropiezo, y {w} lo va a pagar.
Nadie vio lo que pasó de verdad ahí. Yo sí.
Ese réferi me robó y todo el mundo lo vio.
Pura suerte. {w} lo sabe. Yo lo sé.
Quiero la revancha y la quiero ya.
Disfrútalo mientras dure, {w}.
Nadie me gana limpio. Nadie.
{w} tuvo suerte. Todo el mundo lo vio.
Ese réferi necesita lentes. {w} sabe lo que pasó.
No voy a hablar de lo de esta noche.
Disfrútalo, {w}. No va a repetirse.
Mala noche. Peor va a ser para quien me encuentre primero.
@newChampSelf
Decían que nunca tendría el {title}. Mírenme ahora.
El oro es mío. Repitan conmigo. EL ORO ES MÍO.
Este cinturón va conmigo a todas partes. Al desayuno también.
Para quienes dudaron de mí: el {title} es mío.
Soñaba con esto desde la infancia. El {title}, en mi cintura.
@proudMatch
Qué orgullo esa lucha con {b}. Gracias por dejarnos salir a trabajar.
{b} y yo lo dejamos todo ahí esta noche.
Noches como esta con {b} son la razón por la que hago esto.
Le pongan la nota que le pongan, esa lucha con {b} significó mucho para mí.
@feudHeel
{b}, vives con el tiempo contado.
Todos aplauden a {b}. Pronto van a llorar por {b}.
{b} habla mucho para lo fácil que me resultó descifrarle.
Sigue escondiéndote detrás de la gente, {b}. En el ring no te pueden ayudar.
{b} es un fraude y lo voy a demostrar.
He visto todas las luchas de {b}. Conozco cada debilidad.
Cuenta tus días, {b}.
{b} sigue hablando. Yo sigo ganando. Haz las cuentas.
Oye, {b}. Mira la repetición. Donde importa, contigo no he perdido.
{b} cree que al público le importa. No le importa.
La próxima vez que vea a {b} no habrá réferi que le salve.
{b} es una nota al pie en mi historia.
Saluden a {b} de mi parte. Desde lo más alto de la cartelera.
{b} quería mi atención. Cuidado con lo que deseas.
Qué silencio guarda {b} cuando estoy en el lugar.
@feudFace
¿{b} quiere hablar de más? Bien. Nos vemos en el ring.
Ya no voy a hablar de {b}. Ahora, hechos.
{b} eligió mal con quién pelear.
Todo lo que {b} dijo de mí le va a costar.
Puedes correr, {b}. Te voy a encontrar.
Lo de {b} ya es personal.
{b}, voy por ti. Es una promesa.
No necesito hablar de {b}. Se lo voy a demostrar.
{b} cruzó una línea. Ahora yo cruzo el ring.
Todos quieren saber qué pienso de {b}. Miren la próxima semana.
Llevo mucho tiempo esperando a {b}. Se acabó la espera.
{b} puede esconderse detrás de quien quiera. Voy a dar con su paradero.
Para mí ya no se trata de ganar. Se trata de {b}.
Duerme bien, {b}. Lo vas a necesitar.
@feudFan
{a} vs {b} es la mejor historia de {promo} ahora mismo.
La tensión entre {a} y {b} es irreal. ¿Cuándo es la lucha?
Necesito que {a} le ponga las manos encima a {b}. Pronto.
Cada semana {a} y {b} calientan más este feudo.
ya quiero ver a {a} y {b} dándose con todo
{a} vs {b} es el mejor feudo de {promo} y no hay debate
Necesito a {a} y {b} en una jaula. De inmediato.
Cada semana {a} y {b} hacen que les tenga más rabia. Gran trabajo.
Gane quien gane {a} vs {b}, me compro la camiseta.
{a} vs {b} está armado como una pelea de verdad. Más de esto, {promo}.
La tensión entre {a} y {b} es irreal. No apuren el final.
@hypePromo
{days} para {show}. ¿Listos?
Ya casi llega {show}. No te lo pierdas.
La cartelera de {show} pinta para algo especial.
{show}. {region}. Faltan {days}.
Última oportunidad de conseguir boletos para {show}. No te quedes fuera.
Se acerca {show}. Faltan {days}.
{days} para {show}. Consigue tus boletos, {region}.
Todo cambia en {show}. Faltan {days}.
@hypeFan
¡Ya quiero que sea {show}!
Ya despejé mi agenda para {show}.
¿Pronósticos para {show}? Tengo un presentimiento.
¿Quién más va a {show}? Llevo mi camiseta de la suerte.
Vemos {show} en mi casa. La botana ya está lista.
Si {promo} cumple en {show}, soy fan para siempre.
{show} este fin de semana. ya quiero ver cómo se dan con todo
La cartelera de {show} está CARGADA. Más vale que {promo} cumpla.
Ya despejé mi fin de semana para {show}.
No puedo dormir. Pensando en {show}.
Hilo de pronósticos de {show}. Va.
Si {promo} no la clava en {show}, armo un escándalo.
@hotStar
{n} está que arde. ¡A la cima ya!
¿Soy yo o {n} es lo mejor que hay ahora mismo?
{n} merece una oportunidad por el título. Dije lo que dije.
La reacción del público con {n} últimamente es una locura.
Lo que esté haciendo {promo} con {n}, que lo siga haciendo.
La mercancía de {n} se agota en cada show, y no es casualidad.
{n} está que arde. {promo}, no lo desperdicies.
Hay que aprovechar el momento, {promo}. {n} está para más.
Lo que esté haciendo {n}, funciona.
@coldStar
¿Qué pasó con {n}? Hace unos meses estaba en llamas.
{n} sigue perdiendo y no entiendo el plan.
Liberen a {n}. Que gane una lucha.
¿Qué pasó con {n}? Antes era una maravilla.
{n} necesita una victoria. Urgente.
@underused
¿Por qué {n} nunca sale en la tele? Pregunta en serio.
No veo a {n} desde hace semanas. ¿Me perdí de algo?
{promo} tiene a {n} en la plantilla y no hace nada. No lo entiendo.
Pongan a {n} en el show. ¿Alguien más piensa igual?
Hay muchas preguntas que hacer si no encontraron un lugar para {n} en su show. Este equipo creativo está acabado.
{promo} tiene a {n} en el comedor mientras esto sale en la tele. Increíble.
@improved
¿Alguien más notó cuánto ha mejorado {n}? Como el día y la noche.
{n} hace un año y ahora. Mejora enorme.
Lo que ha crecido {n} en el ring es real.
Últimamente se nota otra confianza en {n}.
@unhappyVague
Hay quien recibe oportunidades. Hay quien recibe excusas.
Vi el show desde mi sillón. Otra vez.
Sigo esperando.
No todo es lo que parece desde afuera.
En silencio por ahora. No para siempre.
Uno pensaría que estar a punto bastaría.
Las maletas no están hechas. Todavía.
Cada semana pregunto. Cada semana la respuesta es la próxima.
Hay quien solo quiere trabajar.
Otra noche de show en casa.
Conoce tu valor.
Tiempos interesantes.
Curioso cómo cambian las cosas.
Cuando quieran. Ya llevo un rato así.
La paciencia es una virtud. La mía se está acabando.
Gimnasio. Dormir. Esperar una llamada que nunca llega.
@unhappyInsider
Me dicen que {n} no está a gusto con su lugar en {promo}.
Fuentes dicen que {n} ha mostrado frustración por cómo le están usando.
Cuentan que {n} habla poco entre bastidores últimamente. No es buena señal para {promo}.
Ojo con esto: se dice que {n} no está a gusto en {promo}.
@brokenPromise
Me dicen que a {n} le prometieron más y siente que la oficina no cumplió.
Cuentan que hay tensión de verdad entre {n} y la gerencia de {promo}.
@happyWrestler
Me encanta este vestuario. Qué suerte estar aquí.
El mejor lugar en el que he trabajado. Sin duda.
Otra semana, otra oportunidad de demostrar lo que sé hacer. Gracias.
Un saludo a toda la gente de {promo}. Solo buenas vibras.
@birthday
¡Feliz cumpleaños, {n}! Que lo pases muy bien.
¡Acompáñanos a desearle feliz cumpleaños a {n}!
Hoy felicitamos a {n} por su cumpleaños. ¡Que sean muchos más!
@birthdayFan
¡Feliz cumpleaños, {n}, mi favorito de siempre!
¡Feliz cumple, {n}! Sigues siendo lo mejor de la plantilla.
@reign
{n} ya lleva {days} días con el {title}.
{days} días y contando con el {title} en manos de {n}.
@reignFan
{days} días con el oro. {n} lleva un reinado histórico con el {title}.
¿Quién va a parar a {n}? Ya van {days} días con el {title}.
@ideaDream
Necesito {n} vs {x} antes de morirme. {promo}, por favor.
{n} vs {x} nunca ha pasado y eso es un crimen.
Lucha soñada: {n} vs {x}. 25 minutos. Sin interferencias. Luego me dan las gracias.
Que alguien en {promo} programe {n} vs {x} de una vez.
{n} y {x} en la estelar llenarían cualquier recinto.
¿{n} y {x} han luchado alguna vez mano a mano? Porque lo necesito. Ya.
Soñando carteleras: {n} vs {x}, gran show, título en juego. Noche perfecta.
Hora de soñar carteleras: {n} vs {x}, estelar, {promo}. ¿Quién dice que no?
{n} vs {x} es la lucha que esperan los fans de {promo}.
Imagínenlo: {n} vs {x}. Lleno total. {promo}, háganlo realidad.
Si {n} vs {x} no pasa este año, ¿qué estamos haciendo?
@ideaTitle
{n} con el {title}. ¿Quién dice que no?
Denle el {title} a {n}. El público está listo.
Nadie merece el {title} más que {n}, y nadie lo está diciendo.
Prográmenlo: {n} gana el {title} y no mira atrás.
Si {n} no tiene el {title} antes de fin de año, ¿qué estamos haciendo?
{x} ya tuvo su buen momento. Es hora de que {n} se lleve el {title}.
@ideaPush
{n} merece estar en la estelar. Así de simple.
Denle a {n} un micrófono y veinte minutos. Créanme.
En {promo} nadie está más desaprovechado que {n}.
Lleven a {n} hasta la luna. Compro todas las camisetas.
A {n} le falta una buena historia para ser una estrella enorme.
@ideaTurnFace
Le voy a {n} sea del bando que sea. Cámbienlo.
Si {n} cambiara de bando, nadie en {promo} tendría más apoyo.
Escúchenme: {n} al lado de los buenos. El público ya está ahí.
@ideaTurnHeel
{n} con los rudos sería increíble. Esa sonrisa esconde algo.
Pasen a {n} al lado rudo. Lo de portarse bien ya cansó.
Opinión polémica: {n} necesita pasarse al lado rudo para dar el siguiente paso.
@generalFan
¿A quién sigues en {promo} ahora mismo? Yo, a {n}.
Una elección infravalorada: {n}. Vean un par de luchas.
Si pudiera programar una lucha en {promo}, sería {n} vs {x}.
{n} vs {x}. Háganlo realidad, {promo}.
Hoy estoy viendo shows viejos de {promo}. {n} siempre fue una joya.
Opinión polémica: {n} debería ser estelar.
Ya no veo nada más, solo luchas. {n} vs {x}. Eso. Ese es el post.
{n} ES DIOS y {promo} tiene que actuar en consecuencia
{n} vs {x} llenaría cualquier recinto de {promo}. Prográmenla.
talento infravalorado de {promo}: {n}. eso es todo
Vería a {n} luchar contra una escoba. {promo}, más tiempo en la tele.
{n} y {x} como pareja. Piénsenlo.
Un niño de la escuela me preguntó a quién sigo. Dije {n}. Sin dudar.
¿¿{promo} tiene a {n} Y a {x}?? qué plantilla
Necesito un documental sobre {n}. Cueste lo que cueste.
{n} es de quienes mejoran a todo el que tienen al lado
Hice mi ranking de {promo}. {n} en lo más alto. Discútanme.
{n} vs {x}. Lucha soñada. Estelar. 30 minutos.
@rivalInterest
Me dicen que {x} le hizo una oferta seria a {n}. Su contrato con {promo} termina pronto.
Fuentes dicen que {n} tiene una oferta de {x}. {promo} va a tener que pagar.
Se dice que {x} tiene mucho interés en {n}. El contrato se está acabando.
@rivalInterestFan
Si {promo} deja que {n} se vaya a {x}, se acabó para mí.
PÁGUENLE a {n}. Lo que sea, {promo}.
¿{n} a {x}? Díganme que no es verdad.
@welcome
¡Te damos la bienvenida a {promo}, {n}!
Es oficial: {n} firmó con {promo}.
Saluden a la nueva incorporación de {promo}: {n}.
{promo} le da la bienvenida a {n}.
{n} ya es parte de {promo}. Te damos la bienvenida.
@welcomeFan
FICHAJE enorme. {n} a {promo} es cosa seria.
¿{n} firma con {promo}? Bueno, ya tienen mi atención.
Ya quiero ver a {n} en un ring de {promo}.
¿¿{n} a {promo}?? Esto es grande.
¿{promo} acaba de fichar a {n}? Enorme.
Que {n} firme con {promo} es la mejor noticia de la semana.
@newHome
Nueva casa. La misma hambre.
Gracias por esta oportunidad. A trabajar.
Firmado. Ahora miren.
Nuevo capítulo. A escribirlo.
Vine a trabajar. Vine a ganar.
Nos vemos pronto.
Otro lugar. El mismo fuego.
@backFromInjury
Alta médica. De vuelta. Con hambre.
Tomó su tiempo, pero ya puedo volver.
Los médicos dicen que sí. Entonces voy.
Cada día de rehabilitación fue para este momento. Ya volví.
@worldChatter
Esta semana me puse a ver {promo}. {n} está a otro nivel.
¿Alguien más está pasando por alto a {promo}? {show} pinta cargado.
{n} lleva a {promo} sobre los hombros. Alguien tenía que decirlo.
Haciendo mi ranking de empresas, y {promo} sigue subiendo.
Sin hacer ruido, {n} lleva meses siendo lo mejor de {promo}.
{show} esta semana. ¿Quién lo ve?
Denle el balón a {n}, {promo}. El público ya está ahí.
No sé bien qué hace {promo} con {n}, pero me da curiosidad.
Me puse al día con {promo}. Buen nivel, {n} destacó.
¿Qué show de {promo} es el imperdible del mes? Pregunto por un amigo.
QUÉEEEEEE HERMANO {promo} ES LA EMPRESA NÚMERO 1 AHORA MISMO
me da igual lo que digan, la entrada de {n} es LEGENDARIA
{n} en la tele de {promo} es la definición de aura.
{promo} viene en racha y nadie habla de eso.
Cada vez que me asomo a {promo}, {n} está haciendo algo genial.
{show}, no me falles esta semana.
Opinión polémica: {promo} es la empresa más divertida de ver ahora mismo.
Que {promo} trate a {n} como estrella es su mejor decisión en años.
Yo fingiendo que tengo tiempo de ver {promo} Y todo lo demás esta semana
Convénzanme de ver {promo}. No paro de oír cosas buenas.
Me acabo de enterar de que {n} trabaja en {promo}. Lo sumo a la lista.
{n} tiene la mejor entrada de la lucha y no acepto preguntas.
Viendo {promo} con mi papá. Dice que {n} es lo mejor que hay.
¿Una semana sin {promo}? Ni de broma.
El público de {promo} siempre hace MUCHO ruido. Me encanta.
No puedo dejar de ver videos de {n}. {promo} encontró una joya.
los fans de {promo} estamos comiendo muy bien
Alguien dele a {n} un micrófono y cinco minutos. Gracias.
Si {promo} saca {show} como creo que lo va a sacar, es un gran mes.
Mi grupo para ver {promo} somos tres personas y un perro y estamos FELICES
Lo bien que vende los golpes {n} es un secreto demasiado bien guardado
@rivalGreat
{promo} dio un gran show esta noche con {show}. La competencia le hace bien a todo el mundo.
Digan lo que quieran de {promo}, {show} fue excelente.
{promo} subió la vara esta noche con {show}.
Ni siquiera sigo a {promo}, pero {show} fue muy bueno.
{promo} la rompió esta noche. {show} fue una maravilla.
Ok, {promo}, ya te vi. {show} estuvo genial.
No esperaba mucho de {show}. Me dio bastante.
{promo} tuvo el mejor show de la semana. Perdón, es la verdad.
Quien arma las carteleras de {promo} merece un aumento.
{show} tuvo al público encendido de principio a fin.
{promo} está dejando a las demás en evidencia.
Vi {show} por casualidad. Qué bueno que lo hice.
Díganme que {promo} no está en su mejor momento. No pueden.
Noche fuerte para {promo}. {show} cumplió.
@rivalBad
Noche difícil para {promo}. {show} no funcionó.
{show} fue un tropiezo de {promo}. Le pasa a cualquiera.
{show} fue duro de ver. {promo} necesita empezar de cero.
¿Qué le pasó a {promo}? {show} se hizo eterno.
Apagué {show} a la mitad. No es para mí.
Al equipo creativo de {promo} se le acabaron las ideas, y se nota.
@OPEN.positive
Ok.
¿La verdad?
No voy a mentir.
Guau.
¡Sí!
Miren.
En serio:
Tengo que decirlo:
Lo dije.
Muy bien.
Escuchen.
Ok, guau.
La neta,
Sin hacer ruido,
Hermano.
Uf.
Hay que decirlo,
@OPEN.negative
Uf.
Perdón.
No quiero ser negativo, pero ahí va.
Miren.
Ay.
Mmm.
En serio:
Odio decirlo.
Bueno.
Auch.
¿Podemos hablar de esto?
Opinión impopular:
Hermano.
Sean honestos.
Uy...
Lo intenté.
@OPEN.neutral
Bueno.
Ok.
Reflexión:
Opinión rápida:
Mmm.
Pues.
En serio:
Solo digo.
Pensamiento al azar:
Ok, a ver
Pregunta:
@OPEN.hype
DIOS MÍO.
QUÉ.
SÍ SÍ SÍ.
NO PUEDE SER.
ESTOY GRITANDO.
¡VAMOS!
Guau.
Irreal.
Escalofríos.
HERMANO.
QUÉ MOMENTO PARA ESTAR VIVO.
DIOS MÍOOO
@CLOSE.positive
Más de esto, por favor.
Gran noche para ser fan.
10/10.
Ya quiero que sea la próxima semana.
Esa es mi empresa.
Me encanta verlo.
Sigan así.
Fan feliz esta noche.
Estamos de vuelta.
Sin comentarios.
¡Eso es lucha!
Muy bien.
Aura pura.
@CLOSE.negative
Pueden hacerlo mejor.
Es solo mi opinión.
No alcanza.
Espero más.
Fin del desahogo.
Qué decepción.
Cambien de canal.
Suspiro.
Arréglenlo.
Alguien tenía que decirlo.
Esto no es lucha.
El equipo creativo está acabado.
Ridículo.
@CLOSE.neutral
Ya veremos.
En fin.
¿Opiniones?
Es mi granito de arena.
A lo que sigue.
El tiempo dirá.
Debatan.
@CLOSE.hype
¡QUÉ NOCHE!
No puedo respirar.
No paren nunca.
Por esto veo lucha.
Increíble.
Lo máximo.
Escalofríos por todos lados.
`;

export const SOCIAL_ES: Record<string, string[]> = {};
for (const block of RAW.split('\n@').slice(1)) {
  const [key, ...lines] = block.split('\n');
  SOCIAL_ES[key] = lines.filter(Boolean).map((l) => l.replaceAll('\\n', '\n'));
}

export type SocialBank = keyof typeof SOCIAL_LINES;
