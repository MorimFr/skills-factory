# Skills Factory

Planejador de assistentes pessoais, times de agentes, skills e rotinas. Mostra quem faz o quê, com qual modelo e a que horas, antes de você criar qualquer coisa na plataforma escolhida.

Tudo aqui é representação: a ferramenta não cria agentes nem conversa com eles. Ela só acessa a internet quando você pede para buscar skills no GitHub.

![Mostrador de 24 horas com as rotinas do dia](docs/rotinas.png)

## O que dá para fazer

- **Rotinas:** ver o dia num mostrador de 24 horas, a semana em tabela e o mês em calendário, filtrando por mundo, pasta ou pessoa.
- **Assistentes:** organizar os assistentes pessoais em pastas com o nome que você quiser.
- **Agentes:** montar cada time num quadro, com modelo, nível de esforço, skills e as ligações entre eles (responde a, entrega para, consulta, revisa). Também há uma visão em lista.
- **Skills:** manter uma biblioteca única, com o texto do `SKILL.md`, o estado e o acionamento de cada skill (por horário, por pedido ou por evento).
- **Importar skills:** colar o link de um repositório público do GitHub, ou soltar o `.zip` de um privado, e escolher na lista quais entram. O texto fica inteiro no plano mesmo que o repositório feche, e cada skill mostra de onde veio e se mudou por lá.
- **Levar para sua IA:** copiar o plano ou a ficha de um agente em texto, para discutir com o modelo que preferir.

![Quadro de agentes com modelo, esforço e ligações](docs/agentes.png)

## Instalar com Docker

Um container com a tela e um pequeno servidor, que guarda o plano num arquivo. Serve para um computador ou para um servidor seu, e abre em todos os seus aparelhos.

1. Baixe o [`compose.yaml`](compose.yaml) para uma pasta vazia.
2. Nela, rode `docker compose up -d`.
3. Abra <http://localhost:8080>.

- **Seus dados:** o plano fica em `dados/plano.json`, ao lado do `compose.yaml` e fora do container. Copiar essa pasta é um backup completo, e levá-la para outra máquina muda a instalação de lugar.
- **Atualizar:** `docker compose pull && docker compose up -d`.
- **Outros aparelhos:** o app **não tem login**, e quem alcança o endereço vê e muda o plano. Por isso, o exemplo só atende na própria máquina. Para usar no celular, ponha na frente algo que controle o acesso, como uma rede privada (Tailscale ou outra VPN), e nunca o abra para a internet. Se o endereço tiver um nome, como `plano.exemplo.com`, escreva-o em `HOSTS`.
- **Sem conexão:** o que você mudar fica no aparelho e vai para o servidor quando a conexão voltar. Se o plano também tiver mudado em outro aparelho, o app pergunta qual continua.

## Desenvolver

Precisa do Node 22.18 ou mais novo.

```sh
npm install
npm run dev
```

O endereço aparece no terminal. O plano começa vazio, e a tela inicial oferece um exemplo para explorar.

Para desenvolver com o servidor, rode `npm run build:server && npm start` num terminal e `npm run dev -- --mode server` em outro.

Para usar sem servidor, `npm run build:single` gera `dist-single/index.html`, um arquivo só, que abre direto no navegador.

## Onde ficam os dados

Com Docker, na pasta `dados` do seu servidor, com uma cópia em cada navegador para funcionar sem conexão. Na versão em arquivo único, só no navegador em que você usa a ferramenta, e limpar os dados dele apaga o plano. Em **Ajustes** você baixa uma cópia de segurança e a restaura em outra instalação.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Abre o ambiente de desenvolvimento |
| `npm test` | Roda os testes |
| `npm run lint` | Verifica o código |
| `npm run build` | Confere os tipos e gera `dist/` |
| `npm run build:server` | Gera em `dist/` a tela que conversa com o servidor |
| `npm start` | Abre o servidor, com os dados em `dados/` |
| `npm run build:single` | Gera a versão em arquivo único |

## Feito com

React, TypeScript, Vite, Tailwind, [shadcn/ui](https://github.com/shadcn-ui/ui) e [GSAP](https://github.com/greensock/GSAP). As skills de design usadas no projeto, [impeccable](https://github.com/pbakaus/impeccable) e [unslop](https://github.com/heydamir/unslop) entre elas, estão em `.claude/skills`, cada uma com a licença do seu autor.
