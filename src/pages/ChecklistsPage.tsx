import { useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  ContentSwitcher,
  Dropdown,
  IconSwitch,
  InlineNotification,
  Modal,
  Search,
  Tag,
  TextArea,
  TextInput,
  Tile,
} from '@carbon/react';
import {
  Add,
  Catalog,
  CheckmarkFilled,
  Dashboard,
  Grid,
  List,
  Task,
  WarningAlt,
} from '@carbon/icons-react';
import { useNavigate } from 'react-router-dom';
import type { Checklist, Template } from '../types';
import { useData } from '../context/DataContext';
import { useNotifications } from '../context/NotificationContext';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { ConfirmModal } from '../components/ConfirmModal';
import { ChecklistTable } from '../components/checklists/ChecklistTable';
import { ChecklistCards } from '../components/checklists/ChecklistCards';
import { ChecklistKanban } from '../components/checklists/ChecklistKanban';
import { formatRevision } from '../lib/format';

type StatusFilter = 'todos' | 'em_andamento' | 'concluido' | 'com_reprovacoes';
type ViewMode = 'table' | 'cards' | 'kanban';
type SortColumn = 'updated' | 'title' | 'progress' | 'status' | 'aflCode';
type SortDirection = 'asc' | 'desc';

interface SortState {
  column: SortColumn;
  direction: SortDirection;
}

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'em_andamento', label: 'Em andamento' },
  { id: 'concluido', label: 'Concluídos' },
  { id: 'com_reprovacoes', label: 'Com reprovações' },
];

const SORT_OPTIONS: {
  id: string;
  label: string;
  column: SortColumn;
  direction: SortDirection;
}[] = [
  { id: 'updated_desc', label: 'Mais recentes', column: 'updated', direction: 'desc' },
  { id: 'updated_asc', label: 'Mais antigos', column: 'updated', direction: 'asc' },
  { id: 'title_asc', label: 'Título (A–Z)', column: 'title', direction: 'asc' },
  { id: 'title_desc', label: 'Título (Z–A)', column: 'title', direction: 'desc' },
  { id: 'progress_desc', label: 'Maior progresso', column: 'progress', direction: 'desc' },
  { id: 'progress_asc', label: 'Menor progresso', column: 'progress', direction: 'asc' },
  { id: 'status_asc', label: 'Status: em andamento primeiro', column: 'status', direction: 'asc' },
  { id: 'status_desc', label: 'Status: concluídos primeiro', column: 'status', direction: 'desc' },
  { id: 'aflCode_asc', label: 'AFL Code (A–Z)', column: 'aflCode', direction: 'asc' },
  { id: 'aflCode_desc', label: 'AFL Code (Z–A)', column: 'aflCode', direction: 'desc' },
];

const VIEW_OPTIONS: { id: ViewMode; label: string; icon: typeof List }[] = [
  { id: 'table', label: 'Tabela', icon: List },
  { id: 'cards', label: 'Cartões', icon: Grid },
  { id: 'kanban', label: 'Quadro', icon: Dashboard },
];

const VIEW_STORAGE_KEY = 'afl-docs-checklist:view-mode';

function buildReportTitle(
  templateName: string,
  values: { client?: string; aflCode?: string; oc?: string; siteId?: string },
  suffix?: string,
): string {
  const suffixText = suffix ? ` - ${suffix}` : '';
  const maxBase = 160 - suffixText.length;
  const parts = [
    templateName,
    values.client || '',
    values.aflCode || '',
    values.oc || '',
    values.siteId || '',
  ]
    .map((value) => value.trim())
    .filter(Boolean)
    .filter((value, index, list) => list.findIndex((entry) => entry.toLowerCase() === value.toLowerCase()) === index);

  const base = (parts.join(' - ') || 'Relatório fotográfico').slice(0, maxBase).trim();
  return `${base}${suffixText}`;
}

function getInitialView(): ViewMode {
  try {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === 'table' || saved === 'cards' || saved === 'kanban') return saved;
  } catch {
    // Sem localStorage: mantém a visualização padrão.
  }
  if (window.matchMedia('(max-width: 42rem)').matches) return 'cards';
  return 'table';
}

export function ChecklistsPage() {
  const navigate = useNavigate();
  const { checklists, templates, createChecklist, deleteChecklist, refreshing, refreshAll } = useData();
  const { notify } = useNotifications();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [sort, setSort] = useState<SortState>({ column: 'updated', direction: 'desc' });
  const [view, setView] = useState<ViewMode>(getInitialView);
  const [newOpen, setNewOpen] = useState(false);
  const [template, setTemplate] = useState<Template | null>(null);
  const [client, setClient] = useState('');
  const [aflCode, setAflCode] = useState('');
  const [oc, setOc] = useState('');
  const [siteId, setSiteId] = useState('');
  const [endId, setEndId] = useState('');
  const [siteIdA, setSiteIdA] = useState('');
  const [siteIdB, setSiteIdB] = useState('');
  const [endIdA, setEndIdA] = useState('');
  const [endIdB, setEndIdB] = useState('');
  const [linkKey, setLinkKey] = useState('');
  const [assignee, setAssignee] = useState('');
  const [notes, setNotes] = useState('');
  const [microwave, setMicrowave] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState<Checklist | null>(null);
  const [deleting, setDeleting] = useState(false);

  const stats = useMemo(() => {
    const inProgress = checklists.filter((checklist) => checklist.status === 'em_andamento');
    const completed = checklists.filter((checklist) => checklist.status === 'concluido');
    const rejected = checklists.reduce(
      (total, checklist) => total + checklist.items.filter((item) => item.status === 'reprovado').length,
      0,
    );
    return { inProgress: inProgress.length, completed: completed.length, rejected, templates: templates.length };
  }, [checklists, templates]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    const result = checklists.filter((checklist) => {
      const matchesStatus =
        statusFilter === 'todos' ||
        (statusFilter === 'com_reprovacoes'
          ? checklist.items.some((item) => item.status === 'reprovado')
          : checklist.status === statusFilter);
      const matchesSearch =
        !term ||
        [
          checklist.title,
          checklist.assignee,
          checklist.templateName,
          checklist.client,
          checklist.aflCode,
          checklist.oc,
          checklist.siteId,
          checklist.endId || '',
          formatRevision(checklist.revision),
          checklist.isMicrowave ? 'Microwave' : '',
          checklist.end ? `Ponta ${checklist.end}` : '',
          checklist.linkKey || '',
        ].some((value) =>
          value.toLocaleLowerCase('pt-BR').includes(term),
        );
      return matchesStatus && matchesSearch;
    });

    const progress = (checklist: Checklist) => {
      if (checklist.items.length === 0) return 0;
      const reviewed = checklist.items.filter((item) => item.status !== 'pendente').length;
      return reviewed / checklist.items.length;
    };

    return [...result].sort((a, b) => {
      let comparison = 0;

      switch (sort.column) {
        case 'title':
          comparison = a.title.localeCompare(b.title, 'pt-BR');
          break;
        case 'aflCode':
          comparison = (a.aflCode || '').localeCompare(b.aflCode || '', 'pt-BR');
          break;
        case 'progress':
          comparison = progress(a) - progress(b);
          break;
        case 'status':
          comparison =
            (a.status === 'em_andamento' ? 0 : 1) - (b.status === 'em_andamento' ? 0 : 1);
          break;
        case 'updated':
        default:
          comparison = a.updatedAt.localeCompare(b.updatedAt);
          break;
      }

      if (comparison !== 0) {
        return sort.direction === 'asc' ? comparison : -comparison;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [checklists, search, statusFilter, sort]);

  const selectedSort =
    SORT_OPTIONS.find(
      (option) => option.column === sort.column && option.direction === sort.direction,
    ) ?? SORT_OPTIONS[0];

  const changeTableSort = (column: SortColumn) => {
    setSort((current) => {
      if (current.column === column) {
        return { column, direction: current.direction === 'asc' ? 'desc' : 'asc' };
      }
      const direction: SortDirection =
        column === 'updated' || column === 'progress' ? 'desc' : 'asc';
      return { column, direction };
    });
  };

  const changeView = (next: ViewMode) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Preferência de visualização é opcional.
    }
  };

  const openNewModal = () => {
    const first = templates[0] ?? null;
    setTemplate(first);
    setClient('');
    setAflCode('');
    setOc('');
    setSiteId('');
    setEndId('');
    setSiteIdA('');
    setSiteIdB('');
    setEndIdA('');
    setEndIdB('');
    setLinkKey('');
    setAssignee('');
    setNotes('');
    setMicrowave(false);
    setFormError(null);
    setNewOpen(true);
  };

  const selectTemplate = (selected: Template | null) => {
    setTemplate(selected);
  };

  const handleCreate = async () => {
    if (!template) {
      setFormError('Selecione um template.');
      return;
    }

    setCreating(true);
    setFormError(null);
    try {
      const baseInput = {
        templateId: template.id,
        client,
        aflCode,
        oc,
        assignee,
        notes,
      };
      if (microwave) {
        const createdA = await createChecklist({
          ...baseInput,
          title: buildReportTitle(
            template.name,
            { client, aflCode, oc, siteId: siteIdA },
            'Ponta A',
          ),
          siteId: siteIdA,
          endId: endIdA,
          microwave: true,
          end: 'A',
          linkKey,
        });
        await createChecklist({
          ...baseInput,
          title: buildReportTitle(
            template.name,
            { client, aflCode, oc, siteId: siteIdB },
            'Ponta B',
          ),
          siteId: siteIdB,
          endId: endIdB,
          microwave: true,
          end: 'B',
          linkKey,
        });

        setNewOpen(false);
        notify(
          'success',
          'Relatórios fotográficos criados',
          `Foram criados 2 relatórios (Ponta A e Ponta B) com ${createdA.items.length} itens cada, a partir do template.`,
        );
        navigate('/');
      } else {
        const created = await createChecklist({
          ...baseInput,
          title: buildReportTitle(template.name, { client, aflCode, oc, siteId }),
          siteId,
          endId,
          microwave: false,
          end: '',
          linkKey: '',
        });
        setNewOpen(false);
        notify(
          'success',
          'Relatório fotográfico criado',
          `${created.items.length} itens foram carregados a partir do template.`,
        );
        navigate(`/checklists/${created.id}`);
      }
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : 'Não foi possível criar o relatório fotográfico.');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteChecklist(toDelete.id);
      notify('success', 'Relatório fotográfico excluído', `“${toDelete.title}” foi removido. O histórico foi preservado.`);
      setToDelete(null);
    } catch (caught) {
      notify('error', 'Falha ao excluir', caught instanceof Error ? caught.message : 'Tente novamente.');
    } finally {
      setDeleting(false);
    }
  };

  const noTemplates = templates.length === 0;

  return (
    <div className="page">
      <PageHeader
        eyebrow="AFL Relatórios Fotográficos"
        title="Relatórios Fotográficos"
        description="Acompanhe as avaliações em andamento, aprove ou reprove cada item e mantenha o histórico de decisões."
        actions={
          noTemplates ? (
            <Button kind="primary" renderIcon={Add} onClick={() => navigate('/templates/novo')}>
              Criar template
            </Button>
          ) : (
            <Button kind="primary" renderIcon={Add} onClick={openNewModal}>
              Novo relatório
            </Button>
          )
        }
      />

      <section className="stat-grid" aria-label="Resumo">
        <Tile className="stat-tile stat-tile--blue">
          <div className="stat-icon">
            <Task size={20} />
          </div>
          <div>
            <p className="stat-label">Em andamento</p>
            <p className="stat-value">{stats.inProgress}</p>
          </div>
        </Tile>
        <Tile className="stat-tile stat-tile--green">
          <div className="stat-icon">
            <CheckmarkFilled size={20} />
          </div>
          <div>
            <p className="stat-label">Concluídos</p>
            <p className="stat-value">{stats.completed}</p>
          </div>
        </Tile>
        <Tile className="stat-tile stat-tile--red">
          <div className="stat-icon">
            <WarningAlt size={20} />
          </div>
          <div>
            <p className="stat-label">Itens reprovados</p>
            <p className="stat-value">{stats.rejected}</p>
          </div>
        </Tile>
        <Tile className="stat-tile stat-tile--gray">
          <div className="stat-icon">
            <Catalog size={20} />
          </div>
          <div>
            <p className="stat-label">Templates</p>
            <p className="stat-value">{stats.templates}</p>
          </div>
        </Tile>
      </section>

      {noTemplates ? (
        <EmptyState
          icon={Catalog}
          title="Crie seu primeiro template"
          description="Templates definem os itens que serão avaliados em cada relatório fotográfico. Depois de criar um, você poderá gerar quantos relatórios precisar."
          actionLabel="Criar template"
          onAction={() => navigate('/templates/novo')}
        />
      ) : checklists.length === 0 ? (
        <EmptyState
          icon={Task}
          title="Nenhum relatório criado"
          description="Escolha um template para gerar um relatório fotográfico e comece a aprovar ou reprovar os itens."
          actionLabel="Novo relatório"
          onAction={openNewModal}
        />
      ) : (
        <section className="list-section" aria-label="Lista de relatórios fotográficos">
          <div className="toolbar">
            <Search
              size="lg"
              labelText="Buscar relatórios"
              placeholder="Buscar por título, cliente, AFL Code, OC, Site ID ou responsável"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="toolbar-search"
            />
            <div className="toolbar-filter-pair">
              <Dropdown
                id="status-filter"
                titleText=""
                label="Filtrar relatórios"
                size="lg"
                items={STATUS_FILTERS}
                itemToString={(item) => item?.label ?? ''}
                selectedItem={STATUS_FILTERS.find((item) => item.id === statusFilter) ?? STATUS_FILTERS[0]}
                onChange={({ selectedItem }) => setStatusFilter(selectedItem?.id ?? 'todos')}
                className="toolbar-filter"
              />
              <Dropdown
                id="sort-filter"
                titleText=""
                label="Classificar relatórios"
                size="lg"
                items={SORT_OPTIONS}
                itemToString={(item) => item?.label ?? ''}
                selectedItem={selectedSort}
                onChange={({ selectedItem }) => {
                  if (selectedItem) {
                    setSort({ column: selectedItem.column, direction: selectedItem.direction });
                  }
                }}
                className="toolbar-filter"
              />
            </div>
            <Button kind="ghost" size="lg" onClick={() => void refreshAll()} disabled={refreshing}>
              {refreshing ? 'Atualizando…' : 'Atualizar'}
            </Button>
          </div>

          <div className="view-bar">
            <p className="view-count">
              {filtered.length} {filtered.length === 1 ? 'relatório' : 'relatórios'}
            </p>
            <ContentSwitcher
              aria-label="Modo de visualização"
              className="view-switcher"
              size="sm"
              selectedIndex={VIEW_OPTIONS.findIndex((option) => option.id === view)}
              onChange={({ index }) => {
                const next = VIEW_OPTIONS[index ?? 0];
                if (next) changeView(next.id);
              }}
            >
              {VIEW_OPTIONS.map((option) => {
                const Icon = option.icon;
                return (
                  <IconSwitch key={option.id} name={option.id} text={option.label}>
                    <Icon size={16} />
                  </IconSwitch>
                );
              })}
            </ContentSwitcher>
          </div>

          {filtered.length === 0 ? (
            <div className="table-empty">
              <p>Nenhum relatório encontrado com os filtros atuais.</p>
              <Button
                kind="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('todos');
                }}
              >
                Limpar filtros
              </Button>
            </div>
          ) : view === 'table' ? (
            <ChecklistTable
              checklists={filtered}
              sort={sort}
              onSort={changeTableSort}
              onOpen={(checklist) => navigate(`/checklists/${checklist.id}`)}
              onDelete={setToDelete}
            />
          ) : view === 'cards' ? (
            <ChecklistCards
              checklists={filtered}
              onOpen={(checklist) => navigate(`/checklists/${checklist.id}`)}
              onDelete={setToDelete}
            />
          ) : (
            <ChecklistKanban
              checklists={filtered}
              onOpen={(checklist) => navigate(`/checklists/${checklist.id}`)}
              onDelete={setToDelete}
            />
          )}
        </section>
      )}

      <Modal
        open={newOpen}
        modalHeading="Novo relatório"
        modalLabel="A partir de um template"
        primaryButtonText={creating ? 'Criando…' : 'Criar relatório'}
        secondaryButtonText="Cancelar"
        primaryButtonDisabled={creating || !template}
        onRequestSubmit={() => void handleCreate()}
        onRequestClose={() => setNewOpen(false)}
      >
        {formError && (
          <InlineNotification
            kind="error"
            title="Revise os dados"
            subtitle={formError}
            lowContrast
            hideCloseButton
            className="modal-notification"
          />
        )}
        <div className="modal-form">
          <Dropdown
            id="template-select"
            titleText="Template"
            label="Selecione um template"
            items={templates}
            itemToString={(item) => item?.name ?? ''}
            selectedItem={template}
            onChange={({ selectedItem }) => selectTemplate(selectedItem ?? null)}
          />
          <p className="auto-title-hint">
            O título do relatório será gerado automaticamente com o nome do template e os dados de
            identificação informados abaixo.
          </p>
          <div className="microwave-option">
            <Checkbox
              id="checklist-microwave"
              labelText="Microwave — relatório com duas pontas (A e B)"
              checked={microwave}
              onChange={(event) => {
                const checked = event.target.checked;
                setMicrowave(checked);
                if (checked) {
                  setSiteIdA((current) => current || siteId);
                }
              }}
            />
            {microwave && (
              <p className="microwave-option-hint">
                Serão criados dois relatórios com os mesmos dados: um para a <strong>Ponta A</strong> e
                outro para a <strong>Ponta B</strong>, cada um com o seu Site ID.
              </p>
            )}
          </div>
          <TextInput
            id="checklist-client"
            labelText="Cliente"
            placeholder="Ex.: Cliente Aurora"
            value={client}
            maxLength={120}
            onChange={(event) => setClient(event.target.value)}
          />
          <div className="form-grid">
            <TextInput
              id="checklist-afl-code"
              labelText="AFL Code"
              placeholder="Ex.: AFL-2026-001"
              value={aflCode}
              maxLength={80}
              onChange={(event) => setAflCode(event.target.value)}
            />
            <TextInput
              id="checklist-oc"
              labelText="OC"
              placeholder="Ex.: OC-118"
              value={oc}
              maxLength={80}
              onChange={(event) => setOc(event.target.value)}
            />
            {!microwave && (
              <>
                <TextInput
                  id="checklist-site-id"
                  labelText="Site ID"
                  placeholder="Ex.: SITE-SP-01"
                  value={siteId}
                  maxLength={80}
                  onChange={(event) => setSiteId(event.target.value)}
                />
                <TextInput
                  id="checklist-end-id"
                  labelText="END ID"
                  placeholder="Ex.: GORVD_0676"
                  value={endId}
                  maxLength={80}
                  onChange={(event) => setEndId(event.target.value)}
                />
              </>
            )}
          </div>
          {microwave && (
            <>
              <div className="form-grid">
                <TextInput
                  id="checklist-site-id-a"
                  labelText="Site ID — Ponta A"
                  placeholder="Ex.: SITE-SP-01-A"
                  value={siteIdA}
                  maxLength={80}
                  onChange={(event) => setSiteIdA(event.target.value)}
                />
                <TextInput
                  id="checklist-end-id-a"
                  labelText="END ID — Ponta A"
                  placeholder="Ex.: GORVD_0676"
                  value={endIdA}
                  maxLength={80}
                  onChange={(event) => setEndIdA(event.target.value)}
                />
              </div>
              <div className="form-grid">
                <TextInput
                  id="checklist-site-id-b"
                  labelText="Site ID — Ponta B"
                  placeholder="Ex.: SITE-SP-01-B"
                  value={siteIdB}
                  maxLength={80}
                  onChange={(event) => setSiteIdB(event.target.value)}
                />
                <TextInput
                  id="checklist-end-id-b"
                  labelText="END ID — Ponta B"
                  placeholder="Ex.: GORVD_0035"
                  value={endIdB}
                  maxLength={80}
                  onChange={(event) => setEndIdB(event.target.value)}
                />
              </div>
              <TextInput
                id="checklist-link-key"
                labelText="Chave do enlace"
                placeholder="Ex.: ENL-2026-001"
                value={linkKey}
                maxLength={120}
                onChange={(event) => setLinkKey(event.target.value)}
              />
            </>
          )}
          <TextInput
            id="checklist-assignee"
            labelText="Responsável (opcional)"
            placeholder="Nome de quem vai conduzir o relatório"
            value={assignee}
            maxLength={120}
            onChange={(event) => setAssignee(event.target.value)}
          />
          <TextArea
            id="checklist-notes"
            labelText="Observações (opcional)"
            placeholder="Contexto, prazo, links relevantes…"
            value={notes}
            rows={3}
            maxLength={1000}
            onChange={(event) => setNotes(event.target.value)}
          />
          {template && (
            <div className="template-hint">
              <Tag type="gray">{template.category || 'Sem categoria'}</Tag>
              <span>
                {template.items.length} itens em {new Set(template.items.map((item) => item.section)).size} seções
              </span>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(toDelete)}
        heading="Excluir relatório?"
        label="Ação permanente"
        confirmText="Excluir"
        danger
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setToDelete(null)}
      >
        <p>
          O relatório <strong>{toDelete?.title}</strong> e seus itens serão removidos. O histórico de ações será
          mantido para auditoria.
        </p>
      </ConfirmModal>
    </div>
  );
}
