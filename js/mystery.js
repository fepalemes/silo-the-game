// What comes after the journey: the cable in the Limiar that powers nothing
// inside the silo, and where it goes. Three chapters. Each sends the player
// after three clues in three departments, then to one thing that only gives
// once all three are known - a radio heard at night, a register, and the
// sealed tunnel in the digging machine's cavern. The tunnel stays shut (as
// it is in the series so far): what answers, answers through the door.
//
// Plain data, appended to the journey's steps (quests.js), so the panel,
// the save and the tests treat it like the rest. All text is the project's
// own; names and events are invented for the game.

// Clues: papers, a tag, a note - where they lie (`station` and the room
// `kind` rooms.js furnishes, or "home" for the player's own room) and what
// they say. Hidden until their chapter begins.
export const CLUES = [
  // Chapter 1 - Ruído na faixa 18-B
  { id: "escuta", chapter: "ch1", station: "ti", kind: "radio", name: "Diário de escuta", where: "Comunicações · 34",
    text: ["03:10 — ruído na faixa 18-B outra vez. Ritmo regular, como batidas na parede.", "03:40 — silêncio. Ordem do chefe de turno: não registrar.", "A ordem está registrada mesmo assim, na letra de outra pessoa."] },
  { id: "artigo", chapter: "ch1", station: "judicial", kind: "office", name: "Página do Pacto", where: "Secretaria do Judicial · 39",
    text: ["Pacto, artigo 9: \"...nenhum cabo, duto ou passagem que deixe o silo será mantido, religado ou...\"", "O resto da página foi cortado com lâmina. O corte é recente: o papel ainda não amarelou na borda."] },
  { id: "ordem", chapter: "ch1", station: "mecanica", kind: "workshop", name: "Ordem de serviço 1187", where: "Oficina da Mecânica · 128",
    text: ["\"Não religar o cabo do Limiar. Se a carga voltar sozinha, desligar no quadro e avisar o Judicial.\"", "Assinatura ilegível. Embaixo, a lápis: \"voltou sozinha três vezes este mês\"."] },
  // Chapter 2 - Os nomes
  { id: "obitos", chapter: "ch2", station: "enfermaria", kind: "ward", name: "Livro de óbitos", where: "Enfermaria B · 73",
    text: ["Ano 289. Hélio Brandão, Rute Saraiva, Ismael Cunha: \"baixa por limpeza\".", "Os três no mesmo dia. Nenhum tem registro de compostagem. Todo mundo no silo tem registro de compostagem."] },
  { id: "envelope", chapter: "ch2", station: "rocas", kind: "hydroponics", name: "Envelope de sementes", where: "Estufa · 66",
    text: ["\"R. Saraiva — feijão-de-corda. Para quando houver terra.\"", "Terra. Não canteiro, não bandeja. Terra."] },
  { id: "bilhete", chapter: "ch2", station: "residencial", kind: "home", name: "Bilhete sob a porta", where: "Seu quarto · 28-A",
    text: ["Alguém passou isto por baixo da sua porta:", "\"Pare de procurar nomes. Os que saíram não voltam, e os que procuram saem. — Um amigo\"", "A letra é a mesma da ordem que ninguém deveria ter registrado."] },
  // Chapter 3 - A linha 18-C
  { id: "planta", chapter: "ch3", station: "agua", kind: "lab", name: "Planta de tubulação", where: "Laboratório da Água · 102",
    text: ["A linha de dreno D-4 desce abaixo do 148 e segue para leste. Escala: um quadrado, dez metros.", "São trinta e um quadrados. Nenhum silo precisa de um dreno de trezentos metros."] },
  { id: "medidor", chapter: "ch3", station: "gerador", kind: "control", name: "Registro do medidor", where: "Sala de Controle · 144",
    text: ["Linha 18-C: consumo de 0,4 kW, constante, há nove anos.", "Destino: não consta. Recomendação do turno: ignorar."] },
  { id: "plaqueta", chapter: "ch3", station: "escavador", kind: "minestores", name: "Plaqueta de lâmpada", where: "Paiol · 145",
    text: ["Uma plaqueta de lâmpada de mineiro: \"I. CUNHA · TURNO C\".", "No verso, riscado com a unha: LESTE."] },
];

// The chapters as steps of the one journey (quests.js STEPS). `clues`
// completes when all are found; `unlock` is done by main.js at the thing
// it names; `reach` when the player stands in the tunnel.
export const MYSTERY = [
  { id: "ch1", title: "Capítulo 1 · Ruído na faixa 18-B", clues: ["escuta", "artigo", "ordem"], hint: "" },
  { id: "radio", title: "Ouça a faixa 18-B à noite", unlock: "radio", hint: "Nas Comunicações do nível 34, no console de rádio, entre 22:00 e 06:00. Durma no seu quarto (28-A) se precisar esperar a noite." },
  { id: "ch2", title: "Capítulo 2 · Os nomes", clues: ["obitos", "envelope", "bilhete"], hint: "" },
  { id: "register", title: "Procure os três na Creche", unlock: "register", hint: "No nível 40, na sala de aula, o livro de chamada antigo." },
  { id: "ch3", title: "Capítulo 3 · A linha 18-C", clues: ["planta", "medidor", "plaqueta"], hint: "" },
  { id: "hatch", title: "A porta do túnel selado", unlock: "hatch", hint: "No nível 148, no fim do corredor escuro do DEPÓSITO, há um buraco no chão: desça a escada até o andaime da perfuratriz e, de lá, a corda até a água. Na parede leste, onde o cabo entra na rocha, fica a porta selada. Gire o volante." },
];

// What each unlock says when it opens.
export const REVEALS = {
  radio: { title: "Comunicações · faixa 18-B", lines: [
    "Entre o chiado, batidas: três curtas, três longas, três curtas.",
    "Depois uma voz, muito longe, lendo nomes devagar: \"Hélio Brandão. Rute Saraiva. Ismael Cunha.\"",
    "E de novo, desde o começo. Como quem chama gente para casa.",
  ] },
  register: { title: "Creche · livro de chamada, ano 271", lines: [
    "Três crianças da mesma turma, a mesma anotação a tinta: \"transferidos — Silo 17\".",
    "Não existe transferência entre silos. Segundo o Pacto, não existe nenhum outro silo.",
    "Alguém, anos depois, sublinhou o 17 duas vezes.",
  ] },
  hatch: { title: "O túnel selado", lines: [
    "O volante cede um palmo, range, e trava. A porta está soldada do outro lado.",
    "Você bate no aço: três curtas, três longas, três curtas. Silêncio. Depois, do outro lado, as mesmas batidas.",
    "E uma voz, abafada pelo aço: \"Silo 18? Aqui é Rute. Rute Saraiva. Não morremos na limpeza.\"",
    "\"Os túneis ligam os silos uns aos outros. Este está fechado dos dois lados, e por enquanto tem que ficar. Escute a faixa 18-B toda noite. Quando for a hora, nós chamamos.\"",
    "Fim da história, por enquanto. O silo continua aberto: explore.",
  ] },
};

// The hint for a clue chapter: what is still missing, and where.
export function clueHint(step, found = []) {
  const left = CLUES.filter((c) => step.clues.includes(c.id) && !found.includes(c.id));
  return left.length ? `Faltam ${left.length}: ${left.map((c) => c.where).join(" · ")}.` : "";
}
