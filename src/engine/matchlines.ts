// How a match goes, in three moments: English, then Spanish. Same rules as beatlines.ts.
//
// {a} and {b} the two sides (or the first and everyone else), {w} the side that wins, {l} who
// loses, {by} the one who gets the fall and {on} the one who takes it, {fin} the finisher used,
// {sig} a signature move, {h} whoever ran in, {title} the belt. After the bell: {p} whoever
// attacks, {q} who takes it, {s} who makes the save.

import type { LineSet } from './beatlines';

export const MATCH_LINES: Record<string, LineSet> = {
  // ---------------------------------------------------------------- the start
  'start.brawl': {
    great: [
      ['{a} and {b} were swinging before the bell. The place was already standing.', '{a} y {b} se golpeaban antes de la campana. El público ya estaba de pie.'],
      ['No handshake, no waiting. {a} and {b} went for the throat.', 'Sin saludos ni esperas. {a} y {b} fueron directo a la yugular.'],
    ],
    good: [
      ['{a} and {b} came out swinging.', '{a} y {b} empezaron a golpes.'],
      ['{a} didn\'t wait for the introductions to go after {b}.', '{a} no esperó a las presentaciones para irse contra {b}.'],
      ['The bell rang and nobody heard it. {a} and {b} were already on the floor.', 'Sonó la campana y nadie la oyó. {a} y {b} ya estaban fuera del ring.'],
    ],
    bad: [['{a} and {b} started with a brawl that never found its rhythm.', '{a} y {b} empezaron con una pelea que nunca encontró su ritmo.']],
  },
  'start.title': {
    great: [
      ['The referee held up the {title} and you could hear the building hum.', 'El réferi levantó el {title} y se oía vibrar el lugar.'],
      ['One look at the {title}, one look at each other. It felt huge.', 'Una mirada al {title}, una mirada entre los dos lados. Se sentía enorme.'],
    ],
    good: [
      ['The {title} went up in the air and {a} and {b} locked up.', 'Se levantó el {title}, y {a} y {b} se trenzaron en el centro.'],
      ['Everybody knew what the {title} meant to {a} and {b}, and they wrestled like it.', 'Todo el mundo sabía lo que el {title} significaba para {a} y {b}, y se notó en cada llave.'],
      ['{a} and {b} were careful early. The {title} does that to people.', '{a} y {b} empezaron con cautela. El {title} provoca eso.'],
    ],
    bad: [['The {title} was on the line, not that the crowd seemed to notice.', 'El {title} estaba en juego, aunque el público no pareció notarlo.']],
  },
  'start.holds': {
    great: [['{a} and {b} traded holds like it was a chess match, and the crowd clapped every escape.', '{a} y {b} intercambiaron llaves como en una partida de ajedrez, y el público aplaudió cada escape.']],
    good: [
      ['{a} and {b} felt each other out on the mat.', '{a} y {b} se tantearon a ras de lona.'],
      ['Arm drags, wristlocks, a clean break. {a} and {b} kept it tidy.', 'Arrastres, llaves de muñeca, un quiebre limpio. {a} y {b} lo hicieron con orden.'],
      ['{a} and {b} worked holds, and the crowd leaned in.', '{a} y {b} trabajaron las llaves y el público se fue acercando.'],
    ],
    bad: [['{a} and {b} spent the first minutes in a headlock.', '{a} y {b} pasaron los primeros minutos en un candado.']],
  },
  'start.speed': {
    great: [['{a} and {b} went off like a firework. Nobody could catch a breath.', '{a} y {b} salieron como fuegos artificiales. Nadie podía respirar.']],
    good: [
      ['A quick start, with {a} and {b} running the ropes.', 'Un inicio veloz, con {a} y {b} corriendo las cuerdas.'],
      ['{a} and {b} opened with a sprint and a standoff.', '{a} y {b} abrieron con una carrera y un alto en seco.'],
    ],
    bad: [['{a} and {b} tried to go fast and tripped over each other.', '{a} y {b} quisieron ir rápido y se estorbaron.']],
  },
  'start.power': {
    great: [['{a} and {b} ran into each other like two trucks. Neither one moved.', '{a} y {b} chocaron como dos camiones. Nadie cedió un paso.']],
    good: [
      ['{a} and {b} tested each other\'s strength.', '{a} y {b} midieron fuerzas.'],
      ['Shoulder block, no movement. {a} and {b} tried again, harder.', 'Choque de hombros y nadie se movió. {a} y {b} lo intentaron otra vez, más fuerte.'],
    ],
    bad: [['{a} and {b} leaned on each other for a while.', '{a} y {b} se recargaron un buen rato en el rival.']],
  },
  'start.plain': {
    great: [
      ['A big lock-up, a bigger reaction. {a} and {b} had them from the bell.', 'Un gran agarre y una reacción aún mayor. {a} y {b} tenían al público desde la campana.'],
      ['The first lock-up got a cheer. That\'s how ready they were for {a} against {b}.', 'El primer agarre ya se llevó una ovación. Así de lista estaba la gente para {a} contra {b}.'],
    ],
    good: [
      ['{a} and {b} took their time and found a rhythm.', '{a} y {b} se tomaron su tiempo y encontraron el ritmo.'],
      ['{a} and {b} circled, locked up, and got down to work.', '{a} y {b} dieron vueltas, se agarraron y se pusieron a trabajar.'],
      ['{a} got the better of {b} early.', '{a} dominó a {b} al principio.'],
      ['Nothing fancy at the start, just {a} and {b} going at it.', 'Nada elegante al inicio: {a} y {b} dándose con ganas.'],
      ['{b} started quicker and made {a} work for everything.', '{b} arrancó mejor e hizo que {a} sudara cada movimiento.'],
    ],
    bad: [
      ['A slow start for {a} and {b}, in front of a quiet crowd.', 'Un inicio lento para {a} y {b}, ante un público callado.'],
      ['{a} and {b} looked like they were waiting for somebody to tell them to start.', '{a} y {b} parecían esperar a que alguien les dijera que empezaran.'],
      ['Three minutes in, {a} and {b} still hadn\'t given the crowd a reason to look up.', 'A los tres minutos, {a} y {b} aún no le daban al público un motivo para levantar la vista.'],
      ['{a} and {b} missed a couple of early spots and it showed.', '{a} y {b} fallaron un par de movimientos al inicio y se notó.'],
    ],
  },
  'start.chaos': {
    great: [['Bodies everywhere from the first second, and the crowd loved the mess.', 'Cuerpos por todos lados desde el primer segundo, y al público le encantó el caos.']],
    good: [['Everybody went after everybody at the bell.', 'Al sonar la campana, todos contra todos.']],
    bad: [['Too many people, not enough going on.', 'Demasiada gente y muy poca acción.']],
  },

  // ---------------------------------------------------------------- the turning point
  'turn.kickout': {
    great: [
      ['{by} hit {fin}. One, two… {on} KICKED OUT. Half the building was on its knees.', '{by} conectó {fin}. Uno, dos… ¡{on} SE LEVANTÓ! Medio lugar estaba de rodillas.'],
      ['{on} got a shoulder up after {fin}. {by} stared at the referee, and nobody could believe it.', '{on} levantó el hombro después de {fin}. {by} se quedó mirando al réferi y nadie lo podía creer.'],
    ],
    good: [['{on} kicked out of {fin}, and {by} had to think again.', '{on} se levantó de {fin}, y {by} tuvo que pensar otra cosa.']],
    bad: [['{on} kicked out of {fin}. The crowd shrugged.', '{on} se levantó de {fin}. Al público le dio igual.']],
  },
  'turn.escape': {
    great: [['{by} had {fin} locked in the middle of the ring, and {on} somehow crawled to the ropes. Deafening.', '{by} tenía {fin} bien cerrada en el centro del ring, y {on} se arrastró como pudo hasta las cuerdas. Ensordecedor.']],
    good: [['{on} reached the ropes to get out of {fin}.', '{on} alcanzó las cuerdas para salir de {fin}.']],
    bad: [['{on} got out of {fin}. Hardly anybody looked up.', '{on} se zafó de {fin}. Casi nadie levantó la vista.']],
  },
  'turn.runin': {
    great: [['{h} came flying down the ramp and the whole place lost it.', '{h} bajó corriendo por la rampa y el lugar enloqueció.']],
    good: [['{h} ran in, and the match was never the same.', '{h} se metió, y la lucha ya no fue la misma.']],
    bad: [['{h} ran in. The crowd groaned.', '{h} se metió. El público se quejó.']],
  },
  'turn.heel': {
    great: [
      ['{h} took over and picked {x} apart, grinning at every boo.', '{h} tomó el control y fue desarmando a {x}, con una sonrisa ante cada abucheo.'],
      ['{h} cut the ring in half. {x} was running out of air and the crowd was begging.', '{h} partió el ring a la mitad. {x} se quedaba sin aire y el público suplicaba.'],
    ],
    good: [
      ['{h} slowed it down and worked over {x}.', '{h} bajó el ritmo y castigó a {x}.'],
      ['{h} went after a leg and wouldn\'t leave it alone. {x} was limping.', '{h} atacó una pierna y no la soltó. {x} ya cojeaba.'],
      ['{h} raked the eyes when the referee turned around. {x} paid for it.', '{h} picó los ojos cuando el réferi se volteó. {x} lo pagó.'],
      ['{x} kept fighting back and {h} kept cutting it off.', '{x} seguía respondiendo y {h} seguía apagando cada intento.'],
    ],
    bad: [
      ['{h} held {x} down for a long, long time.', '{h} tuvo a {x} en la lona muchísimo tiempo.'],
      ['{h} slowed everything to a crawl, and {x} went along with it.', '{h} lo hizo todo lentísimo, y {x} se dejó llevar.'],
      ['{h} talked to the crowd more than they hit {x}.', '{h} le habló más al público de lo que golpeó a {x}.'],
    ],
  },
  'turn.comeback': {
    great: [['{by} fired up, and every punch got louder than the last.', '{by} se encendió, y cada golpe sonó más fuerte que el anterior.']],
    good: [
      ['{by} made a comeback and hit {sig}.', '{by} reaccionó y conectó {sig}.'],
      ['{by} got a second wind and the crowd came with them.', 'A {by} le llegó un segundo aire y el público se subió con todo.'],
      ['{by} blocked one, landed three, and {on} was in trouble.', '{by} bloqueó uno, conectó tres, y {on} se vio en problemas.'],
    ],
    bad: [['{by} made a comeback. It didn\'t catch fire.', '{by} intentó remontar. No prendió.']],
  },
  'turn.nearfall': {
    great: [
      ['{by} hit {sig}. Two and nine tenths. The crowd bit on it completely.', '{by} conectó {sig}. Dos y nueve décimas. El público cayó redondito.'],
      ['Near fall after near fall. {on} would not stay down.', 'Conteo de dos tras conteo de dos. {on} no se quedaba en la lona.'],
      ['{by} landed {sig} and hooked the leg. {on} kicked out so late that people had already started to cheer.', '{by} aterrizó {sig} y enganchó la pierna. {on} se levantó tan tarde que la gente ya celebraba.'],
    ],
    good: [
      ['{by} hit {sig} for a two count.', '{by} conectó {sig} y el conteo llegó a dos.'],
      ['{sig} from {by} nearly ended it early.', '{sig} de {by} casi lo acaba antes de tiempo.'],
      ['{on} had an answer for everything until {by} landed {sig}.', '{on} tenía respuesta para todo hasta que {by} aterrizó {sig}.'],
      ['{by} went for the pin after {sig}. Two.', '{by} buscó la cuenta después de {sig}. Dos.'],
    ],
    bad: [
      ['{by} hit {sig}, a little off the mark.', '{by} conectó {sig}, un poco fuera de lugar.'],
      ['{by} and {on} traded two counts that nobody believed in.', '{by} y {on} intercambiaron conteos de dos en los que nadie creyó.'],
      ['{on} took {sig} from {by} and got up too soon.', '{on} recibió {sig} de {by} y se levantó demasiado pronto.'],
    ],
  },
  'turn.weapon': {
    great: [['Out came the weapons, and {on} took a shot that made the front row look away.', 'Salieron las armas, y {on} recibió un golpe que hizo voltear la cara a la primera fila.']],
    good: [
      ['{by} went looking for something under the ring.', '{by} fue a buscar algo debajo del ring.'],
      ['{by} swung a chair and {on} got a hand up just in time.', '{by} blandió una silla y {on} alcanzó a meter la mano.'],
    ],
    bad: [['The weapons came out before anybody cared.', 'Las armas salieron antes de que a alguien le importara.']],
  },
  'turn.dive': {
    great: [['{by} flew over the top rope onto everybody. People were filming with both hands.', '{by} voló por encima de la tercera cuerda sobre medio mundo. La gente grababa con las dos manos.']],
    good: [
      ['{by} hit a dive to the floor.', '{by} se lanzó en un vuelo fuera del ring.'],
      ['{by} took off over the ropes and wiped out {on}.', '{by} despegó por encima de las cuerdas y arrasó con {on}.'],
    ],
    bad: [['{by} went for a dive and barely got there.', '{by} intentó un vuelo y apenas llegó.']],
  },

  // ---------------------------------------------------------------- the finish
  'finish.finisher': {
    great: [
      ['{by} hit {fin} on {on}, and there was nothing left to argue about.', '{by} conectó {fin} sobre {on}, y ya no quedó nada que discutir.'],
      ['{fin}! {by} pinned {on} and the roof came off.', '¡{fin}! {by} dejó la espalda de {on} en la lona y el lugar se vino abajo.'],
      ['{on} turned around into {fin}. {by} didn\'t even need to hook the leg.', '{on} se dio la vuelta y se topó con {fin}. {by} ni tuvo que enganchar la pierna.'],
    ],
    good: [
      ['{by} put {on} away with {fin}.', '{by} acabó con {on} con {fin}.'],
      ['{by} saw the opening, hit {fin}, and that was three.', '{by} vio el hueco, conectó {fin}, y fueron tres.'],
      ['{on} went for too much and ran into {fin} from {by}.', '{on} quiso de más y se topó con {fin} de {by}.'],
      ['One {fin} later, {by} had the win over {on}.', 'Un {fin} después, {by} tenía la victoria sobre {on}.'],
    ],
    bad: [
      ['{by} beat {on} with {fin}. A few people clapped.', '{by} venció a {on} con {fin}. Algunas personas aplaudieron.'],
      ['{fin} from {by} put {on} out of their misery, and the crowd too.', '{fin} de {by} acabó con el sufrimiento de {on}, y con el del público.'],
      ['{by} got the three on {on} after {fin}. On to the next one.', '{by} le sacó los tres a {on} después de {fin}. Y a lo que sigue.'],
    ],
  },
  'finish.tap': {
    great: [
      ['{by} sat back in {fin}, and {on} had to tap. The noise was unreal.', '{by} apretó {fin} y {on} tuvo que rendirse. El ruido fue irreal.'],
      ['{on} held on as long as anybody could. Then {by} pulled {fin} tighter, and it was over.', '{on} aguantó lo que nadie aguanta. Entonces {by} apretó más {fin}, y se acabó.'],
    ],
    good: [
      ['{on} tapped out to {fin}.', '{on} se rindió ante {fin}.'],
      ['{by} caught {on} in {fin} in the middle of the ring. No way out.', '{by} atrapó a {on} en {fin} en pleno centro del ring. Sin salida.'],
      ['{by} worked the hold all night and {fin} finished {on}.', '{by} preparó la llave toda la noche y {fin} acabó con {on}.'],
    ],
    bad: [['{on} tapped to {fin} almost before it was on.', '{on} se rindió ante {fin} casi antes de que estuviera puesta.']],
  },
  'finish.second': {
    great: [['It took a second {fin}. This time {on} stayed down.', 'Hizo falta un segundo {fin}. Esta vez {on} no se levantó.']],
    good: [['{by} hit {fin} again to finally beat {on}.', '{by} repitió {fin} para vencer por fin a {on}.']],
    bad: [['{by} needed {fin} twice. By then the crowd had moved on.', '{by} necesitó {fin} dos veces. Para entonces el público ya estaba en otra cosa.']],
  },
  'finish.secondtap': {
    great: [['{by} locked {fin} in again, this time in the middle of the ring. {on} had nowhere to go and tapped.', '{by} volvió a cerrar {fin}, esta vez en el centro del ring. {on} no tenía adónde ir y se rindió.']],
    good: [['{by} went back to {fin} and {on} finally tapped.', '{by} volvió a {fin} y {on} por fin se rindió.']],
    bad: [['{by} put {fin} on again and {on} tapped. It had stopped being exciting.', '{by} aplicó {fin} otra vez y {on} se rindió. Ya no emocionaba a nadie.']],
  },
  'finish.rollup': {
    great: [['{by} rolled {on} up out of nowhere. Three! Nobody saw it coming.', '{by} enrolló a {on} de la nada. ¡Tres! Nadie lo vio venir.']],
    good: [
      ['{by} caught {on} in a quick roll-up and ran for it.', '{by} sorprendió a {on} con un paquete rápido y salió corriendo.'],
      ['{on} was arguing with the referee. {by} wasn\'t. Roll-up, three.', '{on} discutía con el réferi. {by} no. Paquete, tres.'],
    ],
    bad: [['{by} stole it from {on} with a roll-up, and the crowd felt robbed too.', '{by} se la robó a {on} con un paquete, y el público también se sintió robado.']],
  },
  'finish.stolen': {
    great: [['{by} beat {on} with {fin}. Their own move! {on} looked sick.', '{by} venció a {on} con {fin}. ¡Con su propio movimiento! {on} no daba crédito.']],
    good: [['{by} used {fin}, the finisher of {on}, to win it.', '{by} usó {fin}, el remate de {on}, para ganar.']],
    bad: [['{by} won with {fin}, the finisher of {on}. Not many got the joke.', '{by} ganó con {fin}, el remate de {on}. Pocos entendieron la burla.']],
  },
  'finish.squash': {
    great: [['It was over in a heartbeat. {by} hit {fin} and walked away.', 'Se acabó en un suspiro. {by} conectó {fin} y se fue.']],
    good: [
      ['{on} never got a shot in. {by} finished it with {fin}.', '{on} no metió ni un golpe. {by} terminó todo con {fin}.'],
      ['{by} needed about a minute and one {fin} to beat {on}.', 'A {by} le bastaron un minuto y un {fin} para vencer a {on}.'],
    ],
    bad: [['{by} beat {on} in a hurry, and people went for a drink.', '{by} venció a {on} a toda prisa, y la gente se fue por una bebida.']],
  },
  'finish.cheat': {
    great: [['A handful of tights, a blind referee, and {by} stole it from {on}. The boos shook the walls.', 'Un puñado de calzoncillos, un réferi ciego, y {by} se la robó a {on}. Los abucheos hicieron temblar las paredes.']],
    good: [
      ['{by} cheated to beat {on} and the referee missed it.', '{by} hizo trampa para vencer a {on} y el réferi no lo vio.'],
      ['{by} had both feet on the ropes. The referee counted {on} out of it anyway.', '{by} tenía los dos pies en las cuerdas. El réferi contó igual, y {on} perdió.'],
    ],
    bad: [['{by} cheated to beat {on}. The crowd had stopped watching.', '{by} hizo trampa para vencer a {on}. El público ya no estaba mirando.']],
  },
  'finish.help': {
    great: [['With the referee looking the other way, {by} got the help it took to beat {on}.', 'Con el réferi mirando a otro lado, {by} recibió la ayuda que necesitaba para vencer a {on}.']],
    good: [['{by} beat {on} with help from outside.', '{by} venció a {on} con ayuda de afuera.']],
    bad: [['{by} beat {on} after some clumsy interference.', '{by} venció a {on} tras una interferencia torpe.']],
  },
  'finish.dq': {
    great: [['{l} snapped and got disqualified. The crowd wanted blood.', '{l} perdió la cabeza y la descalificación llegó. El público quería sangre.']],
    good: [['{l} got disqualified, and {w} took the win nobody wanted.', 'Descalificaron a {l}, y {w} se llevó la victoria que nadie quería.']],
    bad: [['A disqualification for {l}. The crowd wanted its money back.', 'Descalificación de {l}. El público quería su dinero de vuelta.']],
  },
  'finish.countout': {
    great: [['{l} couldn\'t beat the count of ten. {w} won, and wanted more.', '{l} no llegó al conteo de diez. {w} ganó, y quería más.']],
    good: [['{l} got counted out.', 'Conteo fuera para {l}.']],
    bad: [['{l} got counted out while the crowd checked their phones.', 'Conteo fuera para {l} mientras el público revisaba el teléfono.']],
  },
  'finish.none': {
    great: [['It broke down so badly that the referee threw it out. Nobody won, and nobody left.', 'Se descontroló tanto que el réferi la dio por terminada. Nadie ganó, y nadie se fue.']],
    good: [['The referee lost control and threw it out.', 'El réferi perdió el control y la dio por terminada.']],
    bad: [['It ended with no winner and no reason.', 'Terminó sin resultado y sin razón.']],
  },
  'finish.draw': {
    great: [['Time ran out with {a} and {b} still swinging. Five more minutes, the crowd chanted.', 'Se acabó el tiempo con {a} y {b} todavía a golpes. El público coreaba: ¡cinco minutos más!']],
    good: [['{a} and {b} went to a draw.', '{a} y {b} terminaron en empate.']],
    bad: [['A draw between {a} and {b}, and it felt twice as long.', 'Empate entre {a} y {b}, y se sintió el doble de largo.']],
  },
  'finish.climb': {
    great: [['{by} climbed with everybody screaming, and pulled it down.', '{by} subió entre gritos de todo el lugar y lo descolgó.']],
    good: [['{by} got to the top first and took it down.', '{by} llegó arriba antes que nadie y lo descolgó.']],
    bad: [['{by} climbed slowly while the others waited their turn.', '{by} subió despacio mientras el resto esperaba su turno.']],
  },
  'finish.escape': {
    great: [['{by} dropped to the floor one second before {on}.', '{by} tocó el piso un segundo antes que {on}.']],
    good: [['{by} got out first.', '{by} salió antes que nadie.']],
    bad: [['{by} walked out the door. That was it.', '{by} salió por la puerta. Y ya.']],
  },
  'finish.lastone': {
    great: [['{on} went over the top and {by} was the last one standing. What a roar.', '{on} salió por encima de la tercera cuerda y {by} quedó de pie. Qué rugido.']],
    good: [['{by} threw out {on} to win it.', '{by} sacó a {on} para ganar.']],
    bad: [['{by} was the last one left, in every sense.', '{by} fue lo último que quedó, en todos los sentidos.']],
  },
  'finish.tencount': {
    great: [['Eight, nine, ten. {on} was on one knee, and one knee isn\'t standing.', 'Ocho, nueve, diez. {on} tenía una rodilla en la lona, y eso no es estar de pie.']],
    good: [['{on} couldn\'t get up before the count of ten.', '{on} no pudo levantarse antes del diez.']],
    bad: [['{on} stayed down for ten. It looked like a nap.', '{on} no se levantó antes del diez. Parecía una siesta.']],
  },
  'finish.quit': {
    great: [['{on} finally said it into the microphone: "I quit." You could hear people crying.', '{on} por fin lo dijo en el micrófono: "Me rindo". Se oía gente llorando.']],
    good: [['{by} made {on} say "I quit".', '{by} hizo que {on} dijera "Me rindo".']],
    bad: [['{on} quit. So had the crowd.', '{on} se rindió. El público también.']],
  },
  'finish.table': {
    great: [['{by} put {on} through a table, and the sound will stay with people for years.', '{by} hizo atravesar una mesa a {on}, y ese ruido no se va a olvidar en años.']],
    good: [['{by} put {on} through a table.', '{by} hizo atravesar una mesa a {on}.']],
    bad: [['The table broke early. {by} got the win over {on} anyway.', 'La mesa se rompió antes de tiempo. Aun así, {by} se llevó la victoria sobre {on}.']],
  },
  'finish.putaway': {
    great: [['{by} shut it on {on} and stood there while the crowd went mad.', '{by} dejó a {on} adentro, cerró, y se quedó ahí mientras el público enloquecía.']],
    good: [['{by} got {on} in and closed it.', '{by} metió a {on} y cerró.']],
    bad: [['It took {by} three tries to get {on} in.', 'A {by} le tomó tres intentos meter a {on}.']],
  },
  'finish.gimmick': {
    great: [['{by} found a way to end it that nobody will forget, least of all {on}.', '{by} encontró una forma de acabar que nadie va a olvidar, y menos {on}.']],
    good: [['{by} outlasted {on}.', '{by} aguantó más que {on}.']],
    bad: [['{by} beat {on}, and everybody was glad it was over.', '{by} venció a {on}, y fue un alivio que terminara.']],
  },
  // ---------------------------------------------------------------- after the bell
  'after.beatdown': {
    great: [
      ['The bell kept ringing and {p} kept swinging. By the end, {q} had to be helped to the back in silence.', 'La campana seguía sonando y los golpes de {p} también. Al final, {q} necesitó ayuda para llegar al vestidor, en silencio total.'],
      ['It was over, and then it wasn\'t. Boot after boot from {p}, with {q} unable to get up and the whole building screaming.', 'Ya había terminado, y de pronto no. Patada tras patada de {p}, con {q} sin poder levantarse y todo el lugar a gritos.'],
    ],
    good: [
      ['After the bell, {p} laid out {q}. The referee couldn\'t stop it.', 'Tras la campana, golpiza de {p} a {q}. El réferi no pudo pararla.'],
      ['{p} wasn\'t finished. {q} took a beating long after the match was over.', 'Para {p} no había terminado. La golpiza a {q} siguió mucho después de la lucha.'],
    ],
    bad: [['{p} attacked {q} after the match while people looked for their coats.', 'Ataque de {p} a {q} después de la lucha, mientras la gente buscaba su chamarra.']],
  },
  'after.sneak': {
    great: [['The music was playing, the hand was still in the air, and {p} hit {q} from behind. You could hear the boos from the street.', 'Sonaba la música, el brazo seguía en alto, y llegó el golpe de {p} a {q} por la espalda. Los abucheos se oían desde la calle.']],
    good: [
      ['{q} turned around for one second. That was all {p} needed.', '{q} dio la espalda un segundo. Era todo lo que {p} necesitaba.'],
      ['A cheap shot from {p} after the bell. {q} never saw it coming.', 'Golpe a traición de {p} tras la campana. {q} ni lo vio venir.'],
    ],
    bad: [['{p} jumped {q} from behind. Half the crowd was already on the stairs.', 'Ataque de {p} a {q} por la espalda. Medio público ya iba por las escaleras.']],
  },
  'after.weapon': {
    great: [['{p} went under the ring and came back with a chair. The sound of it on {q} emptied every lung in the building.', '{p} buscó debajo del ring y sacó una silla. El sonido contra {q} dejó sin aire a todo el lugar.']],
    good: [
      ['One chair, one swing after the bell, and {q} was down. {p} dropped it on the way out.', 'Una silla, un golpe tras la campana, y {q} en la lona. La silla de {p} quedó tirada en la rampa.'],
      ['{p} found a chair after the match, and {q} paid for it.', '{p} encontró una silla después de la lucha, y la pagó {q}.'],
    ],
    bad: [['{p} swung a chair at {q} after the match, and most of it missed.', 'Silletazo de {p} a {q} después de la lucha, y casi todo fue al aire.']],
  },
  'after.brawl': {
    great: [['The bell meant nothing. {p} and {q} went through the barricade, through security and halfway to the parking lot.', 'La campana no significó nada. {p} y {q} se llevaron por delante la valla, a seguridad y medio estacionamiento.']],
    good: [
      ['The match ended, the fight didn\'t. It took eight people to pull {p} and {q} apart.', 'La lucha acabó, la pelea no. Hicieron falta ocho personas para separar a {p} y {q}.'],
      ['{p} and {q} kept throwing punches until security filled the ring.', '{p} y {q} siguieron a golpes hasta que seguridad llenó el ring.'],
    ],
    bad: [['{p} and {q} rolled around after the bell until somebody asked them to stop.', '{p} y {q} rodaron por la lona tras la campana hasta que les pidieron parar.']],
  },
  'after.save': {
    great: [['{q} was about to be left for dead when the music hit. {s} cleared the ring, {p} ran, and the roof came off.', 'Era el final para {q} cuando sonó la música. {s} al rescate, {p} en retirada, y el techo se vino abajo.']],
    good: [
      ['{p} went after {q} once the bell rang, until {s} came running.', 'Tras la campana, {p} se lanzó contra {q}, hasta que {s} llegó corriendo.'],
      ['{s} made the save. {p} left through the crowd, and {q} got up in one piece.', 'Rescate de {s}. {p} se fue entre el público, y {q} pudo levantarse.'],
    ],
    bad: [['{s} came down to save {q} from {p}, a little late and to very little noise.', '{s} bajó a salvar a {q} de {p}, un poco tarde y con muy poco ruido.']],
  },
  'after.betray': {
    great: [['They hugged. Then {p} looked at the crowd, looked at {q}, and ended it with one shot. Nobody in the building could believe it.', 'Se dieron un abrazo. Luego {p} miró al público, miró a {q}, y acabó con todo de un golpe. Nadie en el lugar lo podía creer.']],
    good: [
      ['After the bell, {p} turned on {q}. Everything they built, gone in ten seconds.', 'Tras la campana, traición de {p} a {q}. Todo lo que habían construido, perdido en diez segundos.'],
      ['{q} held out a hand. {p} answered with a fist.', '{q} ofreció la mano. {p} respondió con el puño.'],
    ],
    bad: [['{p} turned on {q} after the match. The crowd needed a moment to remember they were friends.', 'Traición de {p} a {q} después de la lucha. Al público le costó recordar que eran amigos.']],
  },
  'after.betraysave': {
    great: [['{p} turned on {q}, and nobody could breathe until {s} came flying down the ramp to stop it.', 'Traición de {p} a {q}, y nadie pudo respirar hasta que {s} bajó volando por la rampa a pararla.']],
    good: [['After the bell, {p} turned on {q}. It would have been worse without {s} running in.', 'Tras la campana, traición de {p} a {q}. Habría sido peor si {s} no llega corriendo.']],
    bad: [['{p} turned on {q}, {s} came to help, and the crowd watched it all in silence.', 'Traición de {p} a {q}, {s} llegó a ayudar, y el público lo vio todo en silencio.']],
  },
};

export const allMatchLines = (): [string, string][] => Object.values(MATCH_LINES).flatMap((s) => [...s.great, ...s.good, ...s.bad]) as [string, string][];
