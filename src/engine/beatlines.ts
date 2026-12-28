// What happens in each beat of a segment, told in a line: English, then Spanish.
//
// {a} the lead side, {b} the other side, {r} the people they have a problem with (in the
// building or not), {w}/{l} who came out on top and who didn't, {s} whoever makes the save,
// {title} the belt, {show} where they last wrestled, {next} the show with their match.
// The interface builds its translation rules from the pairs, so both must use the same names.

export type Line = [en: string, es: string];
export type LineTier = 'great' | 'good' | 'bad';
export type LineSet = Record<LineTier, Line[]>;

export const BEAT_LINES: Record<string, LineSet> = {
  // ---------------------------------------------------------------- openings
  'open.alone': {
    great: [
      ['{a} walked out to a wall of noise and let it hang before saying a word.', '{a} salió ante un muro de ruido y lo dejó respirar antes de decir una palabra.'],
      ['The music hit and nobody sat down again. {a} owned the ring.', 'Sonó la música y ya nadie se sentó. {a} se adueñó del ring.'],
    ],
    good: [
      ['{a} came out alone and took the mic.', '{a} salió sin compañía y tomó el micrófono.'],
      ['{a} asked for a microphone and got a decent hand.', '{a} pidió un micrófono y recibió un aplauso decente.'],
    ],
    bad: [
      ['{a} walked out to near silence.', '{a} salió casi en silencio.'],
      ['{a} stood in the ring waiting for a reaction that never came.', '{a} se quedó en el ring esperando una reacción que nunca llegó.'],
    ],
  },
  'open.interrupted': {
    great: [
      ['{a} got three words out before the music of {b} hit and the place erupted.', '{a} alcanzó a decir tres palabras antes de que sonara la música de {b} y el lugar explotara.'],
      ['{b} cut {a} off mid-sentence. The crowd had been praying for it.', '{b} interrumpió a {a} a mitad de frase. El público lo estaba pidiendo.'],
    ],
    good: [
      ['{a} was talking when {b} walked out.', '{a} estaba hablando cuando salió {b}.'],
      ['{b} had heard enough and interrupted {a}.', '{b} ya había oído suficiente e interrumpió a {a}.'],
    ],
    bad: [
      ['{b} interrupted {a}. Neither got much of a reaction.', '{b} interrumpió a {a}. Ninguna de las dos partes logró gran reacción.'],
      ['{b} missed the cue, and {a} had to fill the silence.', '{b} llegó tarde a su entrada y {a} tuvo que llenar el silencio.'],
    ],
  },
  'open.face': {
    great: [
      ['{a} and {b} in the same ring. You could feel it before anyone spoke.', '{a} y {b} en el mismo ring. Se sentía antes de que nadie hablara.'],
      ['The crowd was on its feet the moment {a} and {b} came face to face.', 'El público se puso de pie en cuanto {a} y {b} quedaron cara a cara.'],
    ],
    good: [
      ['{a} and {b} met in the middle of the ring.', '{a} y {b} se encontraron en el centro del ring.'],
      ['{a} and {b} each got a microphone and plenty to say.', 'Micrófono en mano, {a} y {b} tenían mucho que decir.'],
    ],
    bad: [
      ['{a} and {b} stood across from each other. It felt like a rehearsal.', '{a} y {b} se pararon frente a frente. Parecía un ensayo.'],
    ],
  },
  'open.ambush': {
    great: [
      ['{a} came out of nowhere and jumped {b}. Total chaos.', '{a} apareció de la nada y atacó a {b}. Caos total.'],
      ['{b} never made it to the ring: {a} was waiting.', '{b} nunca llegó al ring: {a} estaba al acecho.'],
    ],
    good: [
      ['{a} jumped {b} before anyone could say a word.', '{a} se lanzó sobre {b} antes de que nadie dijera una palabra.'],
      ['{b} was still making an entrance when {a} attacked.', '{b} aún hacía su entrada cuando {a} atacó.'],
    ],
    bad: [
      ['{a} attacked {b}. The first punch missed by a mile.', '{a} atacó a {b}. El primer golpe falló por un kilómetro.'],
    ],
  },
  'open.backstage': {
    great: [
      ['A camera caught {a} backstage. It felt like something we were not supposed to see.', 'Una cámara encontró a {a} tras bambalinas. Parecía algo que no debíamos ver.'],
      ['Backstage, {a} looked straight into the lens and did not blink.', 'Tras bambalinas, {a} miró directo a la cámara y no parpadeó.'],
    ],
    good: [
      ['A camera caught up with {a} backstage.', 'Una cámara alcanzó a {a} tras bambalinas.'],
      ['Backstage, {a} had something to get off their chest.', 'Tras bambalinas, {a} tenía algo que sacarse del pecho.'],
    ],
    bad: [
      ['{a} stumbled through the first lines backstage.', '{a} tropezó con sus primeras líneas tras bambalinas.'],
    ],
  },
  'open.video': {
    great: [
      ['A video package on {a} rolled, and the whole building watched in silence.', 'Pasaron un video sobre {a} y todo el recinto lo vio en silencio.'],
    ],
    good: [
      ['A sharp video told the story of {a}.', 'Un buen video contó la historia de {a}.'],
      ['The lights dimmed for a video on {a}.', 'Bajaron las luces para un video sobre {a}.'],
    ],
    bad: [
      ['A video on {a} played. Most of the crowd looked at their phones.', 'Pasaron un video sobre {a}. Casi todo el público miraba el teléfono.'],
    ],
  },
  'open.return': {
    great: [
      ['The lights went out. When they came back, {a} was standing there. The roof nearly came off.', 'Se apagaron las luces. Al volver, ahí estaba {a}. Casi se cae el techo.'],
      ['Nobody believed it until they saw it: {a}!', 'Nadie lo creyó hasta verlo: ¡{a}!'],
    ],
    good: [
      ['The music hit, and out came {a} to a big reaction.', 'Sonó la música y salió {a} con una gran reacción.'],
      ['{a} walked through the curtain, and the surprise went around the building.', '{a} cruzó la cortina y la sorpresa recorrió el recinto.'],
    ],
    bad: [
      ['{a} came out as a surprise. Half the crowd asked who it was.', '{a} salió como sorpresa. Medio público preguntó quién era.'],
    ],
  },

  // ---------------------------------------------------------------- subjects
  'about.self': {
    great: [
      ['By the end, the crowd was finishing the sentences for {a}.', 'Al final, el público ya terminaba las frases de {a}.'],
      ['{a} told them exactly who they were looking at, and they believed it.', '{a} les dijo exactamente a quién estaban viendo, y le creyeron.'],
    ],
    good: [
      ['{a} said what needed saying.', '{a} dijo lo que había que decir.'],
      ['{a} talked about the road here, and what comes next.', '{a} habló del camino recorrido y de lo que viene.'],
    ],
    bad: [
      ['{a} lost the crowd halfway through.', '{a} perdió al público a la mitad.'],
      ['{a} said a lot of words and not much else.', '{a} dijo muchas palabras y poco más.'],
    ],
  },
  'about.title': {
    great: [
      ['Every word about the {title} landed. This one matters.', 'Cada palabra sobre el {title} dio en el blanco. Este importa.'],
      ['The {title} never looked more valuable than it did in that ring.', 'El {title} nunca pareció tan valioso como en ese ring.'],
    ],
    good: [
      ['The talk turned to the {title} and who deserves it.', 'La charla pasó al {title} y a quién lo merece.'],
      ['It all came back to the {title}.', 'Todo volvía al {title}.'],
    ],
    bad: [
      ['They argued about the {title}. The crowd did not pick a side.', 'Discutieron por el {title}. El público no tomó partido.'],
    ],
  },
  'about.gold': {
    great: [['The talk was all about gold, and the crowd wanted to see it change hands.', 'Todo fue sobre el oro, y el público quería verlo cambiar de manos.']],
    good: [['{a} made it clear: a title is what this is about.', '{a} lo dejó claro: esto es por un título.']],
    bad: [['{a} talked about titles nobody thinks they are close to winning.', '{a} habló de títulos que nadie cree que esté cerca de ganar.']],
  },
  'about.match': {
    great: [
      ['{a} went back over the last match with {r}, blow by blow. You could hear a pin drop.', '{a} repasó la última lucha con {r}, golpe por golpe. No se oía ni un alfiler.'],
      ['{a} said out loud what everyone thought about the last match with {r}.', '{a} dijo en voz alta lo que todos pensaban de la última lucha con {r}.'],
    ],
    good: [
      ['{a} was not done talking about the last match with {r}.', '{a} no había terminado de hablar de la última lucha con {r}.'],
      ['According to {a}, the last match with {r} settled nothing.', 'Según {a}, la última lucha con {r} no resolvió nada.'],
    ],
    bad: [
      ['{a} made excuses about the last match with {r}. Nobody was buying.', '{a} puso excusas por la última lucha con {r}. Nadie se las creyó.'],
    ],
  },
  'about.personal': {
    great: [
      ['It got personal. {a} said something to {r} that you do not take back.', 'Se volvió personal. {a} le dijo a {r} algo que ya no se borra.'],
      ['The crowd went quiet when {a} brought up the past with {r}. It was too real.', 'El público se calló cuando {a} sacó el pasado con {r}. Fue demasiado real.'],
    ],
    good: [
      ['{a} made it personal with {r}.', '{a} lo llevó a lo personal con {r}.'],
      ['{a} brought up things {r} would rather forget.', '{a} sacó cosas que {r} preferiría olvidar.'],
    ],
    bad: [
      ['{a} tried to make it personal with {r}. It came across as forced.', '{a} intentó hacerlo personal con {r}. Sonó forzado.'],
    ],
  },
  'about.secret': {
    great: [['{a} opened up, and for a minute it stopped being a show.', '{a} se abrió, y por un minuto dejó de ser un show.']],
    good: [['{a} talked about what this life has cost them.', '{a} habló de lo que le ha costado esta vida.']],
    bad: [['{a} told a sad story. The crowd did not know why.', '{a} contó una historia triste. El público no supo por qué.']],
  },
  'about.mock': {
    great: [
      ['{a} did an impression of {r} that had people crying with laughter.', '{a} hizo una imitación de {r} que tuvo a la gente llorando de risa.'],
      ['Every joke {a} made about {r} hit harder than the last.', 'Cada broma de {a} sobre {r} pegó más fuerte que la anterior.'],
    ],
    good: [
      ['{a} had a few laughs at the expense of {r}.', '{a} se divirtió un rato a costa de {r}.'],
      ['{a} laughed at the idea of {r} being a threat.', '{a} se rió de la idea de que {r} fuera una amenaza.'],
    ],
    bad: [
      ['{a} made jokes about {r}. The silence was the funniest part.', '{a} hizo bromas sobre {r}. Lo más gracioso fue el silencio.'],
    ],
  },
  'about.boast': {
    great: [['{a} laughed at the whole locker room, and the boos were deafening.', '{a} se rió de todo el vestuario y el abucheo fue ensordecedor.']],
    good: [['{a} made fun of the crowd, the town and everyone in the back.', '{a} se burló del público, de la ciudad y de todos los de atrás.']],
    bad: [['{a} tried to be funny. The town had heard better.', '{a} intentó ser gracioso. La ciudad ha oído mejores.']],
  },
  'about.respect': {
    great: [
      ['{a} put {r} over like only a professional can. Not a dry eye in the house.', '{a} le reconoció todo a {r} como solo hace un profesional. No quedó un ojo seco.'],
    ],
    good: [
      ['{a} had nothing but respect for {r}.', '{a} solo tuvo respeto para {r}.'],
      ['{a} offered a hand to {r}.', '{a} le ofreció la mano a {r}.'],
    ],
    bad: [
      ['{a} said nice things about {r}. Everyone waited for the catch.', '{a} dijo cosas bonitas de {r}. Todos esperaban la trampa.'],
    ],
  },
  'about.thanks': {
    great: [['{a} thanked the fans, and the fans thanked {a} right back.', '{a} agradeció al público, y el público agradeció a {a} de vuelta.']],
    good: [['{a} thanked the people who made this possible.', '{a} agradeció a quienes lo hicieron posible.']],
    bad: [['{a} thanked everyone. Twice.', '{a} le agradeció a todo el mundo. Dos veces.']],
  },
  'about.hype': {
    great: [
      ['{a} sold {next} like it was the last show on earth. Tickets moved before the mic hit the mat.', '{a} vendió {next} como si fuera el último show del mundo. Los boletos volaron antes de que el micrófono tocara la lona.'],
      ['After that, everyone knows what is at stake at {next}.', 'Después de eso, todos saben lo que está en juego en {next}.'],
    ],
    good: [
      ['{a} told everyone what will happen to {r} at {next}.', '{a} le dijo a todos lo que le pasará a {r} en {next}.'],
      ['{a} looked ahead to {next}.', '{a} habló de lo que viene en {next}.'],
    ],
    bad: [
      ['{a} plugged {next}. It sounded like reading an ad.', '{a} anunció {next}. Sonó a leer un anuncio.'],
    ],
  },
  'about.ahead': {
    great: [['{a} promised something big is coming, and the crowd wanted it right now.', '{a} prometió que viene algo grande, y el público lo quería ya.']],
    good: [['{a} hinted at what comes next.', '{a} insinuó lo que viene.']],
    bad: [['{a} hyped a match nobody has announced.', '{a} promocionó una lucha que nadie ha anunciado.']],
  },

  // ---------------------------------------------------------------- endings
  'end.last_word': {
    great: [
      ['One last line from {a}, mic on the mat, music. Perfect.', 'Una última frase de {a}, micrófono a la lona, música. Perfecto.'],
      ['{a} walked off with the whole building singing along.', '{a} se fue con todo el recinto cantando su música.'],
    ],
    good: [
      ['{a} finished strong and headed to the back.', '{a} cerró fuerte y se fue a los vestuarios.'],
      ['{a} dropped the mic and left to applause.', '{a} soltó el micrófono y se fue entre aplausos.'],
    ],
    bad: [
      ['{a} trailed off, and the music saved them.', '{a} se quedó sin final y lo salvó la música.'],
      ['The music hit before {a} had found an ending.', 'Sonó la música antes de que {a} encontrara un cierre.'],
    ],
  },
  'end.last_word.two': {
    great: [
      ['{w} left {l} standing there with nothing to say. Devastating.', '{w} dejó a {l} sin nada que decir. Devastador.'],
      ['{w} got the last word, and {l} felt it.', '{w} tuvo la última palabra, y {l} lo sintió.'],
    ],
    good: [
      ['{w} got the better of {l} on the mic.', '{w} le ganó a {l} en el micrófono.'],
      ['{w} had the last word over {l}.', '{w} tuvo la última palabra sobre {l}.'],
    ],
    bad: [
      ['{w} got the last word on {l}, for what it was worth.', '{w} tuvo la última palabra sobre {l}, si es que sirvió de algo.'],
    ],
  },
  'end.walk_off': {
    great: [
      ['{a} looked {b} in the eye, dropped the mic and walked away. The crowd begged them to turn around.', '{a} miró a {b} a los ojos, soltó el micrófono y se fue. El público rogaba que volviera.'],
    ],
    good: [
      ['{a} turned around and left {b} standing in the ring.', '{a} dio media vuelta y dejó a {b} en el ring.'],
      ['{a} walked away from {b}. For now.', '{a} se alejó de {b}. Por ahora.'],
    ],
    bad: [
      ['{a} walked away from {b}, and the crowd wondered if that was it.', '{a} se alejó de {b}, y el público se preguntó si eso era todo.'],
    ],
  },
  'end.staredown': {
    great: [
      ['Nose to nose, {a} and {b} let the noise build until it shook the cameras.', 'Nariz con nariz, {a} y {b} dejaron crecer el ruido hasta que temblaron las cámaras.'],
      ['Neither {a} nor {b} blinked. Nobody in the building breathed.', 'Ni {a} ni {b} parpadearon. Nadie en el recinto respiró.'],
    ],
    good: [
      ['{a} and {b} ended it nose to nose.', '{a} y {b} terminaron nariz con nariz.'],
      ['{a} and {b} stared each other down as the show went to a break.', '{a} y {b} se quedaron mirando mientras el show iba a corte.'],
    ],
    bad: [
      ['{a} and {b} stared at each other a little too long.', '{a} y {b} se miraron un poco más de la cuenta.'],
    ],
  },
  'end.challenge': {
    great: [
      ['{a} laid down the challenge, {b} accepted before the sentence was over, and the place went mad.', '{a} lanzó el reto, {b} aceptó antes de que acabara la frase y el lugar enloqueció.'],
    ],
    good: [
      ['{a} challenged {b}, and {b} accepted.', '{a} retó a {b}, y {b} aceptó.'],
      ['{a} asked {b} for a match. The answer was yes.', '{a} le pidió una lucha a {b}. La respuesta fue sí.'],
    ],
    bad: [
      ['{a} challenged {b}. It did not feel like a big deal.', '{a} retó a {b}. No se sintió como gran cosa.'],
    ],
  },
  'end.challenge.open': {
    great: [
      ['{a} dared anyone in the back to come and try. The place came unglued.', '{a} desafió a cualquiera de los de atrás a intentarlo. El lugar enloqueció.'],
    ],
    good: [
      ['{a} laid down an open challenge.', '{a} lanzó un reto abierto.'],
    ],
    bad: [
      ['{a} issued an open challenge. The crowd shrugged.', '{a} lanzó un reto abierto. Al público le dio igual.'],
    ],
  },
  'end.signing': {
    great: [
      ['{a} and {b} signed, the table flipped, and it took ten people to separate them.', '{a} y {b} firmaron, la mesa voló e hicieron falta diez personas para separarlos.'],
      ['Pens down, fists up. The table did not survive {a} and {b}.', 'Bolígrafos abajo, puños arriba. La mesa no sobrevivió a {a} y {b}.'],
    ],
    good: [
      ['{a} and {b} signed the contract and stared each other down.', '{a} y {b} firmaron el contrato y se sostuvieron la mirada.'],
    ],
    bad: [
      ['{a} and {b} signed some papers. That was it.', '{a} y {b} firmaron unos papeles. Eso fue todo.'],
    ],
  },
  'end.stand_tall': {
    great: [
      ['{w} left {l} in a heap and stood over them while the cameras went wild.', '{w} dejó a {l} en la lona y se quedó de pie mientras enloquecían las cámaras.'],
      ['It took one shot. {w} standing, {l} out cold.', 'Bastó un golpe. {w} de pie, {l} fuera de combate.'],
    ],
    good: [
      ['It got physical, and {w} stood tall over {l}.', 'Llegaron a los golpes, y {w} quedó de pie sobre {l}.'],
      ['{w} sent {l} crashing out of the ring.', '{w} mandó a {l} fuera del ring.'],
    ],
    bad: [
      ['{w} stood tall over {l} after a slow, clumsy scuffle.', '{w} quedó de pie sobre {l} tras un forcejeo lento y torpe.'],
    ],
  },
  'end.save': {
    great: [
      ['Just when it looked over, {s} hit the ring and ran {w} off. The roof came off.', 'Cuando parecía el final, {s} entró al ring y puso en fuga a {w}. Se cayó el techo.'],
    ],
    good: [
      ['{s} ran down to save {l} from {w}.', '{s} corrió a salvar a {l} de {w}.'],
    ],
    bad: [
      ['{s} came out to help {l}. Nobody quite knew why.', '{s} salió a ayudar a {l}. Nadie supo bien por qué.'],
    ],
  },
  'end.sneak': {
    great: [
      ['{l} turned around for one second. {w} made it count. The boos could be heard outside.', '{l} se dio la vuelta un segundo. {w} lo aprovechó. El abucheo se oía desde la calle.'],
      ['{w} waited until it was over, then took {l} out from behind. Disgusting. Brilliant.', '{w} esperó a que terminara y atacó a {l} por la espalda. Repugnante. Brillante.'],
    ],
    good: [
      ['{w} hit {l} from behind.', '{w} golpeó a {l} por la espalda.'],
      ['{l} had turned to leave when {w} struck.', '{l} ya se iba cuando {w} atacó.'],
    ],
    bad: [
      ['{w} hit {l} from behind. Everybody saw it coming, {l} included.', '{w} golpeó a {l} por la espalda. Todos lo vieron venir, {l} también.'],
    ],
  },
  'end.brawl': {
    great: [
      ['{a} and {b} tore into each other. It took the whole locker room to pull them apart, twice.', '{a} y {b} se destrozaron. Hizo falta todo el vestuario para separarlos, dos veces.'],
      ['Fists, chairs, security everywhere: {a} and {b} could not be kept apart.', 'Puños, sillas, seguridad por todos lados: no hubo forma de separar a {a} y {b}.'],
    ],
    good: [
      ['{a} and {b} brawled until security stepped in.', '{a} y {b} pelearon hasta que entró seguridad.'],
    ],
    bad: [
      ['{a} and {b} scuffled. It looked staged.', '{a} y {b} forcejearon. Se vio ensayado.'],
    ],
  },
  'end.betray': {
    great: [
      ['{w} turned on {l}. The arena fell silent, then exploded.', '{w} traicionó a {l}. La arena quedó en silencio y luego explotó.'],
      ['Nobody saw it coming: {w} laid out {l}, and years of friendship with them.', 'Nadie lo vio venir: {w} derribó a {l}, y con eso años de amistad.'],
    ],
    good: [
      ['{w} turned on {l} without warning.', '{w} traicionó a {l} sin aviso.'],
    ],
    bad: [
      ['{w} attacked {l}. The crowd did not seem to care.', '{w} atacó a {l}. Al público no pareció importarle.'],
    ],
  },
};

/** Every line with its Spanish version, for the translator and the tests. */
export const allBeatLines = (): Line[] => Object.values(BEAT_LINES).flatMap((s) => [...s.great, ...s.good, ...s.bad]);
