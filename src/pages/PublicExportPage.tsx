import { useEffect, useMemo, useState } from 'react';
import { Button, Loading, Tag, Tile } from '@carbon/react';
import { Download, Launch } from '@carbon/icons-react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDateTime, formatFileSize, formatRevision } from '../lib/format';
import { ReviewStatusTag } from '../components/StatusTag';
import type { PublicExport } from '../types';

export function PublicExportPage({ tokenOverride }: { tokenOverride?: string } = {}) {
  const params = useParams<{ token: string }>();
  const token = (tokenOverride || '').trim() || params.token;
  const [data, setData] = useState<PublicExport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [partLinks, setPartLinks] = useState<Record<number, string>>({});
  const [loadingPart, setLoadingPart] = useState<number | null>(null);
  const [partError, setPartError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!token) {
      setError('Token de exportação não informado.');
      setLoading(false);
      return;
    }

    api
      .getExport(token)
      .then((result) => {
        if (!active) return;
        if (!result) {
          setError('Exportação não encontrada ou link inválido.');
        } else {
          setData(result);
        }
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Não foi possível carregar a exportação.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const summary = useMemo(() => {
    const items = data?.items || [];
    return {
      approved: items.filter((item) => item.status === 'aprovado').length,
      rejected: items.filter((item) => item.status === 'reprovado').length,
      total: items.length,
    };
  }, [data]);

  const generatePart = async (part: number) => {
    if (!data) return;
    setLoadingPart(part);
    setPartError(null);
    try {
      const result = await api.getExportPart(data.token, part);
      setPartLinks((current) => ({ ...current, [part]: result.downloadUrl }));
    } catch (caught) {
      setPartError(caught instanceof Error ? caught.message : 'Não foi possível gerar esta parte.');
    } finally {
      setLoadingPart(null);
    }
  };

  if (loading) {
    return (
      <div className="public-export public-export--center">
        <Loading description="Carregando exportação" withOverlay={false} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="public-export">
        <header className="public-export-header">
          <span className="public-export-brand">
            <strong>AFL</strong> Relatórios Fotográficos
          </span>
        </header>
        <main className="public-export-main public-export-main--narrow">
          <p className="public-export-eyebrow">Exportação</p>
          <h1>Link indisponível</h1>
          <p className="public-export-description">{error || 'Não foi possível abrir esta exportação.'}</p>
        </main>
      </div>
    );
  }

  return (
    <div className="public-export">
      <header className="public-export-header">
        <span className="public-export-brand">
          <strong>AFL</strong> Relatórios Fotográficos
        </span>
        <Tag type="green">Relatório concluído</Tag>
      </header>

      <main className="public-export-main">
        <p className="public-export-eyebrow">Exportação do relatório fotográfico</p>
        <h1>{data.checklist.title}</h1>
        <p className="public-export-description">
          Concluído em {formatDateTime(data.checklist.completedAt)} · Template{' '}
          {data.checklist.templateName}
        </p>

        <div className="public-export-tags">
          <Tag type="blue">Revisão: {formatRevision(data.checklist.revision)}</Tag>
          {data.checklist.isMicrowave && (
            <>
              <Tag type="magenta">
                Microwave{data.checklist.end ? ` · Ponta ${data.checklist.end}` : ''}
              </Tag>
              {data.checklist.linkKey && (
                <Tag type="outline">Chave do enlace: {data.checklist.linkKey}</Tag>
              )}
            </>
          )}
          {data.checklist.client && <Tag type="outline">Cliente: {data.checklist.client}</Tag>}
          <Tag type="cool-gray">AFL Code: {data.checklist.aflCode || '—'}</Tag>
          <Tag type="cool-gray">OC: {data.checklist.oc || '—'}</Tag>
          <Tag type="cool-gray">Site ID: {data.checklist.siteId || '-'}</Tag>
          <Tag type="cool-gray">END ID: {data.checklist.endId || '-'}</Tag>
          {data.checklist.assignee && <Tag type="outline">Responsável: {data.checklist.assignee}</Tag>}
        </div>

        <div className="public-export-grid">
          <Tile className="public-export-download">
            <p className="public-export-card-label">
              {data.mode === 'parts' ? 'Exportação em partes' : 'Arquivo para download'}
            </p>
            <h2>{data.fileName}</h2>
            <p className="public-export-file-meta">
              {formatFileSize(data.size)} · {data.attachmentCount}{' '}
              {data.attachmentCount === 1 ? 'anexo' : 'anexos'} · {formatDateTime(data.createdAt)}
            </p>

            {data.mode === 'zip' ? (
              <>
                <div className="public-export-actions">
                  <Button
                    kind="primary"
                    renderIcon={Download}
                    href={data.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Baixar ZIP
                  </Button>
                  <Button
                    kind="ghost"
                    renderIcon={Launch}
                    href={data.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Abrir no Drive
                  </Button>
                </div>
                <p className="public-export-note">
                  O ZIP contém todos os anexos, o resumo dos itens e os dados do relatório.
                </p>
              </>
            ) : (
              <>
                <div className="public-export-parts">
                  {data.parts.map((part) => (
                    <div className="public-export-part" key={part.index}>
                      <div className="public-export-part-info">
                        <strong>Parte {String(part.index).padStart(2, '0')}</strong>
                        <span>
                          {formatFileSize(part.size)} · {part.fileCount}{' '}
                          {part.fileCount === 1 ? 'arquivo' : 'arquivos'}
                        </span>
                      </div>
                      {partLinks[part.index] ? (
                        <Button
                          kind="primary"
                          size="sm"
                          renderIcon={Download}
                          href={partLinks[part.index]}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Baixar parte
                        </Button>
                      ) : (
                        <Button
                          kind="tertiary"
                          size="sm"
                          disabled={loadingPart === part.index}
                          onClick={() => void generatePart(part.index)}
                        >
                          {loadingPart === part.index ? 'Gerando…' : 'Gerar link'}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                {partError && <p className="public-export-part-error">{partError}</p>}
                <p className="public-export-note">
                  Devido ao limite do Apps Script, esta exportação foi dividida em partes ZIP de até
                  40 MB. A parte 01 inclui o resumo e os dados do relatório.
                </p>
              </>
            )}
          </Tile>

          <Tile className="public-export-summary">
            <p className="public-export-card-label">Resumo da avaliação</p>
            <div className="public-export-stats">
              <div>
                <strong>{summary.approved}</strong>
                <span>Aprovados</span>
              </div>
              <div>
                <strong>{summary.rejected}</strong>
                <span>Reprovados</span>
              </div>
              <div>
                <strong>{summary.total}</strong>
                <span>Itens</span>
              </div>
              <div>
                <strong>{data.attachmentCount}</strong>
                <span>Anexos</span>
              </div>
            </div>
          </Tile>
        </div>

        <section className="public-export-items" aria-label="Itens do relatório">
          <h2>Itens do relatório</h2>
          <div className="public-export-item-list">
            {data.items.map((item, index) => (
              <article className={`public-export-item public-export-item--${item.status}`} key={`${item.title}-${index}`}>
                <div className="public-export-item-body">
                  <span className="public-export-item-section">{item.section}</span>
                  <h3>{item.title}</h3>
                  {item.status === 'reprovado' && item.reason && (
                    <p className="public-export-item-reason">
                      <strong>Motivo:</strong> {item.reason}
                    </p>
                  )}
                  {item.attachmentCount > 0 && (
                    <span className="public-export-item-attachments">
                      {item.attachmentCount} {item.attachmentCount === 1 ? 'anexo' : 'anexos'}
                    </span>
                  )}
                </div>
                <ReviewStatusTag status={item.status} size="sm" />
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="public-export-footer">
        Exportação gerada pelo AFL Relatórios Fotográficos · {formatDateTime(data.createdAt)}
      </footer>
    </div>
  );
}
