import { zipSync } from 'fflate';
import type {
  Attachment,
  Checklist,
  ChecklistApi,
  ChecklistExport,
  ChecklistInput,
  ChecklistPdfExport,
  ChecklistUpdateInput,
  ChecklistXlsxExport,
  CommentInput,
  DeleteAttachmentInput,
  ExportPartResult,
  FieldAttachmentInput,
  FieldLinkResult,
  HistoryEntry,
  PublicExport,
  PublicFieldUpload,
  ReviewInput,
  Template,
  TemplateInput,
  TemplateItem,
  UploadAttachmentInput,
} from '../types';
import { createImageThumbnail } from './image';
import { nextRevision, normalizeRevision } from './format';
import {
  countEvidenceAttachments,
  evidenceAttachmentKind,
  evidenceRequirementError,
  evidenceUnit,
  getEvidenceTypeInfo,
  itemEvidenceCount,
  normalizeEvidenceType,
  normalizeQuantity,
  normalizeYesNoAnswer,
} from './evidence';

const STORAGE_KEY = 'afl-docs-checklist:demo:v4';
const EXPORTS_STORAGE_KEY = 'afl-docs-checklist:demo:exports:v1';
const FIELD_LINKS_STORAGE_KEY = 'afl-docs-checklist:demo:field-links:v1';
const DEFAULT_ACTOR = 'Equipe QA';
const MAX_DEMO_ATTACHMENT_BYTES = 2 * 1024 * 1024;

interface StoredFieldLink {
  token: string;
  checklistId: string;
  createdAt: string;
}

interface DemoData {
  templates: Template[];
  checklists: Checklist[];
  history: HistoryEntry[];
}

interface StoredExport extends PublicExport {
  zipBase64?: string;
}

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function daysAgo(days: number, hour = 9): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 30, 0, 0);
  return date.toISOString();
}

function withEvidenceDefaults(
  items: Array<Omit<TemplateItem, 'evidenceType' | 'minCount' | 'maxCount'>>,
): TemplateItem[] {
  return items.map((item) => ({
    ...item,
    evidenceType: 'photo',
    minCount: 0,
    maxCount: 0,
  }));
}

const MICROWAVE_TEMPLATE_SECTIONS: Array<{ section: string; titles: string[] }> = [
  {
    section: 'Informações Gerais',
    titles: [
      '1.1 Placa do Site',
      '1.2 Entrada do Site - Panorâmica',
      '1.3.1 Área do Site',
      '1.3.2 Área do Site',
      '1.3.3 Área do Site',
      '1.3.4 Área do Site',
      '1.4 Gab Utiliz Aberto',
      '1.5 IDU',
      '1.6.RÉGUA DID',
      '1.7 Alimentação da IDU',
      '1.8 Disjuntor Via A - Capacidade',
      '1.8.1 Disjuntor Via A - Etiqueta',
      '1.9 Disjuntor Via B - Capacidade',
      '1.9.1 Disjuntor Via B - Etiqueta',
      '1.10 Etiqueta da IDU',
      '1.11 Etiqueta ZTE da IDU',
      '1.12 Id dos Tributários na IDU',
      '1.13 Foto da PDU',
      '1.14 Alarmes externos',
      '1.14.1 Alarmes externos - Complementar 01',
      '1.15 Cabo NMGT',
      '1.16 ID dos cabos FI na IDU',
      '1.16.1 ID dos cabos FI na IDU - Complementar 01',
      '1.17 Proteção IDU',
      '1.18 Aterramento da IDU (barra)',
      '1.19 Foto do aterramento da IDU',
      '1.20.Id dos Cabos FI (Indoor) (Com anilhas na direção do enlace)',
      '1.20.1.Id dos Cabos FI (Indoor) (Com anilhas na direção do enlace)- Complementar 01',
      '1.20.2.Id dos Cabos FI (Indoor) (Com anilhas na direção do enlace)- Complementar 02',
      '1.21.Id cabos FI (Outdoor) (Com anilhas com direção do enlace)',
      '1.21.1.Id cabos FI (Outdoor) (Com anilhas com direção do enlace) - Complementar 01',
      '1.21.2.Id cabos FI (Outdoor) (Com anilhas com direção do enlace) - Complementar 02',
      '1.22.Foto do crachá da IDU legível',
      '1.23.Entrada do cabo de FI no Gabinete',
      '1.24 Aterramento dos cabos FI e foto do aterramento na placa da torre',
      '1.24.1 Aterramento dos cabos FI e foto do aterramento na placa da torre - Complementar 01',
      '1.25 Esteiramento Horizontal (Evidenciar fixação com FEEDER CLAMP)',
      '1.25.1 Esteiramento Horizontal (Evidenciar fixação com FEEDER CLAMP) - Complementar',
      '1.26 Esteiramento Vertical (Evidenciar fixação com FEEDER CLAMP)',
      '1.26.1 Esteiramento Vertical (Evidenciar fixação com FEEDER CLAMP) - Complementar',
      '1.27.Antena Instalada',
      '1.27.1 Antena Instalada - Complementar 01',
      '1.28 Antena + barra Azimute',
      '1.29 ODU Instalada',
      '1.29.1 ODU Instalada - Complementar 01',
      '1.29.2 ODU Instalada - Complementar 02',
      '1.30 Proteção ODU',
      '1.31 Etiqueta Anatel e da Antena',
      '1.31.1.Etiqueta Anatel e da Antena - Complementar',
      '1.32.Etiqueta ODU',
      '1.32.1. Etiqueta ODU - Complementar 01',
      '1.32.2. Etiqueta ODU - Complementar 02',
      '1.32.3.Etiqueta ODU - Complementar 03',
      '1.33 Aterramento da ODU',
      '1.33.1 Aterramento da ODU - Complementar 01',
      '1.33.2 Aterramento da ODU - Complementar 02',
      '1.33.3.Aterramento da ODU - Complementar 03',
      '1.34 Isolamento do cabo FI',
      '1.34.1 Isolamento do cabo FI - Complementar 01',
      '1.34.2 Isolamento do cabo FI - Complementar 02',
      '1.34.3 Isolamento do cabo FI - Complementar 03',
      '1.35 Acoplador',
      '1.35.1 Acoplador - Complementar 01',
      '1.36 Etiqueta do Acoplador e/ou híbrida',
      '1.36.1 Etiqueta do Acoplador e/ou híbrida - Complementar',
      '1.37 Cabo Flex na híbrida e na antena',
      '1.37.1.Cabo Flex na híbrida e na antena - Complementar 01',
      '1.37.2.Cabo Flex na híbrida e na antena - Complementar 02',
      '1.37.3.Cabo Flex na híbrida e na antena - Complementar 03',
      '1.38.Gab Utiliz Fechado',
      '1.39.Número de série equipamento',
      '1.39.1 Número de série equipamento',
      '1.39.2 Número de série equipamento',
      '1.39.3 Número de série equipamento',
      '1.39.4 Número de série equipamento',
      '1.39.5 Número de série equipamento',
      '1.39.6 Número de série equipamento',
      '1.39.7 Número de série equipamento',
    ],
  },
  {
    section: 'Fotos Antes da Instalação',
    titles: [
      'Fotos à partir do solo evidenciando o sistema irradiante (Contra Visada - SEM ZOOM) - Antes da instalação',
      'Foto complementar - Antes da instalação',
      'Fotos à partir do solo evidenciando o sistema irradiante (Contra Visada - COM ZOOM) - Antes da instalação',
      'Foto complementar - Antes da instalação',
    ],
  },
  {
    section: 'Fotos Depois da Instalação',
    titles: [
      'Fotos à partir do solo evidenciando o sistema irradiante (Contra Visada - COM ZOOM) - Depois da instalação',
      'Foto Complementar - Depois da instalação',
      'Foto mostrando a trena indicando a faixa de altura onde a antena está instalada',
      'Foto evidenciando a limpeza do Site',
      'Foto evidenciando a limpeza do site',
      'Foto evidenciando a limpeza do site',
      'Foto lixo/equipamento - fora responsabilidade vendor',
      'Foto lixo/equipamento - fora responsabilidade vendor',
      'Foto lixo/equipamento - fora responsabilidade vendor',
      'Foto lixo/equipamento - fora responsabilidade vendor',
    ],
  },
];

function buildMicrowaveTemplateItems(): TemplateItem[] {
  const items: TemplateItem[] = [];
  MICROWAVE_TEMPLATE_SECTIONS.forEach((group) => {
    group.titles.forEach((title) => {
      items.push({
        id: `ti-mic-${items.length}`,
        section: group.section,
        title,
        description: '',
        required: true,
        evidenceType: 'photo',
        minCount: 1,
        maxCount: 0,
        order: items.length,
      });
    });
  });
  return items;
}

function seedData(): DemoData {
  const docsItems = withEvidenceDefaults([
    {
      id: 'ti-docs-sumario',
      section: 'Conteúdo',
      title: 'Sumário e links internos revisados',
      description: 'Todos os links do sumário apontam para as páginas corretas e não há âncoras quebradas.',
      required: true,
      order: 0,
    },
    {
      id: 'ti-docs-exemplos',
      section: 'Conteúdo',
      title: 'Exemplos de código testados',
      description: 'Os snippets foram executados na versão atual e os resultados exibidos conferem.',
      required: true,
      order: 1,
    },
    {
      id: 'ti-docs-changelog',
      section: 'Conteúdo',
      title: 'Changelog atualizado',
      description: 'A página de changelog contém as mudanças desta versão, com links para os PRs.',
      required: false,
      order: 2,
    },
    {
      id: 'ti-docs-revisao',
      section: 'Revisão',
      title: 'Revisão técnica concluída',
      description: 'Outra pessoa do time revisou os detalhes técnicos e aprovou o conteúdo.',
      required: true,
      order: 3,
    },
    {
      id: 'ti-docs-ortografia',
      section: 'Revisão',
      title: 'Ortografia e gramática revisadas',
      description: 'Texto revisado com apoio de corretor e sem erros de digitação conhecidos.',
      required: false,
      order: 4,
    },
    {
      id: 'ti-docs-build',
      section: 'Publicação',
      title: 'Build da documentação sem erros',
      description: 'O pipeline de build concluiu com sucesso e sem warnings bloqueantes.',
      required: true,
      order: 5,
    },
    {
      id: 'ti-docs-publicado',
      section: 'Publicação',
      title: 'Página publicada e acessível',
      description: 'A página responde em produção e o menu de navegação aponta para ela.',
      required: true,
      order: 6,
    },
    {
      id: 'ti-docs-divulgacao',
      section: 'Publicação',
      title: 'Link compartilhado nos canais internos',
      description: 'Divulgação feita no canal de produto e no canal de engenharia.',
      required: false,
      order: 7,
    },
  ]);

  const releaseItems = withEvidenceDefaults([
    {
      id: 'ti-rel-regressao',
      section: 'Qualidade',
      title: 'Testes de regressão executados',
      description: 'Suíte de regressão executada no ambiente de homologação com resultado verde.',
      required: true,
      order: 0,
    },
    {
      id: 'ti-rel-aceite',
      section: 'Qualidade',
      title: 'Critérios de aceite validados',
      description: 'Cada história do release teve os critérios de aceite conferidos pelo responsável.',
      required: true,
      order: 1,
    },
    {
      id: 'ti-rel-defeitos',
      section: 'Qualidade',
      title: 'Defeitos críticos zerados',
      description: 'Não há bugs de severidade crítica ou alta abertos para esta versão.',
      required: true,
      order: 2,
    },
    {
      id: 'ti-rel-dependencias',
      section: 'Segurança',
      title: 'Dependências sem vulnerabilidades críticas',
      description: 'Relatório de análise de dependências revisado; nenhuma vulnerabilidade crítica pendente.',
      required: true,
      order: 3,
    },
    {
      id: 'ti-rel-permissoes',
      section: 'Segurança',
      title: 'Permissões e acessos revisados',
      description: 'Novos endpoints e recursos possuem as permissões corretas e seguem o menor privilégio.',
      required: false,
      order: 4,
    },
    {
      id: 'ti-rel-backup',
      section: 'Deploy',
      title: 'Backup realizado',
      description: 'Backup do banco e dos artefatos concluído antes da janela de deploy.',
      required: true,
      order: 5,
    },
    {
      id: 'ti-rel-rollback',
      section: 'Deploy',
      title: 'Plano de rollback definido',
      description: 'Responsável, comandos e critérios de acionamento do rollback documentados.',
      required: true,
      order: 6,
    },
    {
      id: 'ti-rel-monitoramento',
      section: 'Deploy',
      title: 'Monitoramento ativo após deploy',
      description: 'Dashboards e alertas acompanhados por 30 minutos após a publicação.',
      required: true,
      order: 7,
    },
  ]);

  const microwaveItems = buildMicrowaveTemplateItems();

  const templates: Template[] = [
    {
      id: 'tpl-documentacao',
      name: 'Publicação de documentação',
      description: 'Valida conteúdo, revisão e publicação de uma página ou seção de documentação.',
      category: 'Documentação',
      createdAt: daysAgo(21),
      updatedAt: daysAgo(3, 16),
      items: docsItems,
    },
    {
      id: 'tpl-release',
      name: 'Homologação de release',
      description: 'Relatório de qualidade, segurança e deploy para liberar uma nova versão.',
      category: 'Qualidade',
      createdAt: daysAgo(15),
      updatedAt: daysAgo(1, 11),
      items: releaseItems,
    },
    {
      id: 'tpl-microwave',
      name: 'Relatório de Microwave - Padrão',
      description: 'Modelo FAM de instalação com Ponta A e Ponta B, itens numerados e fotos em duas colunas.',
      category: 'Instalação',
      createdAt: daysAgo(10),
      updatedAt: daysAgo(0, 8),
      items: microwaveItems,
    },
  ];

  const checklistItems = releaseItems.map((item) => ({
    ...item,
    status: 'pendente' as const,
    reason: '',
    comment: '',
    reviewedBy: '',
    reviewedAt: '',
    attachments: [],
  }));

  const sampleChecklist: Checklist = {
    id: 'chk-release-demo',
    templateId: 'tpl-release',
    templateName: 'Homologação de release',
    title: 'Release 2026.12 - Homologação',
    client: 'Cliente Aurora',
    aflCode: 'AFL-REL-2026-12',
    oc: 'OC-118',
    siteId: 'SITE-SP-01',
    assignee: 'Marina Costa',
    notes: 'Janela de deploy prevista para sexta-feira, 18h. Validar com o time de plantão.',
    status: 'em_andamento',
    revision: 'A',
    isMicrowave: false,
    end: '',
    endId: '',
    linkKey: '',
    createdAt: daysAgo(2, 10),
    updatedAt: daysAgo(0, 9),
    completedAt: '',
    attachments: [],
    items: checklistItems.map((item, index) => {
      if (index === 0 || index === 1 || index === 5) {
        return {
          ...item,
          id: `ci-${index}`,
          templateItemId: item.id,
          status: 'aprovado',
          reviewedBy: 'Marina Costa',
          reviewedAt: daysAgo(1, 14),
        };
      }
      if (index === 2) {
        return {
          ...item,
          id: `ci-${index}`,
          templateItemId: item.id,
          status: 'reprovado',
          reason: 'Ainda existe um defeito de severidade alta aberto (BUG-1842) aguardando correção.',
          reviewedBy: 'Marina Costa',
          reviewedAt: daysAgo(0, 9),
        };
      }
      return { ...item, id: `ci-${index}`, templateItemId: item.id };
    }),
  };

  const history: HistoryEntry[] = [
    {
      id: uid(),
      timestamp: sampleChecklist.createdAt,
      actor: 'Marina Costa',
      action: 'checklist.created',
      entityType: 'checklist',
      entityId: sampleChecklist.id,
      entityName: sampleChecklist.title,
      details: {
        templateName: sampleChecklist.templateName,
        itemCount: releaseItems.length,
        aflCode: sampleChecklist.aflCode,
        oc: sampleChecklist.oc,
        siteId: sampleChecklist.siteId,
      },
    },
    {
      id: uid(),
      timestamp: daysAgo(1, 14),
      actor: 'Marina Costa',
      action: 'checklist.item_reviewed',
      entityType: 'checklist',
      entityId: sampleChecklist.id,
      entityName: sampleChecklist.title,
      details: {
        itemTitle: releaseItems[0].title,
        section: releaseItems[0].section,
        status: 'aprovado',
      },
    },
    {
      id: uid(),
      timestamp: daysAgo(0, 9),
      actor: 'Marina Costa',
      action: 'checklist.item_reviewed',
      entityType: 'checklist',
      entityId: sampleChecklist.id,
      entityName: sampleChecklist.title,
      details: {
        itemTitle: releaseItems[2].title,
        section: releaseItems[2].section,
        status: 'reprovado',
        reason: 'Ainda existe um defeito de severidade alta aberto (BUG-1842) aguardando correção.',
      },
    },
  ];

  return { templates, checklists: [sampleChecklist], history };
}

function load(): DemoData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoData;
      if (parsed && Array.isArray(parsed.templates)) {
        if (!parsed.templates.some((template) => template.id === 'tpl-microwave')) {
          parsed.templates.push({
            id: 'tpl-microwave',
            name: 'Relatório de Microwave - Padrão',
            description:
              'Modelo FAM de instalação com Ponta A e Ponta B, itens numerados e fotos em duas colunas.',
            category: 'Instalação',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            items: buildMicrowaveTemplateItems(),
          });
          persist(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // A demo data inválida é substituída pelo seed abaixo.
  }
  const seed = seedData();
  persist(seed);
  return seed;
}

function persist(data: DemoData): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadExports(): StoredExport[] {
  try {
    const raw = window.localStorage.getItem(EXPORTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as StoredExport[];
    }
  } catch {
    // Dados de exportação inválidos são ignorados.
  }
  return [];
}

function persistExports(exports: StoredExport[]): void {
  window.localStorage.setItem(EXPORTS_STORAGE_KEY, JSON.stringify(exports));
}

function loadFieldLinks(): StoredFieldLink[] {
  try {
    const raw = window.localStorage.getItem(FIELD_LINKS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as StoredFieldLink[];
    }
  } catch {
    // Dados de links de campo inválidos são ignorados.
  }
  return [];
}

function persistFieldLinks(links: StoredFieldLink[]): void {
  window.localStorage.setItem(FIELD_LINKS_STORAGE_KEY, JSON.stringify(links));
}

function toFieldUpload(token: string, checklist: Checklist): PublicFieldUpload {
  return {
    token,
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
      .filter((item) => evidenceAttachmentKind(normalizeEvidenceType(item.evidenceType)) !== null)
      .sort((a, b) => a.order - b.order)
      .map((item) => ({
        id: item.id,
        section: item.section,
        title: item.title,
        description: item.description,
        order: item.order,
        required: item.required,
        evidenceType: normalizeEvidenceType(item.evidenceType),
        minCount: item.minCount ?? 0,
        maxCount: item.maxCount ?? 0,
        status: item.status,
        attachments: (item.attachments || []).map((attachment) => ({ ...attachment })),
      })),
  };
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function normalizeItems(items: TemplateInput['items']): TemplateItem[] {
  return items
    .map((item, index) => ({
      id: item.id || uid(),
      section: (item.section || 'Geral').trim() || 'Geral',
      title: item.title.trim(),
      description: (item.description || '').trim(),
      required: Boolean(item.required),
      evidenceType: normalizeEvidenceType(item.evidenceType),
      minCount: Math.max(0, Math.floor(Number(item.minCount) || 0)),
      maxCount: Math.max(0, Math.floor(Number(item.maxCount) || 0)),
      order: index,
    }))
    .filter((item) => item.title.length > 0);
}

function history(
  data: DemoData,
  entry: Omit<HistoryEntry, 'id' | 'timestamp'> & { timestamp?: string },
): void {
  data.history.unshift({
    id: uid(),
    timestamp: entry.timestamp || new Date().toISOString(),
    actor: entry.actor || DEFAULT_ACTOR,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    entityName: entry.entityName,
    details: entry.details,
  });
}

const wait = (ms = 120) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function safeFileName(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 160) || 'arquivo';
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

function pdfEscape(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapPdfLine(value: string, max = 92): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  words.forEach((word) => {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  });
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function buildSimplePdf(lines: string[]): Uint8Array {
  const linesPerPage = 54;
  const pages: string[][] = [];
  for (let index = 0; index < lines.length; index += linesPerPage) {
    pages.push(lines.slice(index, index + linesPerPage));
  }
  if (pages.length === 0) pages.push(['']);

  const objects: string[] = [];
  const pageObjectNumber = (index: number) => 4 + index * 2;
  const kids = pages.map((_page, index) => `${pageObjectNumber(index)} 0 R`).join(' ');
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  pages.forEach((pageLines, index) => {
    const contentNumber = pageObjectNumber(index) + 1;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNumber} 0 R >>`,
    );
    const content = [
      'BT',
      '/F1 10 Tf',
      '40 800 Td',
      '14 TL',
      ...pageLines.map((line) => `(${pdfEscape(line)}) Tj T*`),
      'ET',
    ].join('\n');
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let index = 0; index < pdf.length; index += 1) {
    bytes[index] = pdf.charCodeAt(index) & 0xff;
  }
  return bytes;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function xlsxColumn(index: number): string {
  let result = '';
  let current = index + 1;
  while (current > 0) {
    const remainder = (current - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    current = Math.floor((current - 1) / 26);
  }
  return result;
}

function buildModelXlsx(rows: string[][]): Uint8Array {
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const ref = `${xlsxColumn(columnIndex)}${rowIndex + 1}`;
          const style = rowIndex === 0 ? ' s="1"' : '';
          return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join('');
  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="2" width="42" customWidth="1"/>' +
    '<col min="3" max="3" width="4" customWidth="1"/><col min="4" max="4" width="42" customWidth="1"/>' +
    '<col min="5" max="5" width="42" customWidth="1"/></cols>' +
    `<sheetData>${sheetRows}</sheetData></worksheet>`;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    ),
    '_rels/.rels': new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    ),
    'xl/workbook.xml': new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Relatório" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
    ),
    'xl/styles.xml': new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>' +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border/></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
        '</styleSheet>',
    ),
    'xl/worksheets/sheet1.xml': new TextEncoder().encode(sheetXml),
  };
  return zipSync(files, { level: 6 });
}

function exportStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function exportDateLabel(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export const mockApi: ChecklistApi = {
  demoMode: true,

  async listTemplates() {
    await wait();
    const data = load();
    return clone([...data.templates].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  },

  async getTemplate(id) {
    await wait();
    const data = load();
    const template = data.templates.find((item) => item.id === id);
    return template ? clone(template) : null;
  },

  async saveTemplate(input: TemplateInput) {
    await wait();
    const data = load();
    const now = new Date().toISOString();
    const items = normalizeItems(input.items);
    if (!input.name.trim()) throw new Error('Informe o nome do template.');
    if (items.length === 0) throw new Error('Adicione pelo menos um item ao template.');

    let template = input.id ? data.templates.find((item) => item.id === input.id) : undefined;
    if (input.id && !template) throw new Error('Template não encontrado.');

    if (template) {
      template.name = input.name.trim();
      template.description = (input.description || '').trim();
      template.category = (input.category || '').trim();
      template.updatedAt = now;
      template.items = items;
      history(data, {
        actor: input.actor || DEFAULT_ACTOR,
        action: 'template.updated',
        entityType: 'template',
        entityId: template.id,
        entityName: template.name,
        details: { itemCount: items.length },
      });
    } else {
      template = {
        id: uid(),
        name: input.name.trim(),
        description: (input.description || '').trim(),
        category: (input.category || '').trim(),
        createdAt: now,
        updatedAt: now,
        items,
      };
      data.templates.push(template);
      history(data, {
        actor: input.actor || DEFAULT_ACTOR,
        action: 'template.created',
        entityType: 'template',
        entityId: template.id,
        entityName: template.name,
        details: { itemCount: items.length },
      });
    }

    persist(data);
    return clone(template);
  },

  async deleteTemplate(id, actor) {
    await wait();
    const data = load();
    const template = data.templates.find((item) => item.id === id);
    if (!template) throw new Error('Template não encontrado.');
    data.templates = data.templates.filter((item) => item.id !== id);
    history(data, {
      actor: actor || DEFAULT_ACTOR,
      action: 'template.deleted',
      entityType: 'template',
      entityId: template.id,
      entityName: template.name,
      details: { itemCount: template.items.length },
    });
    persist(data);
  },

  async listChecklists() {
    await wait();
    const data = load();
    return clone([...data.checklists].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  },

  async getChecklist(id) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === id);
    return checklist ? clone(checklist) : null;
  },

  async createChecklist(input: ChecklistInput) {
    await wait();
    const data = load();
    const template = data.templates.find((item) => item.id === input.templateId);
    if (!template) throw new Error('Template não encontrado.');
    if (!input.title.trim()) throw new Error('Informe o título do relatório.');

    const now = new Date().toISOString();
    const checklist: Checklist = {
      id: uid(),
      templateId: template.id,
      templateName: template.name,
      title: input.title.trim(),
      client: (input.client || '').trim(),
      aflCode: (input.aflCode || '').trim(),
      oc: (input.oc || '').trim(),
      siteId: (input.siteId || '').trim(),
      assignee: (input.assignee || '').trim(),
      notes: (input.notes || '').trim(),
      status: 'em_andamento',
      revision: 'A',
      isMicrowave: Boolean(input.microwave),
      end: input.end === 'A' || input.end === 'B' ? input.end : '',
      endId: (input.endId || '').trim(),
      linkKey: input.microwave ? (input.linkKey || '').trim() : '',
      createdAt: now,
      updatedAt: now,
      completedAt: '',
      attachments: [],
      items: template.items.map((item) => ({
        id: uid(),
        templateItemId: item.id,
        section: item.section,
        title: item.title,
        description: item.description,
        required: item.required,
        evidenceType: normalizeEvidenceType(item.evidenceType),
        minCount: item.minCount ?? 0,
        maxCount: item.maxCount ?? 0,
        order: item.order,
        status: 'pendente',
        reason: '',
        comment: '',
        reviewedBy: '',
        reviewedAt: '',
        attachments: [],
      })),
    };

    data.checklists.push(checklist);
    const links = loadFieldLinks();
    if (!links.some((entry) => entry.checklistId === checklist.id)) {
      links.push({
        token: uid().replace(/-/g, ''),
        checklistId: checklist.id,
        createdAt: now,
      });
      persistFieldLinks(links);
    }
    history(data, {
      actor: input.actor || DEFAULT_ACTOR,
      action: 'checklist.created',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        templateName: checklist.templateName,
        itemCount: checklist.items.length,
        aflCode: checklist.aflCode,
        oc: checklist.oc,
        siteId: checklist.siteId,
        isMicrowave: checklist.isMicrowave,
        end: checklist.end,
        endId: checklist.endId || '',
        linkKey: checklist.linkKey || '',
      },
    });
    persist(data);
    return clone(checklist);
  },

  async updateChecklist(input: ChecklistUpdateInput) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === input.id);
    if (!checklist) throw new Error('Relatório não encontrado.');
    if (!input.title.trim()) throw new Error('Informe o título do relatório.');

    checklist.title = input.title.trim();
    checklist.client = (input.client || '').trim();
    checklist.aflCode = (input.aflCode || '').trim();
    checklist.oc = (input.oc || '').trim();
    checklist.siteId = (input.siteId || '').trim();
    checklist.assignee = (input.assignee || '').trim();
    checklist.notes = (input.notes || '').trim();
    if (input.endId !== undefined) checklist.endId = input.endId.trim();
    if (checklist.isMicrowave && input.linkKey !== undefined) {
      checklist.linkKey = input.linkKey.trim();
    }
    checklist.updatedAt = new Date().toISOString();

    history(data, {
      actor: input.actor || DEFAULT_ACTOR,
      action: 'checklist.updated',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        assignee: checklist.assignee,
        client: checklist.client,
        aflCode: checklist.aflCode,
        oc: checklist.oc,
        siteId: checklist.siteId,
      },
    });

    persist(data);
    return clone(checklist);
  },

  async reviewItem(input: ReviewInput) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === input.checklistId);
    if (!checklist) throw new Error('Relatório não encontrado.');
    if (checklist.status === 'concluido') throw new Error('Reabra o relatório antes de avaliar itens.');
    const item = checklist.items.find((entry) => entry.id === input.itemId);
    if (!item) throw new Error('Item não encontrado.');
    if (input.status === 'reprovado' && !(input.reason || '').trim()) {
      throw new Error('Informe o motivo da reprovação.');
    }
    const evidenceError = evidenceRequirementError(item, 'aprovar');
    if (input.status === 'aprovado' && evidenceError) {
      throw new Error(evidenceError);
    }

    item.status = input.status;
    item.reason = input.status === 'reprovado' ? (input.reason || '').trim() : '';
    item.reviewedBy = (input.actor || DEFAULT_ACTOR).trim();
    item.reviewedAt = new Date().toISOString();
    checklist.updatedAt = item.reviewedAt;

    history(data, {
      actor: item.reviewedBy,
      action: 'checklist.item_reviewed',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        itemTitle: item.title,
        section: item.section,
        status: item.status,
        reason: item.reason,
      },
    });

    persist(data);
    return clone(checklist);
  },

  async updateItemComment(input: CommentInput) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === input.checklistId);
    if (!checklist) throw new Error('Relatório não encontrado.');
    const item = checklist.items.find((entry) => entry.id === input.itemId);
    if (!item) throw new Error('Item não encontrado.');

    let nextComment = input.comment.trim();
    if (normalizeEvidenceType(item.evidenceType) === 'yesno') {
      if (nextComment && !normalizeYesNoAnswer(nextComment)) {
        throw new Error('Resposta inválida. Use Sim ou Não.');
      }
      nextComment = normalizeYesNoAnswer(nextComment);
    }
    if (normalizeEvidenceType(item.evidenceType) === 'quantity') {
      const quantity = normalizeQuantity(nextComment);
      if (!quantity.valid) {
        throw new Error('Informe uma quantidade numérica maior ou igual a zero.');
      }
      if (quantity.number !== null) {
        const min = item.minCount ?? 0;
        const max = item.maxCount ?? 0;
        if (min > 0 && quantity.number < min) {
          throw new Error(`A quantidade deve ser no mínimo ${min}.`);
        }
        if (max > 0 && quantity.number > max) {
          throw new Error(`A quantidade deve ser no máximo ${max}.`);
        }
      }
      nextComment = quantity.value;
    }
    if (
      normalizeEvidenceType(item.evidenceType) === 'text' &&
      (item.maxCount ?? 0) > 0 &&
      nextComment.length > (item.maxCount ?? 0)
    ) {
      throw new Error(`Este item permite no máximo ${item.maxCount} caracteres.`);
    }

    item.comment = nextComment;
    checklist.updatedAt = new Date().toISOString();
    history(data, {
      actor: input.actor || DEFAULT_ACTOR,
      action: 'checklist.item_commented',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        itemTitle: item.title,
        section: item.section,
        comment: item.comment,
      },
    });
    persist(data);
    return clone(checklist);
  },

  async uploadAttachment(input: UploadAttachmentInput) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === input.checklistId);
    if (!checklist) throw new Error('Relatório não encontrado.');
    const item = input.itemId
      ? checklist.items.find((entry) => entry.id === input.itemId)
      : undefined;
    if (input.itemId && !item) throw new Error('Item não encontrado.');
    if (!input.fileName.trim()) throw new Error('Selecione um arquivo.');
    if (!input.dataBase64) throw new Error('Arquivo vazio ou inválido.');
    if (input.size > MAX_DEMO_ATTACHMENT_BYTES) {
      throw new Error('No modo demonstração, cada arquivo pode ter no máximo 2 MB.');
    }

    const mimeType = input.mimeType || 'application/octet-stream';
    const kind = mimeType.startsWith('image/')
      ? 'image'
      : mimeType.startsWith('video/')
        ? 'video'
        : 'file';
    if (item) {
      const evidenceType = normalizeEvidenceType(item.evidenceType);
      const expectedKind = evidenceAttachmentKind(evidenceType);
      if (!expectedKind) {
        throw new Error('Este item não aceita anexos.');
      }
      if (kind !== expectedKind) {
        throw new Error(`Este item aceita apenas ${getEvidenceTypeInfo(evidenceType).plural}.`);
      }
      const maxCount = item.maxCount ?? 0;
      const evidenceCount = countEvidenceAttachments(item.attachments, evidenceType);
      if (maxCount > 0 && evidenceCount >= maxCount) {
        throw new Error(
          `Este item permite no máximo ${maxCount} ${evidenceUnit(evidenceType, maxCount)}.`,
        );
      }
    }
    const now = new Date().toISOString();
    const dataUrl = `data:${mimeType};base64,${input.dataBase64}`;
    const thumbnailDataUrl =
      kind === 'image' && mimeType !== 'image/svg+xml'
        ? await createImageThumbnail(dataUrl)
        : undefined;
    const attachment = {
      id: uid(),
      fileName: input.fileName.trim(),
      mimeType,
      size: Number(input.size) || 0,
      driveFileId: '',
      driveUrl: '',
      kind: kind as 'image' | 'video' | 'file',
      createdAt: now,
      uploadedBy: (input.actor || DEFAULT_ACTOR).trim(),
      dataUrl,
      thumbnailDataUrl,
    };

    if (item) {
      item.attachments = [...(item.attachments || []), attachment];
    } else {
      checklist.attachments = [...(checklist.attachments || []), attachment];
    }
    checklist.updatedAt = now;

    history(data, {
      actor: attachment.uploadedBy,
      action: 'checklist.attachment_added',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        itemTitle: item ? item.title : 'Anexos do relatório',
        fileName: attachment.fileName,
        kind: attachment.kind,
        size: attachment.size,
      },
    });

    persist(data);
    return clone(checklist);
  },

  async deleteAttachment(input: DeleteAttachmentInput) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === input.checklistId);
    if (!checklist) throw new Error('Relatório não encontrado.');
    const item = input.itemId
      ? checklist.items.find((entry) => entry.id === input.itemId)
      : undefined;
    if (input.itemId && !item) throw new Error('Item não encontrado.');
    const sourceAttachments = item ? item.attachments || [] : checklist.attachments || [];
    const attachment = sourceAttachments.find((entry) => entry.id === input.attachmentId);
    if (!attachment) throw new Error('Anexo não encontrado.');

    if (item) {
      item.attachments = sourceAttachments.filter((entry) => entry.id !== input.attachmentId);
    } else {
      checklist.attachments = sourceAttachments.filter((entry) => entry.id !== input.attachmentId);
    }
    checklist.updatedAt = new Date().toISOString();

    history(data, {
      actor: input.actor || DEFAULT_ACTOR,
      action: 'checklist.attachment_removed',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        itemTitle: item ? item.title : 'Anexos do relatório',
        fileName: attachment.fileName,
        kind: attachment.kind,
      },
    });

    persist(data);
    return clone(checklist);
  },

  async exportChecklist(id, actor) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === id);
    if (!checklist) throw new Error('Relatório não encontrado.');
    if (checklist.status !== 'concluido') {
      throw new Error('Finalize o relatório antes de exportar.');
    }

    const files: Record<string, Uint8Array> = {};
    const csvLines = [
      ['Seção', 'Item', 'Status', 'Obrigatório', 'Avaliado por', 'Avaliado em', 'Motivo', 'Comentário', 'Anexos']
        .map(csvCell)
        .join(';'),
    ];
    const jsonItems: unknown[] = [];
    let attachmentCount = 0;

    checklist.items.forEach((item) => {
      const order = String(item.order + 1).padStart(2, '0');
      const itemFolder =
        safeFileName(`${order} - ${item.title}`).slice(0, 100) || order;
      const usedNames: Record<string, number> = {};
      const attachmentNames: string[] = [];

      (item.attachments || []).forEach((attachment) => {
        if (!attachment.dataUrl) return;
        const comma = attachment.dataUrl.indexOf(',');
        if (comma < 0) return;
        let fileName = safeFileName(attachment.fileName);
        const originalKey = `${itemFolder}/${fileName}`;
        const count = usedNames[originalKey] || 0;
        if (count > 0) {
          const dot = fileName.lastIndexOf('.');
          const base = dot > 0 ? fileName.slice(0, dot) : fileName;
          const extension = dot > 0 ? fileName.slice(dot) : '';
          fileName = `${base} (${count})${extension}`;
        }
        usedNames[originalKey] = count + 1;
        files[`${itemFolder}/${fileName}`] = base64ToBytes(
          attachment.dataUrl.slice(comma + 1),
        );
        attachmentNames.push(attachment.fileName);
        attachmentCount += 1;
      });

      csvLines.push(
        [
          item.section,
          item.title,
          item.status === 'aprovado'
            ? 'Aprovado'
            : item.status === 'reprovado'
              ? 'Reprovado'
              : 'Pendente',
          item.required ? 'Sim' : 'Não',
          item.reviewedBy,
          exportDateLabel(item.reviewedAt),
          item.reason,
          item.comment || '',
          attachmentNames.join(' | '),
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
        minCount: item.minCount ?? 0,
        maxCount: item.maxCount ?? 0,
        evidenceCount: itemEvidenceCount(item),
        status: item.status,
        reason: item.reason,
        comment: item.comment || '',
        reviewedBy: item.reviewedBy,
        reviewedAt: item.reviewedAt,
        attachments: (item.attachments || []).map((attachment) => ({
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          size: attachment.size,
        })),
      });
    });

    const generalAttachments = checklist.attachments || [];
    const generalFolder = '00 - Anexos do relatório';
    const generalNames: string[] = [];
    const generalUsed: Record<string, number> = {};
    generalAttachments.forEach((attachment) => {
      if (!attachment.dataUrl) return;
      const comma = attachment.dataUrl.indexOf(',');
      if (comma < 0) return;
      let fileName = safeFileName(attachment.fileName);
      const originalKey = `${generalFolder}/${fileName}`;
      const count = generalUsed[originalKey] || 0;
      if (count > 0) {
        const dot = fileName.lastIndexOf('.');
        const base = dot > 0 ? fileName.slice(0, dot) : fileName;
        const extension = dot > 0 ? fileName.slice(dot) : '';
        fileName = `${base} (${count})${extension}`;
      }
      generalUsed[originalKey] = count + 1;
      files[`${generalFolder}/${fileName}`] = base64ToBytes(
        attachment.dataUrl.slice(comma + 1),
      );
      generalNames.push(attachment.fileName);
      attachmentCount += 1;
    });

    if (generalAttachments.length > 0) {
      csvLines.push(
        ['Relatório', 'Anexos do relatório', '', '', '', '', '', generalNames.join(' | ')]
          .map(csvCell)
          .join(';'),
      );
    }

    const encoder = new TextEncoder();
    files['resumo.csv'] = encoder.encode(`\ufeff${csvLines.join('\r\n')}`);
    files['checklist.json'] = encoder.encode(
      JSON.stringify(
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
          checklistAttachments: generalAttachments.map((attachment) => ({
            fileName: attachment.fileName,
            mimeType: attachment.mimeType,
            size: attachment.size,
          })),
          exportedAt: new Date().toISOString(),
          exportedBy: actor || DEFAULT_ACTOR,
        },
        null,
        2,
      ),
    );

    const zipped = zipSync(files, { level: 6 });
    const blob = new Blob([zipped], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const baseName = [checklist.aflCode, checklist.oc, checklist.siteId, checklist.title]
      .filter((value) => value.trim() !== '')
      .join(' - ');
    const fileName = safeFileName(
      `${baseName || checklist.id} - export - ${exportStamp(now)}.zip`,
    );
    const createdAt = now.toISOString();
    const token = uid().replace(/-/g, '');
    const pageExport: StoredExport = {
      token,
      fileName,
      url,
      downloadUrl: url,
      size: blob.size,
      createdAt,
      attachmentCount,
      itemCount: checklist.items.length,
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
      items: checklist.items.map((item) => ({
        section: item.section,
        title: item.title,
        status: item.status,
        required: item.required,
        evidenceType: normalizeEvidenceType(item.evidenceType),
        minCount: item.minCount ?? 0,
        maxCount: item.maxCount ?? 0,
        reason: item.reason,
        comment: item.comment || '',
        reviewedBy: item.reviewedBy,
        reviewedAt: item.reviewedAt,
        attachmentCount: (item.attachments || []).length,
        evidenceCount: itemEvidenceCount(item),
      })),
      mode: 'zip',
      parts: [],
      zipBase64: zipped.length <= 3 * 1024 * 1024 ? bytesToBase64(zipped) : undefined,
    };
    const exports = loadExports();
    exports.unshift(pageExport);
    persistExports(exports);

    history(data, {
      actor: actor || DEFAULT_ACTOR,
      action: 'checklist.exported',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        fileName,
        size: blob.size,
        attachmentCount,
        itemCount: checklist.items.length,
        token,
      },
    });
    persist(data);

    return {
      fileName,
      url,
      downloadUrl: url,
      size: blob.size,
      createdAt,
      attachmentCount,
      token,
      pageUrl: `${window.location.origin}${window.location.pathname}?exportacao=${encodeURIComponent(token)}`,
      mode: 'zip',
      parts: [],
    } satisfies ChecklistExport;
  },

  async exportChecklistPdf(id, actor) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === id);
    if (!checklist) throw new Error('Relatório não encontrado.');

    const lines: string[] = [
      'Relatorio Instalacao',
      '',
      `OC: ${checklist.oc || 'Nao informado'}`,
      `SITEID: ${checklist.siteId || 'Nao informado'}`,
      `END ID: ${checklist.endId || 'Nao informado'}`,
      `VERSÃO 5.1 - Rev ${normalizeRevision(checklist.revision)}`,
      '',
      'ITENS',
    ];

    let currentSection = '';
    checklist.items.forEach((item, index) => {
      if (item.section !== currentSection) {
        currentSection = item.section;
        lines.push('', `Secao: ${currentSection}`);
      }
      const statusLabel =
        item.status === 'aprovado' ? 'Aprovado' : item.status === 'reprovado' ? 'Reprovado' : 'Pendente';
      lines.push(`#${index + 1} ${item.title} [${statusLabel}]`);
      if (item.description) lines.push(`   Criterio: ${item.description}`);
      const type = normalizeEvidenceType(item.evidenceType);
      if (type === 'text' || type === 'yesno' || type === 'quantity') {
        lines.push(`   Evidencia: ${item.comment || 'Sem evidencia'}`);
      } else {
        const names = (item.attachments || []).map((attachment) => attachment.fileName);
        lines.push(`   Anexos: ${names.length > 0 ? names.join(', ') : 'Nenhum'}`);
      }
      if (item.status === 'reprovado' && item.reason) lines.push(`   Motivo: ${item.reason}`);
    });

    const pdfLines = lines.flatMap((line) => (line ? wrapPdfLine(line) : ['']));
    const bytes = buildSimplePdf(pdfLines);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const baseName = [checklist.aflCode, checklist.oc, checklist.siteId, checklist.title]
      .filter((value) => value.trim() !== '')
      .join(' - ');
    const fileName = safeFileName(
      `${baseName || checklist.id} - Rev ${normalizeRevision(checklist.revision)} - ${exportStamp(now)}.pdf`,
    ).slice(0, 160);
    const createdAt = now.toISOString();

    history(data, {
      actor: actor || DEFAULT_ACTOR,
      action: 'checklist.pdf_exported',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: { fileName, size: blob.size },
    });
    persist(data);

    return {
      fileName,
      url,
      downloadUrl: url,
      size: blob.size,
      createdAt,
    } satisfies ChecklistPdfExport;
  },

  async exportChecklistXlsx(id, actor) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === id);
    if (!checklist) throw new Error('Relatório não encontrado.');

    const rows: string[][] = [
      ['Relatório Instalação'],
      [],
      [
        'OC',
        checklist.oc || '',
        '',
        'SITEID',
        checklist.siteId || '',
        '',
        'END ID',
        checklist.endId || '',
        '',
        'VERSÃO 5.1 - Rev',
        normalizeRevision(checklist.revision),
      ],
      [],
      ['Instruções e recomendações'],
      ['Fotos do Antes e Depois com mesmo ângulo.'],
      ['Fotos georeferenciadas (latitude e longitude)'],
      ['Fotos com data e hora'],
      ['As fotos deverão estar nítidas e com resolução suficiente para identificação dos equipamentos.'],
      ['Sempre manter a limpeza do site e evidenciar.'],
      ['Quaisquer anormalidades, deteriorações e divergências encontradas ao chegar ao site deverão ser relatadas por escrito e evidenciadas na aba Anormalidades Encontradas.'],
      [],
    ];

    let currentSection = '';
    const prepared = checklist.items.map((item, index) => {
      const type = normalizeEvidenceType(item.evidenceType);
      const statusLabel =
        item.status === 'aprovado' ? 'Aprovado' : item.status === 'reprovado' ? 'Reprovado' : 'Pendente';
      const evidence =
        type === 'text' || type === 'yesno' || type === 'quantity'
          ? item.comment || 'N/A'
          : (item.attachments || []).map((attachment) => attachment.fileName).join(' | ') || 'N/A';
      return { item, index, statusLabel, evidence };
    });
    for (let index = 0; index < prepared.length; index += 2) {
      const left = prepared[index];
      const right = prepared[index + 1];
      if (left.item.section !== currentSection) {
        currentSection = left.item.section;
        rows.push([]);
        rows.push([currentSection]);
      }
      rows.push([left.item.title, '', '', right ? right.item.title : '']);
      rows.push([
        `${left.statusLabel} — ${left.evidence}`,
        '',
        '',
        right ? `${right.statusLabel} — ${right.evidence}` : '',
      ]);
    }

    const zipped = buildModelXlsx(rows);
    const blob = new Blob([zipped], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const baseName = [checklist.aflCode, checklist.oc, checklist.siteId, checklist.title]
      .filter((value) => value.trim() !== '')
      .join(' - ');
    const fileName = safeFileName(
      `${baseName || checklist.id} - Rev ${normalizeRevision(checklist.revision)} - ${exportStamp(now)}.xlsx`,
    ).slice(0, 160);
    const createdAt = now.toISOString();

    history(data, {
      actor: actor || DEFAULT_ACTOR,
      action: 'checklist.xlsx_exported',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: { fileName, size: blob.size },
    });
    persist(data);

    return {
      fileName,
      url,
      downloadUrl: url,
      size: blob.size,
      createdAt,
    } satisfies ChecklistXlsxExport;
  },

  async getExport(token) {
    await wait();
    const record = loadExports().find((entry) => entry.token === token);
    if (!record) return null;
    const { zipBase64, ...publicRecord } = record;
    if (!zipBase64) return publicRecord;
    const downloadUrl = `data:application/zip;base64,${zipBase64}`;
    return { ...publicRecord, url: downloadUrl, downloadUrl };
  },

  async getExportPart(_token, _part): Promise<ExportPartResult> {
    throw new Error('Exportação em partes está disponível apenas no Apps Script.');
  },

  async createFieldLink(id, actor): Promise<FieldLinkResult> {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === id);
    if (!checklist) throw new Error('Relatório não encontrado.');
    const links = loadFieldLinks();
    let link = links.find((entry) => entry.checklistId === id);
    if (!link) {
      link = {
        token: uid().replace(/-/g, ''),
        checklistId: id,
        createdAt: new Date().toISOString(),
      };
      links.push(link);
      persistFieldLinks(links);
      history(data, {
        actor: actor || DEFAULT_ACTOR,
        action: 'checklist.field_link_created',
        entityType: 'checklist',
        entityId: id,
        entityName: checklist.title,
        details: {},
      });
      persist(data);
    }
    const base = `${window.location.origin}${window.location.pathname}`;
    return {
      token: link.token,
      pageUrl: `${base}?campo=${encodeURIComponent(link.token)}`,
      createdAt: link.createdAt,
    };
  },

  async getFieldUpload(token): Promise<PublicFieldUpload | null> {
    await wait();
    const link = loadFieldLinks().find((entry) => entry.token === token);
    if (!link) return null;
    const data = load();
    const checklist = data.checklists.find((entry) => entry.id === link.checklistId);
    if (!checklist) return null;
    return clone(toFieldUpload(token, checklist));
  },

  async uploadFieldAttachment(input: FieldAttachmentInput): Promise<PublicFieldUpload> {
    await wait();
    const link = loadFieldLinks().find((entry) => entry.token === input.token);
    if (!link) throw new Error('Link de campo inválido ou expirado.');
    const data = load();
    const checklist = data.checklists.find((entry) => entry.id === link.checklistId);
    if (!checklist) throw new Error('Relatório não encontrado.');
    if (checklist.status === 'concluido') {
      throw new Error('Relatório concluído: não é possível enviar novos arquivos.');
    }
    const item = checklist.items.find((entry) => entry.id === input.itemId);
    if (!item) throw new Error('Item não encontrado.');
    const evidenceType = normalizeEvidenceType(item.evidenceType);
    const expectedKind = evidenceAttachmentKind(evidenceType);
    if (!expectedKind) throw new Error('Este item não aceita anexos.');
    if (!input.fileName.trim()) throw new Error('Selecione um arquivo.');
    if (!input.dataBase64) throw new Error('Arquivo vazio ou inválido.');
    if (input.size > MAX_DEMO_ATTACHMENT_BYTES) {
      throw new Error('No modo demonstração, cada arquivo pode ter no máximo 2 MB.');
    }
    const mimeType = input.mimeType || 'application/octet-stream';
    const kind = mimeType.startsWith('image/')
      ? 'image'
      : mimeType.startsWith('video/')
        ? 'video'
        : 'file';
    if (kind !== expectedKind) {
      throw new Error(`Este item aceita apenas ${getEvidenceTypeInfo(evidenceType).plural}.`);
    }
    const maxCount = item.maxCount ?? 0;
    const evidenceCount = countEvidenceAttachments(item.attachments, evidenceType);
    if (maxCount > 0 && evidenceCount >= maxCount) {
      throw new Error(
        `Este item permite no máximo ${maxCount} ${evidenceUnit(evidenceType, maxCount)}.`,
      );
    }

    const now = new Date().toISOString();
    const dataUrl = `data:${mimeType};base64,${input.dataBase64}`;
    const thumbnailDataUrl =
      kind === 'image' && mimeType !== 'image/svg+xml'
        ? await createImageThumbnail(dataUrl)
        : undefined;
    const actor = (input.actor || '').trim().slice(0, 120) || 'Técnico em campo';
    const attachment: Attachment = {
      id: uid(),
      fileName: input.fileName.trim(),
      mimeType,
      size: Number(input.size) || 0,
      driveFileId: '',
      driveUrl: '',
      kind,
      createdAt: now,
      uploadedBy: actor,
      dataUrl,
      thumbnailDataUrl,
    };
    item.attachments = [...(item.attachments || []), attachment];
    checklist.updatedAt = now;
    history(data, {
      actor,
      action: 'checklist.attachment_added',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        itemTitle: item.title,
        fileName: attachment.fileName,
        kind: attachment.kind,
        size: attachment.size,
        source: 'field',
      },
    });
    persist(data);
    return clone(toFieldUpload(input.token, checklist));
  },

  async completeChecklist(id, actor) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === id);
    if (!checklist) throw new Error('Relatório não encontrado.');
    const pending = checklist.items.filter((item) => item.status === 'pendente');
    if (pending.length > 0) throw new Error('Avalie todos os itens antes de concluir o relatório.');
    const missingEvidence = checklist.items.find(
      (item) => item.status === 'aprovado' && evidenceRequirementError(item, 'concluir') !== null,
    );
    if (missingEvidence) {
      throw new Error(evidenceRequirementError(missingEvidence, 'concluir') ?? 'Evidência obrigatória pendente.');
    }

    const now = new Date().toISOString();
    checklist.status = 'concluido';
    checklist.completedAt = now;
    checklist.updatedAt = now;
    history(data, {
      actor: actor || DEFAULT_ACTOR,
      action: 'checklist.completed',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: {
        approved: checklist.items.filter((item) => item.status === 'aprovado').length,
        rejected: checklist.items.filter((item) => item.status === 'reprovado').length,
      },
    });
    persist(data);
    return clone(checklist);
  },

  async reopenChecklist(id, actor) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === id);
    if (!checklist) throw new Error('Relatório não encontrado.');
    const previousRevision = normalizeRevision(checklist.revision);
    const revision = nextRevision(previousRevision);
    checklist.status = 'em_andamento';
    checklist.completedAt = '';
    checklist.revision = revision;
    checklist.updatedAt = new Date().toISOString();
    history(data, {
      actor: actor || DEFAULT_ACTOR,
      action: 'checklist.reopened',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: { previousRevision, revision },
    });
    persist(data);
    return clone(checklist);
  },

  async deleteChecklist(id, actor) {
    await wait();
    const data = load();
    const checklist = data.checklists.find((item) => item.id === id);
    if (!checklist) throw new Error('Relatório não encontrado.');
    data.checklists = data.checklists.filter((item) => item.id !== id);
    persistFieldLinks(loadFieldLinks().filter((entry) => entry.checklistId !== id));
    history(data, {
      actor: actor || DEFAULT_ACTOR,
      action: 'checklist.deleted',
      entityType: 'checklist',
      entityId: checklist.id,
      entityName: checklist.title,
      details: { templateName: checklist.templateName },
    });
    persist(data);
  },

  async listHistory(limit = 500) {
    await wait();
    const data = load();
    return clone([...data.history].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, limit));
  },
};
