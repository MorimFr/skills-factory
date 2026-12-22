# Skills Factory

Planejador de assistentes pessoais, times de agentes, skills e rotinas. Mostra quem faz o quê, com qual modelo e a que horas, antes de você criar qualquer coisa na plataforma escolhida.

Tudo aqui é representação: a ferramenta não cria agentes, não conversa com eles e não se conecta a nenhum serviço.

![Mostrador de 24 horas com as rotinas do dia](docs/rotinas.png)

## O que dá para fazer

- **Rotinas:** ver o dia num mostrador de 24 horas, a semana em tabela e o mês em calendário, filtrando por mundo, pasta ou pessoa.
- **Assistentes:** organizar os assistentes pessoais em pastas com o nome que você quiser.
- **Agentes:** montar cada time num quadro, com modelo, nível de esforço, skills e as ligações entre eles (responde a, entrega para, consulta, revisa). Também há uma visão em lista.
- **Skills:** manter uma biblioteca única, com o texto do `SKILL.md`, o estado e o acionamento de cada skill (por horário, por pedido ou por evento).
- **Levar para sua IA:** copiar o plano ou a ficha de um agente em texto, para discutir com o modelo que preferir.

![Quadro de agentes com modelo, esforço e ligações](docs/agentes.png)

## Como rodar

Precisa do Node 22 ou mais novo.

```sh
npm install
npm run dev
```

O endereço aparece no terminal. O plano começa vazio, e a tela inicial oferece um exemplo para explorar.

Para usar sem servidor, `npm run build:single` gera `dist-single/index.html`, um arquivo só, que abre direto no navegador.

## Onde ficam os dados

No navegador em que você usa a ferramenta, e em nenhum outro lugar. Em **Ajustes** você baixa uma cópia de segurança e a restaura em outro navegador ou computador. Limpar os dados do navegador apaga o plano.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Abre o ambiente de desenvolvimento |
| `npm test` | Roda os testes |
| `npm run lint` | Verifica o código |
| `npm run build` | Confere os tipos e gera `dist/` |
| `npm run build:single` | Gera a versão em arquivo único |

## Feito com

React, TypeScript, Vite, Tailwind, [shadcn/ui](https://github.com/shadcn-ui/ui) e [GSAP](https://github.com/greensock/GSAP). As skills de design usadas no projeto, [impeccable](https://github.com/pbakaus/impeccable) e [unslop](https://github.com/heydamir/unslop) entre elas, estão em `.claude/skills`, cada uma com a licença do seu autor.
