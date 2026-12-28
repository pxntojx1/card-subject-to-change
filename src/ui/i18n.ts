// Spanish for the interface. The UI is written in English; when Spanish is on, a
// translator walks the page and swaps known strings in place. It changes text the
// player reads, never names: links to wrestlers, teams, titles and promotions are skipped.

import { nameLike, phrase, sentences, word } from './phrases';

export type Lang = 'en' | 'es';
const KEY = 'cstc-lang';

export function getLang(): Lang {
  try { return localStorage.getItem(KEY) === 'es' ? 'es' : 'en'; } catch { return 'en'; }
}

export function setLang(lang: Lang) {
  try { localStorage.setItem(KEY, lang); } catch { /* private mode */ }
  location.reload();
}

// One entry per line: English|Spanish.
const RAW = `A quiet day in wrestling.|Un día tranquilo en la lucha libre.
A to Z|De la A a la Z
A wrestling booking game|Un juego de booking de lucha libre
Abbreviation|Abreviatura
Ability|Habilidad
About|Acerca de
Academy|Academia
Accept|Aceptar
Accept deal|Aceptar el trato
Accidents happen|Los accidentes pasan
Add|Añadir
Add a team to the highlighted side|Añadir un equipo al lado marcado
Add a tournament match|Añadir una lucha de torneo
Add entrant|Añadir participante
Add feud|Añadir feudo
Add member|Añadir miembro
Add match|Añadir lucha
Add segment|Añadir segmento
Advance|Avanzar
Advance one day (Space)|Avanzar un día (Espacio)
Advertised|Anunciado
Advertising|Publicidad
After the show|Después del show
Age|Edad
Agreed to join|Aceptó unirse
Ahead of schedule|Adelantado
Aim|Objetivo
Alignment|Bando
All|Todo
All attributes|Todos los atributos
All teams|Todos los equipos
All titles|Todos los títulos
Already in a feud|Ya está en un feudo
Ambition|Ambición
Ambulance match|Lucha de ambulancia
Angle|Ángulo
Announce it|Anunciarlo
Announce upcoming matches|Anunciar las próximas luchas
Answer|Responder
Any spot on the card|Cualquier puesto en la cartelera
Any style|Cualquier estilo
Any team status|Con o sin equipo
Approve it|Aprobarlo
Arena|Arena
Arrested|Arrestado
Arrows show the change over the last month|Las flechas muestran el cambio del último mes
Ask for, per week|Pide, por semana
Ask them to be patient|Pedir paciencia
Assistant|Asistente
Assistant: book it for me|Asistente: ármala por mí
Attacked|Atacado
Attendance|Asistencia
Attributes|Atributos
Avg match|Lucha media
Award|Premio
Awards|Premios
Away for other reasons|Fuera por otros motivos
Back|Atrás
Back (Alt+Left)|Atrás (Alt+Izquierda)
Backstage brawl|Pelea en backstage
Backstage fight|Pelea en backstage
Bad fan interaction|Mal trato con un fan
Balanced|Equilibrado
Bamboo prison|Prisión de bambú
Bank|Banco
Bar / Small club|Bar / Club pequeño
Barbed wire|Alambre de púas
Bare bones|Lo mínimo
Based in|Con sede en
Basic|Básico
Battle royal|Batalla campal
Before every show|Antes de cada show
Best match|Mejor lucha
Best matches|Mejores luchas
Big shows only|Solo grandes shows
Big stage|Gran escenario
Blindfold|Ojos vendados
Blockbuster|Taquillazo
Blowoff|Lucha final
Body|Cuerpo
Book a match for the title|Programar una lucha por el título
Book a tag match|Programar una lucha en parejas
Book blowoff|Programar lucha final
Book the unification match|Programar la lucha de unificación
Book this show|Armar este show
Break them up|Separarlos
Break up|Separar
Breakthrough in training|Avance en el entrenamiento
Broke kayfabe|Rompió el kayfabe
Broken up|Separados
Buried alive|Enterrado vivo
Business|Negocio
By popularity|Por popularidad
By spot on the card|Por puesto en la cartelera
Calendar|Calendario
Called off|Cancelado
Calm|Tranquilo
Camp focus|Enfoque del campamento
Camp length|Duración del campamento
Cancel|Cancelar
Cancel show|Cancelar show
Cancel this show?|¿Cancelar este show?
Cancel this tournament?|¿Cancelar este torneo?
Card|Cartelera
Card position|Puesto en la cartelera
Cards|Tarjetas
Career|Carrera
Career vs career|Carrera contra carrera
Casket match|Lucha del ataúd
Catch / Technical|Catch / Técnico
Celebration|Celebración
Challenge|Reto
Champions|Campeones
Championships|Campeonatos
Change|Cambiar
Change it quietly|Cambiarlo sin ruido
Charity work|Obra benéfica
Chemistry|Química
Choose a match type|Elegir un tipo de lucha
Choose a wrestler|Elegir un luchador
Cinematic match|Lucha cinematográfica
Clear|Borrar
Clear all|Borrar todo
Clear card|Vaciar cartelera
Click or press Space to skip|Haz clic o pulsa Espacio para saltar
Close|Cerrar
Comedy|Comedia
Coming up|Próximamente
Company|Empresa
Complained publicly|Se quejó en público
Concussion|Conmoción cerebral
Condition|Condición
Confident|Confiado
Continue|Continuar
Contract|Contrato
Contract signing|Firma de contrato
Contract type|Tipo de contrato
Controversial post|Publicación polémica
Cost per show|Costo por show
Costs|Costos
Counter|Contraoferta
Create a title|Crear un título
Create a wrestler|Crear un luchador
Create title|Crear título
Create wrestler|Crear luchador
Create your own|Crea la tuya
Crew|Equipo técnico
Crowd|Público
Crowd dislikes it|Al público no le gusta
Crowd likes it|Al público le gusta
Crowd style|Gusto del público
Crowd taste|Gusto del público
Crowd turned them face|El público lo volvió técnico
Crown an interim champion|Coronar un campeón interino
Current deals|Tratos actuales
Custom|Personalizado
Dark mode|Modo oscuro
Date|Fecha
Day|Día
Deathmatch|Lucha a muerte
Debut or return|Debut o regreso
Decline|Rechazar
Defenses|Defensas
Delete|Borrar
Delete this save?|¿Borrar esta partida?
Design targets|Objetivos de diseño
Development|Desarrollo
Development structure|Estructura de desarrollo
Dismiss|Descartar
Done|Listo
Double-ring war cage|Jaula de guerra de doble ring
Download as JSON|Descargar como JSON
Download as a spreadsheet|Descargar como hoja de cálculo
Drag to reorder|Arrastra para reordenar
Draw|Empate
Edit|Editar
Eight-man tag|Parejas de ocho
Elimination|Eliminación
Elimination pod|Cápsulas de eliminación
Empty|Vacío
Empty, sign free agents|Vacío, ficha agentes libres
End|Terminar
Entrants|Participantes
Escape dome|Domo de escape
Every week|Cada semana
Everyone else is available.|Todos los demás están disponibles.
Exit|Salir
Expected|Esperado
Expected rating, with the usual range|Calificación esperada, con su rango habitual
Expenses|Gastos
Explain the plan|Explicar el plan
Export|Exportar
Export save|Exportar partida
Extreme rules|Reglas extremas
Face|Técnico
Face-off|Cara a cara
Faces|Técnicos
Faces and heels|Técnicos y rudos
Factions|Facciones
Failed drug test|Dio positivo en un control
Falls count anywhere|Caídas en cualquier lugar
Farewell tours|Giras de despedida
Fatal four-way|Fatal a cuatro
Feud|Feudo
Feud heat|Calor del feudo
Feud size|Tamaño del feudo
Feuds|Feudos
Fiery|Explosivo
Fill with the biggest names|Llenar con los nombres más grandes
Filter|Filtrar
Filters|Filtros
Filter by ratings and age|Filtrar por calificaciones y edad
Filter posts|Filtrar publicaciones
Final|Final
Finances|Finanzas
Find a sponsor|Buscar patrocinador
Fine them|Multarlo
Fine them both|Multar a los dos
Fine them privately|Multarlo en privado
Finish|Final
Finished feuds|Feudos terminados
First blood|Primera sangre
Five-way|A cinco
Flag match|Lucha de la bandera
Flagship event, main event|Evento insignia, lucha estelar
Flip the order|Invertir el orden
Focus|Enfoque
Form|Forma
Forward|Adelante
Forward (Alt+Right)|Adelante (Alt+Derecha)
Four-way|A cuatro
Four-way tag|Parejas a cuatro
Free agent|Agente libre
Free agent. Anyone can sign them.|Agente libre. Cualquiera puede ficharlo.
Free agents|Agentes libres
From|De
From the world|Del mundo
Full history|Historia completa
Funded|Financiado
Gate|Taquilla
Gauntlet|Guantelete
Gender|Género
Give a 15% raise|Subirle el sueldo un 15%
Give them a farewell match|Darle una lucha de despedida
Glowing review|Crítica brillante
Go|Ir
Go on holiday|Irse de vacaciones
God mode|Modo dios
Graduates|Graduados
Growing the company|Haciendo crecer la empresa
Hair vs hair|Cabellera contra cabellera
Hall / Gym|Salón / Gimnasio
Hall of Fame|Salón de la Fama
Handicap, 1 vs 2|Desventaja, 1 contra 2
Handicap, 1 vs 3|Desventaja, 1 contra 3
Handicap, 2 vs 3|Desventaja, 2 contra 3
Happiness|Felicidad
Hardcore|Hardcore
Have a word|Hablar con él
Have them apologise|Hacer que se disculpe
Head shaved after losing to|Rapado tras perder contra
Head to head|Cara a cara
Heal now|Curar ahora
Health|Salud
Healthy|Sano
Healthy and injured|Sanos y lesionados
Heel|Rudo
Heels|Rudos
Hidden|Oculto
High spots|Momentos aéreos
High to low|De mayor a menor
Low to high|De menor a mayor
History|Historial
Home|Inicio
House style|Estilo de la casa
How it ended|Cómo terminó
How it's calculated|Cómo se calcula
How often|Frecuencia
How this company's crowds judge a match|Cómo juzga una lucha el público de esta empresa
How your crowds judge a match|Cómo juzga una lucha tu público
Hurt a colleague|Lesionó a un compañero
If we aired on this network today|Si saliéramos hoy en esta cadena
Ignore it|Ignorarlo
In a faction|En una facción
In a feud|En un feudo
In a match|En una lucha
In a tag team|En un equipo
In-ring|En el ring
Inbox|Bandeja
Include|Incluir
Indie Spotfest|Indie de alto riesgo
Induct|Incluir
Injured|Lesionado
Minor injury|Lesión leve
Moderate injury|Lesión moderada
Severe injury|Lesión grave
Protected|Protegido
Hurt: protect?|Lesionado: ¿proteger?
Hurt (minor)|Lesionado (leve)
Hurt (moderate)|Lesionado (moderada)
Protected: short, safe spots. Less risk, the others carry the match.|Protegido: pocos movimientos y seguros. Menos riesgo; los demás llevan la lucha.
Injury prone|Propenso a lesiones
Injury risk|Riesgo de lesión
Instant classic|Clásico instantáneo
Interest|Interés
Interview|Entrevista
Iron man|Hombre de hierro
Keep|Mantener
Keep the current look|Mantener el look actual
Keep the team together|Mantener el equipo
Keep them apart|Mantenerlos separados
Keep them heel|Mantenerlo rudo
Keep them out|Dejarlo fuera
Keep them working|Que siga trabajando
Kind of match|Tipo de lucha
King of the mountain|Rey de la montaña
Ladder|Escaleras
Language|Idioma
Last chance|Última oportunidad
Last man standing|El último en pie
Last shows|Últimos shows
Later|Más tarde
Leans on|Se apoya en
Leave empty for a random name|Déjalo vacío para un nombre al azar
Leave it|Dejarlo
Leave it to my assistant|Dejárselo a mi asistente
Legends|Leyendas
Length|Duración
Less|Menos
Let it blow over|Dejar que pase
Let it slide|Dejarlo pasar
Let them go|Dejarlo ir
Let them go solo|Que vaya en solitario
Let them leave quietly|Dejar que se vaya sin ruido
Let them work|Dejarlo trabajar
Light mode|Modo claro
Likes|Me gusta
Live|En vivo
Load|Cargar
Load save|Cargar partida
Locker room flu|Gripe en el vestidor
Longest reign|Reinado más largo
Look|Apariencia
Look around|Echar un vistazo
Looking for|Buscando
Loser leaves town|El perdedor se va
Lost the mask to|Perdió la máscara contra
Lottery battle royal|Batalla campal por sorteo
Loyalty|Lealtad
Lucha Libre|Lucha Libre
Lumberjack|Leñadores
Main and upper card|Estelares y semiestelares
Main events|Luchas estelares
Main menu|Menú principal
Mainstream media offer|Oferta de medios masivos
Major arena|Gran arena
Make an offer|Hacer una oferta
Make it a feud|Convertirlo en feudo
Make leader|Hacer líder
Make offer|Hacer oferta
Man|Hombre
Manage feuds|Gestionar feudos
Mark all read|Marcar todo como leído
Mask vs hair|Máscara contra cabellera
Mask vs mask|Máscara contra máscara
Masked|Enmascarado
Match|Lucha
Match aim|Objetivo de la lucha
Match setup|Preparación de la lucha
Match type|Tipo de lucha
Matches|Luchas
Medical|Médico
Meet with them|Reunirse con él
Members|Miembros
Men|Hombres
Men and women|Hombres y mujeres
Mentorship|Mentoría
Merch|Mercancía
Merch sold out|Mercancía agotada
Mic|Micrófono
Min|Min
min|min
Minutes|Minutos
Momentum|Impulso
Money in|Ingresos
Money out|Gastos
Month|Mes
Monthly|Mensual
Monthly special, main event|Especial mensual, lucha estelar
Mood|Ánimo
Morale|Moral
More|Más
More sections|Más secciones
Most defenses|Más defensas
Move down|Bajar
Move here|Mover aquí
Move up|Subir
Mud pit|Pozo de lodo
My roster|Mi plantilla
Name|Nombre
Natural chemistry|Química natural
Negative|Negativo
Negotiate|Negociar
Net|Neto
Network|Cadena
Networks|Cadenas
New|Nuevo
New feud|Nuevo feudo
New look pitch|Propuesta de nuevo look
New save|Nueva partida
New show|Nuevo show
New tournament|Nuevo torneo
New wrestlers made for you|Luchadores nuevos creados para ti
Next|Siguiente
Next day|Día siguiente
Next month|Mes siguiente
No TV|Sin TV
No comment|Sin comentarios
No disqualification|Sin descalificación
No extra training|Sin entrenamiento extra
No matches on record yet.|Aún no hay luchas registradas.
No matches yet.|Aún no hay luchas.
No messages.|No hay mensajes.
No one matches these filters.|Nadie coincide con estos filtros.
No one on your roster matches these filters.|Nadie de tu plantilla coincide con estos filtros.
No promises made yet.|Aún no hay promesas.
No recruits waiting.|No hay reclutas esperando.
No running feuds.|No hay feudos activos.
No saves in this browser yet.|Aún no hay partidas en este navegador.
No shows yet.|Aún no hay shows.
No tag teams.|No hay equipos.
No titles.|No hay títulos.
No tournaments yet.|Aún no hay torneos.
No-show|No se presentó
No. 1 contender|Contendiente número 1
Nobody has anything to ask today.|Hoy nadie tiene nada que preguntar.
Nobody here.|No hay nadie.
Nobody in particular|Nadie en particular
Nobody is hurt right now.|Ahora mismo nadie está lesionado.
Nobody is waiting on you.|Nadie espera tu respuesta.
Nobody turns|Nadie traiciona
Nobody.|Nadie.
Non-title|Sin título en juego
Not for family TV|No apto para TV familiar
Not in a group|Sin grupo
Not interested|Sin interés
Not now|Ahora no
Not signed|Sin contrato
Not yet|Todavía no
Nothing|Nada
Nothing here.|No hay nada aquí.
Nothing else in the next five weeks.|Nada más en las próximas cinco semanas.
Nothing yet. The owner is watching.|Nada todavía. El dueño está mirando.
Notifications|Notificaciones
Object on a pole|Objeto en el poste
Objectives met|Objetivos cumplidos
Off-screen|Fuera de cámara
Offer a contract|Ofrecer contrato
Offers on the table|Ofertas sobre la mesa
Office|Oficina
Old School / Territory|Vieja escuela / Territorio
On card|En la cartelera
On nobody in particular|En nadie en particular
On social|En redes
On the line|En juego
On track|Al día
Once a month|Una vez al mes
Once a year|Una vez al año
One on one|Mano a mano
Only my promotion|Solo mi empresa
Open promises|Promesas abiertas
Open talks|Abrir negociación
Open the feed|Abrir el feed
Opponent|Rival
Or load a custom database|O carga una base de datos propia
Order|Orden
Our est. audience|Nuestra audiencia est.
Our shows on TV|Nuestros shows en TV
Ours|Nuestro
Out of reach|Fuera de alcance
Overall|General
Owner|Dueño
PPV buys|Compras de PPV
Paid per appearance|Pago por aparición
Paid per show|Pago por show
Pass|Pasar
Pay for treatment|Pagar el tratamiento
Peak heat|Calor máximo
Performance|Desempeño
Personality|Personalidad
Photo link|Enlace de la foto
Physical|Físico
Pick a name, size and home country.|Elige un nombre, tamaño y país.
Pick a promotion and start booking|Elige una empresa y empieza a armar shows
Pick the promotion you will run in|Elige la empresa que vas a dirigir
Pitch|Propuesta
Plan their retirement|Planear su retiro
Pointed|Mordaz
Polished|Pulido
Popularity|Popularidad
Popularity at home|Popularidad en casa
Popularity movers|Cambios de popularidad
Positive|Positivo
Posts|Publicaciones
Potential|Potencial
Praise|Elogiar
Prefers|Prefiere
Press|Prensa
Press conferences|Conferencias de prensa
Prestige|Prestigio
Previous month|Mes anterior
Prize|Premio
Production|Producción
Production problems|Problemas de producción
Profile|Perfil
Profit|Ganancia
Promise a main event|Prometer una lucha estelar
Promise a title match|Prometer una lucha titular
Promise more TV time|Prometer más tiempo en TV
Promise some wins|Prometer algunas victorias
Promise to revisit it|Prometer volver a hablarlo
Promised|Prometido
Promises|Promesas
Promo|Promo
Promos|Promos
Promotion|Empresa
Promotions|Empresas
Put them in a feud|Meterlo en un feudo
Quick question|Pregunta rápida
Quick questions|Preguntas rápidas
Quiet on the timeline for this one.|Nada en redes sobre esto.
Ran|Se celebró
Random|Al azar
Random pick|Elección al azar
Rating|Calificación
Rating style|Estilo de calificación
Ratings|Calificaciones
Ratings war|Guerra de audiencias
Reach|Alcance
Reactions|Reacciones
Reactions will roll in after the bell.|Las reacciones llegarán después de la campana.
Readiness|Preparación
Recent matches|Luchas recientes
Recent medical news|Noticias médicas recientes
Recent shows|Shows recientes
Recently|Recientemente
Record|Récord
Recruitment|Reclutamiento
Recruitment structure|Estructura de reclutamiento
Recruits|Reclutas
Recruits waiting|Reclutas esperando
Region|Región
Release|Despedir
Release them|Despedirlo
Remove|Quitar
Remove photo|Quitar foto
Rename|Renombrar
Report|Informe
Reposts|Compartidos
Reserved|Reservado
Reset|Restablecer
Rest them two weeks|Dos semanas de descanso
Result|Resultado
Result (500 simulations)|Resultado (500 simulaciones)
Retire|Retirar
Retired this past year|Retirados este último año
Retired titles|Títulos retirados
Retirement|Retiro
Reverse battle royal|Batalla campal inversa
Ring name|Nombre de ring
Ring of fire|Ring de fuego
Road to Glory|Camino a la gloria
Roofed cell|Celda techada
Roster|Plantilla
Roster in training|Plantilla en entrenamiento
Rules|Reglas
Run the show|Celebrar el show
Running order|Orden del show
Running time|Duración
Salaries|Salarios
Salaries go out and sponsors pay every Saturday.|Los salarios salen y los patrocinadores pagan cada sábado.
Save|Guardar
Save and go to the main menu|Guardar e ir al menú principal
Save link|Guardar enlace
Saved ideas|Ideas guardadas
Saved to your downloads.|Guardado en tus descargas.
Say it is business|Decir que son negocios
Say no|Decir que no
Say the card is set|Decir que la cartelera está cerrada
Scaffold|Andamio
Scouting|Ojeo
Scramble|Revuelta
Search by name|Buscar por nombre
Search match types|Buscar tipos de lucha
Search your roster|Buscar en tu plantilla
Search: cage, ladder, mask...|Buscar: jaula, escaleras, máscara...
Sections|Secciones
See the full report|Ver el informe completo
See the report|Ver el informe
Segment|Segmento
Segment type|Tipo de segmento
Send them to training|Mandarlo a entrenar
Send to development|Mandar a desarrollo
Settings|Ajustes
Show|Show
Show not found.|Show no encontrado.
Show older posts|Ver publicaciones anteriores
Show profit|Ganancia del show
Show rating|Calificación del show
Show the result|Mostrar el resultado
Shows|Shows
Shows in the last 4 weeks|Shows en las últimas 4 semanas
Shows run|Shows celebrados
Side|Lado
Sign|Fichar
Signing rumour|Rumor de fichaje
Since|Desde
Singles|Individual
Six-man tag|Parejas de seis
Six-way|A seis
Size|Tamaño
Skip to the press|Saltar a la prensa
Skip to the report|Saltar al informe
Slow burn|Fuego lento
Sneak attack|Ataque por sorpresa
So far|Hasta ahora
Social|Redes
Someone turns|Alguien traiciona
Sponsors|Patrocinadores
Sports Entertainment|Entretenimiento deportivo
Stadium|Estadio
Stage|Escenario
Stand by them|Apoyarlo
Standard|Estándar
Standard suspension|Suspensión estándar
Star|Estrella
Star distribution|Distribución de estrellas
Star presence|Presencia de estrella
Stars|Estrellas
Start|Empezar
Start a new storyline|Empezar una nueva historia
Start feud|Empezar feudo
Start new game|Empezar partida nueva
Start storyline|Empezar historia
Start the tournament|Empezar el torneo
Starting roster|Plantilla inicial
Status|Estado
Stay|Quedarse
Steel cage|Jaula de acero
Storylines|Historias
Storytelling|Narrativa
Strap match|Lucha de correa
Street fight|Pelea callejera
Stretcher match|Lucha de camilla
Strong Style|Strong Style
Style|Estilo
Style clash|Choque de estilos
Submission|Rendición
Suggest another|Sugerir otro
Suspend for 4 weeks|Suspender 4 semanas
Suspend for a week|Suspender una semana
TV fee|Pago de TV
TV money|Dinero de TV
TV production|Producción de TV
TV rating|Rating de TV
TV rating trend|Tendencia del rating de TV
Table|Tabla
Tables|Mesas
Tables, ladders & chairs|Mesas, escaleras y sillas
Tag team|Pareja
Tag teams|Parejas
Talk|Hablar
Talk them down|Calmarlo
Talk them out of it|Convencerlo de que no
Talk to|Hablar con
Target rating|Calificación objetivo
Team elimination|Eliminación por equipos
Team name|Nombre del equipo
Teams|Equipos
Teams and factions|Equipos y facciones
Television|Televisión
Tell them to earn it|Decirle que se lo gane
Temperament|Temperamento
Ten-man tag|Parejas de diez
Tenure|Antigüedad
Thank them and let them go|Agradecerle y dejarlo ir
That promotion doesn't exist.|Esa empresa no existe.
That wrestler doesn't exist.|Ese luchador no existe.
The academy|La academia
The card is empty|La cartelera está vacía
The doctors have no one on their watch list.|Los médicos no vigilan a nadie.
The fitting title|El título adecuado
The last four weeks|Las últimas cuatro semanas
The press|La prensa
The product|El producto
The roster is fresh.|La plantilla está descansada.
The timeline is quiet tonight.|Las redes están tranquilas esta noche.
The win and the momentum|La victoria y el impulso
Their offer|Su oferta
Theme|Tema
This quarter's objectives|Objetivos del trimestre
This show already happened.|Este show ya se celebró.
This show has not happened yet.|Este show aún no se celebra.
Three-way tag|Parejas a tres
Tickets|Boletos
Timed-entry rumble|Rumble de entradas por tiempo
Title|Título
Title name|Nombre del título
Title prestige|Prestigio del título
Title wins|Títulos ganados
Titles|Títulos
Today|Hoy
Tomorrow|Mañana
Tone|Tono
Top stars|Grandes estrellas
Tornado tag|Parejas tornado
Tournaments|Torneos
Trainee|Aprendiz
Trainees|Aprendices
Training|Entrenamiento
Training camp|Campamento de entrenamiento
Training injury|Lesión entrenando
Travel accident|Accidente de viaje
Triple threat|Triple amenaza
Triple threat tag|Parejas a tres
Turn|Cambio de bando
Turn it down|Rechazarlo
Turn on God mode|Activar modo dios
Turn on them|Traicionarlo
Turn them|Cambiarlo de bando
Turn them face|Volverlo técnico
Turning on|Traicionando a
Turns into|Se convierte en
Tweener|Neutral
Tweeners|Neutrales
Type|Tipo
Underground fight|Pelea clandestina
Usual length|Duración habitual
Vacant|Vacante
Vacate|Dejar vacante
Vacate the title|Dejar vacante el título
Venue|Recinto
Very interested|Muy interesado
View|Ver
View show report|Ver informe del show
Viewers|Espectadores
Wait for them|Esperarlo
Walk away|Irse
Walk out|Abandonar
Wants to work hurt|Quiere trabajar lesionado
Warn|Advertir
Weapons match|Lucha con armas
Wear and tear warning|Aviso de desgaste
Wears a mask|Usa máscara
Week of the month|Semana del mes
Weekly TV|TV semanal
Weekly cost|Costo semanal
Weekly focus|Enfoque semanal
Weeks|Semanas
Went viral|Se hizo viral
What do you want to tell them?|¿Qué quieres decirle?
What trainees learn|Qué aprenden los aprendices
What you've said|Lo que has dicho
When|Cuándo
Who can hold it|Quién puede tenerlo
Who headlines?|¿Quién encabeza?
Who is in it|Quién participa
Who the scouts bring in|A quién traen los ojeadores
Who turns on the group|Quién traiciona al grupo
Who turns?|¿Quién traiciona?
Whole-arena brawl|Pelea por toda la arena
Why|Por qué
Wild side|Lado salvaje
Win rate|Porcentaje de victorias
Winner|Ganador
Winner left to chance|Ganador al azar
Wins|Victorias
Woman|Mujer
Women|Mujeres
Won by|Ganado por
Workrate|Calidad de lucha
World|Mundo
Worn down|Desgastado
Wrestler|Luchador
Wrestler to add|Luchador a añadir
Wrestling on TV each night|Lucha libre en TV cada noche
X-ropes|Cuerdas en X
Year-end awards|Premios de fin de año
Yes, cancel it|Sí, cancélalo
You already have a title with that name.|Ya tienes un título con ese nombre.
You're at the top. Stay there.|Estás en la cima. Quédate ahí.
You've been fired|Te han despedido
Your reply|Tu respuesta
Your save|Tu partida
Your shows|Tus shows
Needs a reply|Requiere respuesta
Unread|Sin leer
Contracts|Contratos
Money|Dinero
Board|Junta directiva
Ladder match|Lucha de escaleras
Cage|Jaula
Spectacle|Espectáculo
Weapons|Armas
Injured list|Lista de lesionados
Light|Claro
Dark|Oscuro
English|English
Sun|Dom
Mon|Lun
Tue|Mar
Wed|Mié
Thu|Jue
Fri|Vie
Sat|Sáb
Sunday|Domingo
Compare|Comparar
In comparison|En la comparación
Compare wrestlers|Comparar luchadores
Clear|Quitar
Pick one more to compare|Elige uno más para comparar
Add a wrestler to compare|Añade un luchador para comparar
Pick at least two wrestlers to compare.|Elige al menos dos luchadores para comparar.
Overview|Resumen
In-ring|En el ring
Promos|Promos
Star power|Carisma de estrella
Potential (scouts)|Potencial (ojeadores)
Fits your crowd|Encaja con tu público
Physical|Físico
Entertainment|Entretenimiento
Average match|Lucha media
Best match|Mejor lucha
Title wins|Títulos ganados
Paid now|Cobra ahora
Would ask you for|Te pediría
Head to head|Cara a cara
Templates|Plantillas
Card templates|Plantillas de cartelera
Use|Usar
Replace|Reemplazar
Save template|Guardar plantilla
Saved.|Guardado.
Save this card's shape as a template|Guardar la forma de esta cartelera como plantilla
One-hour TV|TV de una hora
Two-hour TV|TV de dos horas
Monthly special|Especial mensual
Nobody booked yet|Nadie programado aún
Assistant: fill the slots|Asistente: llena los huecos
No, start empty|No, empezar vacía
A template lays out the segments of a show, in order, with nobody in them yet. Fill the slots yourself, or press the assistant button and it books people into the shape you chose.|Una plantilla coloca los segmentos de un show, en orden y todavía sin nadie. Llena los huecos tú mismo o pulsa el botón del asistente y él pondrá a la gente en la forma que elegiste.
A 12-minute one-on-one on your TV, in front of your crowd. Chemistry is left out: you only find that out by booking them together.|Un mano a mano de 12 minutos en tu TV, ante tu público. La química no cuenta: solo la descubres programándolos juntos.
Flagship event|Evento insignia
flagship|insignia
TV show|Show de TV
Special event|Evento especial
Add show|Añadir show
Save changes|Guardar cambios
Venue|Recinto
Production|Producción
Monday|Lunes
Tuesday|Martes
Wednesday|Miércoles
Thursday|Jueves
Friday|Viernes
Saturday|Sábado
Assistant: fill the rest|Asistente: completa el resto
, since|, desde
since|desde
vs|vs
Singles|Individual
Tag team|Parejas
Promo|Promo
Opener|Apertura
Segment|Segmento
Flagship special|Especial insignia
Special|Especial
House show|Show en vivo
No shows on the calendar|No hay shows en el calendario
Big arena|Gran arena
Hall|Salón
Flagship|Insignia
Main event|Lucha estelar
Upper card|Semiestelar
Midcard|Mitad de cartelera
Lower card|Parte baja
Opener|Apertura
Jobber|Jobber
Exclusive|Exclusivo
Non-exclusive|No exclusivo
Exclusivity|Exclusividad
Clauses|Cláusulas
They want it|Lo pide
Creative control|Control creativo
Guaranteed dates|Fechas garantizadas
Special event bonus|Bono por evento especial
Exit clause|Cláusula de salida
We own the ring name|El nombre es nuestro
Non-compete|No competencia
They can refuse to lose clean or to turn. They'll take less money for it.|Puede negarse a perder limpio o a cambiar de bando. A cambio acepta menos dinero.
A minimum number of appearances every four weeks. Missed dates are paid and hurt morale.|Un mínimo de apariciones cada cuatro semanas. Las fechas que faltan se pagan y bajan la moral.
Extra pay every time they work a special event.|Pago extra cada vez que trabaja un evento especial.
They can leave on 30 days' notice; you can let them go for a fixed fee.|Puede irse avisando con 30 días; tú puedes dejarlo ir pagando una cantidad fija.
If they leave, the name stays with you and they have to wrestle under a new one.|Si se va, el nombre se queda contigo y tendrá que luchar con otro.
After a release or an early exit they can't work for a rival for a while.|Tras un despido o una salida anticipada no puede trabajar para un rival durante un tiempo.
Bonus per special event|Bono por evento especial
Buyout fee|Cantidad de rescisión
Exclusive deals only|Solo contratos exclusivos
Exclusive and non-exclusive|Exclusivos y no exclusivos
Non-exclusive deals only|Solo contratos no exclusivos
Signing policy|Política de fichajes
Exclusive only|Solo exclusivos
Non-exclusive only|Solo no exclusivos
Both|Ambos
Everyone you sign works only for you. Stars cost more, but nobody can be booked elsewhere.|Todos tus fichajes trabajan solo para ti. Las estrellas cuestan más, pero nadie puede estar anunciado en otro sitio.
Everyone you sign is free to work for other companies too. Cheaper, but they can be booked somewhere else the night of your show.|Todos tus fichajes pueden trabajar también para otras empresas. Más barato, pero pueden estar anunciados en otro sitio la noche de tu show.
You choose exclusive or non-exclusive with each offer.|Eliges exclusivo o no exclusivo en cada oferta.
Manager|Mánager
Manager only|Solo mánager
Hire as manager|Contratar como mánager
Hire|Contratar
None|Ninguno
Works only as a manager (doesn't wrestle)|Solo trabaja como mánager (no lucha)
No manager. A manager talks for them in promos when they're better on the mic, and helps at ringside.|Sin mánager. Un mánager habla por él en las promos cuando es mejor con el micrófono, y ayuda junto al ring.
Retired from the ring, but they could still work as a manager or valet.|Retirado del ring, pero aún podría trabajar como mánager o valet.
All their deals are non-exclusive: you can sign them now, on the side or exclusively.|Todos sus contratos son no exclusivos: puedes ficharlo ya, como acuerdo paralelo o en exclusiva.
Staff|Personal
Brands|Marcas
Road agents|Agentes
Referees|Árbitros
Road agent|Agente
Referee|Árbitro
Skill|Habilidad
Salary|Salario
Let go|Despedir
Available|Disponibles
 (former wrestler)| (exluchador)
Nobody. Every match will suffer for it.|Nadie. Todos los combates lo notarán.
Road agents lay out the matches with the wrestlers. A good one lifts a match, most of all when the wrestlers are green. Each can produce 3 matches a night.|Los agentes preparan los combates con los luchadores. Uno bueno mejora el combate, sobre todo con luchadores verdes. Cada uno puede producir 3 combates por noche.
Referees call the matches. A poor one can blow a count in front of everyone. Each can work 4 matches a night.|Los árbitros dirigen los combates. Uno malo puede fallar una cuenta delante de todos. Cada uno puede arbitrar 4 combates por noche.
Each brand has its own wrestlers, shows and titles. Specials and shows without a brand can use everyone. Wrestlers without a brand can work any show.|Cada marca tiene sus luchadores, shows y títulos. Los especiales y los shows sin marca pueden usar a todos. Los luchadores sin marca pueden ir a cualquier show.
One roster|Un solo roster
New brand name|Nombre de la nueva marca
Add brand|Añadir marca
Redraft everyone|Repetir el draft con todos
Shows and titles|Shows y títulos
Everyone|Todos
Any brand|Cualquier marca
No brand|Sin marca
Gimmick|Gimmick
Repackage as|Cambiar a
Repackage|Cambiar gimmick
Perfect fit|Le va perfecto
Works well|Funciona bien
Fine|Correcto
Not working|No funciona
A bad fit|No le pega
Brand new: the crowd is still getting used to it.|Recién estrenado: el público aún se está acostumbrando.
Monster|Monstruo
Mat technician|Técnico de lona
Daredevil|Temerario
Cocky show-off|Fanfarrón
People's hero|Héroe del pueblo
Street brawler|Peleador callejero
Underdog|Underdog
Enforcer|Matón
Grizzled veteran|Veterano curtido
Rich snob|Snob millonario
Comedy act|Número cómico
Dark mystic|Místico oscuro
Pure athlete|Atleta puro
Rebel|Rebelde
Masked mystery|Misterio enmascarado
Backstage|Tras bambalinas
Locker room leader|Líder del vestuario
Locker room leaders|Líderes del vestuario
Friends:|Amigos:
Doesn't get along with:|No se lleva bien con:
Best friends|Mejores amigos
Friends|Amigos
Hate each other|Se odian
Don't get along|No se llevan bien
When a leader is unhappy the whole room feels it; when they're happy, everyone works a little better.|Cuando un líder está descontento todo el vestuario lo nota; cuando está contento, todos trabajan un poco mejor.
Nobody has the standing to lead the room. Veterans and respected stars become leaders.|Nadie tiene peso para liderar el vestuario. Los veteranos y las estrellas respetadas se convierten en líderes.
Dark match|Dark match
Everything|Todo
World champions|Campeones mundiales
Companies opened|Empresas abiertas
Companies closed|Empresas cerradas
New owners|Nuevos dueños
Retirements|Retiros
Big debuts|Grandes debuts
Closed companies|Empresas cerradas
Nothing yet. Companies opening and closing, new world champions and legends retiring all end up here.|Nada todavía. Aquí aparecerán empresas que abren y cierran, nuevos campeones mundiales y leyendas que se retiran.
A title match has to be on the air, not a dark match.|Un combate por el título tiene que ir en antena, no como dark match.
Ending a feud in a dark match: the TV audience never sees the payoff.|Cerrar un feudo en un dark match: el público de la tele nunca ve el desenlace.
The dark match warmed the crowd up.|El dark match calentó al público.
No agent was free to put this match together.|No había ningún agente libre para preparar este combate.
A good atmosphere in the locker room|Buen ambiente en el vestuario
A friend on the roster|Un amigo en el roster
Friends on the roster|Amigos en el roster
Someone they can't stand here|Alguien a quien no soporta
People they can't stand here|Gente a la que no soporta
Brand split|División de marcas
Ask how things are|Preguntar cómo está
Let them tell you what is on their mind.|Deja que te cuente qué le preocupa.
Promise more TV time|Prometer más tiempo en TV
At least 3 appearances in the next 4 weeks.|Al menos 3 apariciones en las próximas 4 semanas.
Promise a main event|Prometer un evento principal
A main event within 6 weeks.|Un evento principal en 6 semanas.
Promise some wins|Prometer algunas victorias
2 wins in the next 5 weeks.|2 victorias en las próximas 5 semanas.
Promise a title match|Prometer una lucha titular
A title match within 8 weeks.|Una lucha titular en 8 semanas.
Give a 15% raise|Subirle el sueldo un 15%
Say you haven't forgotten your promise|Decirle que no olvidaste tu promesa
Keeps them calm while you deliver.|Lo mantiene tranquilo mientras cumples.
Ask for patience|Pedirle paciencia
Tell them there is a plan for them. Loyal people buy it.|Dile que hay un plan para él. Los leales se lo creen.
Tell them to earn it|Decirle que se lo gane
Tough love. Professionals take it; big egos don't.|Mano dura. Los profesionales lo aceptan; los egos grandes no.
Calm heads make it work; hot tempers might not.|Con cabeza fría funciona; con mal carácter quizá no.
Check on their recovery|Preguntar por su recuperación
Shows you care while they are out.|Demuestra que te importa mientras está fuera.
Praise them|Elogiarlo
Warn them|Advertirle
Tell them they are doing well.|Dile que lo está haciendo bien.
Tell them to shape up.|Dile que se ponga las pilas.
You praised them recently: it will mean less.|Lo elogiaste hace poco: significará menos.
You warned them recently: it will land worse.|Le advertiste hace poco: le sentará peor.
They are still waiting on your last promise.|Todavía espera tu última promesa.
About what's bothering them|Sobre lo que le molesta
Anything else|Otra cosa
You asked them about this recently.|Ya se lo pediste hace poco.
Say something|Decir algo
Active feuds|Feudos activos
Manage storylines|Gestionar historias
"It was a fluke"|"Fue suerte"
A challenger wins their way to a title match. Lose it, and they may be owed another.|Un retador gana hasta conseguir una lucha titular. Si la pierde, quizá merezca otra.
A new reign starts today, outside any show. The title's history keeps the old reigns.|El nuevo reinado empieza hoy, fuera de cualquier show. La historia del título conserva los reinados anteriores.
A veteran takes a young star under their wing, then can't stand being outshone.|Un veterano apadrina a una joven estrella y luego no soporta que lo eclipse.
Add a member…|Añadir un miembro…
Add a member|Añadir un miembro
Add to this show|Añadir a este show
All-out war|Guerra total
Ambush|Emboscada
Attacker|Atacante
Betrayed|Traicionado
Big draw|Gran atractivo
Blood and weapons|Sangre y armas
By size|Según el tamaño
Challenger|Retador
Champion|Campeón
Close this company|Cerrar esta empresa
Come out of retirement|Volver del retiro
Companies|Empresas
Consistency|Regularidad
Cracks|Grietas
Create company|Crear empresa
Defenders|Defensores
Division|División
Drop|Abandonar
Earn the shot|Ganarse la oportunidad
Editor|Editor
Ego|Ego
Faction war|Guerra de facciones
Fallout|Consecuencias
Family friendly|Apto para familias
Finished and dropped|Terminadas y abandonadas
From the whole show|Del show completo
How it went|Cómo salió
Ideas for your roster|Ideas para tu roster
Initials|Siglas
Injury proneness|Propensión a lesiones
Invaders|Invasores
Invasion|Invasión
Jealousy|Celos
Job|Puesto
Just wrestle|Solo lucha
Keep winning|Seguir ganando
Kind of story|Tipo de historia
Laughs welcome|Bienvenidas las risas
Leader|Líder
Lessons|Lecciones
Little interest|Poco interés
Make free agent|Dejar como agente libre
New company|Nueva empresa
New deal|Nuevo contrato
Next:|Siguiente:
No ideas right now. Tag teams, champions, factions and hot young talent all suggest stories.|Ninguna idea por ahora. Las parejas, los campeones, las facciones y los jóvenes en racha sugieren historias.
No shows in the next five weeks.|No hay shows en las próximas cinco semanas.
No storylines running. Pick an idea below or write your own. Each one asks for one thing per show; book it and the story moves on.|No hay historias en marcha. Elige una idea o escribe la tuya. Cada una pide una cosa por show; prográmala y la historia avanza.
No storylines running.|No hay historias en marcha.
Nobody|Nadie
Nothing yet.|Nada todavía.
Open profile|Abrir perfil
Passing the torch|El relevo
Pay|Sueldo
Pay per week|Sueldo semanal
Pay per show|Pago por show
Payback|Venganza
Per appearance|Por aparición
Phases|Fases
Pick a company to edit, or create one.|Elige una empresa para editarla, o crea una.
Pick a team to edit. New teams are formed from the Teams page.|Elige un equipo para editarlo. Los equipos nuevos se forman en la página de Equipos.
Pick a title to edit.|Elige un título para editarlo.
Pick a wrestler to edit. To create one, use God mode in General settings.|Elige un luchador para editarlo. Para crear uno, usa el modo dios en Ajustes generales.
Pick someone to edit.|Elige a alguien para editarlo.
Pick…|Elegir…
Picture link|Enlace de la foto
Professionalism|Profesionalidad
Random if empty|Al azar si está vacío
Reset to style|Restablecer según el estilo
Retaliation|Represalia
Retire the title|Retirar el título
Retired|Retirado
Retired. Bring them back to sign them.|Retirado. Sácalo del retiro para ficharlo.
Robbed!|¡Le robaron!
Running now|En marcha
Search|Buscar
Segments|Segmentos
Serious|Serio
Settle it|Resolverlo
Share of segment time spent talking, against what this crowd wants|Parte del tiempo de segmentos dedicada a hablar, frente a lo que quiere este público
Show some fight|Demostrar garra
Signing here skips talks and ends every other deal.|Fichar aquí se salta la negociación y termina cualquier otro contrato.
Skills|Habilidades
Someone keeps jumping a star. The reveal sets up a hot feud.|Alguien no deja de atacar a una estrella. La revelación prepara un feudo caliente.
Someone nobody rates shocks a top name. Was it a fluke?|Alguien a quien nadie valora sorprende a una gran figura. ¿Fue suerte?
Story and talking|Historia y promos
Story first|La historia primero
Storyline|Historia
Teaming up|Haciendo equipo
The betrayal|La traición
The challenge|El desafío
The editor lets you change anything in the world: wrestlers, companies, titles, teams and staff. It's part of God mode.|El editor te deja cambiar cualquier cosa del mundo: luchadores, empresas, títulos, equipos y staff. Forma parte del modo dios.
The marks show your last eight weeks. Crowds slowly come to want what you keep giving them.|Las marcas muestran tus últimas ocho semanas. El público acaba queriendo, poco a poco, lo que le sigues dando.
The mystery attacker|El atacante misterioso
The rematch|La revancha
The reveal|La revelación
The title chase|La persecución del título
The turn|El cambio de bando
The underdog|El desvalido
The upset|La sorpresa
This company has closed.|Esta empresa ha cerrado.
Ticket price|Precio de la entrada
Title match|Lucha titular
Top name|Gran figura
Trading blows|Intercambio de golpes
Traitor|Traidor
Twist|Giro
Two factions go to war: invasions, revenge, and a big multi-man match.|Dos facciones van a la guerra: invasiones, venganzas y una gran lucha múltiple.
Two partners, one of them not what they seem. Builds to a turn and a grudge match.|Dos compañeros, y uno no es lo que parece. Lleva a un cambio de bando y una lucha de rencor.
United|Unidos
Veteran|Veterano
Victim|Víctima
Violence|Violencia
Weeks left on the main deal|Semanas que le quedan al contrato principal
What the crowd wants|Lo que quiere el público
What to edit|Qué editar
Who did this?|¿Quién fue?
Women only|Solo mujeres
Women's wrestling|Lucha femenil
Works for|Trabaja para
Wrestlers|Luchadores
Write your own|Escribe la tuya
Written (weekly pay)|Por escrito (sueldo semanal)
You need two factions for this one.|Para esta necesitas dos facciones.
Young star|Joven estrella
Story so far|La historia hasta ahora
Hide story so far|Ocultar la historia
Run-in|Interferencia
Power|Poder
The strongest faction here.|La facción más fuerte de aquí.
The only faction here.|La única facción de aquí.
Crown them|Coronarlos
Loves it|Le encanta
Likes it|Le gusta
Neutral|Neutral
Not keen|Poco interesado
Dislikes it|No le gusta
Fans lost interest.|El público perdió el interés.
Any nationality|Cualquier nacionalidad
No winner|Sin ganador
No contest|Sin resultado
Video package|Video
Pre-taped hype: highlights, a sit-down interview, a vignette.|Material pregrabado: resumen, entrevista sentada o viñeta.
Edited, so it never flops badly and never steals the show. Safe for poor talkers.|Editado: nunca fracasa del todo ni se roba el show. Seguro para quien habla mal.
Open challenge|Reto abierto
Someone dares anyone in the back to step up.|Alguien reta a cualquiera del vestuario a dar la cara.
Builds the one talking. Much better with a title on the line.|Impulsa a quien habla. Mucho mejor si hay un título en juego.
Pull-apart brawl|Pelea campal
They go at it until security and half the locker room pull them apart.|Se pelean hasta que seguridad y medio vestuario los separan.
Huge feud heat and nobody comes out on top: the fans want to see them settle it.|Muchísimo calor y nadie sale ganando: los fans quieren verlos resolverlo.
The save|El rescate
Someone runs out to rescue a wrestler from a beatdown.|Alguien sale corriendo a rescatar a un luchador de una paliza.
The rescuers get a big pop and momentum. Starts a feud with the ones they ran off.|Los rescatadores reciben una gran ovación y momentum. Empieza un feudo con los que echaron.
Betrayal|Traición
A friend or partner turns on someone without warning.|Un amigo o compañero ataca a alguien sin aviso.
The hottest start a feud can get. Worth far more if they were partners or friends.|El inicio más caliente para un feudo. Vale mucho más si eran compañeros o amigos.
Rescuers|Rescatadores
Driven off|Expulsados
Traitors|Traidores
if it lands|si funciona
if it's fine|si es normal
if it flops|si fracasa
if great|si es buena
if it's bad|si es mala
Heat|Calor
Script it word for word.|Guion palabra por palabra.
Helps poor talkers sound better; great talkers lose their spark.|Ayuda a los que hablan mal a sonar mejor; los grandes oradores pierden chispa.
Same match too soon: it won't add any heat, and a bad one cools the feud.|Misma lucha demasiado pronto: no sumará calor y, si sale mala, enfriará el feudo.
Match made|Lucha pactada
Book on the next show|Programar en el próximo show
Book on a special|Programar en un especial
No show scheduled|No hay show programado
No special scheduled|No hay especial programado
Postpone|Posponer
They signed the contract.|Firmaron el contrato.
The challenge was accepted.|El reto fue aceptado.
The fans expect to see it. Where does it happen?|Los fans esperan verla. ¿Dónde se hace?
If you postpone it, you have 3 weeks to put it on a card yourself. Miss that and your promotion loses the fans' trust.|Si la pospones, tienes 3 semanas para ponerla en una cartelera. Si no, tu empresa pierde la confianza de los fans.
Sets up the match: you choose where it happens.|Prepara la lucha: tú eliges dónde se hace.
Sets up a big match: you choose where it happens.|Prepara una gran lucha: tú eliges dónde se hace.
Run-ins|Run-ins
helps|ayuda a
Add someone who runs in…|Añadir alguien que interviene…
No feud with the other side yet: this starts one.|Aún no hay feudo con el otro lado: esto lo empieza.
are feuding and have to team up: their feud heats up either way.|están en feudo y tienen que hacer equipo: su feudo se calienta pase lo que pase.
are feuding and cross paths here: their feud heats up too.|están en feudo y se cruzan aquí: su feudo también se calienta.
Feud heat +7 if their side wins, +5 if not|Calor del feudo +7 si gana su lado, +5 si no
Spanish covers the whole game: menus, stories, news and posts. Names of people, shows and titles stay as they are.|El español cubre todo el juego: menús, historias, noticias y publicaciones. Los nombres de personas, shows y títulos se quedan como están.`;

export const DICT = new Map<string, string>();
for (const line of RAW.split('\n')) {
  const i = line.indexOf('|');
  if (i > 0) DICT.set(line.slice(0, i), line.slice(i + 1));
}

const MONTHS: Record<string, string> = { Jan: 'ene', Feb: 'feb', Mar: 'mar', Apr: 'abr', May: 'may', Jun: 'jun', Jul: 'jul', Aug: 'ago', Sep: 'sept', Oct: 'oct', Nov: 'nov', Dec: 'dic' };
const LONG_MONTHS: Record<string, string> = { January: 'enero', February: 'febrero', March: 'marzo', April: 'abril', May: 'mayo', June: 'junio', July: 'julio', August: 'agosto', September: 'septiembre', October: 'octubre', November: 'noviembre', December: 'diciembre' };
const DAYS: Record<string, string> = { Sun: 'dom', Mon: 'lun', Tue: 'mar', Wed: 'mié', Thu: 'jue', Fri: 'vie', Sat: 'sáb' };
const VENUES: Record<string, string> = { Bar: 'Bar', Hall: 'Salón', Arena: 'Arena', 'Big arena': 'Gran arena', Stadium: 'Estadio' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Pattern rules for text with numbers or dates in it.
/** A rule may give up (null) so the text is tried in smaller pieces. */
const PATTERNS: Array<[RegExp, (...m: string[]) => string | null]> = [
  [/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})(.*)$/, (_, d, m, n, y, rest) => {
    const sep = /^(?:, | · )/.exec(rest)?.[0] ?? '';
    const more = sep ? loose(rest.slice(sep.length)) : '';
    return more === null && /\. ./.test(rest) ? null : `${cap(DAYS[d])}, ${n} ${MONTHS[m]} ${y}${more ? sep + more : rest}`;
  }],
  [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})$/, (_, m, n, y) => `${n} ${MONTHS[m]} ${y}`],
  [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})$/, (_, m, n) => `${n} ${MONTHS[m]}`],
  [/^(.+), ((?:Sun|Mon|Tue|Wed|Thu|Fri|Sat), [A-Z][a-z]{2} \d{1,2}, \d{4})(?:\. (.+))?$/, (_, n, d, rest) => (/\. ./.test(n) ? null : `${tr(n) ?? n}, ${tr(d) ?? d}${rest ? `. ${tr(rest) ?? rest}` : ''}`)],
  [/^[A-Z][a-z]{2} \d{1,2}(?:, [A-Z][a-z]{2} \d{1,2})+$/, (all) => (all.split(', ').every((d) => MONTHS[d.slice(0, 3)]) ? all.split(', ').map((d) => `${d.slice(4)} ${MONTHS[d.slice(0, 3)]}`).join(', ') : null)],
  [/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/, (_, m, y) => `${cap(LONG_MONTHS[m])} ${y}`],
  [/^Tomorrow, (.+)$/, (_, r) => `Mañana, ${tr(r) ?? r}`],
  [/^Today, (.+)$/, (_, r) => `Hoy, ${tr(r) ?? r}`],
  [/^In (\d+) days?, (.+)$/, (_, n, r) => `En ${n} días, ${tr(r) ?? r}`],
  [/^(\d+) wrestlers, ratings for (.+)$/, (_, n, r) => `${n} luchadores, calificaciones para ${tr(r) ?? r}`],
  [/^(\d+) wrestlers$/, (_, n) => `${n} luchadores`],
  [/^(\d+) minutes?$/, (_, n) => `${n} minutos`],
  [/^(\d+) min$/, (_, n) => `${n} min`],
  [/^(\d+) weeks?$/, (_, n) => `${n} semanas`],
  [/^(\d+) days?$/, (_, n) => `${n} días`],
  [/^Age (\d+)$/, (_, n) => `Edad ${n}`],
  [/^(\d+) years? old$/, (_, n) => `${n} años`],
  [/^heat (\d+)$/, (_, n) => `calor ${n}`],
  [/^since (.+)$/, (_, r) => `desde ${tr(r) ?? r}`],
  [/^, since (.+)$/, (_, r) => `, desde ${tr(r) ?? r}`],
  [/^(Bar|Hall|Arena|Big arena|Stadium) in (.+), (\d+) minutes$/, (_, v, c, n) => `${VENUES[v]} en ${tr(c) ?? c}, ${n} minutos`],
  [/^(.+?), ([a-z][a-z ,-]*), (\d+) min(?: \+ (\d+) entrances?)?(?: \+ (\d+) after the bell)?$/, (_, a, kind, n, e, x) => `${tr(a) ?? a.replace(/^Segment (\d+)$/, 'Segmento $1')}, ${kind.split(', ').map((k) => tr(k) ?? k).join(', ')}, ${n} min${e ? ` + ${e} entradas` : ''}${x ? ` + ${x} tras la campana` : ''}`],
  [/^(\d+) episodes$/, (_, n) => `${n} episodios`],
  [/^(\d+) minutes\. TV on (.+)$/, (_, n, c) => `${n} minutos. TV en ${c}`],
  [/^(.+), (\d+) minutes\. TV on (.+)$/, (_, d, n, c) => `${tr(d) ?? d}, ${n} minutos. TV en ${c}`],
  [/^(.+), (\d+) minutes$/, (_, d, n) => `${tr(d) ?? d}, ${n} minutos`],
  [/^The biggest night of your year\. It runs once a year, draws far more fans and PPV buys, and is where belts change hands and feuds end\.(?: It takes the spot from (.+)\.)?$/, (_, h) => `La noche más grande de tu año. Se celebra una vez al año, atrae a mucho más público y compras de PPV, y es donde cambian los títulos y terminan las feudos.${h ? ` Le quita el puesto a ${h}.` : ''}`],
  [/^Comparing (\d+)\. The best value in each row is highlighted\.$/, (_, n) => `Comparando ${n}. El mejor valor de cada fila está resaltado.`],
  [/^(\d+) to compare$/, (_, n) => `${n} para comparar`],
  [/^Popularity in (.+)$/, (_, r) => `Popularidad en ${tr(r) ?? r}`],
  [/^Lay out automatically on every new (.+) card$/, (_, r) => `Colocar automáticamente en cada nueva cartelera de ${r}`],
  [/^Replace the (\d+) segments on the card\?$/, (_, n) => `¿Reemplazar los ${n} segmentos de la cartelera?`],
  [/^(Minor|Moderate|Severe) injury until (.+?)(, can work hurt)?$/, (_, sv, d, can) => `Lesión ${({ Minor: 'leve', Moderate: 'moderada', Severe: 'grave' } as Record<string, string>)[sv]} hasta ${tr(d) ?? d}${can ? ', puede luchar lesionado' : ''}`],
  [/^(Minor|Moderate|Severe) injury, (\d+) days left$/, (_, sv, n) => `Lesión ${({ Minor: 'leve', Moderate: 'moderada', Severe: 'grave' } as Record<string, string>)[sv]}, faltan ${n} días`],
  [/^Working hurt \((minor|moderate) injury\)\. Protect them to cut the risk\.$/, (_, sv) => `Luchando lesionado (lesión ${sv === 'minor' ? 'leve' : 'moderada'}). Protégelo para reducir el riesgo.`],
  [/^(.+) would work hurt \((minor|moderate) injury, (\d+) days left\)(, protected)?: about (\d+)% chance it gets worse, and they won't be at their best\.$/, (_, n, sv, d, p, c) => `${n} lucharía lesionado (lesión ${sv === 'minor' ? 'leve' : 'moderada'}, faltan ${d} días)${p ? ', protegido' : ''}: cerca de ${c}% de probabilidad de que empeore, y no estará a su mejor nivel.`],
  [/^(.+) has a severe injury and can't wrestle \(back in (\d+) days\)\. They can still cut a promo\.$/, (_, n, d) => `${n} tiene una lesión grave y no puede luchar (vuelve en ${d} días). Aún puede dar una promo.`],
  [/^(.+) is injured: keep them out of the physical part\.$/, (_, n) => `${n} está lesionado: mantenlo fuera de la parte física.`],
  [/^(\d+) on staff, (\d+) recommended$/, (_, a, b) => `${a} en plantilla, ${b} recomendados`],
  [/^Draft the unassigned \((\d+)\)$/, (_, n) => `Draft de los que no tienen marca (${n})`],
  [/^(\d+) wrestlers drafted\.$/, (_, n) => `${n} luchadores elegidos en el draft.`],
  [/^Full draft: (\d+) wrestlers picked\.$/, (_, n) => `Draft completo: ${n} luchadores elegidos.`],
  [/^(\d+) brands$/, (_, n) => `${n} marcas`],
  [/^(\d+) wrestlers$/, (_, n) => `${n} luchadores`],
  [/^Running for (\d+) years?\. It's starting to feel stale\.$/, (_, n) => `Lleva ${n} año${n === '1' ? '' : 's'}. Empieza a estar gastado.`],
  [/^Running for (.+)\.$/, (_, t) => `Lleva ${t.replace('years', 'años').replace('weeks', 'semanas')}.`],
  [/^(.+) is on (.+), not (.+)\. Crossing brands is fine now and then\.$/, (_, a, b, c) => `${a} es de ${b}, no de ${c}. Cruzar marcas de vez en cuando está bien.`],
  [/^The (.+) belongs to (.+)\.$/, (_, t, b) => `El ${t} pertenece a ${b}.`],
  [/^(.+) is unhappy and the room feels it$/, (_, n) => `${n} está descontento y el vestuario lo nota`],
  [/^The room follows them \(standing (\d+)\)\. Their mood spreads\.$/, (_, n) => `El vestuario le sigue (peso ${n}). Su ánimo se contagia.`],
  [/^(.+) \(fit (\d+)\)$/, (_, g, n) => `${tr(g) ?? g} (le va ${n})`],
  [/^(Works well|Perfect fit|Fine|Not working|A bad fit) \((\d+)\)$/, (_, l, n) => `${tr(l) ?? l} (${n})`],
  [/^closed (.+)$/, (_, d) => `cerró ${tr(d) ?? d}`],
  [/^Closed on (.+)\.$/, (_, d) => `Cerró el ${tr(d) ?? d}.`],
  [/^Ask them to bury the hatchet with (.+)$/, (_, n) => `Pedirle que haga las paces con ${n}`],
  [/^Ask them to mentor (.+)$/, (_, n) => `Pedirle que sea mentor de ${n}`],
  [/^(.+) learns faster for 8 weeks\.?$/, (_, n) => `${n} aprende más rápido durante 8 semanas.`],
  [/^From (.+) to about (.+)\.$/, (_, a, b) => `De ${a} a unos ${b}.`],
  [/^(\d+) of (\d+)$/, (_, a, b) => `${a} de ${b}`],
  [/^Fan interest (\d+)$/, (_, n) => `Interés del público ${n}`],
  [/^interest (\d+)$/, (_, n) => `interés ${n}`],
  [/^Fans will wait (\d+) more days? before losing interest\.$/, (_, n) => `El público esperará ${n} día${n === '1' ? '' : 's'} más antes de perder el interés.`],
  [/^Fans are losing interest: nothing has happened for (\d+) days\.$/, (_, n) => `El público está perdiendo el interés: no ha pasado nada en ${n} días.`],
  [/^Phase (\d+) of (\d+): (.+)$/, (_, a, b, c) => `Fase ${a} de ${b}: ${tr(c) ?? c}`],
  [/^Talking (\d+)%, crowd wants ~(\d+)%$/, (_, a, b) => `Promos ${a}%, el público quiere ~${b}%`],
  [/^Crowds in (.+) shape this taste; on tour, each region's fans bring their own\.$/, (_, r) => `El público de ${tr(r) ?? r} marca este gusto; de gira, cada región trae el suyo.`],
  [/^Number (\d+) of (\d+) factions here\.(.*)$/, (_, a, b, c) => `Número ${a} de ${b} facciones aquí.${c}`],
  [/^A phase left waiting more than (\d+) days cools the fans off\. Twists change things for real: turns, new feuds, rematches\.$/, (_, n) => `Una fase que espera más de ${n} días enfría al público. Los giros cambian las cosas de verdad: cambios de bando, feudos nuevos, revanchas.`],
  [/^Sign \((.+) (a week|a show)\)$/, (_, m, u) => `Fichar (${m} ${u === 'a week' ? 'a la semana' : 'por show'})`],
  [/^Filters \((\d+)\)$/, (_, n) => `Filtros (${n})`],
  [/^Your last (\d+) shows$/, (_, n) => `Tus últimos ${n} shows`],
  [/^Managed by (.+)\.$/, (_, n) => `Representado por ${n}.`],
  [/^Manages (.+)\.$/, (_, n) => `Representa a ${n}.`],
  [/^Formerly known as (.+)\.$/, (_, n) => `Antes conocido como ${n}.`],
  [/^(\d+) of (\d+) current deals are exclusive\. Existing deals keep their terms until they end\.$/, (_, a, b) => `${a} de ${b} contratos actuales son exclusivos. Los contratos vigentes mantienen sus condiciones hasta que terminan.`],
  [/^(\d+) every 4 weeks$/, (_, n) => `${n} cada 4 semanas`],
  [/^Non-exclusive with ([^,]+), asks (.+) a show$/, (_, a, m) => `No exclusivo con ${a}, pide ${m} por show`],
  [/^Side deal: they keep working for (.+) and can't be booked by both on the same night\.$/, (_, a) => `Acuerdo paralelo: sigue trabajando para ${a} y no puede estar en los dos carteles la misma noche.`],
  [/^Exclusive: they leave (.+)\.$/, (_, a) => `Exclusivo: deja ${a}.`],
  [/^Non-compete: can only sign with (\S+) until (.+)\.$/, (_, a, d) => `No competencia: solo puede firmar con ${a} hasta ${tr(d) ?? d}.`],
];

const NTH: Record<string, string> = { First: 'Primer', Second: 'Segundo', Third: 'Tercer', Fourth: 'Cuarto', Last: 'Último' };
const low = (s: string) => { const t = tr(s) ?? s; return t.charAt(0).toLowerCase() + t.slice(1); };

PATTERNS.push(
  [/^((?:, )?[+-]\d+ .+)$/, (all) => all.split(/(?=[+-]\d+ )/).map((p) => p.replace(/^([+-]\d+ )(.*?)([, ]*)$/, (_, n, why, end) => `${n}${tr(why) ?? why}${end}`)).join('')],
  [/^(\d+) match(?:es)?, (\d+) segments?(?:, (\d+) for titles)?, (\d+) min$/, (_, m, s, t, n) => `${m} lucha${m === '1' ? '' : 's'}, ${s} segmento${s === '1' ? '' : 's'}${t ? `, ${t} por títulos` : ''}, ${n} min`],
  [/^([A-Z][a-z]{2} \d{1,2}, \d{4}) to ([A-Z][a-z]{2} \d{1,2}, \d{4}|today|now)$/, (_, a, b) => `${tr(a)} a ${tr(b) ?? b}`],
  [/^(\d+) popularity in (.+)$/, (_, n, r) => `${n} de popularidad en ${tr(r) ?? r}`],
  [/^(-?\$\S+) in the bank$/, (_, m) => `${m} en el banco`],
  [/^(\S+) (per show|a week), (non-exclusive|exclusive)$/, (_, m, u, x) => `${m} ${u === 'a week' ? 'a la semana' : 'por show'}, ${x === 'exclusive' ? 'exclusivo' : 'no exclusivo'}`],
  [/^now (delighted|happy|content|okay|fine|neutral|unhappy|frustrated|furious)$/, (_, m) => { const t = tr(m); return t && `ahora: ${t}`; }],
  [/^just now$/, () => 'hace un momento'],
  [/^yesterday$/, () => 'ayer'],
  [/^a while ago$/, () => 'hace un tiempo'],
  [/^(\d+) (min|h) ago$/, (_, n, u) => `hace ${n} ${u}`],
  [/^(.+) per episode$/, (_, m) => `${m} por episodio`],
  [/^ends (.+) \((\d+) weeks?\)$/, (_, d, n) => `termina el ${tr(d) ?? d} (${n} semana${n === '1' ? '' : 's'})`],
  [/^saved (.+)$/, (_, when) => `guardada ${tr(when) ?? when}`],
  [/^Imported (.+)\.$/, (_, f) => `Se importó ${f}.`],
  [/^(First|Second|Third|Fourth|Last) (\w+day) of each month$/, (_, n, d) => `${NTH[n]} ${low(d)} de cada mes`],
  [/^(First|Second|Third|Fourth|Last) (\w+day) of (\w+)$/, (_, n, d, m) => `${NTH[n]} ${low(d)} de ${low(m)}`],
  [/^([-$\d.]+[KMB]?) of ([$\d.]+[KMB]?)$/, (_, a, b) => `${a} de ${b}`],
  [/^(.+), ([-$\d.,]+[KMB]? per (?:episode|show|quarter|year)),? (.+)$/, (_, a, m, r) => `${tr(a) ?? a}, ${tr(m) ?? m}, ${tr(r) ?? r}`],
  [/^((?:[A-Z][A-Za-z ]+ \d+%(?:, )?)+)$/, (all) => all.replace(/([A-Z][A-Za-z ]+?) (\d+%)/g, (_, r, n) => `${tr(r) ?? r} ${n}`)],
  [/^((?:[A-Za-z][a-z ]+ \d+(?:, |$))+)$/, (all) => all.replace(/([A-Za-z ]+?) (\d+)/g, (_, r, n) => `${/^ /.test(r) ? ' ' : ''}${tr(r.trim()) ?? r.trim()} ${n}`)],
  [/^Legacy points: (.+)$/, (_, r) => `Puntos de legado: ${tr(r) ?? r}`],
  [/^retired at (\d+)$/, (_, n) => `se retiró a los ${n}`],
  [/^retired at (\d+), ([^.]+)\.$/, (_, n, d) => `se retiró a los ${n}, ${tr(d) ?? d}.`],
  [/^(\d+-\d+(?:-\d+)?), (\w+ \d+, \d+) to (\w+ \d+, \d+)$/, (_, r, a, b) => `${r}, ${tr(a) ?? a} a ${tr(b) ?? b}`],
  [/^(\d+-\d+(?:-\d+)?), (\w+ \d+, \d+) to (\w+ \d+, \d+)\. (.+)$/, (_, r, a, b, w) => `${r}, ${tr(a) ?? a} a ${tr(b) ?? b}. ${tr(w) ?? w}`],
  [/^(\w+) promotion from (.+?)(, women only)?\. Crowds like (.+)\.$/, (_, s, r, w, k) => `Empresa ${low(s)} de ${tr(r) ?? r}${w ? ', solo femenina' : ''}. A su público le gusta: ${low(k)}.`],
  [/^(.+?) {2}([A-Z][a-z]+) \((\d+)\), (.+)$/, (_, who, mood, n, why) => `${who}  ${tr(mood) ?? mood} (${n}), ${tr(why) ?? why}`],
  [/^(\d+) total$/, (_, n) => `${n} en total`],
  [/^(\d+) years?$/, (_, n) => `${n} año${n === '1' ? '' : 's'}`],
  [/^(".+"|[^(]+) \((.+), (\d+)\)\.$/, (all, what, show, n) => { const t = tr(what) ?? tr(what.replace(/"/g, '')); return t === null ? all : `${t} (${show}, ${n}).`; }],
);

/** "old school / territory": a label of several capitalised words, written inside a sentence. */
let lowDict: Map<string, string> | undefined;
function lowered(text: string): string | undefined {
  if (!text.includes(' ') || text !== text.toLowerCase()) return undefined;
  lowDict ??= new Map([...DICT].filter(([en]) => / [A-Z]/.test(en)).map(([en, es]) => [en.toLowerCase(), es.toLowerCase()]));
  return lowDict.get(text);
}

/**
 * Names in this world that would read as English to the translator: "New Nippon Wrestling" is not "Nuevo: Nippon Wrestling".
 * A name that is also a label of the game ("Main event") is left out: the label is what it usually means.
 */
let names = new Set<string>();
export function keepNames(list: Iterable<string>) {
  const next = new Set<string>();
  for (const n of list) if (n && !DICT.has(n)) next.add(n);
  if (next.size === names.size && [...next].every((n) => names.has(n))) return;
  names = next;
  memo.clear();
}

function tr(text: string): string | null {
  const hit = DICT.get(text);
  if (hit !== undefined) return hit;
  if (names.has(text)) return text;
  if (/^[a-z]/.test(text)) {
    const up = DICT.get(cap(text)) ?? word(cap(text)) ?? lowered(text);
    if (up !== undefined) return up.charAt(0).toLowerCase() + up.slice(1);
  }
  const inner = (s: string) => tr(s) ?? bySentence(s);
  const whole = phrase(text, inner);
  if (whole !== null) return whole;
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    const out = m && fn(...m);
    if (out && out !== text) return out;
  }
  // "2. Grow to 6" is an item of a list: bySentence takes the number off first.
  return /^\d+\. /.test(text) ? null : phrase(text, inner, true);
}

/** Translate one string; returns the input when there is no translation. */
export function translate(text: string): string {
  const lead = text.match(/^\s*/)![0];
  const tail = text.match(/\s*$/)![0];
  const core = text.trim();
  if (!core) return text;
  let out = memo.get(core);
  if (out === undefined) {
    out = tr(core) ?? bySentence(core) ?? byPart(core);
    if (memo.size > 6000) memo.clear();
    memo.set(core, out);
  }
  return out === null ? text : lead + out + tail;
}

const memo = new Map<string, string | null>();

/**
 * Meta lines are labels and names put together: "Jake Kane, vacant", "tag team, 12 min · A.C.W.".
 * Each part has to be known or be a name; one English part left in would read worse than all of it.
 */
function byPart(text: string): string | null {
  const lead = text.match(/^(?:[,.:·;–(+]\s*)+/)?.[0] ?? '';
  const rest = text.slice(lead.length);
  const end = rest.match(/\s*[,:(]$/)?.[0] ?? '';
  const core = rest.slice(0, rest.length - end.length);
  if (!core) return null;
  if (lead || end) { const whole = tr(core); if (whole !== null) return lead + whole + end; }
  const cut = core.split(/( · |, (?!\d{4}\b)|: | \(|\)(?= |$))/);
  if (cut.length < 3) return null;
  let any = false;
  for (let i = 0; i < cut.length; i += 2) {
    const s = cut[i];
    if (!s) continue;
    const t = tr(s) ?? (cut[i - 1] === ', ' ? tr(`, ${s}`)?.replace(/^, /, '') ?? null : null);
    if (t !== null) { any = true; cut[i] = t; } else if (!nameLike(s)) return null;
  }
  return any ? lead + cut.join('') + end : null;
}

/** Stories are several sentences put together, so what isn't known whole is tried one sentence at a time. */
function bySentence(text: string): string | null {
  const parts = sentences(text);
  if (parts.length < 2) return loose(text);
  let any = false;
  const out = parts.map(([s, gap]) => {
    const t = s && loose(s);
    if (t) any = true;
    return (t || s) + gap;
  }).join('');
  return any ? out : null;
}

/** One sentence out of a longer text: it may open or close a quote, or have a full stop its label doesn't. */
function loose(s: string): string | null {
  const whole = tr(s);
  if (whole !== null) return whole;
  const [, open, core, close] = s.match(/^(["“]?)([^]*?)(["”]?)$/)!;
  const mid = open || close ? tr(core) : null;
  if (mid !== null) return open + mid + close;
  const bare = core.endsWith('.') ? tr(core.slice(0, -1)) : tr(`${core}.`);
  return bare === null ? null : open + (core.endsWith('.') ? `${bare}.` : bare.replace(/\.$/, '')) + close;
}

const SKIP = 'script,style,textarea,.name-link,[data-no-i18n],.ss-name,.promo-badge';
const ATTRS = ['placeholder', 'title', 'aria-label'];
const orig = new WeakMap<Node, string>();   // the text React wrote
const written = new WeakMap<Node, string>(); // the text we put there

function source(n: Node): string {
  const v = n.nodeValue ?? '';
  if (written.get(n) !== v) orig.set(n, v);
  return orig.get(n) ?? v;
}

function put(n: Node, v: string) {
  written.set(n, v);
  if (n.nodeValue !== v) n.nodeValue = v;
}

// React splits "{n} wrestlers, ratings for {region}" into several text nodes.
// When an element holds only text, translate the joined sentence.
function translateTexts(el: Element) {
  if (el.closest(SKIP)) return;
  const nodes = Array.from(el.childNodes).filter((c) => c.nodeType === Node.TEXT_NODE);
  const src = nodes.map(source);
  if (nodes.length > 1 && nodes.length === el.childNodes.length) {
    const joined = src.join('');
    const t = translate(joined);
    if (t !== joined) { nodes.forEach((n, i) => put(n, i === 0 ? t : '')); return; }
  }
  nodes.forEach((n, i) => put(n, translate(src[i])));
}

function translateNode(n: Node) {
  if (n.nodeType === Node.TEXT_NODE) {
    if (n.parentElement) translateTexts(n.parentElement);
    return;
  }
  if (n.nodeType !== Node.ELEMENT_NODE) return;
  const el = n as Element;
  if (el.matches(SKIP)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) { const t = translate(v); if (t !== v) el.setAttribute(a, t); }
  }
  translateTexts(el);
  for (const c of Array.from(el.children)) translateNode(c);
}

/** Start translating the page if Spanish is chosen. */
export function startTranslator() {
  if (getLang() !== 'es') return;
  document.documentElement.lang = 'es';
  const root = document.body;
  translateNode(root);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') translateNode(m.target);
      else if (m.type === 'attributes') translateNode(m.target);
      else m.addedNodes.forEach(translateNode);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
