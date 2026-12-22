# AFL Relatórios Fotográficos

Aplicação de relatórios com templates reutilizáveis, aprovação/reprovação item a item, motivo obrigatório nas reprovações e histórico completo de auditoria.

**Frontend e backend rodam no mesmo projeto Google Apps Script.** O React é compilado em `Index.html` mais partials com CSS, JavaScript e fontes embutidos, servidos pelo `HtmlService`. O frontend chama o backend diretamente com `google.script.run`, sem CORS, e os dados ficam no **Google Sheets**.

## Funcionalidades

- **Templates de relatório** com nome, categoria, descrição, seções e itens (obrigatórios ou não), com **tipo de evidência** por item — **Foto**, **Vídeo**, **Documento**, **Texto**, **Sim ou Não** ou **Quantidade** — e **quantidade mínima e máxima** (`0` = sem mínimo / sem limite) para os tipos de anexo/texto/quantidade.
- **Relatórios fotográficos gerados a partir de templates**, com cópia independente dos itens, **título gerado automaticamente** (template + cliente + AFL Code + OC + Site ID), edição posterior de título, responsável e observações.
- **Opção Microwave na criação**: ao marcar o check **Microwave**, são gerados automaticamente dois relatórios com os mesmos dados — um para a **Ponta A** e outro para a **Ponta B** —, com campos separados de **Site ID** e **END ID** para cada ponta e o campo **Chave do enlace** (sufixo no título e identificação na listagem, no detalhe e na exportação). O campo **END ID** também está disponível para relatórios normais, na criação, edição e exportações.
- **Identificação operacional** do relatório com **Cliente**, **AFL Code**, **OC** e **Site ID**, exibida na listagem e no detalhe.
- **Versionamento automático por revisão**: o relatório inicia na **Rev A** e cada reabertura gera a próxima revisão (**Rev B**, **Rev C**… até **Z**, depois **AA**, **AB**…), exibida na listagem, no detalhe, na página externa de exportação e nos arquivos exportados.
- **Três modos de visualização**: tabela, cartões e quadro Kanban, com preferência salva no navegador.
- **Filtros e classificação**: por status, com reprovações, busca textual e classificação por título, AFL Code, progresso, status ou atualização.
- **Tabela paginada** com 10, 15, 25 ou 50 relatórios por página e cabeçalhos ordenáveis.
- **Exportação ao concluir**: gera um ZIP (ou partes ZIP de até 40 MB para exportações grandes) com todos os anexos, `resumo.csv` e `checklist.json`, salvo no Drive, com uma **página externa de download** e link compartilhável.
- **Exportação em PDF**: botão **Exportar PDF** gera um PDF no modelo FAM (cabeçalho “Relatório Instalação” com OC, SiteID, END ID e Versão/Revisão, instruções e recomendações, itens numerados em grade de duas colunas com fotos/evidências) salvo no Drive, com link para download, disponível a qualquer momento.
- **Exportação em XLSX**: botão **Exportar XLSX** gera uma planilha no formato do modelo (cabeçalho, instruções, itens em duas colunas com fotos inseridas) salva no Drive, com link para download.
- **Página externa para o técnico em campo**: cada relatório tem um **único link externo fixo** (`?campo=<token>`), gerado automaticamente na criação do relatório e reutilizado em toda a sua vida (inclusive após reaberturas e novas revisões). O menu do relatório abre o link para copiar/compartilhar. Sem acessar o restante do sistema, o técnico informa o nome, vê os itens que aceitam arquivos (fotos, vídeos e documentos), tira fotos ou escolhe arquivos do celular/computador e envia direto para o Drive na pasta do item, respeitando tipo de evidência, quantidade máxima e limite de 20 MB por arquivo. O envio é bloqueado quando o relatório está concluído e cada arquivo entra no histórico como anexo do item.
- **Template padrão “Relatório de Microwave - Padrão”**: inclui as seções e os 92 itens numerados do modelo FAM (Informações Gerais, Fotos Antes da Instalação e Fotos Depois da Instalação), com evidência do tipo Foto (mínimo 1).
- **Aprovação e reprovação** de cada item; a reprovação exige um motivo e a aprovação exige respeitar a evidência mínima definida no template.
- **Evidências por tipo**: itens de foto aceitam apenas imagens, de vídeo apenas vídeos, de documento apenas arquivos (não foto/vídeo), de texto usam o campo de evidência textual (com mínimo/máximo em caracteres), de **Sim ou Não** exigem a escolha de uma resposta e de **Quantidade** aceitam um valor numérico (com mínimo/máximo opcionais de valor) antes da aprovação. O upload é bloqueado ao atingir o máximo definido.
- **Progresso visual** com contagem de aprovados, reprovados e pendentes.
- **Conclusão** somente quando todos os itens foram avaliados, com opção de reabrir.
- **Anexos por item e anexos gerais do relatório**: fotos, vídeos e arquivos armazenados no Google Drive, com upload por seletor ou **drag and drop**, pré-visualização de fotos com navegação, abertura, remoção e barra de progresso.
- **Histórico de auditoria** de todas as ações, incluindo uploads e remoções de anexos, com autor, data e detalhes.
- **Exportação do histórico em CSV**.
- **Modo demonstração** no desenvolvimento local, usando `localStorage`.

## Stack

| Camada | Tecnologia |
| --- | --- |
| UI | React 18, TypeScript, Vite 6 |
| Design system | `@carbon/react`, `@carbon/styles`, `@carbon/icons-react` |
| Tipografia | IBM Plex Sans e IBM Plex Mono (`@fontsource`, subconjunto Latin embutido) |
| Rotas | React Router (HashRouter) |
| Entrega | Google Apps Script `HtmlService` (Index + partials) |
| Comunicação | `google.script.run` |
| Persistência | Google Sheets |

> O Rollup está fixado na build WASM (`@rollup/wasm-node` via alias no `package.json`) para funcionar em máquinas Windows com políticas que bloqueiam módulos nativos, como o Smart App Control. Para usar a build nativa, remova o alias `rollup` e o bloco `overrides` e rode `npm install` novamente.

## Desenvolvimento local

Pré-requisitos: Node.js 20+ e npm.

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`. Fora do Apps Script a aplicação entra em **modo demonstração** com dois templates de exemplo, um relatório de release e histórico no `localStorage`.

Outros comandos:

```bash
npm run build       # TypeScript + build de produção em dist/index.html
npm run build:gas   # build + gera Index.html e partials em apps-script/
npm run preview     # serve o build localmente
```

## Publicando tudo no Google Apps Script

O backend está em [`apps-script/Code.gs`](apps-script/Code.gs), o manifesto em [`apps-script/appsscript.json`](apps-script/appsscript.json) e o frontend compilado é gerado em `apps-script/Index.html` e nos partials `AflStyles*.html` / `AflScripts*.html`. O `.clasp.json` já aponta para o projeto Apps Script existente e usa `apps-script` como `rootDir`.

### 1. Prepare a planilha e o projeto

Você pode usar um script **vinculado** a uma planilha (Extensões → Apps Script) ou um script **independente**.

- **Vinculado:** a planilha ativa é detectada automaticamente.
- **Independente sem `SPREADSHEET_ID`:** o script cria automaticamente uma planilha chamada **AFL Relatórios Fotográficos — Dados** na conta de quem executa, salva o ID em `SPREADSHEET_ID` e cria todas as abas.
- **Independente com planilha existente:** copie o ID (trecho entre `/d/` e `/edit` na URL) e defina a propriedade `SPREADSHEET_ID`.

O script cria automaticamente as abas `Templates`, `TemplateItems`, `Checklists`, `ChecklistItems`, `Attachments` e `History` na primeira requisição. Se a aba `Templates` estiver vazia, dois templates de exemplo são incluídos uma única vez.

### 2. Gere o frontend e envie tudo com clasp

```bash
npm install
npm run build:gas
npm install -g @google/clasp
clasp login
clasp push
```

`build:gas` gera `apps-script/Index.html` e partials `AflStyles*.html` / `AflScripts*.html` com React, Carbon, CSS, JavaScript e fontes IBM Plex embutidos. O total fica em torno de 1,7 MB, dividido em arquivos pequenos (o maior fica abaixo de 150 KB). Essa divisão é intencional: o `HtmlService` pode truncar arquivos HTML muito grandes. Não é necessário hospedar o frontend separadamente.

Também é possível usar:

```bash
npm run deploy:gas   # build:gas + clasp push
```

> Se o projeto existente não for o que você quer usar, rode `clasp create --type sheets --title "AFL Relatórios Fotográficos"` ou ajuste o `scriptId` em `.clasp.json`.

### 3. Autorize e prepare a planilha

Abra o projeto no editor do Apps Script e execute a função `setup()` uma vez. Isso autoriza os escopos de planilhas e Drive, cria a planilha automaticamente se necessário, cria as abas e insere os templates de exemplo. O ID fica salvo em `SPREADSHEET_ID`; o link da planilha aparece no log de execução e no `?action=health`.

> Se você já tinha publicado a versão anterior, rode `setup()` (ou `authorizeDrive()`) novamente para autorizar o novo escopo **Drive**, usado pelos anexos. Depois publique uma nova versão da implantação.

### 4. Implante como Web App

No editor: **Implantar → Nova implantação → Tipo: Aplicativo da Web**.

- **Executar como:** eu (`USER_DEPLOYING`)
- **Quem tem acesso:** qualquer pessoa com conta Google (`ANYONE`)

Abra a URL terminada em `/exec`. O Apps Script entrega o frontend React e o próprio app já chama o backend via `google.script.run`.

Após qualquer alteração no frontend ou backend:

```bash
npm run deploy:gas
```

E crie uma **nova versão** da implantação no Apps Script (ou use `clasp deploy`).

### Acesso e token

O controle de acesso principal é a configuração do Web App. Com `ANYONE`, só usuários autenticados no Google conseguem abrir o app; para restringir a um domínio, use `DOMAIN` no manifesto.

A propriedade `API_TOKEN` é opcional e protege apenas a **API HTTP direta** (`doPost` e ações de leitura via `?action=`). As chamadas normais do app via `google.script.run` não passam por token, pois já executam dentro do Web App autenticado.

| Propriedade | Obrigatória | Descrição |
| --- | --- | --- |
| `SPREADSHEET_ID` | Não | ID da planilha. Se omitido, o script cria uma automaticamente (ou usa a planilha vinculada). |
| `ATTACHMENTS_FOLDER_ID` | Não | Gerado automaticamente ao criar a pasta de anexos no Drive. |
| `API_TOKEN` | Não | Protege chamadas HTTP externas/diagnóstico. |

### Teste de diagnóstico

```bash
curl -L "SUA_URL/exec?action=health"
```

Retorna versão, nome/URL da planilha, se o Drive está autorizado (`driveAccess`) e se falta configuração. Sem `action`, a URL entrega o frontend.

### Desenvolvimento local contra o Apps Script (opcional)

O modo normal de produção não precisa de `.env`. Se quiser testar o Vite local contra um Web App já implantado, crie `.env`:

```bash
VITE_API_URL=https://script.google.com/macros/s/SEU_DEPLOYMENT_ID/exec
VITE_API_TOKEN=seu-token-se-configurado
```

Sem essas variáveis, o Vite local usa o modo demonstração.

## Como funciona

### Modelo de dados

| Aba | Conteúdo |
| --- | --- |
| `Templates` | `id`, `name`, `description`, `category`, `createdAt`, `updatedAt` |
| `TemplateItems` | `id`, `templateId`, `section`, `title`, `description`, `required`, `order`, `evidenceType`, `minCount`, `maxCount` |
| `Checklists` | `id`, `templateId`, `templateName`, `title`, `client`, `aflCode`, `oc`, `siteId`, `assignee`, `notes`, `status`, `createdAt`, `updatedAt`, `completedAt`, `revision`, `isMicrowave`, `end`, `endId`, `linkKey`, `fieldToken` |
| `ChecklistItems` | `id`, `checklistId`, `templateItemId`, `section`, `title`, `description`, `required`, `order`, `status`, `reason`, `reviewedBy`, `reviewedAt`, `evidenceType`, `minCount`, `maxCount` |
| `Attachments` | `id`, `checklistId`, `itemId` (vazio para anexos gerais), `fileName`, `mimeType`, `size`, `driveFileId`, `driveUrl`, `kind`, `createdAt`, `uploadedBy` |
| `Exports` | `token`, `checklistId`, `checklistTitle`, `fileName`, `driveFileId`, `driveUrl`, `downloadUrl`, `size`, `attachmentCount`, `itemCount`, `createdAt`, `summary` (JSON), `mode`, `partCount`, `parts` (JSON), `manifestFileId`, `exportFolderId` |
| `History` | `id`, `timestamp`, `actor`, `action`, `entityType`, `entityId`, `entityName`, `details` (JSON) |

Status de relatório: `em_andamento` ou `concluido`.
Status de item: `pendente`, `aprovado` ou `reprovado`.

### Decisões importantes

- Ao criar um relatório, os itens são **copiados** do template. Editar ou excluir o template depois **não altera** relatórios existentes.
- O tipo de evidência (`photo`, `video`, `document` ou `text`) e as quantidades mínima e máxima também são copiados para o relatório no momento da criação. `0` significa “não exigir mínimo” e “sem limite máximo”.
- Cada item aceita apenas o tipo de evidência configurado: foto (`image`), vídeo (`video`), documento (`file`) ou texto. O limite máximo é validado no frontend e no servidor; para itens de texto, mínimo e máximo são medidos em caracteres.
- A evidência mínima é validada ao aprovar o item e novamente ao concluir o relatório; itens aprovados sem a evidência mínima bloqueiam a conclusão.
- Planilhas antigas com as colunas `minPhotos`/`maxPhotos` são lidas com fallback automático para `minCount`/`maxCount` e assumem `evidenceType = photo` quando a coluna ainda não existe.
- Planilhas já existentes recebem automaticamente as colunas novas (`aflCode`, `oc`, `siteId`) na primeira requisição; os registros antigos ficam com esses campos vazios.
- Anexos são armazenados no Google Drive, na pasta **AFL Relatórios Fotográficos - Anexos**, com uma subpasta por relatório nomeada como **AFL Code - OC - Site ID - Nome do template**, uma subpasta por item (`01 - Título do item`) e uma subpasta **00 - Anexos do relatório** para arquivos gerais.
- Anexos gerais são gravados com `itemId` vazio e aparecem na seção **Anexos do relatório**, separados dos anexos de cada item.
- Anexos enviados antes dessa organização permanecem na pasta do relatório; novos uploads são gravados na subpasta do item.
- Ao exportar um relatório concluído, o ZIP é salvo na subpasta **Exportacoes** do relatório. Exportações de até 40 MB geram um único ZIP; acima disso, são divididas em partes ZIP de até 40 MB, somando no máximo **700 MB** de anexos.
- Cada exportação gera um arquivo/parte com data/hora, preservando links anteriores.
- O ZIP é compartilhado como **qualquer pessoa com o link** (com fallback para domínio), para que o link externo funcione fora da organização. Trate o link como público.
- Cada exportação gera um token salvo na aba `Exports`, usado pela página externa `?exportacao=<token>`.
- A página externa mostra o resumo do relatório, os itens e os botões de download do ZIP e abertura no Drive. Ela usa o mesmo acesso do Web App; se a implantação exigir login, os visitantes precisarão de uma conta Google.
- A exportação inclui os anexos dos itens, os anexos gerais do relatório na pasta `00 - Anexos do relatório`, `resumo.csv` e `checklist.json`. O limite é de **700 MB** de anexos por exportação, em partes de até 40 MB. A planilha guarda apenas os metadados.
- Fotos usam uma miniatura comprimida de até 160 px na listagem de anexos; a imagem original é carregada apenas no preview.
- Cada anexo de item pode ter no máximo **20 MB**; cada anexo geral do relatório pode ter no máximo **40 MB**. Fotos usam a miniatura do Drive, vídeos usam o player de pré-visualização do Drive e os demais arquivos abrem pelo link.
- Os anexos são compartilhados por link com o domínio (quando disponível) ou como “qualquer pessoa com o link” em contas pessoais. Ajuste isso conforme a política de segurança da sua organização.
- Excluir um relatório ou template remove os registros operacionais, mas **preserva o histórico**.
- A revisão (`revision`) começa em `A` na criação do relatório e é incrementada automaticamente ao reabrir o relatório; planilhas existentes assumem `A` para registros sem a coluna. O histórico registra a revisão anterior e a nova revisão em cada reabertura.
- O servidor valida todas as regras: motivo obrigatório na reprovação, avaliação de todos os itens antes da conclusão e bloqueio de edição após conclusão.
- As ações de escrita usam `LockService` para evitar condições de corrida entre usuários.
- O frontend é servido pelo `HtmlService` em partials e chama `apiRequest` no servidor via `google.script.run`; não há CORS nem URL de API no bundle de produção.
- O build remove os `@font-face` do CDN da IBM, mantém apenas WOFF2 e embute o IBM Plex Latin do `@fontsource`, deixando o app autossuficiente.

### Ações da API

As mesmas ações são usadas internamente pelo `google.script.run` e ficam disponíveis na API HTTP opcional via `POST` JSON `{ "action": "...", "token": "...", ... }`:

| Ação | Payload principal |
| --- | --- |
| `listTemplates` | — |
| `getTemplate` | `id` |
| `saveTemplate` | `template: { id?, name, description, category, items[] }` |
| `deleteTemplate` | `id` |
| `listChecklists` | — |
| `getChecklist` | `id` |
| `createChecklist` | `templateId`, `title`, `client`, `aflCode`, `oc`, `siteId`, `assignee`, `notes` |
| `updateChecklist` | `id`, `title`, `client`, `aflCode`, `oc`, `siteId`, `assignee`, `notes` |
| `reviewItem` | `checklistId`, `itemId`, `status`, `reason?` |
| `updateItemComment` | `checklistId`, `itemId`, `comment` |
| `uploadAttachment` | `checklistId`, `itemId`, `fileName`, `mimeType`, `size`, `dataBase64` |
| `deleteAttachment` | `checklistId`, `itemId`, `attachmentId` |
| `exportChecklist` | `id` |
| `getExport` | `token` |
| `getExportPart` | `token`, `part` |
| `createFieldLink` | `id`, `actor?` |
| `getFieldUpload` | `token` |
| `uploadFieldAttachment` | `token`, `itemId`, `fileName`, `mimeType`, `size`, `dataBase64`, `actor?` |
| `completeChecklist` | `id` |
| `reopenChecklist` | `id` |
| `deleteChecklist` | `id` |
| `listHistory` | `limit?` |

Ações de leitura também aceitam `GET` com query string (úteis para diagnóstico). A resposta é sempre `{ ok: true, data }` ou `{ ok: false, error }`.

### Eventos do histórico

- `template.created`, `template.updated`, `template.deleted`
- `checklist.created`, `checklist.updated`, `checklist.item_reviewed`, `checklist.attachment_added`, `checklist.attachment_removed`, `checklist.completed`, `checklist.exported`, `checklist.pdf_exported`, `checklist.xlsx_exported`, `checklist.field_link_created`, `checklist.reopened`, `checklist.deleted`

O autor é o nome configurado no ícone de usuário no cabeçalho. Ele fica salvo no navegador (`localStorage`) e é enviado em todas as escritas.

## Estrutura do projeto

```text
.
├── apps-script/
│   ├── Code.gs            # doGet, google.script.run, regras e acesso à planilha
│   ├── Index.html         # gerado por npm run build:gas (não versionado)
│   ├── AflStyles*.html    # partials de CSS gerados (não versionados)
│   ├── AflScripts*.html   # partials de JS gerados (não versionados)
│   └── appsscript.json    # manifesto + configuração de Web App
├── scripts/
│   └── build-gas.mjs      # divide o build em Index + partials do Apps Script
├── src/
│   ├── components/        # AppShell, modais, progresso, visualizações de checklist
│   ├── context/           # dados, notificações e identidade do usuário
│   ├── lib/               # clientes google.script.run/HTTP, mock e formatadores
│   ├── pages/             # checklists, detalhe, templates, editor, histórico
│   ├── types.ts
│   ├── styles.css
│   └── main.tsx
├── .clasp.json
├── .env.example
└── README.md
```

## Segurança e limitações

- O acesso é controlado pela implantação do Web App. Use **qualquer pessoa com conta Google** ou **domínio** para não expor a página anonimamente.
- A página externa de exportação usa o mesmo controle de acesso do Web App. Para downloads sem exigir login, seria necessário configurar uma implantação pública separada, com os devidos cuidados de segurança.
- A página de campo (`?campo=<token>`) também é servida pelo mesmo Web App. O token vai na query string (e não no hash `#/...`) e é injetado pelo `doGet` no HTML (`window.__AFL_BOOT__`), pois o Apps Script pode redirecionar/executar o app em um iframe sem repassar a URL original ao JavaScript; o formato antigo `#/campo/<token>` continua aceito. Se a implantação exigir conta Google, o técnico precisará estar autenticado; para acesso anônimo, publique uma implantação com acesso "qualquer pessoa" (inclusive sem login), ciente de que o token do link é a única credencial. O token só permite consultar a identificação do relatório, listar itens com anexos e enviar arquivos para os itens; não permite editar, avaliar, excluir nem baixar dados de outros relatórios. O envio é bloqueado quando o relatório está concluído.
- Os links de exportação usam tokens aleatórios; sem o token não é possível localizar a página.
- No build publicado no Apps Script não é necessário definir `VITE_API_URL` nem `VITE_API_TOKEN`; o app usa `google.script.run`. Evite embutir o token no bundle de produção.
- O nome do autor é declarado pelo próprio usuário no cabeçalho. O histórico registra esse valor, mas não verifica a identidade dele; trate-o como identificação operacional, não como assinatura digital.
- O Apps Script tem cotas de execução do Google; para uso interno de equipe, o volume típico é tranquilo.
- O app leva Carbon e fontes embutidos e é dividido em partials para evitar o limite prático do `HtmlService`. O carregamento inicial pode levar alguns segundos em conexões lentas.
- O escopo `drive` dá acesso aos arquivos que o app cria e gerencia. Mantenha a planilha e a pasta de anexos restritas aos usuários autorizados; o link dos arquivos é compartilhado pelo app.
- Anexos no modo demonstração ficam no `localStorage` e têm limite de 2 MB por arquivo.
- Downloads de CSV dependem das permissões do iframe do `HtmlService` no navegador. O restante do app não depende disso.

## Solução de problemas

| Sintoma | Causa provável |
| --- | --- |
| Página em branco ou mensagem “frontend ainda não foi publicado” | Rode `npm run build:gas`, depois `clasp push` e crie nova versão. |
| “Nenhuma planilha vinculada” | Versão antiga do backend. Rode `clasp push` e crie nova versão da implantação. |
| “Você não tem permissão para chamar DriveApp…” | O escopo Drive ainda não foi autorizado. Rode `authorizeDrive()` ou `setup()` no editor, aceite a permissão do Google Drive e publique uma nova versão. Confirme também que a implantação executa como **eu (deployer)**. Use `?action=health` e verifique `"driveAccess": true`. |
| Planilha não foi criada | Execute `setup()` no editor e autorize o escopo `spreadsheets`. Se houver um `SPREADSHEET_ID` inválido, remova a propriedade e rode `setup()` novamente. |
| “google.script.run não está disponível” | A página foi aberta fora do Apps Script; use a URL `/exec` ou o modo demonstração local. |
| Erro de autorização | Execute `setup()` no editor e aceite os escopos. |
| Dados não atualizam | Após `clasp push`, crie uma nova versão da implantação. |
| “Avalie todos os itens…” | Regra de negócio: todos os itens precisam estar aprovados ou reprovados. |
