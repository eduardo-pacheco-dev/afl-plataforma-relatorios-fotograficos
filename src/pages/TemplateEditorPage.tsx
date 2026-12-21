import { useMemo, useState } from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  Button,
  Checkbox,
  InlineNotification,
  Modal,
  Select,
  SelectItem,
  Tag,
  TextArea,
  TextInput,
  Tile,
} from '@carbon/react';
import {
  Add,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Save,
  TrashCan,
  View,
} from '@carbon/icons-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { useNotifications } from '../context/NotificationContext';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { formatDateTime } from '../lib/format';
import {
  EVIDENCE_TYPES,
  evidenceLimitText,
  evidenceUnit,
  getEvidenceTypeInfo,
  normalizeEvidenceType,
  templateItemEvidenceError,
} from '../lib/evidence';
import type { EvidenceType, TemplateItemInput } from '../types';

interface DraftItem {
  key: string;
  section: string;
  title: string;
  description: string;
  required: boolean;
  evidenceType: EvidenceType;
  minCount: string;
  maxCount: string;
}

function makeKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function emptyItem(section = 'Geral'): DraftItem {
  return {
    key: makeKey(),
    section,
    title: '',
    description: '',
    required: false,
    evidenceType: 'photo',
    minCount: '0',
    maxCount: '0',
  };
}

function parseCount(value: string, allowDecimal = false): number | null {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const normalized = allowDecimal ? trimmed.replace(',', '.') : trimmed;
  if (!(allowDecimal ? /^\d+(\.\d+)?$/ : /^\d+$/).test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Number.isSafeInteger(parsed) || allowDecimal ? parsed : null;
}

export function TemplateEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getTemplate, saveTemplate } = useData();
  const { notify } = useNotifications();
  const existing = id ? getTemplate(id) : undefined;
  const isEditing = Boolean(id);

  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [items, setItems] = useState<DraftItem[]>(() =>
    existing
      ? existing.items.map((item) => ({
          key: item.id,
          section: item.section,
          title: item.title,
          description: item.description,
          required: item.required,
          evidenceType: normalizeEvidenceType(item.evidenceType),
          minCount: String(item.minCount ?? 0),
          maxCount: String(item.maxCount ?? 0),
        }))
      : [emptyItem('Geral')],
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(
    () => new Set(items.map((item) => item.key)),
  );

  const toggleItemCollapsed = (key: string) => {
    setCollapsedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAllItems = () => {
    setCollapsedKeys((current) => {
      if (items.length > 0 && items.every((item) => current.has(item.key))) return new Set();
      return new Set(items.map((item) => item.key));
    });
  };

  const allCollapsed = items.length > 0 && items.every((item) => collapsedKeys.has(item.key));

  const previewSections = useMemo(() => {
    const map = new Map<string, DraftItem[]>();
    items.forEach((item) => {
      const section = item.section.trim() || 'Geral';
      const list = map.get(section) ?? [];
      list.push(item);
      map.set(section, list);
    });
    return Array.from(map.entries());
  }, [items]);

  const sections = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item) => {
      const section = item.section.trim() || 'Geral';
      map.set(section, (map.get(section) ?? 0) + 1);
    });
    return Array.from(map.entries());
  }, [items]);

  const requiredCount = items.filter((item) => item.required && item.title.trim()).length;

  if (isEditing && !existing) {
    return (
      <div className="page">
        <PageHeader eyebrow="Template" title="Template não encontrado" />
        <EmptyState
          icon={TrashCan}
          title="Este template não existe mais"
          description="Ele pode ter sido excluído. Volte para a lista e escolha outro template."
          actionLabel="Voltar para templates"
          onAction={() => navigate('/templates')}
        />
      </div>
    );
  }

  const updateItem = (key: string, patch: Partial<DraftItem>) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const addItem = () => {
    const lastSection = items.length > 0 ? items[items.length - 1].section : 'Geral';
    setItems((current) => [...current, emptyItem(lastSection || 'Geral')]);
  };

  const removeItem = (key: string) => {
    setItems((current) => current.filter((item) => item.key !== key));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setFormError('Informe o nome do template.');
      return;
    }
    if (items.length === 0) {
      setFormError('Adicione pelo menos um item ao template.');
      return;
    }
    if (items.some((item) => !item.title.trim())) {
      setFormError('Preencha o título de todos os itens ou remova os itens vazios.');
      return;
    }

    const parsedLimits = items.map((item) => ({
      key: item.key,
      minCount: parseCount(item.minCount, item.evidenceType === 'quantity'),
      maxCount: parseCount(item.maxCount, item.evidenceType === 'quantity'),
    }));
    if (parsedLimits.some((limit) => limit.minCount === null || limit.maxCount === null)) {
      setFormError('As quantidades mínima e máxima devem ser números inteiros maiores ou iguais a zero.');
      return;
    }

    const payloadItems: TemplateItemInput[] = items.map((item, index) => ({
      id: existing?.items.find((entry) => entry.id === item.key)?.id,
      section: item.section.trim() || 'Geral',
      title: item.title.trim(),
      description: item.description.trim(),
      required: item.required,
      evidenceType: item.evidenceType,
      minCount: parsedLimits[index].minCount as number,
      maxCount: parsedLimits[index].maxCount as number,
      order: index,
    }));

    const invalidEvidence = payloadItems.find((item) =>
      templateItemEvidenceError({
        evidenceType: normalizeEvidenceType(item.evidenceType),
        minCount: item.minCount ?? 0,
        maxCount: item.maxCount ?? 0,
        title: item.title,
      }),
    );
    if (invalidEvidence) {
      setFormError(
        templateItemEvidenceError({
          evidenceType: normalizeEvidenceType(invalidEvidence.evidenceType),
          minCount: invalidEvidence.minCount ?? 0,
          maxCount: invalidEvidence.maxCount ?? 0,
          title: invalidEvidence.title,
        }) ?? 'Revise as quantidades mínima e máxima.',
      );
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await saveTemplate({
        id: existing?.id,
        name,
        category,
        description,
        items: payloadItems,
      });
      notify(
        'success',
        isEditing ? 'Template atualizado' : 'Template criado',
        'Relatórios existentes não são alterados: eles mantêm a cópia dos itens do momento da criação.',
      );
      navigate('/templates');
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : 'Não foi possível salvar o template.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <Breadcrumb className="page-breadcrumb" noTrailingSlash>
        <BreadcrumbItem href="#/templates">Templates</BreadcrumbItem>
        <BreadcrumbItem isCurrentPage>{isEditing ? 'Editar template' : 'Novo template'}</BreadcrumbItem>
      </Breadcrumb>

      <PageHeader
        eyebrow={isEditing ? 'Editar template' : 'Novo template'}
        title={name.trim() || (isEditing ? 'Editar template' : 'Novo template')}
        description="Defina as seções e os itens que poderão ser aprovados ou reprovados em cada relatório fotográfico."
      />

      {formError && (
        <InlineNotification
          kind="error"
          title="Não foi possível salvar"
          subtitle={formError}
          lowContrast
          onCloseButtonClick={() => setFormError(null)}
          className="page-notification"
        />
      )}

      <div className="editor-grid">
        <div className="editor-main">
          <Tile className="editor-card">
            <h2 className="card-heading">Informações do template</h2>
            <div className="form-grid">
              <TextInput
                id="template-name"
                labelText="Nome do template"
                placeholder="Ex.: Publicação de documentação"
                value={name}
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
              />
              <TextInput
                id="template-category"
                labelText="Categoria"
                placeholder="Ex.: Documentação, Qualidade, Segurança"
                value={category}
                maxLength={60}
                onChange={(event) => setCategory(event.target.value)}
              />
              <div className="form-grid-full">
                <TextArea
                  id="template-description"
                  labelText="Descrição"
                  placeholder="Explique quando este template deve ser usado."
                  value={description}
                  rows={2}
                  maxLength={500}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </div>
            </div>
          </Tile>

          <Tile className="editor-card">
            <div className="card-heading-row">
              <div>
                <h2 className="card-heading">Itens do relatório</h2>
                <p className="card-subheading">
                  {items.length} {items.length === 1 ? 'item' : 'itens'} · a ordem aqui define a ordem de exibição
                </p>
              </div>
              <div className="editor-heading-actions">
                {items.length > 0 && (
                  <Button kind="ghost" size="sm" onClick={toggleAllItems}>
                    {allCollapsed ? 'Expandir todos' : 'Recolher todos'}
                  </Button>
                )}
                <Button kind="tertiary" size="sm" renderIcon={Add} onClick={addItem}>
                  Adicionar item
                </Button>
              </div>
            </div>

            <div className="editor-items">
              {items.map((item, index) => {
                const isCollapsed = collapsedKeys.has(item.key);
                return (
                <div
                  className={`editor-item${isCollapsed ? ' editor-item--collapsed' : ''}`}
                  key={item.key}
                >
                  <div className="editor-item-head">
                    <Button
                      kind="ghost"
                      size="sm"
                      hasIconOnly
                      renderIcon={isCollapsed ? ChevronRight : ChevronDown}
                      iconDescription={isCollapsed ? 'Expandir item' : 'Recolher item'}
                      onClick={() => toggleItemCollapsed(item.key)}
                    />
                    <span className="editor-item-index">{String(index + 1).padStart(2, '0')}</span>
                    {isCollapsed && (
                      <span className="editor-item-collapsed-title">
                        {item.title.trim() || 'Item sem título'}
                      </span>
                    )}
                    <Tag type="outline" size="sm">
                      {item.section.trim() || 'Geral'}
                    </Tag>
                    <Tag type="purple" size="sm">
                      {getEvidenceTypeInfo(item.evidenceType).label}
                    </Tag>
                    {item.required && (
                      <Tag type="red" size="sm">
                        Obrigatório
                      </Tag>
                    )}
                    {(parseCount(item.minCount) ?? 0) > 0 && (
                      <Tag type="blue" size="sm">
                        Mín. {parseCount(item.minCount)}
                        {item.evidenceType === 'quantity'
                          ? ''
                          : ` ${evidenceUnit(item.evidenceType, parseCount(item.minCount) ?? 1)}`}
                      </Tag>
                    )}
                    {(parseCount(item.maxCount) ?? 0) > 0 && (
                      <Tag type="teal" size="sm">
                        Máx. {parseCount(item.maxCount)}
                        {item.evidenceType === 'quantity'
                          ? ''
                          : ` ${evidenceUnit(item.evidenceType, parseCount(item.maxCount) ?? 1)}`}
                      </Tag>
                    )}
                    <div className="editor-item-actions">
                      <Button
                        kind="ghost"
                        size="sm"
                        hasIconOnly
                        renderIcon={ChevronUp}
                        iconDescription="Mover para cima"
                        onClick={() => moveItem(index, -1)}
                        disabled={index === 0}
                      />
                      <Button
                        kind="ghost"
                        size="sm"
                        hasIconOnly
                        renderIcon={ChevronDown}
                        iconDescription="Mover para baixo"
                        onClick={() => moveItem(index, 1)}
                        disabled={index === items.length - 1}
                      />
                      <Button
                        kind="ghost"
                        size="sm"
                        hasIconOnly
                        renderIcon={TrashCan}
                        iconDescription="Remover item"
                        onClick={() => removeItem(item.key)}
                      />
                    </div>
                  </div>

                  {!isCollapsed && (
                  <div className="form-grid editor-item-fields">
                    <TextInput
                      id={`section-${item.key}`}
                      labelText="Seção"
                      placeholder="Ex.: Conteúdo"
                      value={item.section}
                      maxLength={80}
                      onChange={(event) => updateItem(item.key, { section: event.target.value })}
                    />
                    <div className="form-grid-wide">
                      <TextInput
                        id={`title-${item.key}`}
                        labelText="Título do item"
                        placeholder="Ex.: Revisão técnica concluída"
                        value={item.title}
                        maxLength={200}
                        onChange={(event) => updateItem(item.key, { title: event.target.value })}
                      />
                    </div>
                    <div className="form-grid-full">
                      <TextArea
                        id={`description-${item.key}`}
                        labelText="Critério / descrição (opcional)"
                        placeholder="O que precisa ser verificado para aprovar este item?"
                        value={item.description}
                        rows={2}
                        maxLength={600}
                        onChange={(event) => updateItem(item.key, { description: event.target.value })}
                      />
                    </div>
                    <div className="form-grid-full">
                      <Select
                        id={`evidence-type-${item.key}`}
                        labelText="Tipo de evidência"
                        value={item.evidenceType}
                        onChange={(event) => {
                          const evidenceType = normalizeEvidenceType(event.target.value);
                          updateItem(
                            item.key,
                            evidenceType === 'yesno'
                              ? { evidenceType, minCount: '0', maxCount: '0' }
                              : { evidenceType },
                          );
                        }}
                      >
                        {EVIDENCE_TYPES.map((info) => (
                          <SelectItem
                            key={info.value}
                            value={info.value}
                            text={`${info.label} — ${info.description}`}
                          />
                        ))}
                      </Select>
                    </div>
                    {item.evidenceType !== 'yesno' && (
                      <>
                        <TextInput
                          id={`min-count-${item.key}`}
                          labelText={
                            item.evidenceType === 'quantity'
                              ? 'Quantidade mínima (0 = não exigir)'
                              : `Mínimo de ${getEvidenceTypeInfo(item.evidenceType).plural} (0 = não exigir)`
                          }
                          type="number"
                          min={0}
                          step={item.evidenceType === 'quantity' ? 'any' : 1}
                          placeholder="0"
                          value={item.minCount}
                          onChange={(event) => updateItem(item.key, { minCount: event.target.value })}
                        />
                        <TextInput
                          id={`max-count-${item.key}`}
                          labelText={
                            item.evidenceType === 'quantity'
                              ? 'Quantidade máxima (0 = sem limite)'
                              : `Máximo de ${getEvidenceTypeInfo(item.evidenceType).plural} (0 = sem limite)`
                          }
                          type="number"
                          min={0}
                          step={item.evidenceType === 'quantity' ? 'any' : 1}
                          placeholder="0"
                          value={item.maxCount}
                          onChange={(event) => updateItem(item.key, { maxCount: event.target.value })}
                        />
                      </>
                    )}
                    <div className="form-grid-full">
                      <Checkbox
                        id={`required-${item.key}`}
                        labelText="Item obrigatório para concluir o relatório"
                        checked={item.required}
                        onChange={(event) => updateItem(item.key, { required: event.target.checked })}
                      />
                    </div>
                  </div>
                  )}
                </div>
                );
              })}
            </div>

            {items.length === 0 && (
              <div className="editor-empty">
                <p>Nenhum item no template. Adicione o primeiro item para continuar.</p>
                <Button kind="tertiary" size="sm" renderIcon={Add} onClick={addItem}>
                  Adicionar item
                </Button>
              </div>
            )}

            <div className="editor-add-row">
              <Button kind="ghost" size="md" renderIcon={Add} onClick={addItem}>
                Adicionar outro item
              </Button>
            </div>
          </Tile>

        </div>

        <aside className="editor-aside">
          <Tile className="editor-summary">
            <h2 className="card-heading">Resumo</h2>
            <dl className="summary-list">
              <div>
                <dt>Itens</dt>
                <dd>{items.length}</dd>
              </div>
              <div>
                <dt>Obrigatórios</dt>
                <dd>{requiredCount}</dd>
              </div>
              <div>
                <dt>Seções</dt>
                <dd>{sections.length}</dd>
              </div>
            </dl>

            <div className="summary-sections">
              <h3>Seções</h3>
              {sections.length === 0 ? (
                <p className="cell-muted">Nenhuma seção ainda.</p>
              ) : (
                <ul>
                  {sections.map(([section, count]) => (
                    <li key={section}>
                      <span>{section}</span>
                      <Tag type="outline" size="sm">
                        {count}
                      </Tag>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {existing && (
              <p className="summary-footnote">Última atualização: {formatDateTime(existing.updatedAt)}</p>
            )}
            <div className="summary-note">
              Ao editar um template, os relatórios existentes permanecem com os itens originais.
            </div>

            <div className="summary-actions">
              <Button
                kind="tertiary"
                renderIcon={View}
                onClick={() => setPreviewOpen(true)}
                disabled={saving}
              >
                Visualizar
              </Button>
              <Button
                kind="primary"
                renderIcon={Save}
                onClick={() => void handleSave()}
                disabled={saving}
              >
                {saving ? 'Salvando…' : 'Salvar template'}
              </Button>
            </div>
          </Tile>
        </aside>
      </div>

      <Modal
        open={previewOpen}
        passiveModal
        modalHeading="Preview do template"
        modalLabel={category.trim() || 'Template'}
        onRequestClose={() => setPreviewOpen(false)}
        size="lg"
        className="template-preview-modal"
      >
        <div className="template-preview">
          <header className="template-preview-head">
            <div className="detail-tags">
              <Tag type="cool-gray">{category.trim() || 'Sem categoria'}</Tag>
              <Tag type="outline">
                {items.length} {items.length === 1 ? 'item' : 'itens'}
              </Tag>
              {requiredCount > 0 && (
                <Tag type="red">
                  {requiredCount} {requiredCount === 1 ? 'obrigatório' : 'obrigatórios'}
                </Tag>
              )}
              <Tag type="outline">
                {sections.length} {sections.length === 1 ? 'seção' : 'seções'}
              </Tag>
            </div>
            <h2 className="template-preview-title">{name.trim() || 'Template sem nome'}</h2>
            {description.trim() && <p className="template-preview-description">{description.trim()}</p>}
          </header>

          {previewSections.length === 0 || items.length === 0 ? (
            <div className="editor-empty">
              <p>Nenhum item no template. Adicione itens para visualizar o preview.</p>
            </div>
          ) : (
            <div className="review-sections">
              {previewSections.map(([section, sectionItems]) => (
                <section className="review-section" key={section}>
                  <header className="review-section-head">
                    <h3>{section}</h3>
                    <span className="review-section-count">
                      {sectionItems.length} {sectionItems.length === 1 ? 'item' : 'itens'}
                    </span>
                  </header>
                  <div className="review-item-list">
                    {sectionItems.map((item) => {
                      const evidenceInfo = getEvidenceTypeInfo(item.evidenceType);
                      const limitText = evidenceLimitText(
                        item.evidenceType,
                        parseCount(item.minCount) ?? 0,
                        parseCount(item.maxCount) ?? 0,
                      );
                      return (
                        <article className="review-item review-item--pendente" key={item.key}>
                          <div className="review-item-body">
                            <div className="review-item-title-row">
                              <h3>{item.title.trim() || 'Item sem título'}</h3>
                              <Tag type="purple" size="sm">
                                {evidenceInfo.label}
                              </Tag>
                              {item.required && (
                                <Tag type="red" size="sm">
                                  Obrigatório
                                </Tag>
                              )}
                              {limitText && (
                                <Tag type="blue" size="sm">
                                  {limitText}
                                </Tag>
                              )}
                            </div>
                            {item.description.trim() ? (
                              <p className="review-item-description">{item.description.trim()}</p>
                            ) : (
                              <p className="template-preview-muted">Sem critério/descrição informado.</p>
                            )}
                            <p className="template-preview-evidence">
                              Evidência esperada: {evidenceInfo.label.toLowerCase()} — {evidenceInfo.description}
                            </p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          <p className="template-preview-note">
            Esta é apenas uma visualização do template. Nenhum relatório foi criado.
          </p>
        </div>
      </Modal>
    </div>
  );
}
