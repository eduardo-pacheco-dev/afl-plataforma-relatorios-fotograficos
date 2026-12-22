/**
 * AFL Relatórios Fotográficos — frontend + API + persistência em Google Sheets
 *
 * Todo o aplicativo (React) é servido por este script via HtmlService.
 * O frontend chama o backend por google.script.run, sem CORS e sem
 * necessidade de VITE_API_URL em produção.
 *
 * Para atualizar a interface: npm run build:gas && clasp push
 * Depois crie uma nova versão da implantação do Web App.
 */

var VERSION = '1.13.0';

var SHEETS = {
  templates: 'Templates',
  templateItems: 'TemplateItems',
  checklists: 'Checklists',
  checklistItems: 'ChecklistItems',
  attachments: 'Attachments',
  exports: 'Exports',
  history: 'History',
};

var MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
var MAX_CHECKLIST_ATTACHMENT_BYTES = 40 * 1024 * 1024;
var MAX_EXPORT_BYTES = 700 * 1024 * 1024;
var MAX_EXPORT_PART_BYTES = 40 * 1024 * 1024;
var ATTACHMENTS_FOLDER_NAME = 'AFL Relatórios Fotográficos - Anexos';
var EXPORTS_FOLDER_NAME = 'Exportacoes';

var HEADERS = {
  Templates: ['id', 'name', 'description', 'category', 'createdAt', 'updatedAt'],
  TemplateItems: ['id', 'templateId', 'section', 'title', 'description', 'required', 'order', 'evidenceType', 'minCount', 'maxCount'],
  Checklists: [
    'id',
    'templateId',
    'templateName',
    'title',
    'client',
    'aflCode',
    'oc',
    'siteId',
    'assignee',
    'notes',
    'status',
    'createdAt',
    'updatedAt',
    'completedAt',
    'revision',
    'isMicrowave',
    'end',
    'endId',
    'linkKey',
    'fieldToken',
  ],
  ChecklistItems: [
    'id',
    'checklistId',
    'templateItemId',
    'section',
    'title',
    'description',
    'required',
    'order',
    'status',
    'reason',
    'comment',
    'reviewedBy',
    'reviewedAt',
    'evidenceType',
    'minCount',
    'maxCount',
  ],
  Attachments: [
    'id',
    'checklistId',
    'itemId',
    'fileName',
    'mimeType',
    'size',
    'driveFileId',
    'driveUrl',
    'kind',
    'createdAt',
    'uploadedBy',
  ],
  Exports: [
    'token',
    'checklistId',
    'checklistTitle',
    'fileName',
    'driveFileId',
    'driveUrl',
    'downloadUrl',
    'size',
    'attachmentCount',
    'itemCount',
    'createdAt',
    'summary',
    'mode',
    'partCount',
    'parts',
    'manifestFileId',
    'exportFolderId',
  ],
  History: ['id', 'timestamp', 'actor', 'action', 'entityType', 'entityId', 'entityName', 'details'],
};

/* ------------------------------------------------------------------ */
/* Entrada HTTP                                                        */
/* ------------------------------------------------------------------ */

function doGet(e) {
  var params = (e && e.parameter) || {};

  // Sem action: entrega o aplicativo React (build embutido em Index.html).
  if (!params.action) {
    return renderApp(params);
  }

  if (params.action === 'health') {
    var spreadsheetName = null;
    var spreadsheetUrl = null;
    var setupError = null;
    var driveAccess = false;
    var driveError = null;
    try {
      ensureSetup();
      var spreadsheet = getSpreadsheet();
      spreadsheetName = spreadsheet.getName();
      spreadsheetUrl = spreadsheet.getUrl();
    } catch (error) {
      setupError = errorMessage(error);
    }
    try {
      DriveApp.getRootFolder();
      driveAccess = true;
    } catch (error) {
      driveError = errorMessage(error);
    }
    var health = {
      status: spreadsheetName ? 'ok' : 'needs_setup',
      version: VERSION,
      tokenRequired: Boolean(getApiToken()),
      spreadsheet: spreadsheetName,
      spreadsheetUrl: spreadsheetUrl,
      driveAccess: driveAccess,
      driveError: driveError,
      setupError: setupError,
    };
    return jsonOut({ ok: true, data: health });
  }

  // Somente leituras são permitidas via GET (útil para testar no navegador).
  var readActions = [
    'listTemplates',
    'getTemplate',
    'listChecklists',
    'getChecklist',
    'listHistory',
    'getExport',
    'getFieldUpload',
  ];
  if (readActions.indexOf(params.action) === -1) {
    return jsonOut({ ok: false, error: 'Ação não permitida via GET. Use POST.' });
  }

  try {
    checkToken(params.token);
    ensureSetup();
    return jsonOut({ ok: true, data: handleAction(params) });
  } catch (error) {
    return jsonOut({ ok: false, error: errorMessage(error) });
  }
}

function doPost(e) {
  var payload = {};
  try {
    payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (error) {
    return jsonOut({ ok: false, error: 'Corpo da requisição não é um JSON válido.' });
  }

  try {
    checkToken(payload.token);
    ensureSetup();
    return jsonOut({ ok: true, data: handleAction(payload) });
  } catch (error) {
    return jsonOut({ ok: false, error: errorMessage(error) });
  }
}

/**
 * Entrega o frontend compilado (npm run build:gas) como página do Web App.
 */
function renderApp(params) {
  try {
    var requestParams = params || {};
    var boot = {
      campo: toText(requestParams.campo),
      exportacao: toText(requestParams.exportacao),
    };
    var template = HtmlService.createTemplateFromFile('Index');
    template.bootJson = JSON.stringify(boot).replace(/</g, '\\u003c');
    return template
      .evaluate()
      .setTitle('AFL Relatórios Fotográficos')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (error) {
    return HtmlService.createHtmlOutput(
      '<h1>AFL Relatórios Fotográficos</h1>' +
        '<p>O frontend ainda não foi publicado. Execute <code>npm run build:gas</code> e ' +
        '<code>clasp push</code>, depois crie uma nova versão da implantação.</p>' +
        '<pre>' +
        errorMessage(error) +
        '</pre>',
    );
  }
}

/**
 * Inclui partials gerados pelo build-gas dentro do Index.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Ponto de entrada chamado pelo frontend via google.script.run.
 */
function apiRequest(payload) {
  try {
    ensureSetup();
    var request = payload || {};
    if (!request.action) throw new Error('Ação não informada.');
    return { ok: true, data: handleAction(request) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

function handleAction(payload) {
  var action = String(payload.action || '');
  switch (action) {
    case 'listTemplates':
      return listTemplates();
    case 'getTemplate':
      return getTemplateById(String(payload.id || ''));
    case 'saveTemplate':
      return saveTemplate(payload);
    case 'deleteTemplate':
      return deleteTemplate(payload);
    case 'listChecklists':
      return listChecklists();
    case 'getChecklist':
      return getChecklistById(String(payload.id || ''));
    case 'createChecklist':
      return createChecklist(payload);
    case 'updateChecklist':
      return updateChecklist(payload);
    case 'reviewItem':
      return reviewItem(payload);
    case 'updateItemComment':
      return updateItemComment(payload);
    case 'uploadAttachment':
      return uploadAttachment(payload);
    case 'deleteAttachment':
      return deleteAttachment(payload);
    case 'exportChecklist':
      return exportChecklist(payload);
    case 'exportChecklistPdf':
      return exportChecklistPdf(payload);
    case 'getExport':
      return getExportByToken(payload);
    case 'getExportPart':
      return getExportPart(payload);
    case 'createFieldLink':
      return createFieldLink(payload);
    case 'getFieldUpload':
      return getFieldUploadByToken(payload);
    case 'uploadFieldAttachment':
      return uploadFieldAttachment(payload);
    case 'completeChecklist':
      return completeChecklist(payload);
    case 'reopenChecklist':
      return reopenChecklist(payload);
    case 'deleteChecklist':
      return deleteChecklist(payload);
    case 'listHistory':
      return listHistory(payload.limit);
    default:
      throw new Error('Ação desconhecida: ' + action);
  }
}

function jsonOut(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function errorMessage(error) {
  return error && error.message ? error.message : String(error);
}

function getApiToken() {
  return PropertiesService.getScriptProperties().getProperty('API_TOKEN');
}

function checkToken(token) {
  var expected = getApiToken();
  if (expected && String(token || '') !== expected) {
    throw new Error('Não autorizado: token inválido ou ausente.');
  }
}

/* ------------------------------------------------------------------ */
/* Setup / schema                                                      */
/* ------------------------------------------------------------------ */

/**
 * Execute manualmente no editor do Apps Script para preparar a planilha.
 */
function setup() {
  ensureSetup();
  var spreadsheet = getSpreadsheet();
  var attachmentsFolder = getAttachmentsRootFolder();
  var result =
    'Planilha preparada: ' +
    spreadsheet.getName() +
    ' — ' +
    spreadsheet.getUrl() +
    ' | Pasta de anexos: ' +
    attachmentsFolder.getName() +
    ' — ' +
    attachmentsFolder.getUrl();
  Logger.log(result);
  return result;
}

/**
 * Execute no editor para autorizar o acesso ao Google Drive dos anexos.
 */
function authorizeDrive() {
  var folder = getAttachmentsRootFolder();
  var result = 'Pasta de anexos pronta: ' + folder.getName() + ' — ' + folder.getUrl();
  Logger.log(result);
  return result;
}

function ensureSetup() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    Object.keys(HEADERS).forEach(function (name) {
      ensureSheet(name, HEADERS[name]);
    });

    // O seed roda uma única vez. Assim, apagar todos os templates não recria exemplos.
    var properties = PropertiesService.getScriptProperties();
    if (properties.getProperty('SEEDED') !== 'true') {
      seedIfEmpty();
      properties.setProperty('SEEDED', 'true');
    }
    if (properties.getProperty('SEEDED_MICROWAVE_V1') !== 'true') {
      seedMicrowaveTemplate();
      properties.setProperty('SEEDED_MICROWAVE_V1', 'true');
    }
  } finally {
    lock.releaseLock();
  }
}

function getSpreadsheet() {
  var properties = PropertiesService.getScriptProperties();
  var spreadsheetId = properties.getProperty('SPREADSHEET_ID');

  if (spreadsheetId) {
    return SpreadsheetApp.openById(spreadsheetId);
  }

  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }

  // Script independente sem planilha configurada: cria uma automaticamente.
  try {
    var created = SpreadsheetApp.create('AFL Relatórios Fotográficos — Dados');
    var defaultSheet = created.getSheetByName('Sheet1');
    if (defaultSheet) {
      created.deleteSheet(defaultSheet);
    }
    properties.setProperty('SPREADSHEET_ID', created.getId());
    Logger.log('Planilha criada automaticamente: ' + created.getUrl());
    return created;
  } catch (error) {
    throw new Error(
      'Não foi possível criar a planilha automaticamente. Abra o editor do Apps Script, ' +
        'execute setup() e autorize o acesso. Detalhe: ' +
        errorMessage(error),
    );
  }
}

function ensureSheet(name, headers) {
  var spreadsheet = getSpreadsheet();
  var sheet = spreadsheet.getSheetByName(name);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet
      .getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#f4f4f4')
      .setFontFamily('IBM Plex Sans')
      .setFontSize(10);
    sheet.autoResizeColumns(1, headers.length);
    return sheet;
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }

  // Migração aditiva: planilhas antigas recebem as colunas novas no final.
  var lastColumn = sheet.getLastColumn();
  var currentHeaders =
    lastColumn > 0
      ? sheet
          .getRange(1, 1, 1, lastColumn)
          .getValues()[0]
          .map(function (header) {
            return String(header);
          })
      : [];
  var missingHeaders = headers.filter(function (header) {
    return currentHeaders.indexOf(header) === -1;
  });

  if (missingHeaders.length > 0) {
    var startColumn = currentHeaders.length + 1;
    sheet.getRange(1, startColumn, 1, missingHeaders.length).setValues([missingHeaders]);
    sheet
      .getRange(1, startColumn, 1, missingHeaders.length)
      .setFontWeight('bold')
      .setBackground('#f4f4f4')
      .setFontFamily('IBM Plex Sans')
      .setFontSize(10);
    sheet.autoResizeColumns(startColumn, missingHeaders.length);
  }

  return sheet;
}

var MICROWAVE_SEED_TEMPLATE_ID = 'tpl-seed-microwave';

var MICROWAVE_SEED_SECTIONS = [
  {
    section: 'Informações Gerais',
    titles:
      '1.1 Placa do Site|1.2 Entrada do Site - Panorâmica|1.3.1 Área do Site|1.3.2 Área do Site|1.3.3 Área do Site|1.3.4 Área do Site|' +
      '1.4 Gab Utiliz Aberto|1.5 IDU|1.6.RÉGUA DID|1.7 Alimentação da IDU|1.8 Disjuntor Via A - Capacidade|1.8.1 Disjuntor Via A - Etiqueta|' +
      '1.9 Disjuntor Via B - Capacidade|1.9.1 Disjuntor Via B - Etiqueta|1.10 Etiqueta da IDU|1.11 Etiqueta ZTE da IDU|' +
      '1.12 Id dos Tributários na IDU|1.13 Foto da PDU|1.14 Alarmes externos|1.14.1 Alarmes externos - Complementar 01|1.15 Cabo NMGT|' +
      '1.16 ID dos cabos FI na IDU|1.16.1 ID dos cabos FI na IDU - Complementar 01|1.17 Proteção IDU|1.18 Aterramento da IDU (barra)|' +
      '1.19 Foto do aterramento da IDU|1.20.Id dos Cabos FI (Indoor) (Com anilhas na direção do enlace)|' +
      '1.20.1.Id dos Cabos FI (Indoor) (Com anilhas na direção do enlace)- Complementar 01|' +
      '1.20.2.Id dos Cabos FI (Indoor) (Com anilhas na direção do enlace)- Complementar 02|1.21.Id cabos FI (Outdoor) (Com anilhas com direção do enlace)|' +
      '1.21.1.Id cabos FI (Outdoor) (Com anilhas com direção do enlace) - Complementar 01|' +
      '1.21.2.Id cabos FI (Outdoor) (Com anilhas com direção do enlace) - Complementar 02|1.22.Foto do crachá da IDU legível|' +
      '1.23.Entrada do cabo de FI no Gabinete|1.24 Aterramento dos cabos FI e foto do aterramento na placa da torre|' +
      '1.24.1 Aterramento dos cabos FI e foto do aterramento na placa da torre - Complementar 01|' +
      '1.25 Esteiramento Horizontal (Evidenciar fixação com FEEDER CLAMP)|1.25.1 Esteiramento Horizontal (Evidenciar fixação com FEEDER CLAMP) - Complementar|' +
      '1.26 Esteiramento Vertical (Evidenciar fixação com FEEDER CLAMP)|1.26.1 Esteiramento Vertical (Evidenciar fixação com FEEDER CLAMP) - Complementar|' +
      '1.27.Antena Instalada|1.27.1 Antena Instalada - Complementar 01|1.28 Antena + barra Azimute|1.29 ODU Instalada|' +
      '1.29.1 ODU Instalada - Complementar 01|1.29.2 ODU Instalada - Complementar 02|1.30 Proteção ODU|1.31 Etiqueta Anatel e da Antena|' +
      '1.31.1.Etiqueta Anatel e da Antena - Complementar|1.32.Etiqueta ODU|1.32.1. Etiqueta ODU - Complementar 01|1.32.2. Etiqueta ODU - Complementar 02|' +
      '1.32.3.Etiqueta ODU - Complementar 03|1.33 Aterramento da ODU|1.33.1 Aterramento da ODU - Complementar 01|1.33.2 Aterramento da ODU - Complementar 02|' +
      '1.33.3.Aterramento da ODU - Complementar 03|1.34 Isolamento do cabo FI|1.34.1 Isolamento do cabo FI - Complementar 01|1.34.2 Isolamento do cabo FI - Complementar 02|' +
      '1.34.3 Isolamento do cabo FI - Complementar 03|1.35 Acoplador|1.35.1 Acoplador - Complementar 01|1.36 Etiqueta do Acoplador e/ou híbrida|' +
      '1.36.1 Etiqueta do Acoplador e/ou híbrida - Complementar|1.37 Cabo Flex na híbrida e na antena|1.37.1.Cabo Flex na híbrida e na antena - Complementar 01|' +
      '1.37.2.Cabo Flex na híbrida e na antena - Complementar 02|1.37.3.Cabo Flex na híbrida e na antena - Complementar 03|1.38.Gab Utiliz Fechado|' +
      '1.39.Número de série equipamento|1.39.1 Número de série equipamento|1.39.2 Número de série equipamento|1.39.3 Número de série equipamento|' +
      '1.39.4 Número de série equipamento|1.39.5 Número de série equipamento|1.39.6 Número de série equipamento|1.39.7 Número de série equipamento',
  },
  {
    section: 'Fotos Antes da Instalação',
    titles:
      'Fotos à partir do solo evidenciando o sistema irradiante (Contra Visada - SEM ZOOM) - Antes da instalação|Foto complementar - Antes da instalação|' +
      'Fotos à partir do solo evidenciando o sistema irradiante (Contra Visada - COM ZOOM) - Antes da instalação|Foto complementar - Antes da instalação',
  },
  {
    section: 'Fotos Depois da Instalação',
    titles:
      'Fotos à partir do solo evidenciando o sistema irradiante (Contra Visada - COM ZOOM) - Depois da instalação|Foto Complementar - Depois da instalação|' +
      'Foto mostrando a trena indicando a faixa de altura onde a antena está instalada|Foto evidenciando a limpeza do Site|Foto evidenciando a limpeza do site|' +
      'Foto evidenciando a limpeza do site|Foto lixo/equipamento - fora responsabilidade vendor|Foto lixo/equipamento - fora responsabilidade vendor|' +
      'Foto lixo/equipamento - fora responsabilidade vendor|Foto lixo/equipamento - fora responsabilidade vendor',
  },
];

function seedMicrowaveTemplate() {
  var existing = readObjects(SHEETS.templates);
  var exists = existing.some(function (template) {
    return toText(template.id) === MICROWAVE_SEED_TEMPLATE_ID || toText(template.name) === 'Relatório de Microwave - Padrão';
  });
  if (exists) return;

  var now = nowIso();
  appendRecord(SHEETS.templates, {
    id: MICROWAVE_SEED_TEMPLATE_ID,
    name: 'Relatório de Microwave - Padrão',
    description: 'Modelo FAM de instalação com Ponta A e Ponta B, itens numerados e fotos em duas colunas.',
    category: 'Instalação',
    createdAt: now,
    updatedAt: now,
  });

  var order = 0;
  MICROWAVE_SEED_SECTIONS.forEach(function (group) {
    group.titles.split('|').forEach(function (title) {
      appendRecord(SHEETS.templateItems, {
        id: uid(),
        templateId: MICROWAVE_SEED_TEMPLATE_ID,
        section: group.section,
        title: title,
        description: '',
        required: true,
        order: order,
        evidenceType: 'photo',
        minCount: 1,
        maxCount: 0,
      });
      order += 1;
    });
  });

  logHistory('Sistema', 'template.created', 'template', MICROWAVE_SEED_TEMPLATE_ID, 'Relatório de Microwave - Padrão', {
    itemCount: order,
    seeded: true,
  });
}

function seedIfEmpty() {
  var existing = readObjects(SHEETS.templates);
  if (existing.length > 0) return;

  var now = nowIso();
  var templates = [
    {
      id: 'tpl-seed-documentacao',
      name: 'Publicação de documentação',
      description: 'Valida conteúdo, revisão e publicação de uma página ou seção de documentação.',
      category: 'Documentação',
      items: [
        ['Conteúdo', 'Sumário e links internos revisados', 'Todos os links do sumário apontam para as páginas corretas e não há âncoras quebradas.', true],
        ['Conteúdo', 'Exemplos de código testados', 'Os snippets foram executados na versão atual e os resultados exibidos conferem.', true],
        ['Conteúdo', 'Changelog atualizado', 'A página de changelog contém as mudanças desta versão, com links para os PRs.', false],
        ['Revisão', 'Revisão técnica concluída', 'Outra pessoa do time revisou os detalhes técnicos e aprovou o conteúdo.', true],
        ['Revisão', 'Ortografia e gramática revisadas', 'Texto revisado com apoio de corretor e sem erros de digitação conhecidos.', false],
        ['Publicação', 'Build da documentação sem erros', 'O pipeline de build concluiu com sucesso e sem warnings bloqueantes.', true],
        ['Publicação', 'Página publicada e acessível', 'A página responde em produção e o menu de navegação aponta para ela.', true],
        ['Publicação', 'Link compartilhado nos canais internos', 'Divulgação feita no canal de produto e no canal de engenharia.', false],
      ],
    },
    {
      id: 'tpl-seed-release',
      name: 'Homologação de release',
      description: 'Relatório de qualidade, segurança e deploy para liberar uma nova versão.',
      category: 'Qualidade',
      items: [
        ['Qualidade', 'Testes de regressão executados', 'Suíte de regressão executada no ambiente de homologação com resultado verde.', true],
        ['Qualidade', 'Critérios de aceite validados', 'Cada história do release teve os critérios de aceite conferidos pelo responsável.', true],
        ['Qualidade', 'Defeitos críticos zerados', 'Não há bugs de severidade crítica ou alta abertos para esta versão.', true],
        ['Segurança', 'Dependências sem vulnerabilidades críticas', 'Relatório de análise de dependências revisado; nenhuma vulnerabilidade crítica pendente.', true],
        ['Segurança', 'Permissões e acessos revisados', 'Novos endpoints e recursos possuem as permissões corretas e seguem o menor privilégio.', false],
        ['Deploy', 'Backup realizado', 'Backup do banco e dos artefatos concluído antes da janela de deploy.', true],
        ['Deploy', 'Plano de rollback definido', 'Responsável, comandos e critérios de acionamento do rollback documentados.', true],
        ['Deploy', 'Monitoramento ativo após deploy', 'Dashboards e alertas acompanhados por 30 minutos após a publicação.', true],
      ],
    },
  ];

  templates.forEach(function (template) {
    appendRecord(SHEETS.templates, {
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
      createdAt: now,
      updatedAt: now,
    });

    template.items.forEach(function (item, index) {
      appendRecord(SHEETS.templateItems, {
        id: uid(),
        templateId: template.id,
        section: item[0],
        title: item[1],
        description: item[2],
        required: item[3],
        order: index,
        evidenceType: 'photo',
        minCount: 0,
        maxCount: 0,
      });
    });

    logHistory('Sistema', 'template.created', 'template', template.id, template.name, {
      itemCount: template.items.length,
      seeded: true,
    });
  });
}

/* ------------------------------------------------------------------ */
/* Helpers de planilha                                                 */
/* ------------------------------------------------------------------ */

function withLock(callback) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function normalizeCell(value) {
  if (value instanceof Date) return value.toISOString();
  if (value === null || value === undefined) return '';
  return value;
}

function toText(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function toBool(value) {
  return value === true || String(value).toLowerCase() === 'true';
}

function toNumber(value, fallback) {
  var number = Number(value);
  return isNaN(number) ? fallback : number;
}

function nowIso() {
  return new Date().toISOString();
}

function uid() {
  return Utilities.getUuid();
}

function actorName(actor) {
  return toText(actor) || 'Sistema';
}

function readObjects(sheetName) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastColumn = sheet.getLastColumn();
  if (lastRow < 2 || lastColumn < 1) return [];

  var values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
  var headers = values[0].map(function (header) {
    return String(header);
  });

  var result = [];
  for (var rowIndex = 1; rowIndex < values.length; rowIndex++) {
    var row = values[rowIndex];
    if (!row.some(function (cell) { return cell !== '' && cell !== null; })) continue;
    var record = {};
    headers.forEach(function (header, columnIndex) {
      if (header) record[header] = normalizeCell(row[columnIndex]);
    });
    result.push(record);
  }
  return result;
}

function getSheetHeaders(sheetName) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var lastColumn = sheet.getLastColumn();
  if (lastColumn === 0) return HEADERS[sheetName];
  return sheet
    .getRange(1, 1, 1, lastColumn)
    .getValues()[0]
    .map(function (header) {
      return String(header);
    })
    .filter(function (header) {
      return header !== '';
    });
}

function formatCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value;
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

function appendRecord(sheetName, record) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var headers = getSheetHeaders(sheetName);
  var row = headers.map(function (header) {
    return formatCell(record[header]);
  });
  sheet.appendRow(row);
}

function updateRecord(sheetName, id, patch) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var headers = getSheetHeaders(sheetName);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (var index = 0; index < values.length; index++) {
    if (String(values[index][0]) !== String(id)) continue;
    headers.forEach(function (header, columnIndex) {
      if (Object.prototype.hasOwnProperty.call(patch, header)) {
        values[index][columnIndex] = formatCell(patch[header]);
      }
    });
    sheet.getRange(index + 2, 1, 1, headers.length).setValues([values[index]]);
    return true;
  }
  return false;
}

function deleteWhere(sheetName, predicate) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var headers = getSheetHeaders(sheetName);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var values = sheet.getRange(1, 1, lastRow, headers.length).getValues();
  var headerRow = values[0];
  var kept = values.slice(1).filter(function (row) {
    var record = {};
    headers.forEach(function (header, index) {
      record[header] = normalizeCell(row[index]);
    });
    return !predicate(record);
  });

  sheet.clearContents();
  var output = [headerRow].concat(kept);
  sheet.getRange(1, 1, output.length, headers.length).setValues(output);
}

function logHistory(actor, action, entityType, entityId, entityName, details) {
  appendRecord(SHEETS.history, {
    id: uid(),
    timestamp: nowIso(),
    actor: actorName(actor),
    action: action,
    entityType: entityType,
    entityId: entityId,
    entityName: entityName,
    details: JSON.stringify(details || {}),
  });
}

/* ------------------------------------------------------------------ */
/* Mapeamento                                                          */
/* ------------------------------------------------------------------ */

function rowToTemplate(row) {
  return {
    id: toText(row.id),
    name: toText(row.name),
    description: toText(row.description),
    category: toText(row.category),
    createdAt: toText(row.createdAt),
    updatedAt: toText(row.updatedAt),
  };
}

function rowToTemplateItem(row) {
  return {
    id: toText(row.id),
    section: toText(row.section) || 'Geral',
    title: toText(row.title),
    description: toText(row.description),
    required: toBool(row.required),
    evidenceType: normalizeEvidenceType(row.evidenceType),
    minCount: rowCount(row, 'minCount', 'minPhotos'),
    maxCount: rowCount(row, 'maxCount', 'maxPhotos'),
    order: toNumber(row.order, 0),
  };
}

function rowToChecklist(row) {
  return {
    id: toText(row.id),
    templateId: toText(row.templateId),
    templateName: toText(row.templateName),
    title: toText(row.title),
    client: toText(row.client),
    aflCode: toText(row.aflCode),
    oc: toText(row.oc),
    siteId: toText(row.siteId),
    assignee: toText(row.assignee),
    notes: toText(row.notes),
    status: toText(row.status) === 'concluido' ? 'concluido' : 'em_andamento',
    revision: normalizeRevision(row.revision),
    isMicrowave: toBool(row.isMicrowave),
    end: toText(row.end) === 'A' || toText(row.end) === 'B' ? toText(row.end) : '',
    endId: toText(row.endId),
    linkKey: toText(row.linkKey),
    createdAt: toText(row.createdAt),
    updatedAt: toText(row.updatedAt),
    completedAt: toText(row.completedAt),
    attachments: [],
  };
}

function normalizeRevision(value) {
  var letters = toText(value).toUpperCase().replace(/[^A-Z]/g, '');
  return letters || 'A';
}

function nextRevision(value) {
  var letters = normalizeRevision(value);
  var carry = 1;
  var result = '';
  for (var index = letters.length - 1; index >= 0; index -= 1) {
    var code = letters.charCodeAt(index) - 64 + carry;
    if (code > 26) {
      code -= 26;
      carry = 1;
    } else {
      carry = 0;
    }
    result = String.fromCharCode(64 + code) + result;
  }
  if (carry > 0) result = 'A' + result;
  return result;
}

function rowToChecklistItem(row) {
  var status = toText(row.status);
  if (['pendente', 'aprovado', 'reprovado'].indexOf(status) === -1) status = 'pendente';
  return {
    id: toText(row.id),
    templateItemId: toText(row.templateItemId),
    section: toText(row.section) || 'Geral',
    title: toText(row.title),
    description: toText(row.description),
    required: toBool(row.required),
    evidenceType: normalizeEvidenceType(row.evidenceType),
    minCount: rowCount(row, 'minCount', 'minPhotos'),
    maxCount: rowCount(row, 'maxCount', 'maxPhotos'),
    order: toNumber(row.order, 0),
    status: status,
    reason: toText(row.reason),
    comment: toText(row.comment),
    reviewedBy: toText(row.reviewedBy),
    reviewedAt: toText(row.reviewedAt),
    attachments: [],
  };
}

function rowToAttachment(row) {
  var kind = toText(row.kind);
  if (['image', 'video', 'file'].indexOf(kind) === -1) kind = 'file';
  return {
    id: toText(row.id),
    fileName: toText(row.fileName),
    mimeType: toText(row.mimeType) || 'application/octet-stream',
    size: toNumber(row.size, 0),
    driveFileId: toText(row.driveFileId),
    driveUrl: toText(row.driveUrl),
    kind: kind,
    createdAt: toText(row.createdAt),
    uploadedBy: toText(row.uploadedBy),
  };
}

function rowToHistory(row) {
  var details = {};
  try {
    details = row.details ? JSON.parse(String(row.details)) : {};
  } catch (error) {
    details = { raw: toText(row.details) };
  }
  return {
    id: toText(row.id),
    timestamp: toText(row.timestamp),
    actor: toText(row.actor) || 'Sistema',
    action: toText(row.action),
    entityType: toText(row.entityType) === 'template' ? 'template' : 'checklist',
    entityId: toText(row.entityId),
    entityName: toText(row.entityName),
    details: details,
  };
}

var EVIDENCE_TYPES = ['photo', 'video', 'document', 'text', 'yesno', 'quantity'];

var EVIDENCE_INFO = {
  photo: { label: 'Foto', singular: 'foto', plural: 'fotos', kind: 'image' },
  video: { label: 'Vídeo', singular: 'vídeo', plural: 'vídeos', kind: 'video' },
  document: { label: 'Documento', singular: 'documento', plural: 'documentos', kind: 'file' },
  text: { label: 'Texto', singular: 'caractere', plural: 'caracteres', kind: null },
  yesno: { label: 'Sim ou Não', singular: 'resposta', plural: 'respostas', kind: null },
  quantity: { label: 'Quantidade', singular: 'quantidade', plural: 'quantidades', kind: null },
};

function parseQuantity(value) {
  var trimmed = trimText(value);
  if (!trimmed) return { valid: true, value: '', number: null };
  var normalized = trimmed.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return { valid: false, value: '', number: null };
  var parsed = Number(normalized);
  if (!isFinite(parsed) || parsed < 0) return { valid: false, value: '', number: null };
  return { valid: true, value: String(parsed), number: parsed };
}

function normalizeYesNoAnswer(value) {
  var normalized = trimText(value).toLowerCase();
  if (normalized === 'sim' || normalized === 's' || normalized === 'yes' || normalized === 'true') {
    return 'sim';
  }
  if (normalized === 'nao' || normalized === 'não' || normalized === 'n' || normalized === 'no' || normalized === 'false') {
    return 'nao';
  }
  return '';
}

function normalizeEvidenceType(value) {
  var type = toText(value);
  return EVIDENCE_TYPES.indexOf(type) === -1 ? 'photo' : type;
}

function evidenceInfo(type) {
  return EVIDENCE_INFO[normalizeEvidenceType(type)];
}

function evidenceUnit(type, count) {
  var info = evidenceInfo(type);
  return count === 1 ? info.singular : info.plural;
}

function rowCount(row, primary, legacy) {
  var value = row[primary];
  if (value === undefined || value === null || value === '') value = row[legacy];
  return Math.max(0, Math.floor(toNumber(value, 0)));
}

function countEvidenceAttachments(attachments, type) {
  var kind = evidenceInfo(type).kind;
  if (!kind) return 0;
  return (attachments || []).filter(function (attachment) {
    return attachment.kind === kind;
  }).length;
}

function itemEvidenceCount(item) {
  var type = normalizeEvidenceType(item.evidenceType);
  if (type === 'text') return trimText(item.comment).length;
  if (type === 'yesno') return normalizeYesNoAnswer(item.comment) ? 1 : 0;
  if (type === 'quantity') {
    var quantity = parseQuantity(item.comment);
    return quantity.number === null ? 0 : quantity.number;
  }
  return countEvidenceAttachments(item.attachments, type);
}

function trimText(value) {
  return toText(value).replace(/^\s+|\s+$/g, '');
}

function evidenceRequirementError(item, action) {
  var type = normalizeEvidenceType(item.evidenceType);
  var info = evidenceInfo(type);
  var min = toNumber(item.minCount, 0);
  var max = toNumber(item.maxCount, 0);
  var count = itemEvidenceCount(item);
  var suffix = action === 'aprovar' ? 'para ser aprovado.' : 'para a conclusão do relatório.';
  var prefix = action === 'aprovar' ? 'Este item' : 'O item "' + toText(item.title) + '"';

  if (type === 'yesno' && count === 0) {
    return prefix + ' exige uma resposta Sim ou Não ' + suffix;
  }
  if (type === 'quantity') {
    var quantity = parseQuantity(item.comment);
    if (quantity.number === null) {
      return prefix + ' exige uma quantidade ' + suffix;
    }
    if (min > 0 && quantity.number < min) {
      return prefix + ' exige uma quantidade mínima de ' + min + ' ' + suffix;
    }
    if (max > 0 && quantity.number > max) {
      return prefix + ' permite uma quantidade máxima de ' + max + ' ' + suffix;
    }
    return null;
  }
  if (min > 0 && count < min) {
    return prefix + ' exige no mínimo ' + min + ' ' + (min === 1 ? info.singular : info.plural) + ' ' + suffix;
  }
  if (type === 'text' && max > 0 && count > max) {
    return prefix + ' permite no máximo ' + max + ' ' + (max === 1 ? info.singular : info.plural) + ' ' + suffix;
  }
  return null;
}

function sortByOrder(a, b) {
  return a.order - b.order;
}

function sortByUpdatedDesc(a, b) {
  return String(b.updatedAt).localeCompare(String(a.updatedAt));
}

function sortByTimestampDesc(a, b) {
  return String(b.timestamp).localeCompare(String(a.timestamp));
}

function sortByCreatedDesc(a, b) {
  return String(b.createdAt).localeCompare(String(a.createdAt));
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

function listTemplates() {
  var templateItems = readObjects(SHEETS.templateItems);
  return readObjects(SHEETS.templates)
    .map(rowToTemplate)
    .map(function (template) {
      template.items = templateItems
        .filter(function (item) {
          return toText(item.templateId) === template.id;
        })
        .map(rowToTemplateItem)
        .sort(sortByOrder);
      return template;
    })
    .sort(sortByUpdatedDesc);
}

function getTemplateById(id) {
  if (!id) throw new Error('Informe o id do template.');
  var templateRows = readObjects(SHEETS.templates);
  var row = templateRows.filter(function (item) {
    return toText(item.id) === id;
  })[0];
  if (!row) return null;

  var template = rowToTemplate(row);
  template.items = readObjects(SHEETS.templateItems)
    .filter(function (item) {
      return toText(item.templateId) === id;
    })
    .map(rowToTemplateItem)
    .sort(sortByOrder);
  return template;
}

function normalizeTemplateItems(items) {
  return (items || [])
    .map(function (item, index) {
      var evidenceType = normalizeEvidenceType(item.evidenceType);
      var normalizeLimit = function (value) {
        var parsed = Math.max(0, toNumber(value, 0));
        return evidenceType === 'quantity' ? parsed : Math.floor(parsed);
      };
      var minRaw = item.minCount !== undefined ? item.minCount : item.minPhotos;
      var maxRaw = item.maxCount !== undefined ? item.maxCount : item.maxPhotos;
      return {
        id: toText(item.id) || uid(),
        section: toText(item.section) || 'Geral',
        title: toText(item.title),
        description: toText(item.description),
        required: Boolean(item.required),
        evidenceType: evidenceType,
        minCount: normalizeLimit(minRaw),
        maxCount: normalizeLimit(maxRaw),
        order: index,
      };
    })
    .filter(function (item) {
      return item.title !== '';
    });
}

function saveTemplate(payload) {
  return withLock(function () {
    var input = payload.template || {};
    var name = toText(input.name);
    var items = normalizeTemplateItems(input.items);

    if (!name) throw new Error('Informe o nome do template.');
    if (items.length === 0) throw new Error('Adicione pelo menos um item ao template.');
    var invalidRange = items.filter(function (item) {
      return item.maxCount > 0 && item.minCount > item.maxCount;
    })[0];
    if (invalidRange) {
      throw new Error(
        'No item "' + invalidRange.title + '", a quantidade mínima não pode ser maior que a máxima.',
      );
    }

    var actor = actorName(payload.actor);
    var now = nowIso();
    var existing = input.id ? getTemplateById(toText(input.id)) : null;
    var id;

    if (input.id && !existing) throw new Error('Template não encontrado.');

    if (existing) {
      id = existing.id;
      updateRecord(SHEETS.templates, id, {
        name: name,
        description: toText(input.description),
        category: toText(input.category),
        updatedAt: now,
      });
      deleteWhere(SHEETS.templateItems, function (row) {
        return toText(row.templateId) === id;
      });
      logHistory(actor, 'template.updated', 'template', id, name, { itemCount: items.length });
    } else {
      id = uid();
      appendRecord(SHEETS.templates, {
        id: id,
        name: name,
        description: toText(input.description),
        category: toText(input.category),
        createdAt: now,
        updatedAt: now,
      });
      logHistory(actor, 'template.created', 'template', id, name, { itemCount: items.length });
    }

    items.forEach(function (item) {
      appendRecord(SHEETS.templateItems, {
        id: item.id,
        templateId: id,
        section: item.section,
        title: item.title,
        description: item.description,
        required: item.required,
        order: item.order,
        evidenceType: item.evidenceType,
        minCount: item.minCount,
        maxCount: item.maxCount,
      });
    });

    return getTemplateById(id);
  });
}

function deleteTemplate(payload) {
  return withLock(function () {
    var id = toText(payload.id);
    var template = getTemplateById(id);
    if (!template) throw new Error('Template não encontrado.');

    deleteWhere(SHEETS.templates, function (row) {
      return toText(row.id) === id;
    });
    deleteWhere(SHEETS.templateItems, function (row) {
      return toText(row.templateId) === id;
    });

    logHistory(actorName(payload.actor), 'template.deleted', 'template', id, template.name, {
      itemCount: template.items.length,
    });

    return { id: id };
  });
}

/* ------------------------------------------------------------------ */
/* Checklists                                                          */
/* ------------------------------------------------------------------ */

function listChecklists() {
  var checklistItems = readObjects(SHEETS.checklistItems);
  var attachmentRows = readObjects(SHEETS.attachments);
  return readObjects(SHEETS.checklists)
    .map(rowToChecklist)
    .map(function (checklist) {
      checklist.items = checklistItems
        .filter(function (item) {
          return toText(item.checklistId) === checklist.id;
        })
        .map(rowToChecklistItem)
        .map(function (item) {
          item.attachments = attachmentRows
            .filter(function (attachment) {
              return (
                toText(attachment.checklistId) === checklist.id &&
                toText(attachment.itemId) === item.id
              );
            })
            .map(rowToAttachment)
            .sort(sortByCreatedDesc);
          return item;
        })
        .sort(sortByOrder);
      checklist.attachments = attachmentRows
        .filter(function (attachment) {
          return (
            toText(attachment.checklistId) === checklist.id &&
            toText(attachment.itemId) === ''
          );
        })
        .map(rowToAttachment)
        .sort(sortByCreatedDesc);
      return checklist;
    })
    .sort(sortByUpdatedDesc);
}

function getChecklistById(id) {
  if (!id) throw new Error('Informe o id do relatório.');
  var row = readObjects(SHEETS.checklists).filter(function (item) {
    return toText(item.id) === id;
  })[0];
  if (!row) return null;

  var checklist = rowToChecklist(row);
  var attachmentRows = readObjects(SHEETS.attachments).filter(function (attachment) {
    return toText(attachment.checklistId) === id;
  });

  checklist.items = readObjects(SHEETS.checklistItems)
    .filter(function (item) {
      return toText(item.checklistId) === id;
    })
    .map(rowToChecklistItem)
    .map(function (item) {
      item.attachments = attachmentRows
        .filter(function (attachment) {
          return toText(attachment.itemId) === item.id;
        })
        .map(rowToAttachment)
        .sort(sortByCreatedDesc);
      return item;
    })
    .sort(sortByOrder);
  checklist.attachments = attachmentRows
    .filter(function (attachment) {
      return toText(attachment.itemId) === '';
    })
    .map(rowToAttachment)
    .sort(sortByCreatedDesc);
  return checklist;
}

function createChecklist(payload) {
  return withLock(function () {
    var template = getTemplateById(toText(payload.templateId));
    if (!template) throw new Error('Template não encontrado.');
    if (template.items.length === 0) throw new Error('O template não possui itens.');

    var title = toText(payload.title);
    if (!title) throw new Error('Informe o título do relatório.');

    var id = uid();
    var now = nowIso();
    var actor = actorName(payload.actor);
    var isMicrowave = Boolean(payload.microwave);
    var end = toText(payload.end) === 'A' || toText(payload.end) === 'B' ? toText(payload.end) : '';
    var endId = toText(payload.endId);
    var linkKey = isMicrowave ? toText(payload.linkKey) : '';

    appendRecord(SHEETS.checklists, {
      id: id,
      templateId: template.id,
      templateName: template.name,
      title: title,
      client: toText(payload.client),
      aflCode: toText(payload.aflCode),
      oc: toText(payload.oc),
      siteId: toText(payload.siteId),
      assignee: toText(payload.assignee),
      notes: toText(payload.notes),
      status: 'em_andamento',
      revision: 'A',
      isMicrowave: isMicrowave,
      end: end,
      endId: endId,
      linkKey: linkKey,
      fieldToken: uid().replace(/-/g, ''),
      createdAt: now,
      updatedAt: now,
      completedAt: '',
    });

    template.items.forEach(function (item) {
      appendRecord(SHEETS.checklistItems, {
        id: uid(),
        checklistId: id,
        templateItemId: item.id,
        section: item.section,
        title: item.title,
        description: item.description,
        required: item.required,
        evidenceType: item.evidenceType,
        minCount: item.minCount,
        maxCount: item.maxCount,
        order: item.order,
        status: 'pendente',
        reason: '',
        reviewedBy: '',
        reviewedAt: '',
      });
    });

    logHistory(actor, 'checklist.created', 'checklist', id, title, {
      templateName: template.name,
      itemCount: template.items.length,
      client: toText(payload.client),
      aflCode: toText(payload.aflCode),
      oc: toText(payload.oc),
      siteId: toText(payload.siteId),
      revision: 'A',
      isMicrowave: isMicrowave,
      end: end,
      endId: endId,
      linkKey: linkKey,
    });

    return getChecklistById(id);
  });
}

function updateChecklist(payload) {
  return withLock(function () {
    var id = toText(payload.id);
    var checklist = getChecklistById(id);
    if (!checklist) throw new Error('Relatório não encontrado.');

    var title = toText(payload.title);
    if (!title) throw new Error('Informe o título do relatório.');

    var updatePatch = {
      title: title,
      client: toText(payload.client),
      aflCode: toText(payload.aflCode),
      oc: toText(payload.oc),
      siteId: toText(payload.siteId),
      assignee: toText(payload.assignee),
      notes: toText(payload.notes),
      endId: toText(payload.endId),
      updatedAt: nowIso(),
    };
    if (checklist.isMicrowave && payload.linkKey !== undefined) {
      updatePatch.linkKey = toText(payload.linkKey);
    }
    updateRecord(SHEETS.checklists, id, updatePatch);

    logHistory(actorName(payload.actor), 'checklist.updated', 'checklist', id, title, {
      assignee: toText(payload.assignee),
      client: toText(payload.client),
      aflCode: toText(payload.aflCode),
      oc: toText(payload.oc),
      siteId: toText(payload.siteId),
    });

    return getChecklistById(id);
  });
}

function reviewItem(payload) {
  return withLock(function () {
    var checklistId = toText(payload.checklistId);
    var itemId = toText(payload.itemId);
    var status = toText(payload.status);
    var reason = toText(payload.reason);

    if (['aprovado', 'reprovado'].indexOf(status) === -1) {
      throw new Error('Status inválido. Use "aprovado" ou "reprovado".');
    }
    if (status === 'reprovado' && !reason) {
      throw new Error('Informe o motivo da reprovação.');
    }

    var checklist = getChecklistById(checklistId);
    if (!checklist) throw new Error('Relatório não encontrado.');
    if (checklist.status === 'concluido') {
      throw new Error('Reabra o relatório antes de avaliar itens.');
    }

    var item = checklist.items.filter(function (entry) {
      return entry.id === itemId;
    })[0];
    if (!item) throw new Error('Item não encontrado.');
    if (status === 'aprovado') {
      var evidenceError = evidenceRequirementError(item, 'aprovar');
      if (evidenceError) throw new Error(evidenceError);
    }

    var now = nowIso();
    var actor = actorName(payload.actor);

    updateRecord(SHEETS.checklistItems, itemId, {
      status: status,
      reason: status === 'reprovado' ? reason : '',
      reviewedBy: actor,
      reviewedAt: now,
    });
    updateRecord(SHEETS.checklists, checklistId, { updatedAt: now });

    logHistory(actor, 'checklist.item_reviewed', 'checklist', checklistId, checklist.title, {
      itemTitle: item.title,
      section: item.section,
      status: status,
      reason: status === 'reprovado' ? reason : '',
    });

    return getChecklistById(checklistId);
  });
}

function updateItemComment(payload) {
  return withLock(function () {
    var checklistId = toText(payload.checklistId);
    var itemId = toText(payload.itemId);
    var comment = toText(payload.comment);
    var actor = actorName(payload.actor);

    var checklist = getChecklistById(checklistId);
    if (!checklist) throw new Error('Relatório não encontrado.');

    var item = checklist.items.filter(function (entry) {
      return entry.id === itemId;
    })[0];
    if (!item) throw new Error('Item não encontrado.');
    if (normalizeEvidenceType(item.evidenceType) === 'yesno') {
      if (trimText(comment) && !normalizeYesNoAnswer(comment)) {
        throw new Error('Resposta inválida. Use Sim ou Não.');
      }
      comment = normalizeYesNoAnswer(comment);
    }
    if (normalizeEvidenceType(item.evidenceType) === 'quantity') {
      var quantity = parseQuantity(comment);
      if (!quantity.valid) {
        throw new Error('Informe uma quantidade numérica maior ou igual a zero.');
      }
      if (quantity.number !== null) {
        var minQuantity = toNumber(item.minCount, 0);
        var maxQuantity = toNumber(item.maxCount, 0);
        if (minQuantity > 0 && quantity.number < minQuantity) {
          throw new Error('A quantidade deve ser no mínimo ' + minQuantity + '.');
        }
        if (maxQuantity > 0 && quantity.number > maxQuantity) {
          throw new Error('A quantidade deve ser no máximo ' + maxQuantity + '.');
        }
      }
      comment = quantity.value;
    }
    if (
      normalizeEvidenceType(item.evidenceType) === 'text' &&
      toNumber(item.maxCount, 0) > 0 &&
      trimText(comment).length > toNumber(item.maxCount, 0)
    ) {
      throw new Error('Este item permite no máximo ' + toNumber(item.maxCount, 0) + ' caracteres.');
    }

    var now = nowIso();
    updateRecord(SHEETS.checklistItems, itemId, { comment: comment });
    updateRecord(SHEETS.checklists, checklistId, { updatedAt: now });

    logHistory(actor, 'checklist.item_commented', 'checklist', checklistId, checklist.title, {
      itemTitle: item.title,
      section: item.section,
      comment: comment,
    });

    return getChecklistById(checklistId);
  });
}

function uploadAttachment(payload) {
  var checklistId = toText(payload.checklistId);
  var itemId = toText(payload.itemId);
  var checklist = getChecklistById(checklistId);
  if (!checklist) throw new Error('Relatório não encontrado.');

  var item = null;
  if (itemId) {
    item = checklist.items.filter(function (entry) {
      return entry.id === itemId;
    })[0];
    if (!item) throw new Error('Item não encontrado.');
  }

  var base64 = String(payload.dataBase64 || '');
  var commaIndex = base64.indexOf(',');
  if (commaIndex !== -1) base64 = base64.slice(commaIndex + 1);
  if (!base64) throw new Error('Arquivo vazio ou inválido.');

  var declaredSize = toNumber(payload.size, 0);
  var maxBytes = item ? MAX_ATTACHMENT_BYTES : MAX_CHECKLIST_ATTACHMENT_BYTES;
  var maxLabel = item ? '20 MB' : '40 MB';
  if (declaredSize > maxBytes) {
    throw new Error('Cada anexo pode ter no máximo ' + maxLabel + '.');
  }

  var bytes;
  try {
    bytes = Utilities.base64Decode(base64);
  } catch (error) {
    throw new Error('Não foi possível decodificar o arquivo enviado.');
  }
  if (bytes.length === 0) throw new Error('Arquivo vazio ou inválido.');
  if (bytes.length > maxBytes) {
    throw new Error('Cada anexo pode ter no máximo ' + maxLabel + '.');
  }

  var fileName = sanitizeFileName(payload.fileName);
  var mimeType = toText(payload.mimeType) || 'application/octet-stream';
  var kind = attachmentKind(mimeType);
  if (item) {
    var itemEvidenceType = normalizeEvidenceType(item.evidenceType);
    var expectedKind = evidenceInfo(itemEvidenceType).kind;
    if (!expectedKind) {
      throw new Error('Este item não aceita anexos.');
    }
    if (kind !== expectedKind) {
      throw new Error('Este item aceita apenas ' + evidenceInfo(itemEvidenceType).plural + '.');
    }
    var maxCount = toNumber(item.maxCount, 0);
    if (maxCount > 0 && countEvidenceAttachments(item.attachments, itemEvidenceType) >= maxCount) {
      throw new Error(
        'Este item permite no máximo ' + maxCount + ' ' + evidenceUnit(itemEvidenceType, maxCount) + '.',
      );
    }
  }
  var actor = actorName(payload.actor);
  var now = nowIso();
  var folder;
  try {
    folder = item
      ? getItemAttachmentFolder(checklist, item)
      : getChecklistGeneralAttachmentsFolder(checklist);
  } catch (error) {
    throw driveAccessError(error);
  }

  var file;
  try {
    file = folder.createFile(Utilities.newBlob(bytes, mimeType, fileName));
    shareAttachment(file);
  } catch (error) {
    throw driveAccessError(error);
  }

  var attachment = {
    id: uid(),
    checklistId: checklistId,
    itemId: itemId,
    fileName: fileName,
    mimeType: mimeType,
    size: bytes.length,
    driveFileId: file.getId(),
    driveUrl: file.getUrl(),
    kind: kind,
    createdAt: now,
    uploadedBy: actor,
  };

  try {
    withLock(function () {
      if (itemId) {
        var fresh = getChecklistById(checklistId);
        var freshItem = fresh ? fresh.items.filter(function (entry) {
          return entry.id === itemId;
        })[0] : null;
        if (freshItem) {
          var freshType = normalizeEvidenceType(freshItem.evidenceType);
          var freshExpectedKind = evidenceInfo(freshType).kind;
          if (!freshExpectedKind) {
            throw new Error('Este item não aceita anexos.');
          }
          if (kind !== freshExpectedKind) {
            throw new Error('Este item aceita apenas ' + evidenceInfo(freshType).plural + '.');
          }
          var freshMax = toNumber(freshItem.maxCount, 0);
          if (freshMax > 0 && countEvidenceAttachments(freshItem.attachments, freshType) >= freshMax) {
            throw new Error(
              'Este item permite no máximo ' + freshMax + ' ' + evidenceUnit(freshType, freshMax) + '.',
            );
          }
        }
      }
      appendRecord(SHEETS.attachments, attachment);
      updateRecord(SHEETS.checklists, checklistId, { updatedAt: now });
      logHistory(actor, 'checklist.attachment_added', 'checklist', checklistId, checklist.title, {
        itemTitle: item ? item.title : 'Anexos do relatório',
        fileName: fileName,
        kind: kind,
        size: bytes.length,
      });
    });
  } catch (error) {
    try {
      file.setTrashed(true);
    } catch (ignored) {
      // O arquivo pode ficar órfão no Drive se a limpeza também falhar.
    }
    throw error;
  }

  return getChecklistById(checklistId);
}

function deleteAttachment(payload) {
  var checklistId = toText(payload.checklistId);
  var itemId = toText(payload.itemId);
  var attachmentId = toText(payload.attachmentId);
  var checklist = getChecklistById(checklistId);
  if (!checklist) throw new Error('Relatório não encontrado.');

  var item = null;
  if (itemId) {
    item = checklist.items.filter(function (entry) {
      return entry.id === itemId;
    })[0];
    if (!item) throw new Error('Item não encontrado.');
  }

  var attachment = (item ? item.attachments : checklist.attachments || []).filter(function (entry) {
    return entry.id === attachmentId;
  })[0];
  if (!attachment) throw new Error('Anexo não encontrado.');

  if (attachment.driveFileId) {
    try {
      DriveApp.getFileById(attachment.driveFileId).setTrashed(true);
    } catch (error) {
      Logger.log('Não foi possível mover o anexo para a lixeira: ' + errorMessage(error));
    }
  }

  withLock(function () {
    deleteWhere(SHEETS.attachments, function (row) {
      return toText(row.id) === attachmentId;
    });
    updateRecord(SHEETS.checklists, checklistId, { updatedAt: nowIso() });
    logHistory(actorName(payload.actor), 'checklist.attachment_removed', 'checklist', checklistId, checklist.title, {
      itemTitle: item ? item.title : 'Anexos do relatório',
      fileName: attachment.fileName,
      kind: attachment.kind,
    });
  });

  return getChecklistById(checklistId);
}

function findChecklistByFieldToken(token) {
  var normalized = toText(token);
  if (!normalized) return null;
  var row = readObjects(SHEETS.checklists).filter(function (entry) {
    return toText(entry.fieldToken) === normalized;
  })[0];
  if (!row) return null;
  return getChecklistById(toText(row.id));
}

function mapFieldAttachment(attachment) {
  return {
    id: toText(attachment.id),
    fileName: toText(attachment.fileName),
    mimeType: toText(attachment.mimeType) || 'application/octet-stream',
    size: toNumber(attachment.size, 0),
    driveFileId: toText(attachment.driveFileId),
    driveUrl: toText(attachment.driveUrl),
    kind: toText(attachment.kind) || 'file',
    createdAt: toText(attachment.createdAt),
    uploadedBy: toText(attachment.uploadedBy),
  };
}

function buildFieldUpload(checklist, token) {
  return {
    token: token,
    checklist: {
      title: checklist.title,
      client: checklist.client,
      aflCode: checklist.aflCode,
      oc: checklist.oc,
      siteId: checklist.siteId,
      endId: checklist.endId,
      templateName: checklist.templateName,
      assignee: checklist.assignee,
      status: checklist.status,
      revision: normalizeRevision(checklist.revision),
      isMicrowave: checklist.isMicrowave,
      end: checklist.end,
      linkKey: checklist.linkKey,
      completedAt: checklist.completedAt,
      updatedAt: checklist.updatedAt,
    },
    items: checklist.items
      .filter(function (item) {
        return Boolean(evidenceInfo(item.evidenceType).kind);
      })
      .map(function (item) {
        return {
          id: item.id,
          section: item.section,
          title: item.title,
          description: item.description,
          order: item.order,
          required: item.required,
          evidenceType: normalizeEvidenceType(item.evidenceType),
          minCount: toNumber(item.minCount, 0),
          maxCount: toNumber(item.maxCount, 0),
          status: item.status,
          attachments: (item.attachments || []).map(mapFieldAttachment),
        };
      })
      .sort(sortByOrder),
  };
}

function createFieldLink(payload) {
  return withLock(function () {
    var id = toText(payload.id || payload.checklistId);
    var checklist = getChecklistById(id);
    if (!checklist) throw new Error('Relatório não encontrado.');

    var row = readObjects(SHEETS.checklists).filter(function (entry) {
      return toText(entry.id) === id;
    })[0];
    var token = row ? toText(row.fieldToken) : '';
    var now = nowIso();
    if (!token) {
      token = uid().replace(/-/g, '');
      updateRecord(SHEETS.checklists, id, { fieldToken: token });
      logHistory(actorName(payload.actor), 'checklist.field_link_created', 'checklist', id, checklist.title, {});
    }

    var baseUrl = getWebAppBaseUrl();
    return {
      token: token,
      pageUrl: baseUrl ? baseUrl + '?campo=' + encodeURIComponent(token) : '',
      createdAt: now,
    };
  });
}

function getFieldUploadByToken(payload) {
  var token = toText(payload.token || payload.id);
  if (!token) return null;
  var checklist = findChecklistByFieldToken(token);
  if (!checklist) return null;
  return buildFieldUpload(checklist, token);
}

function uploadFieldAttachment(payload) {
  return withLock(function () {
    var token = toText(payload.token);
    if (!token) throw new Error('Link de campo inválido.');
    var checklist = findChecklistByFieldToken(token);
    if (!checklist) throw new Error('Link de campo inválido ou expirado.');
    if (checklist.status === 'concluido') {
      throw new Error('Relatório concluído: não é possível enviar novos arquivos.');
    }

    var itemId = toText(payload.itemId);
    if (!itemId) throw new Error('Selecione o item do relatório.');
    var item = checklist.items.filter(function (entry) {
      return entry.id === itemId;
    })[0];
    if (!item) throw new Error('Item não encontrado.');

    var evidenceType = normalizeEvidenceType(item.evidenceType);
    var info = evidenceInfo(evidenceType);
    if (!info.kind) throw new Error('Este item não aceita anexos.');

    var base64 = String(payload.dataBase64 || '');
    var commaIndex = base64.indexOf(',');
    if (commaIndex !== -1) base64 = base64.slice(commaIndex + 1);
    if (!base64) throw new Error('Arquivo vazio ou inválido.');

    var declaredSize = toNumber(payload.size, 0);
    if (declaredSize > MAX_ATTACHMENT_BYTES) {
      throw new Error('Cada anexo pode ter no máximo 20 MB.');
    }

    var bytes;
    try {
      bytes = Utilities.base64Decode(base64);
    } catch (error) {
      throw new Error('Não foi possível decodificar o arquivo enviado.');
    }
    if (bytes.length === 0) throw new Error('Arquivo vazio ou inválido.');
    if (bytes.length > MAX_ATTACHMENT_BYTES) {
      throw new Error('Cada anexo pode ter no máximo 20 MB.');
    }

    var fileName = sanitizeFileName(payload.fileName);
    var rawMime = toText(payload.mimeType) || 'application/octet-stream';
    var kind = attachmentKind(rawMime);
    if (kind !== info.kind) {
      throw new Error('Este item aceita apenas ' + info.plural + '.');
    }
    var maxCount = toNumber(item.maxCount, 0);
    if (maxCount > 0 && countEvidenceAttachments(item.attachments, evidenceType) >= maxCount) {
      throw new Error(
        'Este item permite no máximo ' + maxCount + ' ' + evidenceUnit(evidenceType, maxCount) + '.',
      );
    }

    var rawActor = toText(payload.actor);
    var actor = (rawActor || 'Técnico em campo').slice(0, 120);
    var now = nowIso();
    var folder;
    try {
      folder = getItemAttachmentFolder(checklist, item);
    } catch (error) {
      throw driveAccessError(error);
    }

    var file;
    try {
      file = folder.createFile(Utilities.newBlob(bytes, rawMime, fileName));
      shareAttachment(file);
    } catch (error) {
      throw driveAccessError(error);
    }

    try {
      appendRecord(SHEETS.attachments, {
        id: uid(),
        checklistId: checklist.id,
        itemId: item.id,
        fileName: fileName,
        mimeType: rawMime,
        size: bytes.length,
        driveFileId: file.getId(),
        driveUrl: file.getUrl(),
        kind: kind,
        createdAt: now,
        uploadedBy: actor,
      });
      updateRecord(SHEETS.checklists, checklist.id, { updatedAt: now });
      logHistory(actor, 'checklist.attachment_added', 'checklist', checklist.id, checklist.title, {
        itemTitle: item.title,
        fileName: fileName,
        kind: kind,
        size: bytes.length,
        source: 'field',
      });
    } catch (error) {
      try {
        file.setTrashed(true);
      } catch (ignored) {
        // Arquivo pode ficar órfão se a limpeza falhar.
      }
      throw error;
    }

    return buildFieldUpload(getChecklistById(checklist.id), token);
  });
}

function exportChecklist(payload) {
  var id = toText(payload.id);
  var checklist = getChecklistById(id);
  if (!checklist) throw new Error('Relatório não encontrado.');
  if (checklist.status !== 'concluido') {
    throw new Error('Finalize o relatório antes de exportar.');
  }

  var actor = actorName(payload.actor);
  var now = new Date();
  var timestamp = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  var baseName = [checklist.aflCode, checklist.oc, checklist.siteId, checklist.title]
    .map(function (value) {
      return toText(value);
    })
    .filter(function (value) {
      return value !== '';
    })
    .join(' - ') || checklist.id;

  var exportFolder;
  try {
    exportFolder = getChecklistExportFolder(checklist);
  } catch (error) {
    throw driveAccessError(error);
  }

  var attachments = [];
  var totalBytes = 0;
  var usedNames = {};
  var csvLines = [
    ['Seção', 'Item', 'Status', 'Obrigatório', 'Avaliado por', 'Avaliado em', 'Motivo', 'Comentário', 'Anexos']
      .map(csvCell)
      .join(';'),
  ];
  var jsonItems = [];

  checklist.items.forEach(function (item) {
    var order = toNumber(item.order, 0) + 1;
    var orderPrefix = order < 10 ? '0' + order : String(order);
    var itemFolder =
      sanitizeFileName(orderPrefix + ' - ' + (toText(item.title) || toText(item.id))).slice(0, 100) ||
      orderPrefix;

    (item.attachments || []).forEach(function (attachment) {
      if (!attachment.driveFileId) return;

      var size = 0;
      try {
        size = DriveApp.getFileById(attachment.driveFileId).getSize();
      } catch (error) {
        throw new Error(
          'Não foi possível incluir o anexo "' + attachment.fileName + '": ' + errorMessage(error),
        );
      }

      totalBytes += size;
      if (totalBytes > MAX_EXPORT_BYTES) {
        throw new Error('A exportação ultrapassa o limite de 700 MB de anexos.');
      }

      var fileName = sanitizeFileName(attachment.fileName);
      var nameKey = itemFolder + '/' + fileName;
      var count = usedNames[nameKey] || 0;
      if (count > 0) {
        var dot = fileName.lastIndexOf('.');
        var base = dot > 0 ? fileName.slice(0, dot) : fileName;
        var extension = dot > 0 ? fileName.slice(dot) : '';
        fileName = base + ' (' + count + ')' + extension;
      }
      usedNames[nameKey] = count + 1;

      attachments.push({
        itemFolder: itemFolder,
        fileName: fileName,
        path: itemFolder + '/' + fileName,
        driveFileId: attachment.driveFileId,
        size: size,
      });
    });

    csvLines.push(
      [
        item.section,
        item.title,
        exportStatusLabel(item.status),
        item.required ? 'Sim' : 'Não',
        item.reviewedBy,
        exportDate(item.reviewedAt),
        item.reason,
        item.comment,
        (item.attachments || []).map(function (attachment) {
          return attachment.fileName;
        }).join(' | '),
      ]
        .map(csvCell)
        .join(';'),
    );

    jsonItems.push({
      section: item.section,
      title: item.title,
      description: item.description,
      required: item.required,
      evidenceType: normalizeEvidenceType(item.evidenceType),
      minCount: toNumber(item.minCount, 0),
      maxCount: toNumber(item.maxCount, 0),
      evidenceCount: itemEvidenceCount(item),
      status: item.status,
      reason: item.reason,
      comment: item.comment,
      reviewedBy: item.reviewedBy,
      reviewedAt: item.reviewedAt,
      attachments: (item.attachments || []).map(function (attachment) {
        return {
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          size: attachment.size,
          url: attachment.driveUrl,
        };
      }),
    });
  });

  var generalAttachments = checklist.attachments || [];
  var generalFolder = '00 - Anexos do relatório';
  generalAttachments.forEach(function (attachment) {
    if (!attachment.driveFileId) return;

    var size = 0;
    try {
      size = DriveApp.getFileById(attachment.driveFileId).getSize();
    } catch (error) {
      throw new Error(
        'Não foi possível incluir o anexo "' + attachment.fileName + '": ' + errorMessage(error),
      );
    }

    totalBytes += size;
    if (totalBytes > MAX_EXPORT_BYTES) {
      throw new Error('A exportação ultrapassa o limite de 700 MB de anexos.');
    }

    var fileName = sanitizeFileName(attachment.fileName);
    var nameKey = generalFolder + '/' + fileName;
    var count = usedNames[nameKey] || 0;
    if (count > 0) {
      var dot = fileName.lastIndexOf('.');
      var base = dot > 0 ? fileName.slice(0, dot) : fileName;
      var extension = dot > 0 ? fileName.slice(dot) : '';
      fileName = base + ' (' + count + ')' + extension;
    }
    usedNames[nameKey] = count + 1;

    attachments.push({
      itemFolder: generalFolder,
      fileName: fileName,
      path: generalFolder + '/' + fileName,
      driveFileId: attachment.driveFileId,
      size: size,
    });
  });

  if (generalAttachments.length > 0) {
    csvLines.push(
      [
        'Relatório',
        'Anexos do relatório',
        '',
        '',
        '',
        '',
        '',
        generalAttachments.map(function (attachment) {
          return attachment.fileName;
        }).join(' | '),
      ]
        .map(csvCell)
        .join(';'),
    );
  }

  var summaryCsv = '\ufeff' + csvLines.join('\r\n');
  var checklistJson = JSON.stringify(
    {
      checklist: {
        id: checklist.id,
        title: checklist.title,
        client: checklist.client,
        aflCode: checklist.aflCode,
        oc: checklist.oc,
        siteId: checklist.siteId,
        templateName: checklist.templateName,
        assignee: checklist.assignee,
        notes: checklist.notes,
        status: checklist.status,
        revision: normalizeRevision(checklist.revision),
        isMicrowave: Boolean(checklist.isMicrowave),
        end: checklist.end || '',
        endId: checklist.endId || '',
        linkKey: checklist.linkKey || '',
        createdAt: checklist.createdAt,
        updatedAt: checklist.updatedAt,
        completedAt: checklist.completedAt,
      },
      items: jsonItems,
      checklistAttachments: generalAttachments.map(function (attachment) {
        return {
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          size: attachment.size,
          url: attachment.driveUrl,
        };
      }),
      exportedAt: nowIso(),
      exportedBy: actor,
    },
    null,
    2,
  );

  var pageSummary = {
    checklist: {
      title: checklist.title,
      client: checklist.client,
      aflCode: checklist.aflCode,
      oc: checklist.oc,
      siteId: checklist.siteId,
      templateName: checklist.templateName,
      assignee: checklist.assignee,
      revision: normalizeRevision(checklist.revision),
      isMicrowave: Boolean(checklist.isMicrowave),
      end: checklist.end || '',
      endId: checklist.endId || '',
      linkKey: checklist.linkKey || '',
      createdAt: checklist.createdAt,
      completedAt: checklist.completedAt,
    },
    items: checklist.items.map(function (item) {
      return {
        section: item.section,
        title: item.title,
        status: item.status,
        required: item.required,
        evidenceType: normalizeEvidenceType(item.evidenceType),
        minCount: toNumber(item.minCount, 0),
        maxCount: toNumber(item.maxCount, 0),
        reason: item.reason,
        comment: item.comment,
        reviewedBy: item.reviewedBy,
        reviewedAt: item.reviewedAt,
        attachmentCount: (item.attachments || []).length,
        evidenceCount: itemEvidenceCount(item),
      };
    }),
  };

  var token = uid().replace(/-/g, '');
  var pageUrl = getWebAppBaseUrl() + '?exportacao=' + encodeURIComponent(token);

  // Até 40 MB: um único ZIP (respeitando o limite de blob do Apps Script).
  if (totalBytes <= MAX_EXPORT_PART_BYTES) {
    var zipName = sanitizeFileName(
      (baseName || checklist.id) + ' - export - ' + timestamp + '.zip',
    ).slice(0, 160);
    var blobs = [
      Utilities.newBlob(summaryCsv, 'text/csv', 'resumo.csv'),
      Utilities.newBlob(checklistJson, 'application/json', 'checklist.json'),
    ];

    attachments.forEach(function (attachment) {
      var blob;
      try {
        blob = DriveApp.getFileById(attachment.driveFileId).getBlob();
      } catch (error) {
        throw new Error(
          'Não foi possível incluir o anexo "' + attachment.fileName + '": ' + errorMessage(error),
        );
      }
      blob.setName(attachment.path);
      blobs.push(blob);
    });

    var zipBlob;
    try {
      zipBlob = Utilities.zip(blobs, zipName);
    } catch (error) {
      throw new Error('Não foi possível gerar o ZIP: ' + errorMessage(error));
    }

    var zipFile;
    try {
      zipFile = exportFolder.createFile(zipBlob);
      shareExportFile(zipFile);
    } catch (error) {
      throw driveAccessError(error);
    }

    var singleResult = {
      fileName: zipName,
      url: zipFile.getUrl(),
      downloadUrl: 'https://drive.google.com/uc?export=download&id=' + zipFile.getId(),
      size: zipFile.getSize(),
      createdAt: nowIso(),
      attachmentCount: attachments.length,
      token: token,
      pageUrl: pageUrl,
      mode: 'zip',
      parts: [],
    };

    withLock(function () {
      appendRecord(SHEETS.exports, {
        token: token,
        checklistId: checklist.id,
        checklistTitle: checklist.title,
        fileName: zipName,
        driveFileId: zipFile.getId(),
        driveUrl: zipFile.getUrl(),
        downloadUrl: singleResult.downloadUrl,
        size: singleResult.size,
        attachmentCount: attachments.length,
        itemCount: checklist.items.length,
        createdAt: singleResult.createdAt,
        summary: JSON.stringify(pageSummary),
        mode: 'zip',
        partCount: 0,
        parts: '[]',
        manifestFileId: '',
        exportFolderId: exportFolder.getId(),
      });
      logHistory(actor, 'checklist.exported', 'checklist', checklist.id, checklist.title, {
        fileName: zipName,
        size: singleResult.size,
        attachmentCount: attachments.length,
        itemCount: checklist.items.length,
        token: token,
        mode: 'zip',
      });
    });

    return singleResult;
  }

  // Acima de 40 MB: exportação em partes, geradas sob demanda, com limite total de 700 MB.
  var parts = partitionAttachments(attachments, baseName);
  var manifest = {
    exportFolderId: exportFolder.getId(),
    checklist: pageSummary.checklist,
    items: pageSummary.items,
    summaryCsv: summaryCsv,
    checklistJson: checklistJson,
    parts: parts,
  };

  var manifestName = sanitizeFileName(
    baseName + ' - export - ' + timestamp + ' - manifest.json',
  ).slice(0, 160);
  var manifestFile;
  try {
    manifestFile = exportFolder.createFile(
      Utilities.newBlob(JSON.stringify(manifest), 'application/json', manifestName),
    );
  } catch (error) {
    throw driveAccessError(error);
  }

  var partMeta = parts.map(function (part) {
    return {
      index: part.index,
      size: part.size,
      fileCount: part.fileCount,
      fileName: part.fileName,
    };
  });
  var multiResult = {
    fileName: sanitizeFileName(
      baseName + ' - export - ' + timestamp + ' (' + parts.length + ' partes)',
    ).slice(0, 160),
    url: '',
    downloadUrl: '',
    size: totalBytes,
    createdAt: nowIso(),
    attachmentCount: attachments.length,
    token: token,
    pageUrl: pageUrl,
    mode: 'parts',
    parts: partMeta,
  };

  withLock(function () {
    appendRecord(SHEETS.exports, {
      token: token,
      checklistId: checklist.id,
      checklistTitle: checklist.title,
      fileName: multiResult.fileName,
      driveFileId: '',
      driveUrl: '',
      downloadUrl: '',
      size: totalBytes,
      attachmentCount: attachments.length,
      itemCount: checklist.items.length,
      createdAt: multiResult.createdAt,
      summary: JSON.stringify(pageSummary),
      mode: 'parts',
      partCount: parts.length,
      parts: JSON.stringify(partMeta),
      manifestFileId: manifestFile.getId(),
      exportFolderId: exportFolder.getId(),
    });
    logHistory(actor, 'checklist.exported', 'checklist', checklist.id, checklist.title, {
      fileName: multiResult.fileName,
      size: totalBytes,
      attachmentCount: attachments.length,
      itemCount: checklist.items.length,
      token: token,
      mode: 'parts',
      partCount: parts.length,
    });
  });

  return multiResult;
}

function partitionAttachments(attachments, baseName) {
  var groups = [];
  var current = { size: 0, attachments: [] };

  attachments.forEach(function (attachment) {
    if (
      current.attachments.length > 0 &&
      current.size + attachment.size > MAX_EXPORT_PART_BYTES
    ) {
      groups.push(current);
      current = { size: 0, attachments: [] };
    }
    current.attachments.push(attachment);
    current.size += attachment.size;
  });

  if (current.attachments.length > 0) groups.push(current);

  return groups.map(function (group, index) {
    var number = index + 1;
    var prefix = number < 10 ? '0' + number : String(number);
    return {
      index: number,
      size: group.size,
      fileCount: group.attachments.length,
      fileName: sanitizeFileName(baseName + ' - parte ' + prefix + '.zip').slice(0, 160),
      attachments: group.attachments,
    };
  });
}

function escapeHtml(value) {
  return toText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pdfEvidenceText(item) {
  var type = normalizeEvidenceType(item.evidenceType);
  if (type === 'yesno') {
    var answer = normalizeYesNoAnswer(item.comment);
    return answer === 'sim' ? 'Sim' : answer === 'nao' ? 'Não' : 'Sem resposta';
  }
  if (type === 'quantity') return toText(item.comment) || 'Sem quantidade';
  if (type === 'text') return toText(item.comment) || 'Sem evidência textual';
  return '';
}

function checklistPhotoDataUri(attachment) {
  if (!attachment || attachment.kind !== 'image' || !attachment.driveFileId) return '';
  try {
    var file = DriveApp.getFileById(attachment.driveFileId);
    if (file.getSize() > 10 * 1024 * 1024) return '';
    var blob = file.getBlob();
    return (
      'data:' +
      (blob.getContentType() || attachment.mimeType || 'image/jpeg') +
      ';base64,' +
      Utilities.base64Encode(blob.getBytes())
    );
  } catch (error) {
    return '';
  }
}

function buildPdfItemCell(item, index) {
  var type = normalizeEvidenceType(item.evidenceType);
  var placeholder = (item.section || '').toLowerCase().indexOf('informações') === 0
    ? 'INFORMAÇÕES GERAIS'
    : 'OBRA CIVIL';
  var content = [];

  if (type === 'text' || type === 'yesno' || type === 'quantity') {
    content.push('<div class="tile-text">' + escapeHtml(pdfEvidenceText(item)) + '</div>');
  } else {
    var imageCount = 0;
    (item.attachments || []).forEach(function (attachment) {
      if (attachment.kind !== 'image') return;
      var dataUri = checklistPhotoDataUri(attachment);
      if (!dataUri) return;
      imageCount += 1;
      content.push('<img class="tile-img" src="' + dataUri + '" />');
    });
    if (imageCount === 0) {
      content.push('<div class="tile-placeholder">' + escapeHtml(placeholder) + '</div>');
    }
  }
  return (
    '<div class="tile" data-item="' + (index + 1) + '">' +
      '<div class="tile-photo">' + content.join('') + '</div>' +
      '<div class="tile-caption">' + escapeHtml(item.title) + '</div>' +
    '</div>'
  );
}

function buildChecklistPdfHtml(checklist) {
  var statusLabel = checklist.status === 'concluido' ? 'Concluído' : 'Em andamento';
  var parts = [];
  parts.push('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>');
  parts.push(
    '@page{size:A4 portrait;margin:10mm;}' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#161616;font-size:10px;line-height:1.4;margin:0;padding:0;}' +
      'h1{font-size:20px;margin:0;text-align:center;}' +
      'h2{font-size:12px;margin:14px 0 6px;padding:4px 6px;background:#2f2f2f;color:#ffffff;text-align:center;}' +
      '.masthead{width:100%;border-collapse:collapse;margin:0 0 8px;}' +
      '.masthead td{border:0;vertical-align:middle;padding:0;}' +
      '.masthead .logo-left{width:28%;text-align:left;}' +
      '.masthead .title-cell{width:44%;text-align:center;}' +
      '.masthead .logo-right{width:28%;text-align:right;}' +
      '.masthead img{max-height:70px;width:auto;}' +
      'table{border-collapse:collapse;width:100%;}' +
      '.header td{border:1px solid #a8a8a8;padding:4px 6px;vertical-align:top;}' +
      '.hlabel{background:#f4f4f4;font-weight:bold;font-size:8px;text-transform:uppercase;color:#525252;width:11%;}' +
      '.instructions{border:1px solid #a8a8a8;padding:6px 10px;margin:10px 0 12px;}' +
      '.instructions-title{font-weight:bold;font-size:11px;margin-bottom:4px;}' +
      '.instructions ol{margin:0;padding-left:16px;}' +
      '.instructions li{margin:1px 0;}' +
      '.items{margin-top:4px;}' +
      '.items td{width:50%;vertical-align:top;border:0;padding:5px;page-break-inside:avoid;}' +
      '.tile{border:2px solid #161616;page-break-inside:avoid;background:#ffffff;}' +
      '.tile-photo{height:155px;padding:4px;text-align:center;vertical-align:middle;background:#ffffff;overflow:hidden;}' +
      '.tile-photo img.tile-img{max-width:100%;max-height:147px;width:auto;height:auto;margin:0 2px;vertical-align:middle;}' +
      '.tile-placeholder{line-height:147px;text-align:center;font-size:12px;font-weight:normal;color:#161616;}' +
      '.tile-text{padding:8px;text-align:left;font-size:9.5px;color:#161616;white-space:pre-wrap;}' +
      '.tile-note{margin-top:4px;padding:4px 6px;background:#fff1f1;border-left:3px solid #da1e28;font-size:8.5px;text-align:left;}' +
      '.tile-caption{background:#1f3864;color:#ffffff;font-size:11px;font-weight:normal;line-height:1.3;padding:7px 9px;text-align:left;}' +
      '.footer{margin-top:12px;border-top:1px solid #c6c6c6;padding-top:6px;font-size:8px;color:#6f6f6f;text-align:center;}',
  );
  parts.push('</style></head><body>');
  parts.push(
    '<table class="masthead"><tr>' +
      '<td class="logo-left"><img src="data:image/png;base64,' + MODEL_LEFT_LOGO_BASE64 + '" width="200" /></td>' +
      '<td class="title-cell"><h1>Relatório Instalação</h1></td>' +
      '<td class="logo-right"><img src="data:image/png;base64,' + MODEL_RIGHT_LOGO_BASE64 + '" width="170" /></td>' +
      '</tr></table>',
  );

  parts.push('<table class="header">');
  parts.push(
    '<tr>' +
      '<td class="hlabel">OC</td><td>' + escapeHtml(checklist.oc || 'Não informado') + '</td>' +
      '<td class="hlabel">SITEID</td><td>' + escapeHtml(checklist.siteId || 'Não informado') + '</td>' +
      '<td class="hlabel">END ID</td><td>' + escapeHtml(checklist.endId || 'Não informado') + '</td>' +
      '<td class="hlabel">VERSÃO</td><td>5.1 - Rev ' + escapeHtml(normalizeRevision(checklist.revision)) + '</td>' +
      '</tr>',
  );
  parts.push('</table>');

  parts.push(
    '<div class="instructions"><div class="instructions-title">Instruções e recomendações</div><ol style="list-style:none;padding-left:0;">' +
      '<li>Fotos do Antes e Depois com mesmo ângulo.</li>' +
      '<li>Fotos georeferenciadas (latitude e longitude)</li>' +
      '<li>Fotos com data e hora</li>' +
      '<li>As fotos deverão estar nítidas e com resolução suficiente para identificação dos equipamentos.</li>' +
      '<li>Sempre manter a limpeza do site e evidenciar.</li>' +
      '<li>Quaisquer anormalidades, deteriorações e divergências encontradas ao chegar ao site deverão ser relatadas por escrito e evidenciadas na aba Anormalidades Encontradas.</li>' +
      '</ol></div>',
  );

  var currentSection = '';
  var index = 0;
  while (index < checklist.items.length) {
    var item = checklist.items[index];
    var section = item.section || 'Geral';
    if (section !== currentSection) {
      currentSection = section;
      parts.push('<h2>' + escapeHtml(currentSection) + '</h2>');
    }
    var pair = [];
    while (pair.length < 2 && index < checklist.items.length) {
      var candidate = checklist.items[index];
      if ((candidate.section || 'Geral') !== currentSection) break;
      pair.push({ item: candidate, index: index });
      index += 1;
    }
    parts.push('<table class="items"><tr>');
    parts.push('<td class="item-cell">' + buildPdfItemCell(pair[0].item, pair[0].index) + '</td>');
    if (pair[1]) {
      parts.push('<td class="item-cell">' + buildPdfItemCell(pair[1].item, pair[1].index) + '</td>');
    } else {
      parts.push('<td class="item-cell"></td>');
    }
    parts.push('</tr></table>');
  }

  var generalAttachments = checklist.attachments || [];
  if (generalAttachments.length > 0) {
    parts.push('<h2>Anexos do relatório</h2>');
    parts.push('<table class="items"><tr><td class="item-cell" colspan="2">');
    generalAttachments.forEach(function (attachment) {
      if (attachment.kind === 'image') {
        var dataUri = checklistPhotoDataUri(attachment);
        if (dataUri) {
          parts.push(
            '<div class="photo"><img src="' + dataUri + '" width="300" />' +
              '<div class="photo-caption">' + escapeHtml(attachment.fileName) + '</div></div>',
          );
          return;
        }
      }
      parts.push('<div class="attachment">Anexo: ' + escapeHtml(attachment.fileName) + '</div>');
    });
    parts.push('</td></tr></table>');
  }

  parts.push(
    '<div class="footer">Gerado pelo AFL Relatórios Fotográficos em ' + escapeHtml(exportDate(nowIso())) + '</div>',
  );
  parts.push('</body></html>');
  return parts.join('');
}

function exportChecklistPdf(payload) {
  var id = toText(payload.id);
  var checklist = getChecklistById(id);
  if (!checklist) throw new Error('Relatório não encontrado.');
  var actor = actorName(payload.actor);
  var now = new Date();
  var timestamp = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  var baseName = [checklist.aflCode, checklist.oc, checklist.siteId, checklist.title]
    .map(function (value) {
      return toText(value);
    })
    .filter(function (value) {
      return value !== '';
    })
    .join(' - ') || checklist.id;
  var fileName = sanitizeFileName(
    baseName + ' - Rev ' + normalizeRevision(checklist.revision) + ' - ' + timestamp + '.pdf',
  ).slice(0, 160);

  var html = buildChecklistPdfHtml(checklist);
  var pdfBlob;
  try {
    pdfBlob = Utilities.newBlob(html, 'text/html', 'relatorio.html').getAs('application/pdf');
    pdfBlob.setName(fileName);
  } catch (error) {
    throw new Error('Não foi possível gerar o PDF: ' + errorMessage(error));
  }

  var folder;
  try {
    folder = getChecklistExportFolder(checklist);
  } catch (error) {
    throw driveAccessError(error);
  }

  var file;
  try {
    file = folder.createFile(pdfBlob);
    shareExportFile(file);
  } catch (error) {
    throw driveAccessError(error);
  }

  var result = {
    fileName: fileName,
    url: file.getUrl(),
    downloadUrl: 'https://drive.google.com/uc?export=download&id=' + file.getId(),
    size: file.getSize(),
    createdAt: nowIso(),
  };

  withLock(function () {
    logHistory(actor, 'checklist.pdf_exported', 'checklist', checklist.id, checklist.title, {
      fileName: fileName,
      size: result.size,
    });
  });

  return result;
}

function exportChecklistXlsx(payload) {
  var id = toText(payload.id);
  var checklist = getChecklistById(id);
  if (!checklist) throw new Error('Relatório não encontrado.');
  var actor = actorName(payload.actor);
  var now = new Date();
  var timestamp = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  var baseName = [checklist.aflCode, checklist.oc, checklist.siteId, checklist.title]
    .map(function (value) {
      return toText(value);
    })
    .filter(function (value) {
      return value !== '';
    })
    .join(' - ') || checklist.id;
  var fileName = sanitizeFileName(
    baseName + ' - Rev ' + normalizeRevision(checklist.revision) + ' - ' + timestamp + '.xlsx',
  ).slice(0, 160);

  var spreadsheet = null;
  try {
    spreadsheet = SpreadsheetApp.create('AFL Relatório - ' + checklist.title);
    var sheet = spreadsheet.getSheets()[0];
    sheet.setName(checklist.isMicrowave && checklist.end ? 'FAM PONTA ' + checklist.end : 'Relatório');
    sheet.setHiddenGridlines(true);

    // Larguras de coluna iguais às do modelo (A..AD).
    var widths = [
      2.9, 2.9, 3.7, 2.9, 5.7, 7.3, 2.9, 2.9, 3.4, 2.9, 2.9, 2.9, 2.9, 7.9, 7.9,
      3.0, 7.7, 3.0, 3.0, 3.0, 7.1, 9.1, 3.0, 3.0, 3.0, 3.0, 3.0, 3.0, 2.9, 8.7,
    ];
    for (var c = 0; c < widths.length; c += 1) {
      sheet.setColumnWidth(c + 1, Math.round(widths[c] * 7.2));
    }

    var thin = SpreadsheetApp.BorderStyle.SOLID;
    var border = '#808080';
    var styleRange = function (range, opts) {
      if (opts.bg) range.setBackground(opts.bg);
      if (opts.color) range.setFontColor(opts.color);
      if (opts.size) range.setFontSize(opts.size);
      if (opts.bold !== undefined) range.setFontWeight(opts.bold ? 'bold' : 'normal');
      if (opts.align) range.setHorizontalAlignment(opts.align);
      if (opts.valign) range.setVerticalAlignment(opts.valign);
      if (opts.wrap !== undefined) range.setWrap(opts.wrap);
      if (opts.border) range.setBorder(true, true, true, true, true, true, border, thin);
      return range;
    };
    var writeMerge = function (r1, c1, r2, c2, value, opts) {
      var range = sheet.getRange(r1, c1, r2 - r1 + 1, c2 - c1 + 1).merge();
      range.setValue(value || '');
      styleRange(range, opts || {});
      return range;
    };
    var setRowHeights = function (startRow, count, height) {
      for (var i = 0; i < count; i += 1) {
        sheet.setRowHeight(startRow + i, height);
      }
    };

    // Cabeçalho do modelo: logos laterais, título central.
    writeMerge(1, 1, 3, 6, '', { align: 'center', valign: 'middle' });
    writeMerge(1, 7, 3, 22, 'Relatório Instalação', {
      size: 20,
      bold: true,
      align: 'center',
      valign: 'middle',
      border: true,
    });
    writeMerge(1, 23, 3, 28, '', { align: 'center', valign: 'middle' });
    setRowHeights(1, 3, 15);
    try {
      var leftLogo = sheet.insertImage(
        Utilities.newBlob(Utilities.base64Decode(MODEL_LEFT_LOGO_BASE64), 'image/png', 'logo-left.png'),
        1,
        1,
        4,
        2,
      );
      leftLogo.setWidth(200);
      leftLogo.setHeight(72);
    } catch (error) {
      // Segue sem o logo esquerdo.
    }
    try {
      var rightLogo = sheet.insertImage(
        Utilities.newBlob(Utilities.base64Decode(MODEL_RIGHT_LOGO_BASE64), 'image/png', 'logo-right.png'),
        23,
        1,
        4,
        2,
      );
      rightLogo.setWidth(150);
      rightLogo.setHeight(40);
    } catch (error) {
      // Segue sem o logo direito.
    }

    // Cabeçalho com apenas OC, SITEID, END ID e VERSÃO (como no modelo).
    writeMerge(5, 1, 6, 6, 'OC', { bg: '#f4f4f4', size: 9, bold: true, valign: 'middle', border: true });
    writeMerge(5, 7, 6, 12, checklist.oc || 'Não informado', { size: 10, bold: true, valign: 'middle', border: true });
    writeMerge(5, 13, 6, 16, 'SITEID', { bg: '#f4f4f4', size: 9, bold: true, valign: 'middle', border: true });
    writeMerge(5, 17, 6, 20, checklist.siteId || 'Não informado', { size: 10, bold: true, valign: 'middle', border: true });
    writeMerge(5, 21, 6, 22, 'END ID', { bg: '#f4f4f4', size: 9, bold: true, valign: 'middle', border: true });
    writeMerge(5, 23, 6, 28, checklist.endId || 'Não informado', { size: 10, bold: true, valign: 'middle', border: true });
    writeMerge(7, 23, 7, 28, 'VERSÃO 5.1 - Rev ' + normalizeRevision(checklist.revision), {
      size: 9,
      bold: true,
      align: 'right',
      valign: 'middle',
    });
    setRowHeights(5, 3, 15);

    // Instruções e recomendações (linhas 8 a 14, como no modelo).
    writeMerge(8, 1, 8, 28, 'Instruções e recomendações', { size: 10, bold: true, valign: 'middle' });
    var instructions = [
      'Fotos do Antes e Depois com mesmo ângulo.',
      'Fotos georeferenciadas (latitude e longitude)',
      'Fotos com data e hora',
      'As fotos deverão estar nítidas e com resolução suficiente para identificação dos equipamentos.',
      'Sempre manter a limpeza do site e evidenciar.',
      'Quaisquer anormalidades, deteriorações e divergências encontradas ao chegar ao site deverão ser relatadas por escrito e evidenciadas na aba Anormalidades Encontradas.',
    ];
    instructions.forEach(function (text, index) {
      writeMerge(9 + index, 1, 9 + index, 28, text, {
        size: 9,
        wrap: true,
        valign: 'middle',
      });
      sheet.setRowHeight(9 + index, index === instructions.length - 1 ? 28.5 : 15);
    });

    var row = 16;
    var items = checklist.items;
    var index = 0;
    var currentSection = '';
    var titleRows = 2;
    var photoRows = 14;

    while (index < items.length) {
      var firstItem = items[index];
      var section = firstItem.section || 'Geral';
      if (section !== currentSection) {
        currentSection = section;
        writeMerge(row, 1, row + 1, 28, currentSection.toUpperCase(), {
          bg: '#d9d9d9',
          size: 10,
          bold: true,
          align: 'center',
          valign: 'middle',
          border: true,
        });
        setRowHeights(row, 2, 14.1);
        row += 3;
      }

      var pair = [];
      while (pair.length < 2 && index < items.length && (items[index].section || 'Geral') === currentSection) {
        pair.push(items[index]);
        index += 1;
      }

      // Bloco de foto/evidência (14 linhas) seguido da barra azul com o título (2 linhas), como no modelo.
      var photoStart = row;
      for (var s = 0; s < 2; s += 1) {
        var item = pair[s];
        var startCol = s === 0 ? 1 : 16;
        var endCol = s === 0 ? 14 : 28;
        var blockRange = sheet.getRange(photoStart, startCol, photoRows, endCol - startCol + 1).merge();
        blockRange.setBorder(true, true, true, true, true, true, '#161616', thin);
        if (!item) continue;
        var type = normalizeEvidenceType(item.evidenceType);
        var sectionName = (item.section || '').toLowerCase();
        var placeholder = sectionName.indexOf('informações') === 0 ? 'INFORMAÇÕES GERAIS' : 'OBRA CIVIL';
        if (type === 'text' || type === 'yesno' || type === 'quantity') {
          blockRange
            .setValue(pdfEvidenceText(item))
            .setWrap(true)
            .setHorizontalAlignment('center')
            .setVerticalAlignment('middle')
            .setFontSize(11);
          continue;
        }
        var photoAttachments = (item.attachments || []).filter(function (attachment) {
          return attachment.kind === 'image' && attachment.driveFileId;
        });
        var inserted = 0;
        photoAttachments.forEach(function (attachment) {
          if (inserted >= 3) return;
          try {
            var blob = DriveApp.getFileById(attachment.driveFileId).getBlob();
            var imgWidth = inserted === 0 && photoAttachments.length === 1 ? 220 : 130;
            var imgHeight = inserted === 0 && photoAttachments.length === 1 ? 140 : 92;
            var offsetX = photoAttachments.length === 1 ? 100 : 8 + inserted * 136;
            var image = sheet.insertImage(blob, startCol, photoStart, offsetX, 8);
            image.setWidth(imgWidth);
            image.setHeight(imgHeight);
            inserted += 1;
          } catch (error) {
            // Segue sem a imagem que falhou.
          }
        });
        if (inserted === 0) {
          blockRange
            .setValue(placeholder)
            .setWrap(true)
            .setHorizontalAlignment('center')
            .setVerticalAlignment('middle')
            .setFontColor('#161616')
            .setFontSize(11)
            .setFontWeight('normal');
        }
      }
      setRowHeights(photoStart, photoRows, 12.75);
      row += photoRows;

      // Barra azul com o título do item (2 linhas mescladas) — colunas A:N e P:AB.
      for (var t = 0; t < 2; t += 1) {
        var sideItem = pair[t];
        var titleStart = t === 0 ? 1 : 16;
        var titleEnd = t === 0 ? 14 : 28;
        writeMerge(row, titleStart, row + titleRows - 1, titleEnd, sideItem ? sideItem.title : '', {
          bg: '#1f3864',
          color: '#ffffff',
          size: 10,
          bold: false,
          wrap: true,
          align: 'left',
          valign: 'middle',
          border: true,
        });
      }
      setRowHeights(row, titleRows, 12.75);
      row += titleRows;
      sheet.setRowHeight(row, 12.75);
      row += 1;
    }


    var generalAttachments = checklist.attachments || [];
    if (generalAttachments.length > 0) {
      writeMerge(row, 1, row + 1, 28, 'ANEXOS DO RELATÓRIO', {
        bg: '#d9d9d9',
        size: 10,
        bold: true,
        align: 'center',
        valign: 'middle',
        border: true,
      });
      setRowHeights(row, 2, 14.1);
      row += 3;
      generalAttachments.forEach(function (attachment) {
        writeMerge(row, 1, row, 28, attachment.fileName, {
          size: 9,
          valign: 'middle',
          border: true,
        });
        sheet.setRowHeight(row, 15);
        row += 1;
      });
    }

    // Configuração de impressão próxima ao modelo (A4 retrato, escala 77%, margens).
    try {
      var pageSetup = sheet.getPageSetup ? sheet.getPageSetup() : null;
      if (pageSetup) {
        pageSetup.setPaperSize ? pageSetup.setPaperSize(9) : null;
      }
    } catch (ignored) {
      // Configuração de impressão é opcional.
    }

    SpreadsheetApp.flush();
    var tempFile = DriveApp.getFileById(spreadsheet.getId());
    var xlsxBlob = tempFile.getAs('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    xlsxBlob.setName(fileName);
    var folder = getChecklistExportFolder(checklist);
    var file = folder.createFile(xlsxBlob);
    shareExportFile(file);
    tempFile.setTrashed(true);

    var result = {
      fileName: fileName,
      url: file.getUrl(),
      downloadUrl: 'https://drive.google.com/uc?export=download&id=' + file.getId(),
      size: file.getSize(),
      createdAt: nowIso(),
    };
    withLock(function () {
      logHistory(actor, 'checklist.xlsx_exported', 'checklist', checklist.id, checklist.title, {
        fileName: fileName,
        size: result.size,
      });
    });
    return result;
  } catch (error) {
    if (spreadsheet) {
      try {
        DriveApp.getFileById(spreadsheet.getId()).setTrashed(true);
      } catch (ignored) {
        // Ignora falha ao remover a planilha temporária.
      }
    }
    if (error && error.message && error.message.indexOf('Relatório não encontrado') !== -1) throw error;
    throw new Error('Não foi possível gerar o XLSX: ' + errorMessage(error));
  }
}

function getWebAppBaseUrl() {
  try {
    var url = ScriptApp.getService().getUrl();
    if (!url) return '';
    return String(url).replace(/\/dev$/, '/exec');
  } catch (error) {
    return '';
  }
}

function getExportByToken(payload) {
  var token = toText(payload.token || payload.id);
  if (!token) return null;

  var row = readObjects(SHEETS.exports).filter(function (entry) {
    return toText(entry.token) === token;
  })[0];
  if (!row) return null;

  var summary = {};
  try {
    summary = row.summary ? JSON.parse(String(row.summary)) : {};
  } catch (error) {
    summary = {};
  }
  var parts = [];
  try {
    parts = row.parts ? JSON.parse(String(row.parts)) : [];
  } catch (error) {
    parts = [];
  }

  return {
    token: token,
    fileName: toText(row.fileName),
    url: toText(row.driveUrl),
    downloadUrl: toText(row.downloadUrl),
    size: toNumber(row.size, 0),
    createdAt: toText(row.createdAt),
    attachmentCount: toNumber(row.attachmentCount, 0),
    itemCount: toNumber(row.itemCount, 0),
    checklist: summary.checklist || {},
    items: summary.items || [],
    mode: toText(row.mode) === 'parts' ? 'parts' : 'zip',
    parts: parts,
  };
}

function getExportPart(payload) {
  var token = toText(payload.token);
  var partIndex = toNumber(payload.part, 0);
  if (!token || partIndex < 1) throw new Error('Parte de exportação inválida.');

  var row = readObjects(SHEETS.exports).filter(function (entry) {
    return toText(entry.token) === token;
  })[0];
  if (!row) throw new Error('Exportação não encontrada.');
  if (toText(row.mode) !== 'parts') throw new Error('Esta exportação não usa partes.');
  if (!row.manifestFileId) throw new Error('Manifesto de exportação não encontrado.');

  var manifest;
  try {
    manifest = JSON.parse(
      DriveApp.getFileById(toText(row.manifestFileId)).getBlob().getDataAsString(),
    );
  } catch (error) {
    throw driveAccessError(error);
  }

  var part = (manifest.parts || []).filter(function (entry) {
    return toNumber(entry.index, 0) === partIndex;
  })[0];
  if (!part) throw new Error('Parte não encontrada.');

  var folder;
  try {
    folder = DriveApp.getFolderById(toText(manifest.exportFolderId || row.exportFolderId));
  } catch (error) {
    throw driveAccessError(error);
  }

  var existing = folder.getFilesByName(part.fileName);
  if (existing.hasNext()) {
    var existingFile = existing.next();
    return {
      index: part.index,
      fileName: part.fileName,
      url: existingFile.getUrl(),
      downloadUrl: 'https://drive.google.com/uc?export=download&id=' + existingFile.getId(),
      size: existingFile.getSize(),
    };
  }

  var blobs = [];
  (part.attachments || []).forEach(function (attachment) {
    var blob;
    try {
      blob = DriveApp.getFileById(attachment.driveFileId).getBlob();
    } catch (error) {
      throw new Error(
        'Não foi possível incluir o anexo "' + attachment.fileName + '": ' + errorMessage(error),
      );
    }
    blob.setName(attachment.path || attachment.fileName);
    blobs.push(blob);
  });

  if (partIndex === 1) {
    if (manifest.summaryCsv) {
      blobs.push(Utilities.newBlob(manifest.summaryCsv, 'text/csv', 'resumo.csv'));
    }
    if (manifest.checklistJson) {
      blobs.push(Utilities.newBlob(manifest.checklistJson, 'application/json', 'checklist.json'));
    }
  }

  var zipBlob;
  try {
    zipBlob = Utilities.zip(blobs, part.fileName);
  } catch (error) {
    throw new Error('Não foi possível gerar a parte ' + partIndex + ': ' + errorMessage(error));
  }

  var zipFile;
  try {
    zipFile = folder.createFile(zipBlob);
    shareExportFile(zipFile);
  } catch (error) {
    throw driveAccessError(error);
  }

  return {
    index: part.index,
    fileName: part.fileName,
    url: zipFile.getUrl(),
    downloadUrl: 'https://drive.google.com/uc?export=download&id=' + zipFile.getId(),
    size: zipFile.getSize(),
  };
}

function getChecklistExportFolder(checklist) {
  var checklistFolder = getChecklistAttachmentFolder(checklist);
  var folders = checklistFolder.getFoldersByName(EXPORTS_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return checklistFolder.createFolder(EXPORTS_FOLDER_NAME);
}

function csvCell(value) {
  return '"' + toText(value).replace(/"/g, '""') + '"';
}

function exportStatusLabel(status) {
  if (status === 'aprovado') return 'Aprovado';
  if (status === 'reprovado') return 'Reprovado';
  return 'Pendente';
}

function exportDate(value) {
  if (!value) return '';
  var date = new Date(value);
  if (isNaN(date.getTime())) return toText(value);
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');
}

function sanitizeFileName(value) {
  var name = toText(value)
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .slice(0, 180)
    .trim();
  return name || 'arquivo';
}

function attachmentKind(mimeType) {
  if (mimeType.indexOf('image/') === 0) return 'image';
  if (mimeType.indexOf('video/') === 0) return 'video';
  return 'file';
}

function driveAccessError(error) {
  var message = errorMessage(error);
  if (/permission|permissão|authorization|autoriza|scope|driveapp/i.test(message)) {
    return new Error(
      'O Apps Script ainda não tem permissão para acessar o Google Drive. ' +
        'No editor do Apps Script, execute authorizeDrive() (ou setup()), aceite a permissão do Drive ' +
        'e publique uma nova versão da implantação. Detalhe: ' +
        message,
    );
  }
  return error;
}

function getAttachmentsRootFolder() {
  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty('ATTACHMENTS_FOLDER_ID');

  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (error) {
      Logger.log('Pasta de anexos não encontrada; criando outra. ' + errorMessage(error));
    }
  }

  var folders = DriveApp.getFoldersByName(ATTACHMENTS_FOLDER_NAME);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(ATTACHMENTS_FOLDER_NAME);
  properties.setProperty('ATTACHMENTS_FOLDER_ID', folder.getId());
  return folder;
}

function getChecklistAttachmentFolder(checklist) {
  var root = getAttachmentsRootFolder();
  var parts = [checklist.aflCode, checklist.oc, checklist.siteId, checklist.templateName]
    .map(function (value) {
      return toText(value);
    })
    .filter(function (value) {
      return value !== '';
    });

  if (parts.length === 0) {
    parts.push(toText(checklist.title) || toText(checklist.id) || 'Relatório');
  }

  var folderName = sanitizeFileName(parts.join(' - ')).slice(0, 120) || 'Relatório';

  var folders = root.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return root.createFolder(folderName);
}

function getItemAttachmentFolder(checklist, item) {
  var checklistFolder = getChecklistAttachmentFolder(checklist);
  var index = toNumber(item.order, 0) + 1;
  var prefix = index < 10 ? '0' + index : String(index);
  var itemTitle = toText(item.title) || toText(item.id) || 'Item';
  var folderName = sanitizeFileName(prefix + ' - ' + itemTitle).slice(0, 120) || 'Item';

  var folders = checklistFolder.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return checklistFolder.createFolder(folderName);
}

function getChecklistGeneralAttachmentsFolder(checklist) {
  var checklistFolder = getChecklistAttachmentFolder(checklist);
  var folderName = '00 - Anexos do relatório';
  var folders = checklistFolder.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return checklistFolder.createFolder(folderName);
}

function shareAttachment(file) {
  try {
    file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    return;
  } catch (error) {
    // Contas pessoais podem não aceitar compartilhamento por domínio.
  }
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (error) {
    Logger.log('Não foi possível compartilhar o anexo por link: ' + errorMessage(error));
  }
}

function shareExportFile(file) {
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return;
  } catch (error) {
    Logger.log('Não foi possível tornar o ZIP público; tentando domínio: ' + errorMessage(error));
  }
  try {
    file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (error) {
    Logger.log('Não foi possível compartilhar o ZIP por link: ' + errorMessage(error));
  }
}


function completeChecklist(payload) {
  return withLock(function () {
    var id = toText(payload.id);
    var checklist = getChecklistById(id);
    if (!checklist) throw new Error('Relatório não encontrado.');
    if (checklist.status === 'concluido') return checklist;
    if (checklist.items.length === 0) throw new Error('O relatório não possui itens.');

    var pending = checklist.items.filter(function (item) {
      return item.status === 'pendente';
    }).length;
    if (pending > 0) {
      throw new Error('Avalie todos os itens antes de concluir o relatório.');
    }
    var missingEvidenceError = null;
    checklist.items.forEach(function (item) {
      if (!missingEvidenceError && item.status === 'aprovado') {
        missingEvidenceError = evidenceRequirementError(item, 'concluir');
      }
    });
    if (missingEvidenceError) {
      throw new Error(missingEvidenceError);
    }

    var now = nowIso();
    updateRecord(SHEETS.checklists, id, {
      status: 'concluido',
      completedAt: now,
      updatedAt: now,
    });

    logHistory(actorName(payload.actor), 'checklist.completed', 'checklist', id, checklist.title, {
      approved: checklist.items.filter(function (item) { return item.status === 'aprovado'; }).length,
      rejected: checklist.items.filter(function (item) { return item.status === 'reprovado'; }).length,
    });

    return getChecklistById(id);
  });
}

function reopenChecklist(payload) {
  return withLock(function () {
    var id = toText(payload.id);
    var checklist = getChecklistById(id);
    if (!checklist) throw new Error('Relatório não encontrado.');
    if (checklist.status === 'em_andamento') return checklist;

    var previousRevision = normalizeRevision(checklist.revision);
    var revision = nextRevision(previousRevision);
    updateRecord(SHEETS.checklists, id, {
      status: 'em_andamento',
      completedAt: '',
      revision: revision,
      updatedAt: nowIso(),
    });

    logHistory(actorName(payload.actor), 'checklist.reopened', 'checklist', id, checklist.title, {
      previousRevision: previousRevision,
      revision: revision,
    });

    return getChecklistById(id);
  });
}

function deleteChecklist(payload) {
  return withLock(function () {
    var id = toText(payload.id);
    var checklist = getChecklistById(id);
    if (!checklist) throw new Error('Relatório não encontrado.');

    checklist.items.forEach(function (item) {
      (item.attachments || []).forEach(function (attachment) {
        if (attachment.driveFileId) {
          try {
            DriveApp.getFileById(attachment.driveFileId).setTrashed(true);
          } catch (error) {
            Logger.log('Não foi possível mover o anexo para a lixeira: ' + errorMessage(error));
          }
        }
      });
    });

    (checklist.attachments || []).forEach(function (attachment) {
      if (attachment.driveFileId) {
        try {
          DriveApp.getFileById(attachment.driveFileId).setTrashed(true);
        } catch (error) {
          Logger.log('Não foi possível mover o anexo para a lixeira: ' + errorMessage(error));
        }
      }
    });

    deleteWhere(SHEETS.checklists, function (row) {
      return toText(row.id) === id;
    });
    deleteWhere(SHEETS.checklistItems, function (row) {
      return toText(row.checklistId) === id;
    });
    deleteWhere(SHEETS.attachments, function (row) {
      return toText(row.checklistId) === id;
    });

    logHistory(actorName(payload.actor), 'checklist.deleted', 'checklist', id, checklist.title, {
      templateName: checklist.templateName,
    });

    return { id: id };
  });
}

/* ------------------------------------------------------------------ */
/* Histórico                                                           */
/* ------------------------------------------------------------------ */

function listHistory(limit) {
  var parsedLimit = Math.max(1, Math.min(1000, toNumber(limit, 300)));
  return readObjects(SHEETS.history)
    .map(rowToHistory)
    .sort(sortByTimestampDesc)
    .slice(0, parsedLimit);
}
