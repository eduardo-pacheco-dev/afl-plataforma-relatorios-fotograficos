import { useMemo, useState } from 'react';
import { Button, Search, Tag, Tile } from '@carbon/react';
import { Add, Catalog, Edit, TrashCan } from '@carbon/icons-react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { useNotifications } from '../context/NotificationContext';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatDateTime, relativeTime } from '../lib/format';
import type { Template } from '../types';

export function TemplatesPage() {
  const navigate = useNavigate();
  const { templates, deleteTemplate } = useData();
  const { notify } = useNotifications();
  const [search, setSearch] = useState('');
  const [toDelete, setToDelete] = useState<Template | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    if (!term) return templates;
    return templates.filter((template) =>
      [template.name, template.description, template.category].some((value) =>
        value.toLocaleLowerCase('pt-BR').includes(term),
      ),
    );
  }, [templates, search]);

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteTemplate(toDelete.id);
      notify(
        'success',
        'Template excluído',
        'Os relatórios já criados continuam intactos, pois guardam uma cópia dos itens.',
      );
      setToDelete(null);
    } catch (caught) {
      notify('error', 'Falha ao excluir', caught instanceof Error ? caught.message : 'Tente novamente.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Modelos reutilizáveis"
        title="Templates"
        description="Monte a estrutura de avaliação uma vez e reutilize em quantos relatórios fotográficos precisar. Alterações no template não afetam relatórios já criados."
        actions={
          <Button kind="primary" renderIcon={Add} onClick={() => navigate('/templates/novo')}>
            Novo template
          </Button>
        }
      />

      {templates.length === 0 ? (
        <EmptyState
          icon={Catalog}
          title="Nenhum template cadastrado"
          description="Um template organiza os itens em seções e define o que deve ser aprovado ou reprovado em cada relatório fotográfico."
          actionLabel="Criar template"
          onAction={() => navigate('/templates/novo')}
        />
      ) : (
        <>
          <div className="toolbar toolbar--end">
            <span className="toolbar-count">
              {filtered.length} {filtered.length === 1 ? 'template' : 'templates'}
            </span>
            <Search
              size="lg"
              labelText="Buscar templates"
              placeholder="Buscar por nome, descrição ou categoria"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="toolbar-search"
            />
          </div>

          {filtered.length === 0 ? (
            <Tile className="table-empty">
              <p>Nenhum template encontrado para “{search}”.</p>
              <Button kind="ghost" size="sm" onClick={() => setSearch('')}>
                Limpar busca
              </Button>
            </Tile>
          ) : (
            <div className="template-grid">
              {filtered.map((template) => {
                const sections = Array.from(new Set(template.items.map((item) => item.section)));
                return (
                  <article className="template-card" key={template.id}>
                    <div className="template-card-top">
                      <Tag type="cool-gray">{template.category || 'Sem categoria'}</Tag>
                      <div className="template-card-actions">
                        <Button
                          kind="ghost"
                          size="sm"
                          hasIconOnly
                          renderIcon={Edit}
                          iconDescription="Editar template"
                          onClick={() => navigate(`/templates/${template.id}/editar`)}
                        />
                        <Button
                          kind="ghost"
                          size="sm"
                          hasIconOnly
                          renderIcon={TrashCan}
                          iconDescription="Excluir template"
                          onClick={() => setToDelete(template)}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      className="template-card-title"
                      onClick={() => navigate(`/templates/${template.id}/editar`)}
                    >
                      {template.name}
                    </button>
                    <p className="template-card-description">
                      {template.description || 'Sem descrição.'}
                    </p>

                    <div className="template-card-meta">
                      <span>
                        <strong>{template.items.length}</strong> itens
                      </span>
                      <span>
                        <strong>{sections.length}</strong> seções
                      </span>
                      <span title={formatDateTime(template.updatedAt)}>Atualizado {relativeTime(template.updatedAt)}</span>
                    </div>

                    <div className="template-card-sections">
                      {sections.slice(0, 4).map((section) => (
                        <Tag key={section} type="outline" size="sm">
                          {section}
                        </Tag>
                      ))}
                      {sections.length > 4 && (
                        <Tag type="outline" size="sm">
                          +{sections.length - 4}
                        </Tag>
                      )}
                    </div>

                    <div className="template-card-footer">
                      <Button
                        kind="tertiary"
                        size="sm"
                        renderIcon={Edit}
                        onClick={() => navigate(`/templates/${template.id}/editar`)}
                      >
                        Editar template
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmModal
        open={Boolean(toDelete)}
        heading="Excluir template?"
        label="Ação permanente"
        confirmText="Excluir"
        danger
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setToDelete(null)}
      >
        <p>
          O template <strong>{toDelete?.name}</strong> será removido. Relatórios já criados com ele não serão
          alterados, pois mantêm uma cópia dos itens.
        </p>
      </ConfirmModal>
    </div>
  );
}
