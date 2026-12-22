import { treeLayout } from "./layout"
import type { Link, Member, Plan, Routine, Skill } from "./types"

/** Plano fictício de exemplo. Nomes, funções e rotinas são inventados. */
export function examplePlan(): Plan {
  const member = (id: string, world: Member["world"], name: string, role: string, folderId: string, color: number, status: Member["status"], platform: string, mission: string, model = "", effort: Member["effort"] = ""): Member =>
    ({ id, world, name, role, folderId, color, status, platform, mission, model, effort, x: 0, y: 0 })
  const skill = (id: string, name: string, description: string, memberIds: string[], extra: Partial<Skill>): Skill =>
    ({ id, name, description, memberIds, body: "", triggers: ["horario"], onRequest: "", onEvent: "", status: "planejado", ...extra })
  const routine = (id: string, skillId: string, memberId: string, cadence: Routine["cadence"], times: string[], minutes: number, note = ""): Routine =>
    ({ id, skillId, memberId, cadence, times, minutes, note, paused: false })
  const link = (id: string, from: string, kind: Link["kind"], to: string, what = "", when = ""): Link => ({ id, from, to, kind, what, when })
  const week = (...days: number[]): Routine["cadence"] => ({ kind: "weekly", days })
  const work = week(1, 2, 3, 4, 5)

  const folders: Plan["folders"] = [
    { id: "dia", name: "Dia a dia", world: "assistentes" },
    { id: "estudos", name: "Estudos", world: "assistentes" },
    { id: "conteudo", name: "Conteúdo", world: "agentes" },
    { id: "financeiro", name: "Financeiro", world: "agentes" },
  ]
  const links = [
    link("l1", "tomas", "responde", "vera", "Andamento da pesquisa", "Todo dia útil, 11:30"),
    link("l2", "lia", "responde", "vera", "Andamento dos textos", "Todo dia útil, 11:30"),
    link("l3", "caio", "responde", "vera", "O que foi devolvido", "Todo dia útil, 11:30"),
    link("l4", "tomas", "entrega", "lia", "Resumo em texto, com fontes", "Ao terminar cada pesquisa"),
    link("l5", "lia", "consulta", "tomas", "Fonte ou dado que faltou", "Quando surgir dúvida no texto"),
    link("l6", "caio", "revisa", "lia", "Rascunho completo", "Antes de publicar"),
    link("l7", "otto", "entrega", "nina", "Lista de faturas vencidas", "Toda quinta, até 13:30"),
  ]
  const members = treeLayout(
    [
      member("bento", "assistentes", "Bento", "Agenda, prioridades e recados", "dia", 0, "em-uso", "Claude Duet", "Falar pouco e dizer primeiro o que muda o meu dia. Nunca aceitar um convite sem me perguntar."),
      member("iris", "assistentes", "Íris", "Inglês, leitura e revisão do que estudei", "estudos", 4, "planejado", "dot do ChatGPT", "Fazer caber um pouco de estudo em cada dia, sem cobrança."),
      member("vera", "agentes", "Vera", "Coordena a pauta", "conteudo", 1, "planejado", "Paperclip", "Manter a pauta cheia por duas semanas e avisar cedo quando algo atrasar.", "Claude Opus 5.6", "high"),
      member("tomas", "agentes", "Tomás", "Pesquisa temas e fontes", "conteudo", 3, "em-uso", "Paperclip", "Trazer só o que tem fonte. Dizer quando não encontrou.", "Gemini 3.5 Flash", "medium"),
      member("lia", "agentes", "Lia", "Escreve os textos", "conteudo", 2, "planejado", "Paperclip", "Escrever de um jeito simples, no tom da marca.", "Claude Sonnet 5.6", "medium"),
      member("caio", "agentes", "Caio", "Checa fatos e aprova", "conteudo", 6, "ideia", "", "Devolver com motivo. Não reescrever o texto dos outros.", "GPT-6.3 Astra", "xhigh"),
      member("otto", "agentes", "Otto", "Contas e vencimentos", "financeiro", 5, "planejado", "Claude", "Avisar antes de vencer e explicar o que saiu do normal.", "Claude Haiku 5.5", "low"),
      member("nina", "agentes", "Nina", "Clientes e cobrança", "financeiro", 7, "ideia", "", "Cobrar com gentileza e nunca prometer desconto."),
    ],
    folders,
    links
  )
  return {
    folders,
    links,
    members,
    skills: [
      skill("s1", "Briefing da manhã", "Junta agenda, tarefas do dia e pendências de ontem em uma leitura de dois minutos.", ["bento"], {
        status: "em-uso", triggers: ["horario", "pedido"], onRequest: "o que tenho hoje?",
        body: "---\nname: briefing-da-manha\ndescription: Resume agenda, tarefas e pendências antes do expediente. Use às 07:45 dos dias úteis ou quando a pessoa perguntar o que tem hoje.\n---\n\n# Briefing da manhã\n\n1. Leia a agenda de hoje e a de amanhã até o meio-dia.\n2. Separe as tarefas que vencem hoje e as que ficaram de ontem.\n3. Escreva no máximo oito linhas, começando pelo que muda o dia.\n4. Termine com uma pergunta, só se houver uma decisão a tomar.\n",
      }),
      skill("s2", "Fechamento do dia", "Registra o que andou e deixa as três prioridades de amanhã escolhidas.", ["bento"], {}),
      skill("s3", "Preparo de reunião", "Reúne contexto, histórico e perguntas a fazer.", ["bento"], { triggers: ["pedido", "evento"], onRequest: "me prepara para a próxima reunião", onEvent: "Falta uma hora para uma reunião com cliente" }),
      skill("s4", "Compras da semana", "Monta a lista a partir do que acabou e do cardápio.", ["bento"], {}),
      skill("s5", "Revisão espaçada", "Faz perguntas curtas sobre o que estudei nos últimos dias.", ["iris"], {}),
      skill("s6", "Leituras da semana", "Escolhe três textos e diz por que cada um vale o tempo.", ["iris"], { status: "ideia" }),
      skill("s7", "Resumo curto", "Resume qualquer texto em cinco linhas, com a fonte no fim.", ["iris", "tomas"], { triggers: ["pedido"], onRequest: "resume isso", status: "em-uso", body: "---\nname: resumo-curto\ndescription: Resume um texto em até cinco linhas, com a fonte no fim. Use quando pedirem um resumo.\n---\n\n# Resumo curto\n\nEscreva até cinco linhas. A primeira responde o que mudou. A última traz a fonte.\n" }),
      skill("s8", "Pauta da semana", "Propõe os temas e distribui quem faz o quê.", ["vera"], {}),
      skill("s9", "Andamento da pauta", "Junta o que cada um fez e aponta o que travou.", ["vera"], {}),
      skill("s10", "Pesquisa de temas", "Busca assuntos em alta e guarda as fontes.", ["tomas"], { status: "em-uso" }),
      skill("s11", "Rascunho de texto", "Transforma o resumo da pesquisa em texto completo.", ["lia"], { triggers: ["horario", "evento"], onEvent: "Tomás entrega um resumo" }),
      skill("s12", "Checagem de fatos", "Confere números, nomes e links antes de publicar.", ["caio"], { triggers: ["horario", "evento"], onEvent: "Um rascunho fica pronto", status: "ideia" }),
      skill("s13", "Conferência do caixa", "Compara o extrato com o que estava previsto.", ["otto"], {}),
      skill("s14", "Contas a vencer", "Lista o que vence nos próximos dez dias.", ["otto"], {}),
      skill("s15", "Faturas atrasadas", "Prepara uma mensagem para cada fatura vencida.", ["nina"], { status: "ideia" }),
      skill("s16", "Resposta com contexto", "Rascunha a resposta usando o histórico da conversa.", ["bento", "nina"], { triggers: ["pedido"], onRequest: "responde esse e-mail" }),
      skill("s17", "Cardápio da semana", "Propõe as refeições a partir do que há em casa.", [], { triggers: [], status: "ideia" }),
    ],
    routines: [
      routine("r1", "s1", "bento", work, ["07:45"], 15, "Chega antes do expediente"),
      routine("r2", "s2", "bento", work, ["18:10"], 15),
      routine("r3", "s4", "bento", week(6), ["09:30"], 20),
      routine("r4", "s5", "iris", { kind: "daily" }, ["20:00"], 20),
      routine("r5", "s6", "iris", week(0), ["17:00"], 30),
      routine("r6", "s8", "vera", week(1), ["09:45"], 45),
      routine("r7", "s9", "vera", work, ["11:30"], 20),
      routine("r8", "s10", "tomas", week(1, 2, 4), ["08:30"], 60),
      routine("r9", "s11", "lia", week(2, 3, 5), ["10:00"], 80),
      routine("r10", "s12", "caio", week(2, 3, 5), ["15:30"], 40),
      routine("r11", "s13", "otto", work, ["17:00"], 25),
      routine("r12", "s14", "otto", { kind: "monthly", days: [1, 15] }, ["09:00"], 15),
      routine("r13", "s15", "nina", week(4), ["14:00"], 40),
    ],
    profile: { start: "09:00", end: "18:00" },
  }
}
