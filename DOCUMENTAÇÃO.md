# Documentação completa — Planejamento Financeiro

## 1. Finalidade deste documento

Este documento descreve o estado atual do aplicativo Planejamento Financeiro. Ele serve como referência funcional, técnica, operacional e de manutenção. O conteúdo foi elaborado a partir dos arquivos existentes no repositório e documenta o que está implementado atualmente.

O sistema é uma aplicação web responsiva de controle financeiro pessoal. Cada pessoa acessa sua própria conta, registra ganhos e despesas, acompanha resultados mensais, cria metas financeiras, registra depósitos nessas metas e exporta relatórios.

## 2. Visão geral da arquitetura

O aplicativo utiliza uma arquitetura cliente-servidor:

```text
Navegador do usuário
  ├─ HTML montado pelo servidor
  ├─ CSS modular
  ├─ JavaScript modular
  └─ Firebase Authentication Web
          │
          │ HTTPS + token Firebase no cabeçalho Authorization
          ▼
Cloudflare Worker
  ├─ Express
  ├─ Helmet
  ├─ Assets estáticos
  ├─ Workers AI para interpretar comandos do assistente
  ├─ Validação pela API Firebase Identity Toolkit
  └─ API REST
          │
          │ Hyperdrive
          ▼
PostgreSQL / Neon
  ├─ usuários
  ├─ configurações
  ├─ movimentações
  ├─ categorias personalizadas
  ├─ metas financeiras
  └─ depósitos das metas
```

### 2.1 Responsabilidade do navegador

O navegador exibe a interface, captura as ações do usuário, calcula valores para apresentação, gera gráficos com CSS ou Canvas, produz arquivos PDF/Excel e chama a API. O cliente não recebe a senha do banco nem qualquer segredo do Neon.

### 2.2 Responsabilidade do servidor

O Worker entrega o build estático, encaminha `/api/*` ao aplicativo Express, valida tokens Firebase pela API oficial Identity Toolkit, associa a identidade Firebase ao usuário interno, aplica o isolamento por usuário e consulta o PostgreSQL pelo Hyperdrive.

### 2.3 Responsabilidade do Firebase

O Firebase Authentication executa cadastro, login, login Google, confirmação de e-mail, redefinição de senha e emissão dos tokens de identidade usados pela API.

### 2.4 Responsabilidade do Neon

O Neon mantém os dados permanentes do aplicativo em PostgreSQL. A remoção do aplicativo do celular ou a limpeza do navegador não apaga os registros que já foram enviados ao servidor.

### 2.5 Aplicativo Android com Capacitor

O instalável oficial é um aplicativo Android criado com Capacitor. O HTML, CSS, JavaScript, Firebase Web, Lucide, jsPDF, AutoTable, ExcelJS, ícones e telas de abertura são copiados para dentro do APK. Por isso, a interface abre sem aguardar o servidor.

Quando executado no Android, o arquivo `public/js/00-runtime.js` direciona as chamadas de API para `https://planejamento-financeiro.santosjosiel2003.workers.dev`. O Neon continua sendo a fonte permanente dos dados e a Cloudflare executa a API sem a hibernação que existia no serviço gratuito anterior.

Cada usuário possui uma cópia local isolada de movimentações, configurações, categorias e metas. Se uma gravação falhar por ausência de rede, erro 5xx ou indisponibilidade temporária, a operação é colocada em uma fila durável. Ao recuperar a conexão, o aplicativo envia a fila na ordem original e depois atualiza a cópia local com o estado do servidor.

No iPhone, o mesmo projeto funciona como PWA: o Safari registra `service-worker.js`, utiliza `manifest.webmanifest`, mantém os recursos visuais em cache e permite adicionar o aplicativo à Tela de Início. API, autenticação e dados financeiros nunca são armazenados pelo service worker.

## 3. Tecnologias e dependências

### 3.1 Servidor e infraestrutura

| Tecnologia | Uso atual |
|---|---|
| Node.js 22+ | Runtime do servidor. |
| Express 5 | Rotas e regras da API REST, adaptadas ao runtime Workers. |
| PostgreSQL | Banco relacional. |
| Neon | Hospedagem PostgreSQL usada em produção. |
| Cloudflare Workers | Hospedagem da API e dos assets estáticos. |
| Cloudflare Workers AI | Interpretação estruturada dos comandos de texto e voz do assistente financeiro. |
| Hyperdrive | Pool e aceleração das conexões entre Worker e Neon. |
| Firebase Identity Toolkit | Verificação de token e exclusão da credencial autenticada. |
| Helmet | Cabeçalhos de segurança e Content Security Policy. |
| express-rate-limit | Limitação das chamadas realizadas em `/api`. |
| pg | Driver PostgreSQL do Node.js. |

### 3.2 Navegador

| Biblioteca | Uso atual |
|---|---|
| Firebase Web Compat 12.16.0 | Autenticação no navegador, instalada pelo npm e servida pela própria aplicação. |
| Capacitor 8 | Contêiner nativo e projeto Android. |
| Capgo Speech Recognition 8 | Reconhecimento de voz nativo no aplicativo Android. |
| jsPDF 4.2.1 | Geração de PDF. |
| jsPDF AutoTable 5.0.8 | Tabelas no PDF. |
| ExcelJS 4.4.0 | Geração de arquivos XLSX. |
| Lucide | Ícones da interface. |

Todas as bibliotecas do navegador são instaladas pelo npm e servidas em `/vendor`. O build móvel copia exatamente esses arquivos para o APK, eliminando a dependência de CDNs para autenticação, ícones e relatórios.

## 4. Estrutura completa do repositório

```text
planejamento-financeiro/
├─ public/
│  ├─ css/
│  │  ├─ base.css
│  │  ├─ dashboard.css
│  │  ├─ goals.css
│  │  ├─ transactions.css
│  │  ├─ dialogs.css
│  │  ├─ responsive.css
│  │  ├─ themes.css
│  │  └─ assistant.css
│  └─ js/
│     ├─ 00-runtime.js
│     ├─ 01-foundation.js
│     ├─ 02-data.js
│     ├─ 03-dashboard.js
│     ├─ 04-ui.js
│     ├─ 05-reports.js
│     ├─ 06-goal-form.js
│     ├─ 07-events.js
│     ├─ 08-platform.js
│     ├─ 09-auth-action.js
│     └─ 10-assistant.js
│  ├─ icons/
│  │  ├─ icon-192.png
│  │  ├─ icon-512.png
│  │  ├─ icon-maskable-512.png
│  │  ├─ apple-touch-icon.png
│  │  └─ favicon-64.png
├─ src/
│  ├─ server.mjs
│  └─ views/
│     ├─ layout.html
│     ├─ auth/index.html
│     ├─ screens/
│     │  ├─ navigation.html
│     │  ├─ dashboard.html
│     │  ├─ goals.html
│     │  ├─ transactions.html
│     │  ├─ insights.html
│     │  └─ records.html
│     ├─ modals/
│     │  ├─ goal.html
│     │  ├─ transaction.html
│     │  ├─ export.html
│     │  ├─ profile.html
│     │  └─ system-dialog.html
│     └─ partials/
│        ├─ topbar.html
│        ├─ assistant.html
│        └─ scripts.html
├─ worker/
│  └─ index.mjs           Entrada e roteamento do Cloudflare Worker
├─ android/                Projeto Android nativo
├─ capacitor.config.json  Configuração Capacitor
├─ wrangler.jsonc         Bindings, assets, secrets e observabilidade
├─ worker-configuration.d.ts Tipos gerados pelo Wrangler
├─ scripts/
│  ├─ build-mobile.mjs
│  └─ migrate-users-to-firebase.mjs
├─ .env.example
├─ .gitignore
├─ package.json
├─ package-lock.json
├─ README.md
└─ schema.sql
```

### 4.1 Pasta `public`

Somente arquivos que podem ser entregues diretamente ao navegador ficam nessa pasta. O Express usa `express.static()` apontando para ela. A resposta recebe `Cache-Control: no-store`, portanto o navegador é instruído a não manter uma versão permanente desses arquivos.

### 4.2 Pasta `src/views`

As telas não são páginas independentes com URLs próprias. Elas são partes de uma única aplicação. O servidor lê `layout.html`, substitui os marcadores como `{{dashboard}}` e `{{goals}}` e mantém o HTML final em memória durante a execução.

Essa abordagem evita repetir cabeçalho, scripts, autenticação e estrutura geral, mas permite editar cada funcionalidade em seu próprio arquivo.

### 4.3 Ordem dos módulos JavaScript

Os módulos são scripts clássicos e compartilham o mesmo ambiente global. A numeração define a ordem obrigatória:

1. `00-runtime.js`: identifica navegador ou Capacitor e escolhe a origem da API.
2. `01-foundation.js`: estado, seletores, utilitários e autenticação básica.
3. `02-data.js`: cache por usuário, fila offline, sincronização e comunicação com a API.
4. `03-dashboard.js`: cálculos e renderização das telas.
5. `04-ui.js`: navegação e abertura/fechamento de modais.
6. `05-reports.js`: PDF, Excel e gráficos dos relatórios.
7. `06-goal-form.js`: formulário de criação e edição de metas.
8. `07-events.js`: eventos, inicialização, reconexão e retomada online.
9. `08-platform.js`: registra o PWA, orienta a instalação e verifica atualizações do aplicativo Android.
10. `09-auth-action.js`: conclui ações de autenticação abertas pelos links enviados por e-mail.
11. `10-assistant.js`: controla a bolha de IA, voz, interpretação local, confirmações e execução segura das ações financeiras.

Alterar essa ordem pode fazer um módulo tentar usar variáveis ou funções que ainda não foram declaradas.

O estado inicial de `settings` é criado diretamente no primeiro módulo, usando os valores padrão e a cópia local disponível. Ele não pode chamar uma função declarada somente em um script posterior, pois scripts clássicos diferentes são executados sequencialmente e não compartilham içamento de declarações entre arquivos.

## 5. Montagem da interface HTML

Ao iniciar, `src/server.mjs` lê os arquivos de `src/views` com `readFileSync`. O objeto de composição associa cada marcador a um arquivo. O resultado é armazenado em `indexDocument`.

Qualquer rota GET que não seja atendida anteriormente cai em `app.get("*")` e recebe esse documento. Isso permite recarregar a aplicação sem expor os arquivos internos de `src/views`.

Os arquivos em `public` são entregues diretamente. Os arquivos em `src` não são publicados como estáticos.

## 6. Navegação e telas

O aplicativo usa abas controladas por `data-tab-target` e `data-tab-panel`. A função `setActiveTab()` ativa a aba escolhida e atualiza `aria-pressed`.

As cinco áreas principais são:

1. Início.
2. Registrar.
3. Metas.
4. Destino.
5. Registros.

### 6.0 Instalação do aplicativo

O aplicativo é instalado por um APK de desenvolvimento ou por um AAB assinado e publicado na Play Store. O navegador não oferece mais o botão de instalação PWA.

O cabeçalho do site apresenta o botão “Baixar para Android”. Ele chama `GET /download/android`; o Express entrega `downloads/planejamento-financeiro.apk` como `Planejamento-Financeiro.apk` com o tipo MIME de pacote Android. Dentro do aplicativo Capacitor, o botão é ocultado para evitar oferecer o próprio instalador novamente.

Fluxo de desenvolvimento Android:

1. execute `npm install`;
2. execute `npm run cap:sync` sempre que HTML, CSS, JavaScript ou bibliotecas forem alterados;
3. execute `npm run cap:open` para abrir no Android Studio;
4. use `android/gradlew.bat assembleDebug` para gerar o APK de teste;
5. o APK de desenvolvimento fica em `android/app/build/outputs/apk/debug/app-debug.apk`.

Para distribuição pública é necessário criar uma chave de assinatura privada, configurar a assinatura de release e gerar um Android App Bundle. A chave de assinatura não deve ser versionada.

### 6.1 Tela Início

Arquivo: `src/views/screens/dashboard.html`.

Apresenta:

- seletor do mês analisado;
- total de ganhos;
- total de despesas;
- saldo do mês;
- lucro médio por dia;
- ganho médio por dia;
- meta diária de ganhos;
- valor ganho no dia atual;
- progresso percentual da meta diária;
- atalhos para registro, metas, análise, registros e relatórios.

#### Cálculos do resumo

- Ganhos: soma das movimentações `income` do mês escolhido.
- Despesas: soma das movimentações `expense` do mês escolhido.
- Saldo: ganhos menos despesas.
- Lucro por dia: saldo dividido pela quantidade de dias considerada.
- Ganhos por dia: ganhos divididos pela mesma quantidade de dias.

Para o mês atual, a contagem vai do primeiro dia até hoje. Para outro mês, utiliza todos os dias do mês. Domingos são excluídos por padrão e incluídos quando a preferência correspondente estiver ativada.

#### Meta diária

A meta diária fica em `settings.dailyGoal`. O progresso compara somente os ganhos registrados com a data de hoje. O percentual visual é limitado a 100%, mesmo que o valor recebido ultrapasse a meta.

### 6.2 Tela Registrar

Arquivo: `src/views/screens/transactions.html`.

Apresenta:

- cartões para registrar ganho ou despesa;
- totais de ganhos e despesas do mês;
- saldo mensal;
- quantidade de lançamentos;
- data da última movimentação;
- gráfico circular de ganhos versus despesas;
- três lançamentos recentes;
- orientação sobre movimentações mensais fixas.

Ao escolher ganho ou despesa, o sistema abre o modal de movimentação e configura título, botão, categorias e exemplos de acordo com o tipo.

### 6.3 Modal de movimentação

Arquivo: `src/views/modals/transaction.html`.

Campos:

| Campo | Regra |
|---|---|
| Tipo | Oculto; `income` ou `expense`. |
| Descrição | Obrigatória. |
| Valor | Obrigatório, mínimo `0.01`. |
| Data | Obrigatória; inicia com a data atual. |
| Categoria | Selecionada entre categorias padrão e personalizadas. |
| Frequência | `daily`, `monthly` ou `occasional`. |
| Observação | Opcional. |

O identificador é criado no navegador com `crypto.randomUUID()`. Após o envio, a movimentação é inserida na lista local, a tela é atualizada e a API recebe a operação.

O modal fecha pelo botão X, pelo fundo ou pela tecla Escape.

### 6.4 Categorias

Categorias padrão de ganho:

- Trabalho.
- Freelance.
- Venda.
- Extra.
- Outro ganho.

Categorias padrão de despesa:

- Aluguel.
- Luz.
- Água.
- Wifi.
- Comida.
- Mercado.
- Transporte.
- Saúde.
- Lazer.
- Outro gasto.

O gerenciador permite criar, renomear e excluir categorias personalizadas.

Regras:

- nome entre 2 e 40 caracteres;
- tipo restrito a ganho ou despesa;
- nomes personalizados não podem se repetir para o mesmo usuário e tipo, ignorando maiúsculas e minúsculas;
- ao renomear, todas as movimentações do usuário que usam o nome anterior são atualizadas na mesma transação de banco;
- uma categoria em uso não pode ser excluída.

### 6.5 Tela Metas

Arquivo: `src/views/screens/goals.html`.

Apresenta:

- saldo do mês;
- total reservado nas metas ativas;
- saldo livre estimado;
- gráfico de saldo livre versus reservado;
- progresso conjunto das metas ativas;
- cartões de metas abertas;
- histórico de metas concluídas.

#### Criação e edição

O botão Nova meta abre `src/views/modals/goal.html`. O formulário solicita nome, valor total e observação opcional. O mesmo modal é utilizado para edição.

#### Depósitos

Cada meta ativa aceita depósitos positivos. O depósito recebe UUID e data atual. O valor guardado é calculado pela soma dos depósitos no banco.

#### Conclusão

Quando o valor guardado alcança ou ultrapassa o valor planejado, o formulário de depósito é substituído pelo botão “Meta Concluída”. A API só permite concluir se:

- a meta pertence ao usuário autenticado;
- ainda não foi concluída;
- a soma dos depósitos é igual ou superior ao alvo.

Ao concluir, `completed_at` recebe a data e hora do servidor. A meta deixa a lista ativa e aparece no histórico com valor alcançado, objetivo e data de conclusão.

#### Exclusão

Excluir uma meta remove também todos os seus depósitos porque a relação usa `ON DELETE CASCADE`. Metas concluídas também podem ser removidas do histórico após confirmação.

#### Cálculos de reservas

Somente metas ainda não concluídas participam do total reservado e do progresso conjunto. O saldo livre estimado é o saldo do mês menos o valor reservado nas metas ativas.

### 6.6 Tela Destino

Arquivo: `src/views/screens/insights.html`.

Agrupa as despesas do mês por categoria e apresenta:

- gráfico circular;
- total gasto;
- categoria de maior valor;
- número de categorias utilizadas;
- valor e participação percentual de cada categoria.

As categorias são ordenadas do maior para o menor valor.

### 6.7 Tela Registros

Arquivo: `src/views/screens/records.html`.

Mostra as movimentações do mês em ordem decrescente de data. A tabela possui data, descrição, categoria, frequência, valor e ação de exclusão.

Filtros disponíveis:

- tudo, ganhos ou despesas;
- todas as frequências, diárias, mensais fixas ou eventuais.

Excluir exige confirmação. A API limita a exclusão ao proprietário do registro.

### 6.8 Perfil

Arquivo: `src/views/modals/profile.html`.

Exibe nome, e-mail e provedores associados. Permite:

- vincular uma conta Google;
- solicitar redefinição de senha por e-mail;
- escolher se domingos entram nas médias;
- sair da conta.

O modal preserva o elemento que estava em foco e devolve o foco ao fechar.

### 6.9 Tema claro e escuro

A preferência usa a chave `planejamento-financeiro-theme-v1` no `localStorage`. Sem preferência salva, o aplicativo consulta `prefers-color-scheme`. A raiz do documento recebe `data-theme="light"` ou `data-theme="dark"`.

## 7. Autenticação detalhada

### 7.1 Configuração no navegador

O navegador solicita `/api/config/firebase`. O servidor devolve apenas:

- `apiKey`;
- `authDomain`;
- `projectId`;
- `appId`.

Esses valores identificam o aplicativo Web Firebase. Credenciais administrativas não são devolvidas.

### 7.2 Login por e-mail e senha

O formulário usa `signInWithEmailAndPassword`. Depois do login, o cliente recarrega o usuário, verifica `emailVerified`, força a renovação do token e consulta `/api/auth/me`.

### 7.3 Cadastro

O cadastro exige nome, e-mail, senha e confirmação. A senha precisa ter:

- pelo menos 10 caracteres;
- uma letra minúscula;
- uma letra maiúscula;
- um número;
- um caractere especial;
- no máximo 128 caracteres pelo campo HTML.

Após criar a conta, o nome é gravado no perfil Firebase e o e-mail de confirmação é enviado. O acesso financeiro fica bloqueado até a confirmação.

### 7.4 Login Google

O sistema tenta autenticação por popup. A implementação também trata o retorno de redirecionamento usando `sessionStorage` para registrar a ação iniciada.

### 7.5 Confirmação de e-mail

Contas de e-mail e senha não confirmadas veem uma tela específica. É possível verificar novamente, reenviar o e-mail ou sair. O servidor também recusa tokens sem `email_verified`, portanto a proteção não depende apenas da interface.

### 7.6 Recuperação e alteração de senha

O Firebase envia o link de redefinição para o e-mail informado. No perfil, a mesma operação é oferecida para o usuário autenticado.

### 7.7 Associação Firebase → banco interno

O servidor envia o ID token para `accounts:lookup` da API oficial Firebase Identity Toolkit. Após a validação, normaliza UID, e-mail, confirmação e nome e então:

1. procura `users.firebase_uid`;
2. se não encontrar, procura o e-mail em minúsculas dentro de uma transação com bloqueio;
3. se o e-mail já existir, vincula o UID Firebase;
4. se não existir, cria um usuário;
5. confirma a transação;
6. retorna somente id, nome e e-mail.

Esse processo permite associar contas antigas ao novo sistema de autenticação.

### 7.8 Encerramento de sessão

Ao sair, o Firebase encerra a sessão e os arrays de movimentações, metas e categorias são limpos no navegador antes de exibir novamente a tela de acesso.

## 8. Estado e persistência no navegador

O estado principal usa arrays e objetos em memória:

- `transactions`;
- `settings`;
- `savingsGoals`;
- `customCategories`.

Chaves locais existentes:

| Chave | Conteúdo |
|---|---|
| `planejamento-financeiro-v1` | Movimentações locais. |
| `planejamento-financeiro-settings-v1` | Configurações locais. |
| `planejamento-financeiro-savings-goals-v1` | Metas locais. |
| `planejamento-financeiro-theme-v1` | Tema visual. |

Quando banco e Firebase estão configurados, `authRequired` fica verdadeiro e os dados financeiros são obtidos da API. Depois de cada leitura ou alteração, uma cópia é gravada com uma chave que inclui o UID Firebase. Esse isolamento impede que o cache de uma conta seja exibido por outra conta no mesmo aparelho.

Operações sem conexão atualizam a interface imediatamente e são gravadas em `planejamento-financeiro-sync-queue-v1:<uid>`. A fila armazena caminho, método, corpo e data. A sincronização respeita a ordem de criação, tolera reenvio idempotente e ocorre ao iniciar com rede ou quando o evento `online` é recebido.

### 8.1 Persistência e sincronização do Capacitor

O diretório `dist/` contém a interface móvel montada e todas as dependências de navegador. Ele é gerado por `scripts/build-mobile.mjs`, não é versionado e é copiado pelo Capacitor para `android/app/src/main/assets/public`.

No Android, a interface não depende de uma resposta do servidor para abrir. Se houver sessão Firebase e cache local, o aplicativo mostra os últimos dados imediatamente. Cloudflare, Firebase e Neon continuam necessários para autenticar uma nova instalação, renovar a comunicação e preservar ou compartilhar dados entre aparelhos.

Antes de baixar o estado remoto, `flushSyncQueue()` envia as alterações pendentes. Criações de movimentações, metas e depósitos usam identificadores UUID e endpoints idempotentes, evitando duplicidade caso o servidor tenha processado uma requisição cuja resposta não chegou ao celular.

## 9. API REST completa

Todas as rotas protegidas exigem `Authorization: Bearer <Firebase ID token>`.

### 9.1 Saúde e configuração

| Método | Rota | Protegida | Resultado |
|---|---|---:|---|
| GET | `/api/health` | Não | Informa conexão do banco e configuração Firebase. Se houver banco, executa `SELECT 1`. |
| GET | `/api/config/firebase` | Não | Retorna a configuração pública do Firebase Web ou 503. |

### 9.2 Identidade

| Método | Rota | Protegida | Resultado |
|---|---|---:|---|
| GET | `/api/auth/me` | Sim | Vincula/localiza o usuário interno e retorna id, nome e e-mail. |

### 9.3 Movimentações

| Método | Rota | Corpo | Resultado |
|---|---|---|---|
| GET | `/api/transactions` | — | Lista os registros do usuário por data e criação decrescentes. |
| POST | `/api/transactions` | `id`, `type`, `description`, `amount`, `date`, `category`, `frequency`, `note` | Cria e retorna uma movimentação; status 201. |
| DELETE | `/api/transactions/:id` | — | Exclui apenas se pertencer ao usuário; status 204. |

Não existe endpoint de edição de movimentação no estado atual.

### 9.4 Categorias personalizadas

| Método | Rota | Corpo | Resultado |
|---|---|---|---|
| GET | `/api/categories` | — | Lista id, tipo e nome. |
| POST | `/api/categories` | `id`, `type`, `name` | Cria categoria; 409 em duplicidade. |
| PUT | `/api/categories/:id` | `name` | Renomeia categoria e atualiza registros associados. |
| DELETE | `/api/categories/:id` | — | Exclui se não estiver em uso. |

### 9.5 Metas financeiras

| Método | Rota | Corpo | Resultado |
|---|---|---|---|
| GET | `/api/savings-goals` | — | Lista metas com soma e histórico dos depósitos. |
| POST | `/api/savings-goals` | `id`, `name`, `targetAmount`, `note` | Cria meta; status 201. |
| PUT | `/api/savings-goals/:id` | `name`, `targetAmount`, `note` | Edita a meta. |
| POST | `/api/savings-goals/:id/deposits` | `id`, `amount`, `date` | Adiciona depósito e devolve a meta recalculada. |
| POST | `/api/savings-goals/:id/complete` | — | Conclui se a soma atingir o alvo. |
| DELETE | `/api/savings-goals/:id` | — | Exclui meta e depósitos relacionados. |

### 9.6 Configurações

| Método | Rota | Corpo | Resultado |
|---|---|---|---|
| GET | `/api/settings` | — | Retorna as configurações como objeto chave/valor. |
| PUT | `/api/settings/:key` | `value` | Cria ou atualiza a chave do usuário. |

Chaves utilizadas atualmente:

- `dailyGoal`;
- `includeSundays`.

## 10. Códigos HTTP relevantes

| Código | Uso no aplicativo |
|---:|---|
| 200 | Consulta ou atualização bem-sucedida. |
| 201 | Recurso criado. |
| 204 | Exclusão bem-sucedida sem corpo. |
| 400 | Campos ausentes ou tentativa inválida de concluir meta. |
| 401 | Token ausente ou inválido. |
| 403 | E-mail ainda não confirmado. |
| 404 | Meta ou categoria não encontrada. |
| 409 | Categoria duplicada ou em uso. |
| 429 | Limite de requisições excedido. |
| 503 | Banco ou Firebase necessário não configurado. |

## 11. Banco de dados

O arquivo `schema.sql` é a referência legível. A função `migrate()` em `src/server.mjs` é executada ao iniciar e cria ou ajusta estruturas com comandos idempotentes.

### 11.1 Extensão

`pgcrypto` é habilitada para disponibilizar `gen_random_uuid()`.

### 11.2 Tabela `users`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | UUID | Chave primária; gerada pelo PostgreSQL. |
| `firebase_uid` | TEXT | Único quando preenchido. |
| `name` | TEXT | Obrigatório. |
| `email` | TEXT | Obrigatório e único. |
| `password_hash` | TEXT | Legado, atualmente pode ser nulo. |
| `created_at` | TIMESTAMPTZ | Data de criação. |

### 11.3 Tabela `settings`

| Coluna | Tipo | Regra |
|---|---|---|
| `user_id` | UUID | Referência a `users`; exclusão em cascata. |
| `key` | TEXT | Nome da configuração. |
| `value` | TEXT | Valor serializado como texto. |
| `updated_at` | TIMESTAMPTZ | Atualização automática na API. |

A combinação `(user_id, key)` é única.

### 11.4 Tabela `transactions`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | UUID | Chave primária criada pelo cliente. |
| `user_id` | UUID | Proprietário. |
| `type` | TEXT | Apenas `income` ou `expense`. |
| `description` | TEXT | Obrigatória. |
| `amount` | NUMERIC(12,2) | Maior que zero. |
| `date` | DATE | Data financeira. |
| `category` | TEXT | Nome da categoria. |
| `frequency` | TEXT | `daily`, `monthly` ou `occasional`. |
| `note` | TEXT | Vazio por padrão. |
| `created_at` | TIMESTAMPTZ | Ordem de criação. |

Existe índice por `user_id`.

### 11.5 Tabela `custom_categories`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | UUID | Chave primária. |
| `user_id` | UUID | Obrigatório; cascata ao excluir usuário. |
| `type` | TEXT | Ganho ou despesa. |
| `name` | TEXT | Entre 2 e 40 caracteres. |
| `created_at` | TIMESTAMPTZ | Data de criação. |

O índice único utiliza `LOWER(name)` por usuário e tipo.

### 11.6 Tabela `savings_goals`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | UUID | Chave primária. |
| `user_id` | UUID | Proprietário. |
| `name` | TEXT | Obrigatório. |
| `target_amount` | NUMERIC(12,2) | Maior que zero. |
| `note` | TEXT | Vazio por padrão. |
| `completed_at` | TIMESTAMPTZ | Nulo enquanto ativa. |
| `created_at` | TIMESTAMPTZ | Data de criação. |

### 11.7 Tabela `savings_deposits`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | UUID | Chave primária. |
| `goal_id` | UUID | Referência à meta com cascata. |
| `amount` | NUMERIC(12,2) | Maior que zero. |
| `date` | DATE | Data do depósito. |
| `created_at` | TIMESTAMPTZ | Ordem de criação. |

O valor guardado não é armazenado diretamente na meta. Ele é calculado com `SUM(savings_deposits.amount)`, evitando divergência entre total e histórico.

## 12. Migrações automáticas

Na inicialização, o servidor:

1. cria a extensão `pgcrypto`;
2. cria tabelas ausentes;
3. adiciona `firebase_uid` e permite `password_hash` nulo;
4. adiciona `user_id` às tabelas antigas quando necessário;
5. adiciona `completed_at` às metas antigas;
6. remove a antiga chave primária simples de `settings`, se existir;
7. cria índices de unicidade e consulta.

No modo Node local, qualquer falha encerra a inicialização. No Worker, as tabelas já existentes no Neon são reutilizadas e a conexão é criada sob demanda pelo Hyperdrive; migrações estruturais continuam sendo executadas deliberadamente pelo modo Node antes de mudanças de esquema.

## 13. Relatórios

O modal de exportação permite escolher o mês atual ou outro mês e o formato PDF ou XLSX.

### 13.1 Resumo utilizado

Para o mês escolhido são calculados:

- ganhos;
- despesas;
- saldo;
- despesas agrupadas por categoria;
- médias diárias;
- taxa de economia;
- taxa de despesa sobre ganhos;
- maior categoria;
- quantidade de movimentações;
- consolidação por dia.

### 13.2 PDF

O PDF é produzido no navegador com jsPDF e AutoTable, em orientação paisagem A4. A implementação cria gráficos em Canvas, insere resumo, indicadores, distribuição por categoria e movimentações. O arquivo segue o nome `planejamento-financeiro-AAAA-MM.pdf`.

### 13.3 Excel

O Excel é produzido com ExcelJS. A pasta de trabalho contém dados financeiros, fórmulas, estilos, filtros e configurações de impressão. O arquivo segue o nome `planejamento-financeiro-AAAA-MM.xlsx`.

### 13.4 Privacidade da exportação

A geração ocorre no navegador. O servidor não cria nem armazena os arquivos exportados.

## 14. Segurança

### 14.1 Isolamento por usuário

As consultas protegidas recebem `user.id` derivado do token verificado. Seleções, atualizações e exclusões incluem `user_id`, impedindo que um identificador de outro usuário seja suficiente para acessar seus dados.

### 14.2 Cabeçalhos Helmet

O servidor:

- remove a identificação Express com `x-powered-by` desativado;
- bloqueia exibição em frames;
- usa política de referência `no-referrer`;
- restringe scripts, conexões, imagens, fontes e frames com CSP;
- permite popups do Firebase com `same-origin-allow-popups`.

As chamadas da API aceitam as origens locais usadas pelo Capacitor (`https://localhost`, `http://localhost` e `capacitor://localhost`). O servidor responde às requisições `OPTIONS` e permite os cabeçalhos `Authorization` e `Content-Type` somente para essas origens conhecidas.

### 14.3 Content Security Policy

Scripts são aceitos somente da própria origem, jsDelivr e unpkg. Conexões são aceitas para a própria origem e endpoints Google/Firebase previstos. Objetos incorporados são bloqueados.

### 14.4 Limitação de requisições

Todas as rotas `/api` compartilham limite de 600 requisições por janela de 15 minutos. Os cabeçalhos seguem o padrão draft-7. Ao exceder, a resposta informa que é necessário aguardar.

### 14.5 Limite JSON

O corpo JSON é limitado a 100 KB.

### 14.6 SSL do PostgreSQL

Em produção, o pool utiliza SSL com `rejectUnauthorized: false`, compatível com a conexão hospedada utilizada pelo projeto. Fora de produção, SSL fica desativado.

### 14.7 Dados que nunca devem ir para o Git

- `DATABASE_URL` real;
- qualquer arquivo `.env` real;
- qualquer arquivo `.dev.vars` real;
- tokens de usuários.

## 15. Variáveis de ambiente

| Variável | Obrigatória em produção | Descrição |
|---|---:|---|
| `NODE_ENV` | Sim | `production`; ativa proxy confiável. |
| `PORT` | Apenas modo Node | Porta HTTP; padrão local 5500. |
| `DATABASE_URL` | Apenas modo Node/local | Conexão PostgreSQL/Neon; em produção o Worker usa `HYPERDRIVE.connectionString`. |
| `FIREBASE_PROJECT_ID` | Sim | Projeto Firebase. |
| `FIREBASE_API_KEY` | Sim | Chave pública do aplicativo Web Firebase. |
| `FIREBASE_AUTH_DOMAIN` | Sim | Domínio de autenticação Firebase. |
| `FIREBASE_APP_ID` | Sim | ID do aplicativo Web. |

No Worker, `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN` e `FIREBASE_APP_ID` são secrets criptografados. O binding `HYPERDRIVE` é declarado em `wrangler.jsonc`; sua credencial de origem fica gerenciada pela Cloudflare e não é gravada no código.

## 16. Execução local

### 16.1 Pré-requisitos

- Node.js 22 ou superior.
- npm.
- PostgreSQL acessível.
- Firebase configurado.

### 16.2 Instalação

```powershell
npm install
```

### 16.3 Ambiente

Crie `.env` a partir de `.env.example`. Observação: o código atual não carrega `.env` automaticamente com `dotenv`. As variáveis precisam estar disponíveis no ambiente do processo ou ser fornecidas pela ferramenta usada para executar o servidor.

Exemplo no PowerShell:

```powershell
$env:DATABASE_URL="postgres://usuario:senha@localhost:5432/planejamento_financeiro"
$env:FIREBASE_PROJECT_ID="meu-projeto"
$env:FIREBASE_API_KEY="chave-publica"
$env:FIREBASE_AUTH_DOMAIN="meu-projeto.firebaseapp.com"
$env:FIREBASE_APP_ID="app-id"
npm start
```

### 16.4 Acesso

Abra `http://127.0.0.1:5500`. Não abra um arquivo HTML diretamente por `file://`; a inicialização detecta essa situação e exige o servidor.

### 16.5 Saúde

Consulte:

```text
GET http://127.0.0.1:5500/api/health
```

Resultados possíveis incluem banco conectado/não configurado e Firebase configurado/não configurado.

## 17. Firebase — configuração operacional

1. Crie um projeto no Firebase.
2. Ative Authentication.
3. Ative E-mail/Senha.
4. Ative Google e configure o e-mail de suporte.
5. Cadastre o domínio `planejamento-financeiro.santosjosiel2003.workers.dev` em Authorized domains para login Google no site.
6. Crie um aplicativo Web.
7. copie `apiKey`, `authDomain`, `projectId` e `appId`.
8. Cadastre as quatro variáveis públicas do aplicativo Web como secrets do Worker.

Sem o domínio autorizado, o login Google no navegador pode falhar. A API valida cada ID token com `accounts:lookup`; tokens ausentes, inválidos ou expirados recebem 401.

## 18. Neon — configuração operacional

1. Crie um projeto Neon.
2. obtenha a connection string PostgreSQL.
3. crie um Hyperdrive com essa connection string;
4. declare o ID como binding `HYPERDRIVE` em `wrangler.jsonc`;
5. execute as migrações pelo modo Node quando houver mudança estrutural;
6. publique o Worker e confirme `/api/health` com `database: "connected"`.

O arquivo `schema.sql` pode ser usado para leitura ou preparação manual, mas a inicialização do servidor continua sendo a fonte operacional das migrações incrementais.

## 19. Cloudflare Workers — implantação

O arquivo `wrangler.jsonc` declara o Worker, a data de compatibilidade, `nodejs_compat`, assets de `dist/`, binding `ASSETS`, binding `HYPERDRIVE`, versão do aplicativo, secrets obrigatórios e observabilidade. `worker/index.mjs` entrega assets, trata o APK e inicializa a ponte Express sob demanda somente para `/api/*`.

Fluxo de implantação:

1. execute `npm test`;
2. execute `npm run deploy:cloudflare:check`;
3. execute `npm run deploy:cloudflare`;
4. o build monta `dist/` e copia o APK;
5. o Wrangler envia Worker e assets;
6. a Cloudflare injeta secrets e Hyperdrive;
7. valide `/`, `/api/health`, `/api/config/firebase`, `/api/app-version` e `/download/android`;
8. acompanhe logs e traces na observabilidade do Worker.

O cliente Android e o PWA usam a Cloudflare como origem exclusiva da aplicação.

## 20. Script de migração Firebase

Comando de simulação:

```powershell
npm run migrate:firebase-users
```

Aplicação real:

```powershell
npm run migrate:firebase-users -- --apply
```

O utilitário foi criado para migrar usuários legados, evitar duplicidades, vincular o UID Firebase e remover o hash antigo depois da confirmação. A simulação deve sempre ser revisada antes de usar `--apply`.

## 21. Estilos

### 21.1 `base.css`

Variáveis globais, tipografia, cabeçalho, botões, autenticação e elementos básicos.

### 21.2 `dashboard.css`

Abas, resumo, métricas, meta diária e ações rápidas.

### 21.3 `goals.css`

Resumo de reservas, cartões de metas, depósitos, conclusão e histórico.

### 21.4 `transactions.css`

Área de registro, categorias, gráficos, registros recentes, análises e tabela.

### 21.5 `dialogs.css`

Modais, perfil, diálogo do sistema e exportação.

### 21.6 `responsive.css`

Adaptações para tablets e celulares, incluindo navegação, grades, tabelas e modais.

### 21.7 `themes.css`

Substituições de cores e superfícies para o tema escuro.

A ordem dos links em `layout.html` deve ser preservada porque folhas posteriores podem sobrescrever regras anteriores.

## 22. Acessibilidade implementada

O HTML utiliza:

- `aria-label` em regiões, gráficos e controles;
- `aria-modal` e `role="dialog"` nos modais;
- `aria-labelledby` para associar títulos;
- `aria-pressed` em abas e tema;
- `aria-live` em mensagens de senha e erro;
- `role="alert"` para erros de autenticação;
- foco automático em formulários abertos;
- fechamento por Escape;
- retorno de foco em partes dos modais;
- ícones decorativos marcados com `aria-hidden`.

Qualquer nova tela deve manter esses padrões.

## 23. Convenções e formatos

- Idioma da interface: português do Brasil.
- Moeda: BRL pelo `Intl.NumberFormat("pt-BR")`.
- Datas enviadas à API: `YYYY-MM-DD`.
- Mês selecionado: `YYYY-MM`.
- IDs: UUID.
- Tipos financeiros: `income` e `expense`.
- Frequências: `daily`, `monthly`, `occasional`.
- Tema: `light` ou `dark`.
- Metas ativas: `completedAt` nulo.
- Metas concluídas: `completedAt` preenchido.

## 24. Fluxo de inicialização do navegador

A função `start()`:

1. aplica o tema preferido;
2. seleciona o mês atual;
3. redefine o formulário de movimentação;
4. define o mês inicial do relatório;
5. rejeita execução por `file://`;
6. consulta `/api/health`;
7. exige banco conectado e Firebase configurado;
8. inicializa Firebase Web;
9. processa eventual retorno de login Google;
10. espera o primeiro estado de autenticação;
11. mostra login, confirmação ou aplicação;
12. carrega dados da API;
13. renderiza todas as áreas;
14. atualiza ícones Lucide.

## 25. Tratamento visual e diálogos

O aplicativo possui um diálogo próprio para avisos e confirmações. As funções centrais são:

- `showNotice()` para informação, alerta, sucesso ou erro;
- `askConfirmation()` para ações destrutivas;
- `showSystemDialog()` para configurar conteúdo e botões;
- `closeSystemDialog()` para resolver a Promise associada.

Exclusões importantes não usam `window.confirm`; usam esse componente consistente e acessível.

### 25.1 Feedback temporário

A função `showToast()` apresenta mensagens não bloqueantes após ações do usuário. Esses avisos aparecem no canto superior direito em telas maiores e acima da navegação inferior em celulares. Cada aviso:

- informa sucesso, erro, alerta ou informação;
- utiliza cor e ícone correspondentes ao tipo;
- possui `role="status"` ou `role="alert"`;
- pode ser fechado manualmente;
- desaparece automaticamente após alguns segundos;
- não impede o usuário de continuar navegando;
- limita a região a três avisos simultâneos.

Há feedback para criação e exclusão de registros, atualização da meta diária, criação/edição/exclusão/conclusão de metas, depósitos, categorias, relatórios, preferências, reenvio de confirmação e mudança de tema. Quando uma operação financeira não consegue chegar à API, o aviso utiliza o tom de erro e informa que não houve sincronização.

## 26. Manutenção por funcionalidade

### Alterar autenticação

- HTML: `src/views/auth/index.html`.
- estado e funções: `public/js/01-foundation.js`.
- eventos: `public/js/07-events.js`.
- validação do token: `src/server.mjs`.

### Alterar painel e cálculos

- HTML: `src/views/screens/dashboard.html`.
- lógica: `public/js/03-dashboard.js`.
- CSS: `public/css/dashboard.css`.

### Alterar movimentações

- tela: `src/views/screens/transactions.html`.
- modal: `src/views/modals/transaction.html`.
- persistência: `public/js/02-data.js`.
- eventos: `public/js/07-events.js`.
- rotas: `src/server.mjs`.

### Alterar metas

- tela: `src/views/screens/goals.html`.
- modal: `src/views/modals/goal.html`.
- formulário: `public/js/06-goal-form.js`.
- persistência: `public/js/02-data.js`.
- renderização: `public/js/03-dashboard.js`.
- CSS: `public/css/goals.css`.

### Alterar relatórios

- modal: `src/views/modals/export.html`.
- geração: `public/js/05-reports.js`.

### Alterar perfil

- HTML: `src/views/modals/profile.html`.
- eventos: `public/js/07-events.js`.
- CSS: `public/css/dialogs.css`.

## 27. Procedimento seguro para mudanças

1. verifique `git status`;
2. identifique os arquivos da funcionalidade;
3. preserve IDs utilizados pelo JavaScript;
4. mantenha a ordem dos scripts e estilos;
5. valide JavaScript e servidor com `node --check`;
6. inicie localmente;
7. consulte `/api/health`;
8. carregue a página e confirme os arquivos estáticos;
9. teste autenticação e a funcionalidade alterada;
10. revise `git diff --check`;
11. faça commit descritivo;
12. envie ao GitHub;
13. acompanhe o deploy e os logs na Cloudflare.

## 28. Diagnóstico de problemas

### Página abre, mas login não funciona

Verifique configuração pública Firebase, domínio autorizado, provedores habilitados e console do navegador.

### API responde 401

O token está ausente, expirado ou inválido. Saia e entre novamente e confira o projeto Firebase usado pelo cliente e pelos secrets do Worker.

### API responde 403

O e-mail não está confirmado.

### API responde 503

Hyperdrive, Neon ou configuração Web Firebase não estão disponíveis.

### Worker não inicia ou responde 1101

Confirme `wrangler.jsonc`, versão atual do Wrangler, data de compatibilidade, secrets, binding Hyperdrive e logs estruturados da Cloudflare. Rode também `npx wrangler check startup`.

### Meta não pode ser concluída

A soma dos depósitos precisa alcançar o alvo e `completed_at` precisa estar nulo.

### Categoria não pode ser excluída

Existe uma movimentação utilizando o nome da categoria.

### PDF ou Excel não é gerado

Verifique se `npm install` foi executado e se os arquivos locais em `/vendor/jspdf`, `/vendor/jspdf-autotable` e `/vendor/exceljs` respondem normalmente.

## 29. Limitações atuais conhecidas

- Não existe edição de uma movimentação já criada.
- Não existe exclusão individual de depósitos.
- O servidor concentra API e migrações em um único arquivo.
- Os módulos do navegador ainda compartilham escopo global e dependem da ordem numérica.
- A automação atual cobre cache por usuário e fila offline; ainda faltam testes completos da API e da interface.
- O carregamento de `.env` não é automático pelo código atual.
- A resposta de arquivos públicos usa `no-store`, priorizando atualização imediata em vez de cache.
- O login Google nativo ainda exige incluir a configuração Android do projeto Firebase e registrar a impressão SHA-1 antes da publicação na Play Store.

## 30. Caminho recomendado para evolução

1. corrigir e padronizar integralmente a codificação UTF-8 dos textos antigos;
2. adicionar testes de API e cálculos financeiros;
3. separar rotas e serviços do servidor por domínio;
4. converter scripts compartilhados em módulos ES explícitos;
5. adicionar endpoint e interface de edição de movimentações;
6. migrar o cache local para uma base SQLite criptografada se o volume de dados crescer;
7. adicionar uma interface de acompanhamento das operações pendentes;
8. adicionar observabilidade e acompanhamento de erros;
9. documentar backup e restauração do Neon.

## 31. Checklist de produção

- [ ] Worker publicado na conta Cloudflare correta.
- [ ] `NODE_ENV=production`.
- [ ] Hyperdrive conectado ao Neon.
- [ ] Firebase Web configurado.
- [ ] secrets Firebase configurados no Worker.
- [ ] domínio `workers.dev` autorizado no Firebase.
- [ ] E-mail/Senha habilitado.
- [ ] Google habilitado.
- [ ] `/api/health` retorna banco conectado.
- [ ] cadastro e confirmação testados.
- [ ] login Google testado.
- [ ] isolamento entre dois usuários testado.
- [ ] criação e exclusão de movimentação testadas.
- [ ] criação, depósito e conclusão de meta testados.
- [ ] PDF e Excel testados.
- [ ] `npm run cap:sync` concluído.
- [ ] `android/gradlew.bat assembleDebug` concluído.
- [ ] ícone e tela de abertura conferidos em aparelho real.
- [ ] primeira autenticação online testada no Android.
- [ ] leitura local e fila de alterações testadas sem internet.
- [ ] reconexão e sincronização conferidas no Neon.
- [ ] chave de assinatura de release guardada fora do Git.
- [ ] SHA-1 do aplicativo registrada no Firebase para login Google nativo.
- [ ] logs e traces da Cloudflare sem erros.
- [ ] segredos ausentes do Git.

## 32. Melhorias da versão 1.1.0

- O cabeçalho mostra estado sincronizado, offline, quantidade pendente e erro que exige atenção.
- Tocar no indicador tenta reenviar a fila e apresenta o motivo de uma falha persistente.
- Operações rejeitadas não são mais descartadas silenciosamente; tentativa, horário, status e mensagem ficam preservados.
- O perfil oferece política de privacidade e exclusão definitiva da conta.
- `DELETE /api/account` apaga o usuário no PostgreSQL; as chaves estrangeiras removem configurações, registros, categorias, metas e depósitos, e a API Identity Toolkit remove a identidade Firebase usando o token confirmado.
- Toda resposta da API recebe `X-Request-ID`; método, rota, status e duração são registrados sem conteúdo financeiro ou token.
- O Android passou para versão 1.1.0, código 2, ofuscação e redução de recursos em release.
- `npm run android:release` exige assinatura externa, testa, gera APK/AAB e registra versão, tamanho e SHA-256.
- Chaves JKS, credenciais de release e `google-services.json` estão explicitamente fora do Git.
- O Android usa `FLAG_SECURE` para impedir capturas de tela e prévias do conteúdo financeiro na tela de aplicativos recentes; o backup do aplicativo permanece desativado.
- `npm test` cobre cache por usuário, reenvio, retenção de erro permanente, contrato de exclusão, privacidade, segurança Android e sintaxe.

A assinatura definitiva, o `google-services.json`, o SHA-1/SHA-256 no Firebase e o teste em aparelho físico dependem das contas e credenciais do proprietário. O projeto bloqueia release sem essas credenciais. O procedimento completo está em `RELEASE_ANDROID.md`.

## 33. PWA para iPhone e convivência com Capacitor

A versão 1.2.0 mantém duas distribuições. No Android, o Capacitor empacota todos os recursos no APK e não registra service worker. No iPhone, o Safari registra `service-worker.js`, lê `manifest.webmanifest` e permite adicionar o aplicativo à Tela de Início.

O manifesto define nome, orientação, cores e ícones comuns e maskable. O HTML também declara `apple-touch-icon`, título e estilo da barra do iOS. O service worker preserva HTML, CSS, JavaScript, ícones e bibliotecas locais; requisições `/api/` e downloads nunca são armazenados em cache. Assim, autenticação e dados continuam vindo do Firebase, Cloudflare e Neon, enquanto a interface consegue abrir sem rede após a primeira visita.

O botão superior detecta o ambiente. No navegador Android, oferece o APK. No iPhone, exibe “Instalar no iPhone” e orienta Compartilhar → Adicionar à Tela de Início. No computador, exibe “Instalar no PC” e usa o evento nativo `beforeinstallprompt` do Chrome ou Edge; quando o navegador não disponibiliza o evento, apresenta a orientação pelo menu. Dentro do APK ou do PWA já instalado, o botão fica oculto.

## 34. Atualizações do aplicativo Android

A versão 1.3.0 introduz verificação automática de atualização. O APK contém `APP_VERSION`, enquanto `GET /api/app-version` informa a versão publicada pelo `package.json` e o endereço oficial do APK. O aplicativo compara versões semânticas ao concluir a abertura e ao voltar do segundo plano.

Quando o servidor anuncia uma versão superior, um diálogo apresenta a versão instalada e a nova, com “Atualizar agora” e “Cancelar”. Confirmar abre o APK oficial no navegador do sistema. Adiar silencia somente aquela versão por seis horas. Falhas de rede são tentadas novamente depois de trinta segundos, e consultas normais são limitadas a uma a cada cinco minutos.

Toda alteração que precise chegar ao Android deve atualizar conjuntamente: `package.json`, `package-lock.json`, `APP_VERSION` em `00-runtime.js`, `versionName` e `versionCode` no Gradle, versão do cache PWA, documentação e APK em `downloads/`. Os testes conferem que `package.json`, JavaScript e Gradle possuem a mesma versão.

Um deploy apenas do servidor pode corrigir API e site sem exigir APK. Mudanças de interface ou lógica empacotada exigem nova versão e recompilação do APK; caso contrário, o servidor não deve anunciar uma versão que ainda não esteja disponível para download.

## 35. Exclusão segura da conta

Na versão 1.4.0, a ação destrutiva deixou de aparecer diretamente entre as ações principais do perfil. Ela fica recolhida em “Privacidade e dados”. Ao abrir a seção, o usuário recebe a explicação de irreversibilidade e precisa digitar exatamente o e-mail cadastrado; somente então o botão de exclusão é habilitado. Uma confirmação final ainda é exibida.

A validação não depende apenas da interface: `DELETE /api/account` exige `emailConfirmation` e compara o valor normalizado ao e-mail da identidade autenticada antes de apagar qualquer dado. Isso reduz exclusões acidentais e impede chamadas incompletas, preservando simultaneamente o caminho de exclusão exigido pelas lojas.

## 36. Ordenação cronológica dos registros

Na versão 1.5.0, cada movimentação preserva `createdAt` desde o momento em que é registrada no aparelho, inclusive offline. A API grava esse instante em `transactions.created_at` e o devolve ao cliente. A tela ordena primeiro pela data financeira em ordem decrescente e, quando dois registros possuem a mesma data, pelo horário de criação também decrescente. Dessa forma, o último registro criado no mesmo dia aparece primeiro de modo consistente antes e depois da sincronização.

Registros antigos recebem o `created_at` já existente no PostgreSQL ao serem carregados. O endpoint continua usando `ORDER BY date DESC, created_at DESC`, e a mesma regra é aplicada à tabela completa e ao resumo dos três registros recentes.

## 37. Reconexão estável no Android

A versão 1.6.0 eliminou o efeito de tela piscando durante indisponibilidades do servidor antigo. Depois que uma sessão offline é exibida, as tentativas periódicas não executam novamente o fluxo completo de inicialização nem ocultam `appShell`. Somente o pequeno indicador de conexão muda de estado enquanto `checkServerConnection()` consulta o servidor a cada quinze segundos.

### 37.1 Saldo acumulado entre meses

A partir da versão 1.7.0, o cartão **Saldo acumulado** não é zerado na mudança do mês. Ganhos, despesas, registros recentes, gráficos e médias continuam filtrados pelo mês escolhido, mas o saldo soma todo o histórico financeiro até o último dia desse período. Registros ocasionais entram uma vez no cálculo; registros mensais fixos entram uma vez por mês desde a data inicial. A área de metas usa o mesmo saldo acumulado para calcular quanto permanece livre depois dos valores reservados.

Quando Cloudflare, Neon e Firebase voltam a responder, a fila é enviada. Os dados remotos são recarregados apenas se não restar nenhuma operação pendente, evitando que uma resposta antiga substitua alterações locais ainda não sincronizadas. O fluxo completo de autenticação continua sendo repetido somente quando não existe usuário local autenticado.

## 38. Cloudflare e versão 2.0.0

A versão 2.0.0 centraliza a hospedagem na Cloudflare Workers sem trocar os serviços de identidade ou dados. O Firebase Authentication continua mantendo as contas e emitindo ID tokens. O Neon continua armazenando todo o histórico financeiro. O Hyperdrive mantém a credencial PostgreSQL e fornece a connection string apropriada ao Worker.

### 38.1 Arquivos da integração

- `wrangler.jsonc`: nome do Worker, compatibilidade, assets, variáveis não sigilosas, Hyperdrive, observabilidade e nomes dos secrets obrigatórios;
- `worker/index.mjs`: entrega assets, APK e requisições Express;
- `worker-configuration.d.ts`: tipos gerados pelo Wrangler para bindings e variáveis;
- `.dev.vars.example`: nomes necessários no ambiente local, sem valores reais;
- `scripts/build-mobile.mjs`: monta `dist/`, dependências do navegador e APK sem depender da cópia recursiva problemática do OneDrive.

### 38.2 Roteamento

- `/api/*` executa o Express por meio da ponte HTTP do runtime Node da Cloudflare;
- `/download/android` entrega `dist/downloads/planejamento-financeiro.apk` com tipo e nome de download corretos;
- todas as demais rotas são atendidas pelo binding `ASSETS`;
- a ponte Express é criada somente no primeiro acesso à API, evitando operações de I/O no escopo global do Worker.

Cada requisição de API cria seu próprio `pg.Client` e o associa ao fluxo Express com `AsyncLocalStorage`. A conexão nunca é reutilizada diretamente por outra requisição, pois o runtime do Workers não permite compartilhar I/O entre contextos diferentes. O Hyperdrive mantém o pool subjacente e faz com que essa abertura por requisição continue eficiente.

### 38.3 Autenticação no servidor

O servidor não incorpora a biblioteca Firebase Admin no bundle do Worker. `requireAuth()` envia o token recebido para `accounts:lookup`, exige UID, e-mail e confirmação, e depois aplica o mesmo vínculo entre Firebase e a tabela `users`. Na exclusão, a confirmação digitada continua obrigatória e `accounts:delete` remove a credencial Firebase autenticada.

### 38.4 Segredos e bindings

Os valores reais ficam fora do Git. Produção requer os secrets `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN` e `FIREBASE_APP_ID`. O Hyperdrive utilizado pela aplicação é `planejamento-financeiro-neon`; seu identificador fica no Wrangler, mas usuário, senha e connection string do Neon permanecem protegidos na infraestrutura Cloudflare.

### 38.5 Distribuições

- Site/PWA: servido diretamente pela Cloudflare e instalável no iPhone pelo Safari;
- Android: Capacitor 8, `versionCode 9`, `versionName 2.0.0`, interface local e API remota Cloudflare;
- atualização: `/api/app-version` anuncia 2.0.0 e `/download/android` fornece o APK correspondente;
- cache PWA: `planejamento-financeiro-pwa-v2.0.0`, provocando substituição segura dos recursos anteriores.

### 38.6 Versão 2.0.1

A versão 2.0.1 adiciona a instalação do PWA em computadores e simplifica o estado de conectividade. O indicador de sincronização deixa de aparecer durante o funcionamento normal. No Android Capacitor, ele surge somente quando o aparelho está sem internet, acompanhado de um aviso temporário; quando a conexão retorna, a fila é processada silenciosamente. O PWA no iPhone não exibe esse indicador. O Android passa a usar `versionCode 10`, `versionName 2.0.1`, e o cache PWA passa a ser `planejamento-financeiro-pwa-v2.0.1`.

### 38.7 Versão 2.0.2

A versão 2.0.2 mantém os cartões “Registrar ganho” e “Registrar despesa” lado a lado em telas de celular. O espaçamento, os ícones, os textos e os valores ficam menores nesse breakpoint para preservar a leitura mesmo em aparelhos estreitos. A compilação Capacitor usa `build-mobile.mjs --capacitor`, limpa os assets Android anteriormente gerados e não incorpora o APK disponível para download dentro do próprio pacote, impedindo crescimento recursivo do arquivo. O Android passa a usar `versionCode 11`, `versionName 2.0.2`, e o cache PWA passa a ser `planejamento-financeiro-pwa-v2.0.2`.

### 38.8 Versão 2.1.0

A versão 2.1.0 integra o login Google nativo no Android por meio do Firebase Authentication e mantém o fluxo por janela segura no navegador e nos PWAs. O aplicativo Android passa a trocar a credencial nativa do Google por uma sessão Firebase Web, preservando o mesmo token usado pela API e evitando contas paralelas. A saída encerra as duas sessões. Os formulários de login, cadastro, recuperação e reenvio de confirmação bloqueiam cliques repetidos enquanto uma solicitação está em andamento.

O projeto inclui uma página de ação própria em `/auth-action.html`, com a identidade visual do Planejamento Financeiro, pronta para confirmação de endereço, recuperação de endereço e redefinição de senha. Enquanto o plano do Firebase não permite alterar o URL acionável, os e-mails continuam usando o manipulador seguro oficial do Firebase em português. A API também limita a espera da validação do token Firebase a dez segundos, evitando solicitações presas quando o provedor estiver indisponível. O Android usa `versionCode 12`, `versionName 2.1.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.1.0`.

### 38.9 Versão 2.2.0

A versão 2.2.0 centraliza a identidade visual em tokens semânticos e aplica uma nova paleta aos modos claro e escuro. O modo claro usa fundo `#F5F7F6`, superfícies `#FFFFFF`, texto `#17211D`, texto secundário `#738079`, bordas `#E7EBE8`, cor principal `#079668`, hover `#057955`, destaque `#E5F6EF` e sombra `0 12px 35px #1A36200D`. O modo escuro usa fundo `#101820`, superfícies `#19242E`, texto `#F2F7FA`, texto secundário `#AEBCC7`, bordas `#334552`, cor principal `#48D9A6`, hover `#2ABD87`, destaque `#173A34` e sombra `0 14px 36px #03080E45`.

Formulários, menus, abas, cartões, tabelas, tooltips, badges e modais consomem os mesmos tokens. O seletor mantém a escolha do usuário no armazenamento local; sem preferência gravada, o aplicativo acompanha o tema do sistema, inclusive quando ele muda durante o uso. A cor da interface do navegador também acompanha o tema. O Android usa `versionCode 13`, `versionName 2.2.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.2.0`.

### 38.10 Versão 2.3.0

A versão 2.3.0 reduz o caminho crítico de abertura. As bibliotecas de PDF e Excel deixam de bloquear a inicialização e são carregadas somente quando o usuário solicita uma exportação, removendo aproximadamente 1,37 MB da carga inicial. Os scripts essenciais passam a ser baixados em paralelo com `defer`.

O aplicativo agora restaura imediatamente a sessão e os dados locais validados, exibe a interface e atualiza conta, registros e fila de sincronização em segundo plano. A configuração pública do Firebase é reutilizada do cache local e atualizada silenciosamente. O PWA usa a estratégia *stale-while-revalidate* para navegações: abre o conteúdo instalado imediatamente e busca uma versão nova sem bloquear a tela. Endpoints públicos de configuração e versão não abrem conexão desnecessária com o banco. O Android usa `versionCode 14`, `versionName 2.3.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.3.0`.

### 38.11 Versão 2.4.0

A versão 2.4.0 adiciona o botão **Zerar mês** à tela de registros. A ação considera o mês selecionado no painel, informa quantos lançamentos e depósitos em metas serão afetados e exige confirmação antes da exclusão. Ao confirmar, o sistema remove todos os ganhos e despesas datados naquele mês, remove os depósitos em metas do mesmo período e reabre automaticamente qualquer meta concluída que deixe de atingir o valor planejado.

Além da exclusão, o sistema grava um marco de reinício do saldo acumulado. Os lançamentos anteriores permanecem disponíveis no histórico, mas deixam de compor o saldo do mês zerado e dos meses seguintes. A operação é atômica no servidor e também pode entrar na fila offline como uma única ação idempotente. O Android usa `versionCode 15`, `versionName 2.4.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.4.0`.

### 38.12 Versão 2.5.0

A versão 2.5.0 torna mensal o histórico de metas concluídas. A tela de metas usa o mês selecionado no painel e mostra apenas as metas cuja conclusão ocorreu naquele período. Ao avançar para um novo mês, as metas concluídas anteriormente deixam de aparecer; para consultá-las novamente, o usuário seleciona o mês em que foram concluídas. Metas ainda ativas continuam visíveis independentemente do mês, preservando seu acompanhamento até a conclusão. O Android usa `versionCode 16`, `versionName 2.5.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.5.0`.

### 38.13 Versão 2.6.0

A versão 2.6.0 simplifica o painel inicial e elimina atalhos duplicados. Os quatro cartões que levavam a ganhos e despesas, metas, destino dos gastos e registros foram removidos, pois essas áreas já estão disponíveis na barra de navegação principal. O painel mantém somente o cartão em largura total **Baixar relatório — Excel**, que abre a seleção do período de exportação. O Android usa `versionCode 17`, `versionName 2.6.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.6.0`.

### 38.14 Versão 2.7.0

A versão 2.7.0 mantém o cabeçalho superior visível durante toda a rolagem. A barra com a identificação do sistema, instalação, tema e perfil usa posicionamento aderente, prioridade de empilhamento abaixo dos modais e a sombra do tema ativo. A navegação principal deixa de disputar a mesma posição no topo em telas maiores e continua fixa na parte inferior dos celulares. O Android usa `versionCode 18`, `versionName 2.7.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.7.0`.

### 38.15 Versão 2.7.1

A versão 2.7.1 corrige a adaptação visual da tela **Registros** ao modo escuro. O painel de registros, a navegação móvel, as linhas da tabela em celular, divisórias, etiquetas e botões de exclusão passam a consumir exclusivamente os tokens semânticos de superfície, borda e estado do tema. No modo escuro, o painel remove explicitamente o gradiente claro residual. O Android usa `versionCode 19`, `versionName 2.7.1`, e o cache PWA usa `planejamento-financeiro-pwa-v2.7.1`.

### 38.16 Versão 2.8.0

A versão 2.8.0 torna a lista da tela **Registros** compacta e expansível. Cada lançamento ocupa inicialmente uma única linha de 40 pixels — 38 pixels em celulares estreitos — exibindo apenas tipo, descrição, valor e indicador de expansão. Ao tocar ou acionar a linha pelo teclado, o item revela tipo, data, categoria, frequência, observações e o botão de exclusão; uma nova ativação recolhe os detalhes. O componente usa o elemento nativo `details`, preservando operação por toque e teclado sem JavaScript adicional de estado. O Android usa `versionCode 20`, `versionName 2.8.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.8.0`.

### 38.17 Versão 2.8.1

A versão 2.8.1 fixa integralmente a navegação inferior em telas de celular. A barra **Início, Registrar, Metas, Destino e Registros** passa a usar `bottom: 0`, sem cálculos com a altura dinâmica da tela ou transformações. Isso impede deslocamentos quando a barra do navegador aparece, o teclado virtual é fechado ou a altura útil do Android e do iPhone muda. A barra mantém a área segura inferior e prioridade de empilhamento acima do conteúdo e abaixo dos modais. O Android usa `versionCode 21`, `versionName 2.8.1`, e o cache PWA usa `planejamento-financeiro-pwa-v2.8.1`.

### 38.18 Versão 2.9.0

A versão 2.9.0 introduz uma linguagem de movimento leve e consistente. A troca entre **Início, Registrar, Metas, Destino e Registros** usa uma entrada curta com transparência e deslocamento vertical de oito pixels, evitando a sensação de corte ou piscada. Pop-ups de transação, meta, relatório, perfil e avisos recebem transição independente no fundo e no cartão. A expansão dos detalhes de um registro ganha uma entrada curta, os indicadores rotacionam suavemente e botões apresentam resposta tátil visual ao toque.

Todas as animações usam somente `opacity` e `transform`, propriedades que evitam recalcular o layout e preservam a fluidez em celulares modestos. Quando o sistema operacional está configurado para reduzir movimentos, as animações e transições decorativas são desativadas automaticamente. O Android usa `versionCode 22`, `versionName 2.9.0`, e o cache PWA usa `planejamento-financeiro-pwa-v2.9.0`.

### 38.19 Versão 3.0.0

A versão 3.0.0 estabelece o azul-grafite como identidade visual do Planejamento Financeiro. O tom `#101820`, antes restrito ao fundo do modo escuro, passa a identificar o aplicativo também no modo claro: cabeçalho, cor do navegador, tela inicial, botões principais, links, ícones ativos, seleções, indicadores positivos e ações de ganho abandonam o verde anterior. O PWA também declara `#101820` como `theme_color` e `background_color`.

No modo claro, a família da marca usa principal `#101820`, hover `#19242E`, destaque suave `#E8EEF2` e borda `#C5D2DC`. No modo escuro, componentes interativos usam azul-aço `#8FB8CD`, hover `#ACCBD9`, destaque `#203746` e borda `#46687A`, mantendo a mesma identidade azul-grafite com contraste acessível sobre o fundo `#101820`. Os tokens antigos de verde permanecem somente como aliases internos temporários da família da marca, evitando regressões nos componentes existentes; nenhuma cor verde anterior permanece na interface ativa. O Android usa `versionCode 23`, `versionName 3.0.0`, e o cache PWA usa `planejamento-financeiro-pwa-v3.0.0`.

### 38.20 Versão 3.1.0

A versão 3.1.0 adiciona o indicador **Gastos de hoje** logo abaixo da meta diária no painel inicial. O valor soma apenas os lançamentos do tipo despesa cuja data corresponde à data local vigente do aparelho, independentemente do mês selecionado no histórico, e é recalculado sempre que os dados são renderizados após criar, sincronizar ou excluir um registro.

O cartão usa os tokens semânticos de despesa nos modos claro e escuro, mantendo contraste e consistência com o restante da interface. O Android usa `versionCode 24`, `versionName 3.1.0`, e o cache PWA usa `planejamento-financeiro-pwa-v3.1.0`.

### 38.21 Versão 3.2.0

A versão 3.2.0 transforma o botão **Baixar** do cabeçalho em um seletor com duas alternativas explícitas. **Aplicativo Android** baixa o APK do Capacitor, enquanto **Aplicativo PWA** aciona a instalação oferecida pelo navegador ou exibe instruções específicas para Android, iPhone e computador quando o aviso automático não está disponível.

O menu pode ser fechado ao clicar fora ou pressionar `Esc`, informa seu estado com atributos de acessibilidade e desaparece quando o sistema já está aberto como aplicativo nativo ou PWA instalado. O Android usa `versionCode 25`, `versionName 3.2.0`, e o cache PWA usa `planejamento-financeiro-pwa-v3.2.0`.

### 38.22 Versão 3.2.1

A versão 3.2.1 melhora o fluxo de instalação do PWA no Android. O service worker passa a ser registrado assim que os scripts essenciais são avaliados, permitindo que o navegador reconheça mais cedo que o site é instalável. Ao escolher **Aplicativo PWA**, a interface aguarda por alguns segundos o evento nativo `beforeinstallprompt` e, assim que disponível, abre diretamente a confirmação de instalação do navegador.

Em navegadores Android que não oferecem o instalador PWA automático, o sistema explica a limitação e oferece **Abrir no Chrome**, usando o endereço atual para continuar a instalação no navegador compatível. O manifesto declara explicitamente preferência pela aplicação web. Por segurança do Android, a confirmação final em **Instalar** continua sendo feita pelo usuário. O Android usa `versionCode 26`, `versionName 3.2.1`, e o cache PWA usa `planejamento-financeiro-pwa-v3.2.1`.

### 38.23 Versão 3.2.2

A versão 3.2.2 separa visual e semanticamente o indicador **Gastos de hoje** do cartão **Meta diária de ganhos**. O total diário de despesas passa a ocupar um cartão independente logo abaixo da meta, preservando a proximidade das informações sem sugerir que os gastos façam parte do cálculo da meta de ganhos.

O cálculo permanece restrito às despesas da data vigente e continua sendo atualizado após alterações nos registros. O Android usa `versionCode 27`, `versionName 3.2.2`, e o cache PWA usa `planejamento-financeiro-pwa-v3.2.2`.

### 38.24 Versão 3.3.0

A versão 3.3.0 torna o cartão **Gastos de hoje** expansível. Ao tocar no resumo, o usuário visualiza todas as despesas cuja data corresponde ao dia vigente, ordenadas da mais recente para a mais antiga, com descrição, categoria e valor. Um novo toque recolhe a lista; a seta do cartão acompanha visualmente o estado aberto ou fechado.

Quando não existem despesas na data atual, a área expandida informa **Nenhuma despesa registrada hoje**. O total e a lista são recalculados juntos sempre que os dados da aplicação são renderizados. O Android usa `versionCode 28`, `versionName 3.3.0`, e o cache PWA usa `planejamento-financeiro-pwa-v3.3.0`.

### 38.25 Versão 3.3.1

A versão 3.3.1 reforça a permanência da sessão autenticada. O Firebase Auth passa a declarar explicitamente persistência local, fazendo com que a conta continue conectada após fechar o navegador, encerrar o PWA, colocar o Android em segundo plano ou reiniciar o aparelho. O encerramento normal da sessão permanece restrito ao botão **Sair da conta**; a exclusão da conta também remove a autenticação por ser uma ação definitiva solicitada pelo usuário.

As chamadas à API agora renovam o token Firebase e repetem uma vez a requisição quando recebem `401`. Se o serviço remoto de validação estiver indisponível ou demorar além do limite, o servidor responde `503`, sem confundir falha temporária de conexão com credencial inválida. Enquanto a conexão é recuperada, a interface preserva a conta aberta e usa os dados locais; alterações continuam protegidas na fila de sincronização. O Android usa `versionCode 29`, `versionName 3.3.1`, e o cache PWA usa `planejamento-financeiro-pwa-v3.3.1`.

### 38.26 Versão 3.4.0 — assistente financeiro por voz e texto

A versão 3.4.0 adiciona um assistente financeiro flutuante dentro da área autenticada. A interface aparece como uma bolha suspensa acima da navegação e abre um painel de conversa adaptado a computador, PWA e Android. O usuário pode digitar um pedido ou usar o botão de microfone, sempre com o idioma `pt-BR`. O Android Capacitor usa `@capgo/capacitor-speech-recognition` 8 e o reconhecedor nativo do sistema; navegador e PWA usam `SpeechRecognition` ou `webkitSpeechRecognition`. Quando o reconhecimento de voz não está disponível, o campo de texto continua funcionando normalmente.

O assistente reconhece e executa, após confirmação, as seguintes intenções:

- registrar ganho;
- registrar despesa;
- criar meta financeira;
- adicionar depósito a uma meta ativa;
- definir a meta diária de ganhos;
- mostrar o resumo de ganhos, despesas e resultado de hoje;
- mostrar o resumo do mês selecionado;
- navegar para Início, Registrar, Metas, Destino ou Registros.

O cliente envia somente o texto do comando, a data local e os nomes das metas ativas para `POST /api/assistant/interpret`. A rota exige o mesmo token Firebase das demais APIs e usa o binding `AI` do Cloudflare Workers. O modelo devolve JSON limitado por um schema com intenções e campos previamente autorizados. O servidor normaliza novamente a resposta, limita tamanhos, rejeita comandos maiores que 500 caracteres e nunca entrega à IA uma função de escrita no banco.

A execução ocorre exclusivamente no navegador depois da interpretação. Antes de criar um lançamento, uma meta, um depósito ou alterar a meta diária, o sistema abre a confirmação padrão contendo tipo, valor, descrição ou meta. Cancelar a confirmação não modifica o estado. Ações destrutivas, transferências, compras, empréstimos e decisões de investimento não fazem parte das intenções permitidas. Exclusões continuam disponíveis somente nas telas específicas e com suas próprias confirmações.

Quando não existe conexão ou o serviço de IA está indisponível, `10-assistant.js` ativa um interpretador local para frases comuns em português. Esse modo reconhece valores numéricos, ganhos, despesas, categorias frequentes, criação e depósito em metas, resumo e navegação. O salvamento reutiliza `createTransaction()`, `createSavingsGoal()`, `addSavingsDeposit()` e `saveSetting()`, portanto mantém UUIDs, prevenção de duplicidade, cache por usuário, feedback imediato e fila offline já existentes.

Os dados financeiros permanentes continuam no Neon. O Workers AI apenas interpreta um comando por solicitação e não recebe acesso ao PostgreSQL, ao Hyperdrive ou às funções de exclusão. Segundo a documentação do modelo usado no Workers AI, a inferência tem retenção zero de dados. O Android adiciona a permissão `RECORD_AUDIO`; o navegador ou WebView ainda solicita ao usuário a autorização de microfone no primeiro uso.

Os arquivos principais desta versão são `src/views/partials/assistant.html`, `public/css/assistant.css`, `public/js/10-assistant.js` e `scripts/test-assistant-contract.mjs`. O `wrangler.jsonc` declara `"ai": { "binding": "AI" }`, e o service worker inclui os novos recursos no shell offline. O Android usa `versionCode 30`, `versionName 3.4.0`, e o cache PWA usa `planejamento-financeiro-pwa-v3.4.0`.

### 38.27 Versão 3.4.1 — experiência móvel do PWA

A versão 3.4.1 corrige a escala visual do PWA em celulares. O viewport passa a considerar as áreas seguras do aparelho com `viewport-fit=cover`, e o modo móvel deixa de depender somente de uma largura máxima de 640 pixels: ele também é ativado em telas de até 760 pixels e em dispositivos de toque com ponteiro impreciso até 1024 pixels CSS. Isso impede que determinados PWAs e WebViews usem a composição compacta de computador no celular.

No modo móvel, o conteúdo ocupa toda a largura útil, com espaçamento lateral próprio de aplicativo e sem rolagem horizontal. A tipografia base passa a 17 pixels, campos usam pelo menos 48 pixels de altura e tamanho de fonte suficiente para evitar zoom automático no iPhone. Cartões, valores, botões, títulos, abas inferiores e ícones recebem dimensões maiores para leitura e toque. Modais de movimentação e perfil funcionam como painéis inferiores, respeitando as áreas seguras do Android e do iPhone. O painel do assistente também aumenta textos e controles no celular.

O Android usa `versionCode 31`, `versionName 3.4.1`, e o cache PWA usa `planejamento-financeiro-pwa-v3.4.1`. A troca do identificador do cache faz o service worker baixar o CSS corrigido e remover a versão visual anterior.

### 38.28 Versão 3.4.2 — foco visual no assistente

A versão 3.4.2 adiciona uma camada escura e levemente desfocada sobre toda a aplicação quando o assistente financeiro é aberto. Somente o painel de conversa e a bolha permanecem acima dessa camada, eliminando a disputa visual com cartões, cabeçalho e navegação. A rolagem da tela principal é bloqueada enquanto o assistente está ativo.

O painel passa a declarar `aria-modal="true"`. O usuário pode fechá-lo pelo botão X, pela tecla Escape, pela própria bolha ou tocando em qualquer área escurecida. A animação do fundo respeita a preferência do sistema por redução de movimento. O Android usa `versionCode 32`, `versionName 3.4.2`, e o cache PWA usa `planejamento-financeiro-pwa-v3.4.2`.

### 38.29 Versão 3.4.3 — teclado móvel e voz nativa

A versão 3.4.3 estabiliza o painel do assistente durante a abertura e o fechamento do teclado virtual. Em dispositivos de toque, o painel passa a ocupar a área visível informada por `VisualViewport`, mantendo oito pixels de margem e atualizando sua altura conforme o teclado aparece. Ele deixa de alternar entre ancoragem inferior e superior, o que elimina saltos bruscos e cortes nas mensagens. Com o teclado aberto, sugestões e texto auxiliar são ocultados temporariamente para preservar espaço para a conversa, a lista permanece rolada até a mensagem mais recente e a bolha deixa de disputar espaço com o campo.

O assistente não abre mais o teclado automaticamente ao tocar na bolha nem volta a abri-lo após enviar um comando no celular. O foco automático é mantido somente no computador. Mudanças de orientação e deslocamentos do viewport também recalculam a área do chat.

No Android Capacitor, o reconhecimento nativo passa a usar a janela de fala do próprio sistema operacional (`popup: true`) com a instrução **Fale seu comando financeiro**. Esse modo é mais compatível entre fabricantes do que a captura invisível do WebView e devolve o texto reconhecido diretamente ao assistente. O PWA continua usando a API de voz do navegador. O Android usa `versionCode 33`, `versionName 3.4.3`, e o cache PWA usa `planejamento-financeiro-pwa-v3.4.3`.

### 38.30 Hospedagem definitiva

A aplicação utiliza exclusivamente a Cloudflare Workers. Um rollback de versão pode ser feito com `wrangler rollback`; essa operação não altera nem copia os dados do Neon. Não existe configuração de hospedagem alternativa no repositório.

## 39. Resumo final

O Planejamento Financeiro é uma aplicação web autenticada, organizada por telas no servidor e por responsabilidades no navegador. O Firebase identifica as pessoas, o servidor Express valida cada requisição e o Neon preserva os dados financeiros. O projeto suporta controle mensal, médias, meta diária, categorias, metas com depósitos, histórico de conclusão, análises e relatórios.

Este arquivo deve ser atualizado sempre que uma funcionalidade, rota, tabela, variável de ambiente ou procedimento de implantação for alterado.
