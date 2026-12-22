import { useMemo, useState } from 'react';
import {
  Button,
  Dropdown,
  Pagination,
  Search,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tile,
} from '@carbon/react';
import { Download, History } from '@carbon/icons-react';
import { useNavigate } from 'react-router-dom';
import type { HistoryEntry } from '../types';
import { useData } from '../context/DataContext';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { formatDateTime } from '../lib/format';

type EntityFilter = 'todos' | 'checklist' | 'template';
type TagType =
  | 'red'
  | 'green'
  | 'blue'
  | 'gray'
  | 'purple'
  | 'cool-gray'
  | 'warm-gray'
  | 'magenta'
  | 'cyan'
  | 'teal'
  | 'outline'
  | 'high-contrast';

const ENTITY_FILTERS: { id: EntityFilter; label: string }[] = [
  { id: 'todos', label: 'Todos os registros' },
  { id: 'checklist', label: 'Relatórios' },
  { id: 'template', label: 'Templates' },
];

function actionMeta(entry: HistoryEntry): { label: string; type: TagType } {
  if (entry.action === 'checklist.item_reviewed') {
    return entry.details.status === 'reprovado'
      ? { label: 'Item reprovado', type: 'red' }
      : { label: 'Item aprovado', type: 'green' };
  }

  switch (entry.action) {
    case 'template.created':
      return { label: 'Template criado', type: 'blue' };
    case 'template.updated':
      return { label: 'Template atualizado', type: 'cool-gray' };
    case 'template.deleted':
      return { label: 'Template excluído', type: 'red' };
    case 'checklist.created':
      return { label: 'Relatório criado', type: 'purple' };
    case 'checklist.updated':
      return { label: 'Relatório atualizado', type: 'cool-gray' };
    case 'checklist.attachment_added':
      return { label: 'Anexo adicionado', type: 'cyan' };
    case 'checklist.attachment_removed':
      return { label: 'Anexo removido', type: 'warm-gray' };
    case 'checklist.completed':
      return { label: 'Relatório concluído', type: 'green' };
    case 'checklist.exported':
      return { label: 'Relatório exportado', type: 'blue' };
    case 'checklist.pdf_exported':
      return { label: 'PDF exportado', type: 'cyan' };
    case 'checklist.xlsx_exported':
      return { label: 'XLSX exportado', type: 'teal' };
    case 'checklist.field_link_created':
      return { label: 'Link de campo gerado', type: 'cyan' };
    case 'checklist.reopened':
      return { label: 'Relatório reaberto', type: 'warm-gray' };
    case 'checklist.deleted':
      return { label: 'Relatório excluído', type: 'red' };
    default:
      return { label: entry.action, type: 'gray' };
  }
}

function describe(entry: HistoryEntry): string {
  const details = entry.details;

  switch (entry.action) {
    case 'checklist.item_reviewed': {
      const itemTitle = String(details.itemTitle || 'Item');
      const section = details.section ? ` (${String(details.section)})` : '';
      if (details.status === 'reprovado') {
        return `${itemTitle}${section} reprovado. Motivo: ${String(details.reason || 'não informado')}`;
      }
      return `${itemTitle}${section} aprovado.`;
    }
    case 'checklist.item_commented': {
      const itemTitle = String(details.itemTitle || 'Item');
      const section = details.section ? ` (${String(details.section)})` : '';
      const comment = String(details.comment || '').trim();
      return comment
        ? `${itemTitle}${section} comentado: ${comment}`
        : `${itemTitle}${section}: comentário removido.`;
    }
    case 'checklist.created': {
      const identification = [
        details.client ? `Cliente: ${String(details.client)}` : '',
        details.aflCode ? `AFL Code: ${String(details.aflCode)}` : '',
        details.oc ? `OC: ${String(details.oc)}` : '',
        details.siteId ? `Site ID: ${String(details.siteId)}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `Gerado a partir do template "${String(details.templateName || '—')}" com ${String(
        details.itemCount ?? '—',
      )} itens.${identification ? ` ${identification}.` : ''}`;
    }
    case 'checklist.updated': {
      const identification = [
        details.client ? `Cliente: ${String(details.client)}` : '',
        details.aflCode ? `AFL Code: ${String(details.aflCode)}` : '',
        details.oc ? `OC: ${String(details.oc)}` : '',
        details.siteId ? `Site ID: ${String(details.siteId)}` : '',
        details.assignee ? `Responsável: ${String(details.assignee)}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return identification
        ? `Dados do relatório atualizados. ${identification}.`
        : 'Dados do relatório atualizados.';
    }
    case 'checklist.attachment_added':
      return `Anexo "${String(details.fileName || 'arquivo')}" adicionado ao item "${String(
        details.itemTitle || '—',
      )}".`;
    case 'checklist.attachment_removed':
      return `Anexo "${String(details.fileName || 'arquivo')}" removido do item "${String(
        details.itemTitle || '—',
      )}".`;
    case 'checklist.completed':
      return `Resultado final: ${String(details.approved ?? 0)} aprovados e ${String(
        details.rejected ?? 0,
      )} reprovados.`;
    case 'checklist.exported':
      return `ZIP "${String(details.fileName || 'export.zip')}" gerado com ${String(
        details.attachmentCount ?? 0,
      )} anexos.`;
    case 'checklist.pdf_exported':
      return `PDF "${String(details.fileName || 'relatorio.pdf')}" gerado.`;
    case 'checklist.xlsx_exported':
      return `Planilha "${String(details.fileName || 'relatorio.xlsx')}" gerada.`;
    case 'checklist.reopened':
      return 'Relatório voltou para o status em andamento.';
    case 'checklist.field_link_created':
      return 'Link externo para o técnico enviar fotos em campo gerado.';
    case 'checklist.deleted':
      return `Relatório gerado pelo template "${String(details.templateName || '—')}" foi removido.`;
    case 'template.created':
    case 'template.updated':
      return `Template com ${String(details.itemCount ?? '—')} itens.`;
    case 'template.deleted':
      return `Template com ${String(details.itemCount ?? '—')} itens foi removido.`;
    default:
      return '';
  }
}

function escapeCsv(value: string): string {
  let clean = value.replace(/"/g, '""').replace(/\r?\n/g, ' ');
  if (/^[=+\-@]/.test(clean)) {
    clean = `'${clean}`;
  }
  return `"${clean}"`;
}

export function HistoryPage() {
  const navigate = useNavigate();
  const { history, getChecklist, getTemplate, refreshHistory } = useData();
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('todos');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    return history.filter((entry) => {
      const meta = actionMeta(entry);
      const matchesEntity = entityFilter === 'todos' || entry.entityType === entityFilter;
      const matchesSearch =
        !term ||
        [entry.actor, entry.entityName, meta.label, describe(entry)].some((value) =>
          value.toLocaleLowerCase('pt-BR').includes(term),
        );
      return matchesEntity && matchesSearch;
    });
  }, [history, search, entityFilter]);

  const maxPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, maxPage);
  const visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshHistory();
    setRefreshing(false);
  };

  const exportCsv = () => {
    const header = ['Data e hora', 'Autor', 'Evento', 'Entidade', 'Tipo', 'Detalhes'];
    const rows = filtered.map((entry) => [
      formatDateTime(entry.timestamp),
      entry.actor,
      actionMeta(entry).label,
      entry.entityName,
      entry.entityType === 'checklist' ? 'Relatório' : 'Template',
      describe(entry),
    ]);
    const csv = [header, ...rows].map((row) => row.map((value) => escapeCsv(String(value))).join(';')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historico-relatorios-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openEntity = (entry: HistoryEntry) => {
    if (entry.entityType === 'checklist') {
      if (getChecklist(entry.entityId)) navigate(`/checklists/${entry.entityId}`);
    } else if (getTemplate(entry.entityId)) {
      navigate(`/templates/${entry.entityId}/editar`);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Auditoria"
        title="Histórico"
        description="Registro cronológico de criação, edição, aprovações, reprovações e conclusões. Cada ação guarda autor, data e detalhes."
        actions={
          <Button
            kind="tertiary"
            renderIcon={Download}
            onClick={exportCsv}
            disabled={filtered.length === 0}
          >
            Exportar CSV
          </Button>
        }
      />

      {history.length === 0 ? (
        <EmptyState
          icon={History}
          title="Nenhuma ação registrada"
          description="Assim que você criar templates, gerar relatórios ou avaliar itens, os eventos aparecerão aqui."
        />
      ) : (
        <section className="list-section" aria-label="Histórico de ações">
          <div className="toolbar">
            <Search
              size="lg"
              labelText="Buscar no histórico"
              placeholder="Buscar por autor, item, relatório ou motivo"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="toolbar-search"
            />
            <Dropdown
              id="entity-filter"
              titleText=""
              label="Filtrar por tipo"
              size="lg"
              items={ENTITY_FILTERS}
              itemToString={(item) => item?.label ?? ''}
              selectedItem={ENTITY_FILTERS.find((item) => item.id === entityFilter) ?? ENTITY_FILTERS[0]}
              onChange={({ selectedItem }) => {
                setEntityFilter(selectedItem?.id ?? 'todos');
                setPage(1);
              }}
              className="toolbar-filter"
            />
            <Button kind="ghost" size="lg" onClick={() => void handleRefresh()} disabled={refreshing}>
              {refreshing ? 'Atualizando…' : 'Atualizar'}
            </Button>
          </div>

          <Table size="lg" useZebraStyles aria-label="Histórico de ações">
            <TableHead>
              <TableRow>
                <TableHeader>Data e hora</TableHeader>
                <TableHeader>Autor</TableHeader>
                <TableHeader>Evento</TableHeader>
                <TableHeader>Entidade</TableHeader>
                <TableHeader>Detalhes</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.map((entry) => {
                const meta = actionMeta(entry);
                const exists =
                  entry.entityType === 'checklist'
                    ? Boolean(getChecklist(entry.entityId))
                    : Boolean(getTemplate(entry.entityId));
                return (
                  <TableRow key={entry.id}>
                    <TableCell className="history-when">{formatDateTime(entry.timestamp)}</TableCell>
                    <TableCell>
                      <span className="actor-cell">
                        <span className="actor-badge" aria-hidden>
                          {entry.actor.trim().charAt(0).toUpperCase() || '?'}
                        </span>
                        {entry.actor}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Tag type={meta.type} size="sm">
                        {meta.label}
                      </Tag>
                    </TableCell>
                    <TableCell>
                      <div className="cell-title">
                        {exists ? (
                          <button type="button" className="cell-title-link" onClick={() => openEntity(entry)}>
                            {entry.entityName}
                          </button>
                        ) : (
                          <span>{entry.entityName}</span>
                        )}
                        <span className="cell-subtitle">
                          {entry.entityType === 'checklist' ? 'Relatório' : 'Template'}
                          {!exists && ' · removido'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="history-details">{describe(entry)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {filtered.length === 0 ? (
            <Tile className="table-empty">
              <p>Nenhum registro encontrado com os filtros atuais.</p>
              <Button
                kind="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setEntityFilter('todos');
                  setPage(1);
                }}
              >
                Limpar filtros
              </Button>
            </Tile>
          ) : (
            <Pagination
              page={safePage}
              pageSize={pageSize}
              pageSizes={[10, 15, 25, 50]}
              totalItems={filtered.length}
              itemsPerPageText="Registros por página"
              itemRangeText={(min, max, total) => `${min}–${max} de ${total} ${total === 1 ? 'registro' : 'registros'}`}
              pageRangeText={(_current, total) => `de ${total} ${total === 1 ? 'página' : 'páginas'}`}
              pageNumberText="Número da página"
              pageText={(page) => `Página ${page}`}
              pageSelectLabelText={(total) => `Selecionar página de ${total}`}
              onChange={({ page: nextPage, pageSize: nextSize }) => {
                setPage(nextPage);
                setPageSize(nextSize);
              }}
            />
          )}
        </section>
      )}
    </div>
  );
}
