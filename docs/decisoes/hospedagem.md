# Hospedagem do Pulse

**Status: no ar desde 01/12/2026.** App `pulse-ricardo` na org `personal`, uma máquina em `gru`,
Postgres no Neon Free em `aws-sa-east-1`. Pesquisa de preços de 26/11/2026, custo confirmado no
deploy de 01/12/2026.

| Em produção | Valor |
| --- | --- |
| URL | https://pulse-ricardo.fly.dev |
| Região do Fly | `gru` (São Paulo) |
| Máquinas | **1**, `shared-cpu-1x` 256 MB, `auto_stop_machines = "off"`, `min_machines_running = 1` |
| Região do Neon | `aws-sa-east-1` (São Paulo) |
| Migrações | `release_command = "node dist/migrate.js"`, pelo endpoint direto |
| Custo medido | **US$ 2,19/mês** |

A máquina fica sempre ligada de propósito: o agendador do Web Push (RF19 e RF02) roda dentro do
processo da API, e uma máquina que dorme não dispara lembrete na hora. Isso troca o auto-stop por
um custo fixo pequeno — é o que a decisão de manter o job no processo custa, e é consciente.

As duas regiões em São Paulo deixam a API e o banco no mesmo lugar: a latência de cada consulta
cai e a transferência entre regiões sai da conta.

## O que precisa ser hospedado

1. A interface, que é um pacote de arquivos estáticos (build do Vite).
2. A API Node, que é um processo persistente (Hono) e precisa rodar um job agendado — o lembrete
   da RF19 e a restauração da conta demo da RF02.
3. O Postgres.

## O critério que decide

**`/api` tem que sair da mesma origem da interface em produção.** O login do T4 usa Better Auth com
cookie de sessão; origens diferentes significam `SameSite=None`, CORS com credenciais e exposição
ao bloqueio de cookies de terceiros no Safari. É problema evitável, e o protótipo já mostrou que a
mesma origem também é o que deixa o E2E simular a API fora do ar sem derrubar o servidor de
desenvolvimento (recomendação T9-6 do `prototype/RESULTADO.md`).

Os outros critérios: custo mensal no uso do MVP, se o plano gratuito dorme e quanto demora para
acordar, e suporte a job agendado.

## Comparação

| Opção | Papel | Custo no uso do MVP | Dorme? | Job agendado | Mesma origem para `/api` |
| --- | --- | --- | --- | --- | --- |
| **Fly.io** | API + interface | `shared-cpu-1x` 256 MB sempre ligada a **US$ 2,19/mês**, mais transferência de saída. Orçado **sem** cota grátis (ver "Custo real") | Não, por decisão: `min_machines_running = 1` | No próprio processo Node, que é persistente | **Nativo**: um domínio só, sem proxy |
| **Railway** | API + Postgres | Hobby a **US$ 5/mês** com US$ 5 de crédito de uso; o plano Free dá US$ 1/mês | **O Free dorme** em 5 a 10 min sem tráfego e acorda na requisição seguinte; Hobby e Pro ficam sempre de pé | O cron da plataforma exige um processo que **encerra**, então não serve para a API; o job fica dentro do processo | Precisa de domínio próprio e roteamento configurado |
| **Neon** | Postgres | Free: 1 GB por projeto, 20 GB na conta, 100 CU-h/mês. Pago (Launch) a US$ 0,106/CU-h | **Suspende em 5 min** e isso **não pode ser desligado** no Free; religa em centenas de milissegundos | — | — |
| **Cloudflare Pages** | Interface | Free | Não | — | **Não resolve**: o `_redirects` só faz proxy para caminhos do próprio site, não para origem externa. Exigiria uma Pages Function ou um Worker |
| **Netlify** | Interface | Free | Não | — | Faz proxy com status 200 para origem externa; timeout de 26 s por requisição |
| **Vercel** | Interface | Hobby é **só para uso não comercial** | Não | **Uma vez por dia** no Hobby, com precisão de hora | Faz proxy por `rewrites` |

## Por que Fly.io com a interface dentro da API

**1. A mesma origem deixa de ser um problema a resolver.** O Hono serve os arquivos do build com
fallback de SPA. A interface e `/api/*` saem do mesmo domínio por construção: nenhum proxy, nenhuma
regra de reescrita, nenhum cabeçalho de CORS, nenhuma dúvida sobre `SameSite`. É uma peça a menos
para manter e um modo de falhar a menos no T4.

O custo é não ter CDN na frente dos arquivos. A decisão D5 da spec já diz que o app fica atrás de
login e não tem SEO, e o T15 vai colocar um service worker que serve a interface do cache local.
Para um MVP de portfólio com um usuário, não há o que ganhar com CDN aqui.

**2. O custo é baixo e previsível.** US$ 2 a 3 por mês, detalhado na seção "Custo real" abaixo. O
Postgres sai da conta por ficar no Neon Free.

**3. O job agendado mora no processo da API**, que é persistente e sempre de pé. Nenhuma das outras
opções faz isso melhor: o cron do Railway precisa de um processo que encerra — incompatível com um
servidor HTTP, segundo a própria documentação — e o do Vercel Hobby roda uma vez por dia, o que não
atende um lembrete com horário configurável.

**4. O que elimina cada descartada:**

- **Vercel**: licença Hobby só para uso não comercial e cron uma vez por dia.
- **Cloudflare Pages**: justamente o critério que mais importa. `_redirects` não faz proxy para
  origem externa; daria para resolver com uma Function, mas é código a mais para manter só para
  obter o que o Fly dá de graça.
- **Netlify**: funciona (proxy com status 200), mas acrescenta uma segunda plataforma e um timeout
  de 26 s para resolver um problema que desaparece ao servir tudo de um processo.
- **Railway Free**: dorme em 5 a 10 minutos. Para um app offline-first isso não quebra nada, mas
  o Hobby a US$ 5/mês é mais caro que o Fly para o mesmo resultado.
- **Postgres no Railway**: junta banco e API no mesmo orçamento de crédito; o Neon Free sai de graça.

## Custo real

Conferido no app já publicado, não estimado. Orçado **sem contar cota grátis**: o Fly tirou a cota
permanente das contas novas em 2024 e o plano Free anunciado em 23/11/2026 é recente demais para se
apoiar nele. Se ele valer para esta conta, a fatura cai — é upside, não premissa.

| Item | Preço | Medido no app | Custo |
| --- | --- | --- | --- |
| Máquina `shared-cpu-1x`, 256 MB, sempre ligada | US$ 2,19/mês | 1 máquina em `gru` | **US$ 2,19** |
| IPv4 | compartilhado é grátis; dedicado custa US$ 2/mês | `fly ips list`: v4 **compartilhado** | US$ 0 |
| IPv6 | grátis | v6 dedicado | US$ 0 |
| Volume persistente | US$ 0,15/GB/mês | `fly volumes list`: nenhum — o estado fica no Neon | US$ 0 |
| Transferência de saída, América do Sul | US$ 0,04/GB (entrada é grátis) | um usuário, eventos de poucos KB | centavos |
| Taxa de plano | não existe | — | US$ 0 |
| Neon Free, `aws-sa-east-1` | grátis até 1 GB por projeto e 100 CU-h/mês | 1 banco, uma migração aplicada | US$ 0 |
| **Total** | | | **~US$ 2,19/mês** |

Ficou abaixo da faixa de US$ 2 a 3 que o Ricardo pediu para orçar, porque nada além da máquina
gera cobrança: sem IPv4 dedicado, sem volume e com o banco fora do Fly.

Folga para 512 MB, se 256 MB apertar: **US$ 3,69/mês**. Vale medir o consumo real da máquina na
primeira semana antes de decidir.

### O que mantém o Neon de graça

As 100 CU-h/mês do plano Free só bastam porque **nada consulta o banco em repouso**. A sonda de
saúde do Fly, a cada 30 s, aponta para `/api/live`, que não abre conexão. Se ela apontasse para
`/api/health`, que consulta o banco, a compute do Neon nunca suspenderia: seriam cerca de 180
CU-h/mês contra as 100 gratuitas, e o plano Free estouraria por causa da própria sonda.

É uma armadilha fácil de cair e difícil de perceber — a conta chega no fim do mês, não no deploy.
Quem mexer no health check depois precisa saber disso.

Fora do orçamento, de propósito: a camada paga do Neon (Launch, a partir de US$ 0,106/CU-h), que
só entra se o limite de CU-h começar a doer; e domínio próprio, que ainda não foi decidido.

## Riscos registrados

| Risco | Efeito | Plano |
| --- | --- | --- |
| O Neon Free suspende em 5 min e não dá para desligar | O primeiro `push` depois de uma pausa paga algumas centenas de milissegundos | Aceitável: nada na interface espera o servidor (regra 6 da arquitetura). Se incomodar, o Launch custa a partir de US$ 0,106/CU-h |
| O plano Free do Fly é recente (23/11/2026) e já foi retirado das contas novas uma vez, em 2024 | A fatura pode ser maior que o esperado | O orçamento já assume conta pagante, então não há surpresa a absorver; acompanhar o painel no primeiro mês |
| 256 MB podem apertar com Node mais Better Auth | Máquina reiniciando por falta de memória | Medir na primeira semana; subir para 512 MB custa US$ 1,50/mês a mais |
| A máquina fica sempre ligada por causa do agendador | Custo fixo mesmo sem uso | Consciente: é o preço de manter o lembrete no processo da API, e são US$ 2,19/mês |
| Apontar o health check do Fly para `/api/health` manteria o Neon acordado | ~180 CU-h/mês contra as 100 gratuitas; o plano Free estoura pela própria sonda | A sonda usa `/api/live`, que não toca no banco. Está comentado no `fly.toml` e no código |
| `fly deploy` sem `--ha=false` cria uma segunda máquina | Dois agendadores disparando o mesmo lembrete, e o dobro do custo | O workflow de release passa `--ha=false`; aconteceu no primeiro deploy e foi corrigido com `fly scale count 1` |
| Servir arquivos estáticos pelo Node é mais lento que um CDN | Primeiro carregamento um pouco mais lento | O T15 põe a interface no cache do service worker; medir no Lighthouse do CA11 |
| Uma máquina só, sem redundância | Queda derruba a sincronização | O app continua funcionando offline; a fila de envio drena quando a API volta |

**Plano B**, se o deploy no Fly travar: Railway Hobby a US$ 5/mês com a API e o Postgres no mesmo
projeto, mantendo a interface servida pelo processo da API.

## Como publicar

O deploy sai da `main` pelo workflow `.github/workflows/release.yml`, ou à mão com
`fly deploy --remote-only --ha=false`. O `--ha=false` não é opcional: sem ele o Fly cria uma segunda
máquina e passam a existir dois agendadores.

Segredos no Fly (`fly secrets list -a pulse-ricardo`):

- `DATABASE_URL` — endpoint **pooled** do Neon (host com `-pooler`), usado pelo app.
- `DATABASE_URL_DIRECT` — endpoint **direto**, usado só pelo `release_command`. O pooled passa por
  PgBouncer, que não aceita os comandos de nível de sessão que DDL precisa.

### Pendência

`FLY_API_TOKEN` ainda não está no repositório, então o workflow de release termina verde sem
publicar nada. Para ligar o deploy automático:

```sh
fly tokens create deploy -a pulse-ricardo | tr -d '\n' | gh secret set FLY_API_TOKEN --repo albuquerques/Pulse
```

O token tem escopo de um app só, não da org.

## Fontes

- [Fly.io — pricing](https://docs.fly.io/about/pricing)
- [Neon — pricing](https://neon.com/pricing)
- [Railway — pricing](https://railway.com/pricing)
- [Railway — cron jobs](https://docs.railway.com/reference/cron-jobs)
- [Netlify — rewrites e proxies](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/)
- [Cloudflare Pages — redirects](https://developers.cloudflare.com/pages/configuration/redirects/)
- [Vercel — uso e preço de cron jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- [Fly.io — auto-stop e auto-start de máquinas](https://docs.fly.io/launch/autostop-autostart/)
- [Neon — regiões](https://neon.com/docs/introduction/regions)
