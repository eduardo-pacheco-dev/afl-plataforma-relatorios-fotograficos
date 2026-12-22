import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, InlineNotification, Loading, Modal, ProgressBar, Tag, TextInput } from '@carbon/react';
import {
  Camera,
  Checkmark,
  ChevronLeft,
  ChevronRight,
  Document,
  Launch,
  Renew,
  Upload,
  Video,
  WarningAlt,
} from '@carbon/icons-react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import type { Attachment, EvidenceType, PublicFieldItem, PublicFieldUpload } from '../types';
import { formatDateTime, formatFileSize, formatRevision } from '../lib/format';
import {
  countEvidenceAttachments,
  evidenceAttachmentKind,
  evidenceLimitText,
  evidenceUnit,
  getEvidenceTypeInfo,
  normalizeEvidenceType,
} from '../lib/evidence';

const TECHNICIAN_STORAGE_KEY = 'afl-field-technician';
const MAX_FIELD_FILE_BYTES = 20 * 1024 * 1024;

interface UploadProgress {
  itemId: string;
  fileName: string;
  current: number;
  total: number;
  readPercent: number;
  phase: 'reading' | 'uploading' | 'done';
}

interface PageNotice {
  kind: 'success' | 'error' | 'info';
  title: string;
  subtitle?: string;
}

function readFileBase64(file: File, onProgress: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    reader.onload = () => {
      onProgress(100);
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.readAsDataURL(file);
  });
}

function clientFileKind(file: File): 'image' | 'video' | 'file' {
  const mime = file.type || '';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  return 'file';
}

function acceptForEvidence(type: EvidenceType): string | undefined {
  const kind = evidenceAttachmentKind(type);
  if (kind === 'image') return 'image/*';
  if (kind === 'video') return 'video/*';
  return undefined;
}

function FieldAttachmentCard({
  attachment,
  onPreview,
}: {
  attachment: Attachment;
  onPreview: (attachment: Attachment) => void;
}) {
  const [failed, setFailed] = useState(false);
  const imageSrc =
    attachment.thumbnailDataUrl ||
    attachment.dataUrl ||
    (attachment.driveFileId
      ? `https://drive.google.com/thumbnail?id=${attachment.driveFileId}&sz=w320`
      : '');

  return (
    <div className="field-attachment-card">
      {attachment.kind === 'image' && imageSrc && !failed ? (
        <button
          type="button"
          className="field-attachment-thumb"
          onClick={() => onPreview(attachment)}
          aria-label={`Visualizar ${attachment.fileName}`}
        >
          <img
            src={imageSrc}
            alt={attachment.fileName}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
          />
        </button>
      ) : (
        <span className={`field-attachment-file field-attachment-file--${attachment.kind}`}>
          {attachment.kind === 'video' ? <Video size={20} /> : <Document size={20} />}
        </span>
      )}
      <div className="field-attachment-meta">
        <span className="field-attachment-name" title={attachment.fileName}>
          {attachment.fileName}
        </span>
        <span className="field-attachment-sub">
          {formatFileSize(attachment.size)} · {formatDateTime(attachment.createdAt)}
          {attachment.uploadedBy ? ` · ${attachment.uploadedBy}` : ''}
        </span>
      </div>
    </div>
  );
}

export function FieldUploadPage({ tokenOverride }: { tokenOverride?: string } = {}) {
  const params = useParams<{ token: string }>();
  const token = (tokenOverride || '').trim() || params.token;
  const [upload, setUpload] = useState<PublicFieldUpload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const [technician, setTechnician] = useState(() => {
    try {
      return window.localStorage.getItem(TECHNICIAN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const cameraInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const galleryInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const load = useCallback(
    async (showSpinner = true) => {
      if (!token) {
        setError('Link de campo não informado.');
        setLoading(false);
        return;
      }
      if (showSpinner) setLoading(true);
      try {
        const result = await api.getFieldUpload(token);
        if (!result) {
          setError('Link inválido, expirado ou relatório removido.');
          setUpload(null);
        } else {
          setUpload(result);
          setError(null);
        }
      } catch (caught) {
        const message =
          caught instanceof Error ? caught.message : 'Não foi possível carregar o relatório.';
        if (showSpinner) setError(message);
        else setNotice({ kind: 'error', title: 'Não foi possível atualizar', subtitle: message });
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TECHNICIAN_STORAGE_KEY, technician);
    } catch {
      // Sem localStorage o nome vale apenas para a sessão atual.
    }
  }, [technician]);

  const items = upload?.items ?? [];
  const sections = useMemo(() => {
    const groups: { section: string; items: PublicFieldItem[] }[] = [];
    [...items]
      .sort((a, b) => a.order - b.order)
      .forEach((item) => {
        const section = item.section || 'Geral';
        const group = groups.find((entry) => entry.section === section);
        if (group) group.items.push(item);
        else groups.push({ section, items: [item] });
      });
    return groups;
  }, [items]);

  const allImages = useMemo(
    () =>
      items.flatMap((item) =>
        (item.attachments || []).filter((attachment) => attachment.kind === 'image'),
      ),
    [items],
  );
  const previewIndex = preview
    ? allImages.findIndex((attachment) => attachment.id === preview.id)
    : -1;
  const hasImageNavigation = allImages.length > 1 && previewIndex >= 0;

  useEffect(() => {
    setPreviewFailed(false);
  }, [preview?.id]);

  useEffect(() => {
    if (!preview || allImages.length < 2) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const index = allImages.findIndex((attachment) => attachment.id === preview.id);
      if (index < 0) return;
      if (event.key === 'ArrowLeft' && index > 0) {
        event.preventDefault();
        setPreview(allImages[index - 1]);
      }
      if (event.key === 'ArrowRight' && index < allImages.length - 1) {
        event.preventDefault();
        setPreview(allImages[index + 1]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [preview, allImages]);

  const summary = useMemo(() => {
    const withFiles = items.filter(
      (item) => countEvidenceAttachments(item.attachments, item.evidenceType) > 0,
    ).length;
    const attachments = items.reduce((total, item) => total + (item.attachments || []).length, 0);
    return { total: items.length, withFiles, attachments };
  }, [items]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setNotice(null);
    await load(false);
    setRefreshing(false);
  };

  const checkFileForItem = (item: PublicFieldItem, file: File): string | null => {
    const type = normalizeEvidenceType(item.evidenceType);
    const info = getEvidenceTypeInfo(type);
    const expectedKind = evidenceAttachmentKind(type);
    if (!expectedKind) return 'Este item não aceita anexos.';
    if (clientFileKind(file) !== expectedKind) {
      return `${file.name}: este item aceita apenas ${info.plural}.`;
    }
    if (file.size <= 0) return `${file.name}: arquivo vazio.`;
    if (file.size > MAX_FIELD_FILE_BYTES) {
      return `${file.name}: maior que 20 MB.`;
    }
    return null;
  };

  const handleFiles = async (targetItem: PublicFieldItem, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !upload || progress) return;
    const files = Array.from(fileList);
    const failures: string[] = [];
    let uploaded = 0;

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const validation = checkFileForItem(targetItem, file);
      if (validation) {
        failures.push(validation);
        continue;
      }
      setProgress({
        itemId: targetItem.id,
        fileName: file.name,
        current: index + 1,
        total: files.length,
        readPercent: 0,
        phase: 'reading',
      });
      try {
        const dataBase64 = await readFileBase64(file, (percent) => {
          setProgress((current) =>
            current && current.fileName === file.name
              ? { ...current, readPercent: percent }
              : current,
          );
        });
        setProgress((current) =>
          current && current.fileName === file.name
            ? { ...current, readPercent: 100, phase: 'uploading' }
            : current,
        );
        const updated = await api.uploadFieldAttachment({
          token: upload.token,
          itemId: targetItem.id,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataBase64,
          actor: technician.trim() || undefined,
        });
        uploaded += 1;
        setUpload(updated);
      } catch (caught) {
        failures.push(
          `${file.name}: ${caught instanceof Error ? caught.message : 'falha no envio'}`,
        );
      }
      setProgress(null);
    }

    setProgress(null);
    if (uploaded > 0) {
      setNotice({
        kind: failures.length > 0 ? 'error' : 'success',
        title: `${uploaded} ${uploaded === 1 ? 'arquivo enviado' : 'arquivos enviados'}`,
        subtitle:
          failures.length > 0
            ? failures.join(' · ')
            : `Os arquivos foram adicionados ao item "${targetItem.title}".`,
      });
    } else if (failures.length > 0) {
      setNotice({ kind: 'error', title: 'Não foi possível enviar', subtitle: failures.join(' · ') });
    }
  };

  if (loading) {
    return (
      <div className="public-export public-export--center">
        <Loading description="Carregando relatório" withOverlay={false} />
      </div>
    );
  }

  if (error || !upload) {
    return (
      <div className="public-export field-page">
        <header className="public-export-header">
          <span className="public-export-brand">
            <strong>AFL</strong> Relatórios Fotográficos
          </span>
        </header>
        <main className="public-export-main public-export-main--narrow">
          <p className="public-export-eyebrow">Envio de fotos em campo</p>
          <h1>Link indisponível</h1>
          <p className="public-export-description">
            {error || 'Não foi possível abrir a página de envio.'}
          </p>
        </main>
      </div>
    );
  }

  const { checklist } = upload;
  const locked = checklist.status === 'concluido';
  const progressPercent = progress
    ? progress.phase === 'reading'
      ? Math.round(progress.readPercent * 0.5)
      : progress.phase === 'uploading'
        ? 90
        : 100
    : 0;
  const progressLabel = progress
    ? progress.phase === 'reading'
      ? `Lendo ${progress.fileName} — ${progress.readPercent}%`
      : progress.phase === 'uploading'
        ? `Enviando ${progress.fileName} para o Drive…`
        : `${progress.fileName} — concluído`
    : '';
  const progressDetail = progress
    ? `${progress.current} de ${progress.total} ${progress.total === 1 ? 'arquivo' : 'arquivos'}`
    : '';

  return (
    <div className="public-export field-page">
      <header className="public-export-header">
        <span className="public-export-brand">
          <strong>AFL</strong> Relatórios Fotográficos
        </span>
        <div className="field-header-tags">
          <Tag type="blue">{formatRevision(checklist.revision)}</Tag>
          <Tag type={locked ? 'green' : 'cool-gray'}>
            {locked ? 'Relatório concluído' : 'Em andamento'}
          </Tag>
        </div>
      </header>

      <main className="public-export-main field-main">
        <p className="public-export-eyebrow">Envio de fotos em campo</p>
        <h1>{checklist.title}</h1>
        <p className="public-export-description">
          Selecione o item correspondente e envie as fotos ou arquivos produzidos em campo. Os
          arquivos vão direto para o relatório fotográfico.
        </p>

        <div className="public-export-tags">
          {checklist.client && <Tag type="outline">Cliente: {checklist.client}</Tag>}
          {checklist.aflCode && <Tag type="cool-gray">AFL Code: {checklist.aflCode}</Tag>}
          <Tag type="cool-gray">OC: {checklist.oc || 'Não informado'}</Tag>
          <Tag type="cool-gray">Site ID: {checklist.siteId || 'Não informado'}</Tag>
          <Tag type="cool-gray">END ID: {checklist.endId || 'Não informado'}</Tag>
          {checklist.isMicrowave && (
            <Tag type="magenta">
              Microwave{checklist.end ? ` · Ponta ${checklist.end}` : ''}
            </Tag>
          )}
          {checklist.assignee && <Tag type="outline">Responsável: {checklist.assignee}</Tag>}
        </div>

        {locked && (
          <div className="field-locked-notice">
            <WarningAlt size={20} />
            <div>
              <strong>Relatório concluído</strong>
              <p>
                Este relatório foi finalizado em {formatDateTime(checklist.completedAt)}. Não é
                possível enviar novos arquivos por este link.
              </p>
            </div>
          </div>
        )}

        {!locked && (
          <section className="field-identity" aria-label="Identificação do técnico">
            <TextInput
              id="field-technician"
              labelText="Nome do técnico (opcional)"
              placeholder="Ex.: João da Silva"
              value={technician}
              maxLength={120}
              onChange={(event) => setTechnician(event.target.value)}
            />
            <p>
              O nome fica registrado como autor dos arquivos enviados. Nenhum login é necessário.
            </p>
          </section>
        )}

        <div className="field-summary">
          <div>
            <strong>{summary.withFiles}</strong>
            <span>de {summary.total} itens com arquivos</span>
          </div>
          <div>
            <strong>{summary.attachments}</strong>
            <span>{summary.attachments === 1 ? 'arquivo enviado' : 'arquivos enviados'}</span>
          </div>
          <Button
            kind="ghost"
            size="sm"
            renderIcon={Renew}
            disabled={refreshing || Boolean(progress)}
            onClick={() => void handleRefresh()}
          >
            {refreshing ? 'Atualizando…' : 'Atualizar'}
          </Button>
        </div>

        {notice && (
          <InlineNotification
            kind={notice.kind}
            title={notice.title}
            subtitle={notice.subtitle}
            lowContrast
            className="field-notice"
            onCloseButtonClick={() => setNotice(null)}
          />
        )}

        {progress && (
          <div className="field-global-progress" role="status" aria-live="polite">
            <div className="field-global-progress-head">
              <span>{progressLabel}</span>
              <span>
                {progressPercent}% · {progressDetail}
              </span>
            </div>
            <ProgressBar
              label="Progresso do envio"
              hideLabel
              value={progressPercent}
              max={100}
              size="small"
            />
          </div>
        )}

        <div className="field-sections">
          {sections.map((group) => (
            <section className="field-section" key={group.section} aria-label={group.section}>
              <header className="field-section-head">
                <h2>{group.section}</h2>
                <span>
                  {group.items.length} {group.items.length === 1 ? 'item' : 'itens'}
                </span>
              </header>
              <div className="field-item-list">
                {group.items.map((item) => {
                  const type = normalizeEvidenceType(item.evidenceType);
                  const info = getEvidenceTypeInfo(type);
                  const count = countEvidenceAttachments(item.attachments, type);
                  const minCount = item.minCount ?? 0;
                  const maxCount = item.maxCount ?? 0;
                  const limitText = evidenceLimitText(type, minCount, maxCount);
                  const atLimit = maxCount > 0 && count >= maxCount;
                  const canUpload = !locked && !atLimit && !progress;
                  const accept = acceptForEvidence(type);
                  const missingMin = minCount > 0 && count < minCount;
                  return (
                    <article
                      className={`field-item${missingMin ? ' field-item--missing' : ''}${
                        item.status === 'aprovado' ? ' field-item--approved' : ''
                      }${item.status === 'reprovado' ? ' field-item--rejected' : ''}`}
                      key={item.id}
                    >
                      <div className="field-item-head">
                        <div className="field-item-title">
                          <h3>{item.title}</h3>
                          {item.description && <p>{item.description}</p>}
                        </div>
                        <div className="field-item-tags">
                          {item.status === 'aprovado' && (
                            <Tag type="green" size="sm">
                              Aprovado
                            </Tag>
                          )}
                          {item.status === 'reprovado' && (
                            <Tag type="red" size="sm">
                              Reprovado
                            </Tag>
                          )}
                          {item.required && (
                            <Tag type="outline" size="sm">
                              Obrigatório
                            </Tag>
                          )}
                          <Tag type={atLimit ? 'green' : missingMin ? 'red' : 'blue'} size="sm">
                            {count}
                            {maxCount > 0 ? `/${maxCount}` : ''}{' '}
                            {evidenceUnit(type, count || maxCount || 1)}
                            {minCount > 0 ? ` · mín. ${minCount}` : ''}
                          </Tag>
                        </div>
                      </div>

                      {limitText && (
                        <p className="field-item-hint">
                          {info.label}: {limitText}.
                          {missingMin
                            ? ` Faltam ${minCount - count} ${evidenceUnit(type, minCount - count)}.`
                            : ''}
                        </p>
                      )}

                      {(item.attachments || []).length > 0 && (
                        <div className="field-attachment-grid">
                          {item.attachments.map((attachment) => (
                            <FieldAttachmentCard
                              attachment={attachment}
                              key={attachment.id}
                              onPreview={setPreview}
                            />
                          ))}
                        </div>
                      )}

                      {!locked && (
                        <div className="field-item-actions">
                          {type === 'photo' && (
                            <>
                              <input
                                ref={(element) => {
                                  cameraInputs.current[item.id] = element;
                                }}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                hidden
                                onChange={(event) => {
                                  const files = event.target.files;
                                  event.target.value = '';
                                  void handleFiles(item, files);
                                }}
                              />
                              <Button
                                kind="primary"
                                size="sm"
                                renderIcon={Camera}
                                disabled={!canUpload}
                                onClick={() => cameraInputs.current[item.id]?.click()}
                              >
                                Tirar foto
                              </Button>
                            </>
                          )}
                          <input
                            ref={(element) => {
                              galleryInputs.current[item.id] = element;
                            }}
                            type="file"
                            multiple
                            hidden
                            accept={accept}
                            onChange={(event) => {
                              const files = event.target.files;
                              event.target.value = '';
                              void handleFiles(item, files);
                            }}
                          />
                          <Button
                            kind={type === 'photo' ? 'tertiary' : 'primary'}
                            size="sm"
                            renderIcon={Upload}
                            disabled={!canUpload}
                            onClick={() => galleryInputs.current[item.id]?.click()}
                          >
                            {atLimit
                              ? 'Limite atingido'
                              : type === 'photo'
                                ? 'Escolher fotos'
                                : type === 'video'
                                  ? 'Enviar vídeos'
                                  : 'Enviar documentos'}
                          </Button>
                          {progress?.itemId === item.id && (
                            <span className="field-item-uploading">
                              <ProgressBar
                                label="Enviando"
                                hideLabel
                                value={progressPercent}
                                max={100}
                                size="small"
                              />
                            </span>
                          )}
                        </div>
                      )}

                      {!locked && item.attachments && item.attachments.length > 0 && atLimit && (
                        <p className="field-item-hint field-item-hint--ok">
                          <Checkmark size={14} /> Quantidade máxima de {info.plural} atingida.
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </main>

      <footer className="public-export-footer">
        Envio de arquivos para o AFL Relatórios Fotográficos · Atualizado em{' '}
        {formatDateTime(checklist.updatedAt)}
      </footer>

      <Modal
        open={Boolean(preview)}
        passiveModal
        modalHeading={preview?.fileName || 'Foto'}
        modalLabel={
          preview
            ? `${formatFileSize(preview.size)} · ${formatDateTime(preview.createdAt)}${
                preview.uploadedBy ? ` · ${preview.uploadedBy}` : ''
              }`
            : undefined
        }
        onRequestClose={() => setPreview(null)}
        size="lg"
        className="attachment-preview-modal"
      >
        {preview && (
          <div className="attachment-preview-stage field-preview-stage">
            {hasImageNavigation && (
              <Button
                kind="ghost"
                size="lg"
                hasIconOnly
                renderIcon={ChevronLeft}
                iconDescription="Foto anterior"
                aria-label="Foto anterior"
                className="attachment-preview-nav attachment-preview-nav--prev"
                disabled={previewIndex === 0}
                onClick={() => setPreview(allImages[previewIndex - 1] || preview)}
              />
            )}
            <img
              className="attachment-preview-image"
              src={
                previewFailed
                  ? preview.thumbnailDataUrl || preview.dataUrl || ''
                  : preview.dataUrl ||
                    (preview.driveFileId
                      ? `https://drive.google.com/thumbnail?id=${preview.driveFileId}&sz=w1600`
                      : preview.thumbnailDataUrl || '')
              }
              alt={preview.fileName}
              onError={() => setPreviewFailed(true)}
            />
            {hasImageNavigation && (
              <>
                <Button
                  kind="ghost"
                  size="lg"
                  hasIconOnly
                  renderIcon={ChevronRight}
                  iconDescription="Próxima foto"
                  aria-label="Próxima foto"
                  className="attachment-preview-nav attachment-preview-nav--next"
                  disabled={previewIndex === allImages.length - 1}
                  onClick={() => setPreview(allImages[previewIndex + 1] || preview)}
                />
                <span className="attachment-preview-counter">
                  {previewIndex + 1} de {allImages.length}
                </span>
              </>
            )}
          </div>
        )}
        {preview && (
          <div className="field-preview-footer">
            <Button
              kind="ghost"
              size="sm"
              renderIcon={Launch}
              href={preview.driveUrl || preview.dataUrl || undefined}
              target="_blank"
              rel="noreferrer"
              disabled={!preview.driveUrl && !preview.dataUrl}
            >
              Abrir original
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
