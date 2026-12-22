# Skills Factory

Planejador de assistentes, agentes, skills e rotinas. Aplicação só de navegador: sem servidor, sem conta, dados no `localStorage` (chave `skills-factory`).

## Comandos

`npm run dev`, `npm test`, `npm run lint`, `npm run build` (inclui a checagem de tipos), `npm run build:single`.

## Onde está cada coisa

- `src/lib/types.ts`: o modelo do plano. `store.ts`: estado e regras de gravação. `ui.ts`: estado de tela, que não é guardado.
- `src/lib/backup.ts`: `readPlan` limpa todo dado que vem de fora (arquivo, texto colado, `localStorage`). Um campo novo no plano precisa passar por ali.
- `src/lib/schedule.ts`: ocorrências e frases das rotinas. `transfer.ts`: fichas em texto. `layout.ts`: posições no quadro.
- `src/lib/models.ts`: modelos e níveis de esforço, conferidos na documentação oficial na data do comentário. O campo aceita texto livre, então a lista é só atalho.
- `src/pages`: as quatro seções. `src/components/editors`: as fichas de edição. `src/components/ui`: componentes do shadcn.

## Regras do produto

- Agentes e assistentes são representações. Nada é criado nem consultado fora da ferramenta.
- São dois mundos separados, cada um com suas pastas. Só a biblioteca de skills é compartilhada.
- Modelo, esforço e ligações existem só para agentes.
- Sem sugestões automáticas: quem decide é a pessoa, com a IA dela.
- Importar skills do GitHub ou de `.zip` e exportar para outras plataformas ficam para depois.

## Regras visuais

- Tema grafite escuro. `--lume` marca só o agora, o dia de hoje e a seleção. As cores `--agent-0` a `--agent-7` identificam quem executa.
- Assistentes têm marca redonda, agentes têm marca quadrada.
- Textos em português do Brasil, só a primeira letra maiúscula, sem ponto final em frases curtas e sem emoji.
- Toda animação respeita `prefers-reduced-motion`.
- Antes de mexer na interface, leia as skills `impeccable` e `unslop` em `.claude/skills`.
