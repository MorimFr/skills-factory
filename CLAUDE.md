# Skills Factory

Planejador de assistentes, agentes, skills e rotinas. Roda de dois jeitos: num container, com um servidor pequeno que guarda o plano num arquivo, ou só no navegador, com os dados no `localStorage` (chave `skills-factory`). Sem conta e sem login, por decisão do dono: uma instalação por pessoa.

## Comandos

`npm run dev`, `npm test`, `npm run lint`, `npm run build` (inclui a checagem de tipos), `npm run build:single`, `npm run build:server`, `npm start`.

## Onde está cada coisa

- `src/lib/types.ts`: o modelo do plano. `store.ts`: estado e regras de gravação. `ui.ts`: estado de tela, que não é guardado.
- `src/lib/backup.ts`: `readPlan` limpa todo dado que vem de fora (arquivo, texto colado, `localStorage`, servidor). Um campo novo no plano precisa passar por ali.
- `src/lib/skill-md.ts`: tudo sobre o `SKILL.md` importado, como achar, ler o cabeçalho, comparar e renovar. `github.ts` e `zip.ts` só entregam os arquivos a ele. `src/components/importer.tsx`: a tela de importar. `source.tsx`: a origem na ficha.
- `src/lib/sync.ts`: conversa com o servidor, só no modo `server` do Vite. O `localStorage` continua sendo a cópia de trabalho, e a marca `skills-factory:servidor` diz o que falta enviar. Mudança que não veio da pessoa passa por `outside`.
- `server`: Node puro, sem dependências, em TypeScript que o Node executa direto (só sintaxe apagável). `app.ts` atende, `main.ts` lê o ambiente. O arquivo do plano tem o formato da cópia de segurança.
- `Dockerfile` e `compose.yaml`: a imagem serve a qualquer pessoa. Nada de uma instalação específica entra nela.
- `src/lib/schedule.ts`: ocorrências e frases das rotinas. `transfer.ts`: fichas em texto. `layout.ts`: posições no quadro.
- `src/lib/models.ts`: modelos e níveis de esforço, conferidos na documentação oficial na data do comentário. O campo aceita texto livre, então a lista é só atalho.
- `src/pages`: as quatro seções. `src/components/editors`: as fichas de edição. `src/components/ui`: componentes do shadcn.

## Regras do produto

- Agentes e assistentes são representações. Nada é criado nem consultado fora da ferramenta.
- São dois mundos separados, cada um com suas pastas. Só a biblioteca de skills é compartilhada.
- Modelo, esforço e ligações existem só para agentes.
- Sem sugestões automáticas: quem decide é a pessoa, com a IA dela.
- Importar skills vale para repositórios públicos do GitHub, sem token, e para `.zip`. Só o texto do `SKILL.md` entra, inteiro, e nada se atualiza sozinho. Quem busca é o navegador: o servidor não acessa a internet, e a `Content-Security-Policy` só libera os dois endereços do GitHub.
- Texto importado é de terceiros: aparece só como texto, nunca como HTML.
- Exportar para outras plataformas fica para depois.

## Regras visuais

- Tema grafite escuro. `--lume` marca só o agora, o dia de hoje e a seleção. As cores `--agent-0` a `--agent-7` identificam quem executa.
- Assistentes têm marca redonda, agentes têm marca quadrada.
- Textos em português do Brasil, só a primeira letra maiúscula, sem ponto final em frases curtas e sem emoji.
- Toda animação respeita `prefers-reduced-motion`.
- Antes de mexer na interface, leia as skills `impeccable` e `unslop` em `.claude/skills`.
