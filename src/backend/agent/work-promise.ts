interface PromiseWording {
  promise: RegExp;
  detail: RegExp;
  requestedObject: RegExp;
  postponed: RegExp;
  fact: RegExp;
}

const wording = (pattern: string) => new RegExp(pattern, "iu");
const word = (pattern: string) => wording(String.raw`(?<![\p{L}'’])(?:${pattern})(?![\p{L}'’])`);

const EN_LEAD = String.raw`(?:(?:now|next|first|then)\s+)?(?:i['’]ll|i\s+will|will|let\s+me|(?:i['’]m|i\s+am)\s+(?:(?:now|just)\s+)?(?:going|about)\s+to)\s+(?:(?:now|first|next|then|also|just|quickly|immediately|go\s+ahead\s+and)\s+)*`;
const EN_NOT_WORK = String.raw`(?!(?:not|never|wait|hold|pause|stop|be|need|remember|note|keep|know|let|leave|skip|avoid|pass|decline|refuse|reject|explain|clarify|answer|tell|say|think|consider|assume|treat|respect|follow|stick|stay|rely|try\s+to\s+(?:remember|avoid|keep)|like|love|appreciate|see|have|get\s+back|give\s+you|go\s+with|make\s+sure|use(?!\s.*\sto\s)|always|only|no\s+longer|you|it|that|this|them|him|her|us)(?!\p{L}))`;
const EN_STARTS_NOW = String.raw`(?:i['’]m|i\s+am)\s+(?:(?:now|already)\s+)?(?:starting|beginning|heading|(?!(?:waiting|holding|pausing|having|getting|seeing|using|running|receiving|facing|hitting|experiencing|missing|not)(?!\p{L}))\p{L}+ing(?=\s.*\s(?:right\s+)?now$))(?!\p{L})`;

const PT_PRONOUN = String.raw`(?:(?:te|lhe|me|os?|as?)\s+)?`;
const PT_NOT_WORK = String.raw`(?!(?:aguardar|esperar|ficar|ser|estar|ter|haver|precisar|poder|querer|lembrar|manter|seguir|deixar|parar|pausar|explicar|esclarecer|responder|dizer|falar|contar|recusar|pular|evitar|considerar|pensar|saber|respeitar|assumir|supor|avisar|passar|tratar|continuar|usar(?!\s.*\spara\s)|levar\s+em\s+conta)(?!\p{L}))`;
const PT_LEAD = String.raw`(?:(?:agora|já|então|primeiro)\s+)?(?:eu\s+)?`;
const PT_INFINITIVE = String.raw`(?:\p{L}*[aeiô]r(?:-(?:te|lhe))?|\p{L}+[áêíô]-l[oa]s?)(?!\p{L})`;
const PT_FUTURE = String.raw`(?:começa|inicia|publica|posta|envia|manda|cria|escreve|fa|pesquisa|verifica|analisa|revisa|corrigi|testa|atualiza|busca|monta|traduzi|resumi)rei(?!\p{L})`;

const ES_NOT_WORK = String.raw`(?!(?:esperar|aguardar|quedar(?:me)?|ser|estar|tener|haber|necesitar|poder|querer|recordar|mantener|seguir|dejar|parar|pausar|detener(?:me)?|explicar|aclarar|responder|decir|contar|rechazar|saltar|evitar|considerar|pensar|saber|respetar|asumir|suponer|avisar|pasar|tratar|continuar|usar(?!\s.*\spara\s))(?:t?el[oa]s?|te|l[oae]s?)?(?!\p{L}))`;
const ES_LEAD = String.raw`(?:(?:ahora(?:\s+mismo)?|ya|primero)\s+)?(?:yo\s+)?`;
const ES_INFINITIVE = String.raw`\p{L}*[aeiáéí]r(?:(?:me|te|se|l[oae]s?){1,2})?(?!\p{L})`;
const ES_FUTURE = String.raw`(?:publicar|postear|subir|enviar|mandar|diseñar|elaborar|cargar|compartir|programar|agendar|montar|construir)(?:l[oae]s?)?é(?!\p{L})`;

const WEEKDAY =
  "(?:mon|tues|wednes|thurs|fri|satur|sun)days?|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo|lunes|martes|mi[ée]rcoles|jueves|viernes";

const LANGUAGES: readonly PromiseWording[] = [
  {
    promise: wording(String.raw`^(?:${EN_LEAD}${EN_NOT_WORK}\p{L}|${EN_STARTS_NOW})`),
    detail: wording(
      String.raw`^(?:(?!(?:missing|failing|leaving|waiting|pending)(?!\p{L}))\p{L}+ing|with|without|from|for|by|in)(?!\p{L})`,
    ),
    requestedObject:
      /\s+(?:that\s+|which\s+)?you(?:['’]ve|\s+have)?\s+(?:sent|gave|shared|attached|asked|described|requested|wanted|need|want|provided)(?!\p{L})(?:\s+(?:me|for))?/giu,
    postponed: word(
      String.raw`if|when|once|after|unless|until|whenever|as\s+soon\s+as|before\s+(?:i|you|we)|later|tomorrow|tonight|soon|always|someday|next\s+(?:day|week|month|year|time)|from\s+now\s+on|going\s+forward|in\s+(?:the\s+)?future|(?:every|each)\s+(?:day|week|month|morning|evening|night|time)|(?:in|at)\s+(?:an?\s+|\d)[^,]*|(?:your|the\s+user['’]s|their)\s+(?:approval|confirmation|permission|answer|reply|decision|go-ahead)|instead|${WEEKDAY}`,
    ),
    fact: word(
      String.raw`is|are|was|were|be|been|has|had|does|did|do(?:es)?n['’]t|didn['’]t|can|can['’]t|cannot|could|couldn['’]t|should|would|won['’]t|no|not|never|nothing|none|works?|worked|fail(?:s|ed)|broke|breaks|needs?|needed|already|\p{L}*(?:found|crashed|passed|finished|completed)`,
    ),
  },
  {
    promise: wording(
      String.raw`^${PT_LEAD}(?:(?:vou|irei)\s+(?:(?:agora(?:\s+mesmo)?|já|primeiro|então)\s+)*${PT_PRONOUN}${PT_NOT_WORK}${PT_INFINITIVE}|${PT_FUTURE}|(?:começo|inicio)(?=\s)|(?:estou|tô)\s+(?:(?:agora|já)\s+)?(?:começando|iniciando|indo)(?!\p{L}))`,
    ),
    detail: wording(
      String.raw`^(?:(?!(?:faltando|falhando|aguardando|esperando)(?!\p{L}))\p{L}+ndo|com|sem|para|por|em)(?!\p{L})`,
    ),
    requestedObject: /\s+que\s+(?:você|vc|voce)\s+(?:me\s+)?\p{L}+(?!\p{L})/giu,
    postponed: word(
      String.raw`se|quando|caso|enquanto|assim\s+que|logo\s+que|até|após|depois|antes\s+(?:de|que)\s+(?:você|vc|eu)|mais\s+tarde|amanhã|em\s+breve|daqui\s+a|sempre|(?:hoje\s+)?à\s+noite|(?:na\s+)?próxim[ao]|(?:a\s+partir|em\s+diante)|tod[ao]s?\s+(?:[oa]s?\s+)?(?:dias?|semanas?|vez|manhãs?)|cada\s+(?:dia|semana|vez)|(?:às|em)\s+\d[^,]*|(?:sua|tua|do\s+usuário)\s+(?:aprovação|confirmação|autorização|permissão|resposta|decisão)|em\s+vez|${WEEKDAY}`,
    ),
    fact: word(
      String.raw`é|são|era|está|estão|foi|foram|tem|têm|há|não|nada|nenhum[a]?|nunca|já\s+(?!vou|estou)\p{L}+(?:ei|ou)|pode|podem|falh(?:a|am)|falta[m]?|precisa[m]?|funciona[m]?|\p{L}{2,}(?<!m|s|t)(?:ou|aram|eram|iram)`,
    ),
  },
  {
    promise: wording(String.raw`^${ES_LEAD}(?:voy\s+a\s+${ES_NOT_WORK}${ES_INFINITIVE}|${ES_FUTURE})`),
    detail: wording(
      String.raw`^(?:(?!(?:faltando|fallando|esperando)(?!\p{L}))\p{L}+ndo(?:me|l[oae]s?)?|con|sin|para|por|en)(?!\p{L})`,
    ),
    requestedObject: /\s+que\s+(?:me|nos)\s+\p{L}+(?!\p{L})/giu,
    postponed: word(
      String.raw`si|cuando|en\s+cuanto|apenas|una\s+vez|mientras|hasta|tras|después|luego|antes\s+de\s+que|más\s+tarde|mañana|pronto|siempre|esta\s+(?:tarde|noche)|próxim[ao]|(?:a\s+partir|en\s+adelante)|desde\s+(?:ahora|hoy)|tod[ao]s?\s+l[oa]s\s+(?:días|semanas|veces|mañanas)|cada\s+(?:día|semana|vez)|(?:a\s+las|en)\s+\d[^,]*|(?:tu|su|del\s+usuario)\s+(?:aprobación|confirmación|autorización|permiso|respuesta|decisión)|en\s+vez|en\s+lugar|${WEEKDAY}`,
    ),
    fact: word(
      String.raw`es|son|era|está|están|fue|fueron|tiene|tienen|hay|no|nada|ning[uú]n[a]?|nunca|he|ha|han|puede|pueden|falla[n]?|falta[n]?|necesita[n]?|funciona[n]?|\p{L}+(?:ó|aron|ieron)`,
    ),
  },
];

const JOINED_PROMISE = /\s+(?:and|e|y)\s+(?:(?:then|depois|luego)\s+)?(?=(?:i['’]ll|i\s+will|will|vou|irei|voy)\s)/iu;
const ACCEPTS_TASK =
  /^(?:i\s+accept|i['’]ll\s+take(?:\s+on)?|(?:eu\s+)?(?:assumo|aceito)|acepto|asumo)\s+(?:the|this|your|a|esta?|essa?|sua|la|el|tu)\s+(?:task|request|job|work|tarefa|pedido|trabalho|tarea|petici[oó]n|solicitud|trabajo)$/iu;

const statesOnlyWork = (part: string, { requestedObject, postponed, fact }: PromiseWording) => {
  const own = part.replace(requestedObject, "");
  return !postponed.test(own) && !fact.test(own);
};

export function promisesOnlyWork(clause: string): boolean {
  return clause
    .split(JOINED_PROMISE)
    .every(
      (part) =>
        ACCEPTS_TASK.test(part) ||
        LANGUAGES.some((language) => language.promise.test(part) && statesOnlyWork(part, language)),
    );
}

export function describesPromisedWork(clause: string): boolean {
  return LANGUAGES.some((language) => language.detail.test(clause) && statesOnlyWork(clause, language));
}
