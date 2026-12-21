import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Button, InlineLoading, Modal, ProgressBar, Tag } from '@carbon/react';
import {
  Add,
  ChevronLeft,
  ChevronRight,
  Document,
  Image,
  Launch,
  TrashCan,
  Upload,
  Video,
  View,
} from '@carbon/icons-react';
import type { Attachment, EvidenceType } from '../../types';
import { useData } from '../../context/DataContext';
import { useNotifications } from '../../context/NotificationContext';
import { ConfirmModal } from '../ConfirmModal';
import { formatDateTime, formatFileSize } from '../../lib/format';
import {
  countEvidenceAttachments,
  evidenceAttachmentKind,
  evidenceUnit,
  getEvidenceTypeInfo,
} from '../../lib/evidence';

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const MAX_CHECKLIST_ATTACHMENT_BYTES = 40 * 1024 * 1024;

interface ChecklistAttachmentsProps {
  checklistId: string;
  itemId: string;
  itemTitle: string;
  attachments: Attachment[];
  evidenceType?: EvidenceType;
  minCount?: number;
  maxCount?: number;
}

function fileToBase64(
  file: File,
  onProgress: (percent: number) => void,
): Promise<string> {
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

interface UploadState {
  total: number;
  completed: number;
  fileName: string;
  fileSize: number;
  readPercent: number;
  phase: 'reading' | 'uploading' | 'done';
}

function attachmentIcon(kind: Attachment['kind']) {
  if (kind === 'image') return Image;
  if (kind === 'video') return Video;
  return Document;
}

function AttachmentThumb({ attachment }: { attachment: Attachment }) {
  const [failed, setFailed] = useState(false);
  const Icon = attachmentIcon(attachment.kind);

  if (attachment.kind === 'image' && !failed) {
    const src =
      attachment.thumbnailDataUrl ||
      attachment.dataUrl ||
      (attachment.driveFileId
        ? `https://drive.google.com/thumbnail?id=${attachment.driveFileId}&sz=w160`
        : '');
    if (src) {
      return (
        <img
          className="attachment-thumb"
          src={src}
          alt={attachment.fileName}
          width={44}
          height={44}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      );
    }
  }

  return (
    <span className={`attachment-file-icon attachment-file-icon--${attachment.kind}`}>
      <Icon size={22} />
    </span>
  );
}

export function ChecklistAttachments({
  checklistId,
  itemId,
  itemTitle,
  attachments,
  evidenceType,
  minCount = 0,
  maxCount = 0,
}: ChecklistAttachmentsProps) {
  const { uploadAttachment, deleteAttachment } = useData();
  const { notify } = useNotifications();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState<UploadState | null>(null);
  const [toDelete, setToDelete] = useState<Attachment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const maxFileBytes = itemId ? MAX_ATTACHMENT_BYTES : MAX_CHECKLIST_ATTACHMENT_BYTES;
  const maxFileLabel = itemId ? '20 MB' : '40 MB';
  const evidenceInfo = getEvidenceTypeInfo(evidenceType);
  const expectedKind = itemId ? evidenceAttachmentKind(evidenceType) : null;
  const evidenceCount = countEvidenceAttachments(attachments, evidenceType);
  const hasEvidenceLimit = Boolean(itemId) && (minCount > 0 || maxCount > 0);
  const minLabelUnit = minCount === 1 ? evidenceInfo.singular : evidenceInfo.plural;
  const limitLabel = [
    maxCount > 0 ? `Máximo de ${maxCount} ${maxCount === 1 ? evidenceInfo.singular : evidenceInfo.plural}` : '',
    minCount > 0 ? `mínimo de ${minCount} ${minLabelUnit}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const acceptedKinds: Record<string, string> = {
    image: 'image/*',
    video: 'video/*',
  };
  const inputAccept = expectedKind ? acceptedKinds[expectedKind] : undefined;

  const fileKind = (file: File) => {
    const mime = file.type || '';
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    return 'file';
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const selected = Array.from(files);
    const failures: string[] = [];
    let uploaded = 0;
    let completed = 0;
    let currentEvidenceCount = evidenceCount;

    for (let index = 0; index < selected.length; index += 1) {
      const file = selected[index];
      const selectedKind = fileKind(file);
      const isEvidenceFile = Boolean(expectedKind) && selectedKind === expectedKind;
      setUploading({
        total: selected.length,
        completed,
        fileName: file.name,
        fileSize: file.size,
        readPercent: 0,
        phase: 'reading',
      });

      if (itemId && expectedKind && selectedKind !== expectedKind) {
        failures.push(
          `${file.name}: este item aceita apenas ${evidenceInfo.plural}`,
        );
        completed += 1;
        setUploading({
          total: selected.length,
          completed,
          fileName: file.name,
          fileSize: file.size,
          readPercent: 100,
          phase: 'done',
        });
        continue;
      }

      if (isEvidenceFile && maxCount > 0 && currentEvidenceCount >= maxCount) {
        failures.push(
          `${file.name}: limite de ${maxCount} ${maxCount === 1 ? evidenceInfo.singular : evidenceInfo.plural} atingido`,
        );
        completed += 1;
        setUploading({
          total: selected.length,
          completed,
          fileName: file.name,
          fileSize: file.size,
          readPercent: 100,
          phase: 'done',
        });
        continue;
      }

      if (file.size > maxFileBytes) {
        failures.push(`${file.name}: maior que ${maxFileLabel}`);
        completed += 1;
        setUploading({
          total: selected.length,
          completed,
          fileName: file.name,
          fileSize: file.size,
          readPercent: 100,
          phase: 'done',
        });
        continue;
      }

      try {
        const dataBase64 = await fileToBase64(file, (percent) => {
          setUploading((current) =>
            current && current.fileName === file.name
              ? { ...current, readPercent: percent }
              : current,
          );
        });
        setUploading((current) =>
          current && current.fileName === file.name
            ? { ...current, readPercent: 100, phase: 'uploading' }
            : current,
        );
        await uploadAttachment({
          checklistId,
          itemId,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataBase64,
        });
        uploaded += 1;
        if (isEvidenceFile) currentEvidenceCount += 1;
      } catch (error) {
        failures.push(
          `${file.name}: ${error instanceof Error ? error.message : 'falha no upload'}`,
        );
      }

      completed += 1;
      setUploading({
        total: selected.length,
        completed,
        fileName: file.name,
        fileSize: file.size,
        readPercent: 100,
        phase: 'done',
      });
    }

    if (selected.length > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, 600));
    }
    setUploading(null);
    if (inputRef.current) inputRef.current.value = '';

    if (uploaded > 0) {
      notify(
        'success',
        `${uploaded} ${uploaded === 1 ? 'anexo enviado' : 'anexos enviados'}`,
        failures.length > 0 ? 'Alguns arquivos não puderam ser enviados.' : itemTitle,
      );
    }
    if (failures.length > 0) {
      notify('error', 'Falha ao anexar', failures.join(' · '));
    }
  };

  const hasFiles = (event: DragEvent<HTMLDivElement>) =>
    Array.from(event.dataTransfer.types).includes('Files');

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (uploading) return;
    dragCounter.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (!uploading) event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    dragCounter.current = Math.max(0, dragCounter.current - 1);
    if (dragCounter.current === 0) setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragCounter.current = 0;
    setDragActive(false);
    if (uploading) {
      notify('info', 'Upload em andamento', 'Aguarde o envio atual terminar antes de soltar novos arquivos.');
      return;
    }
    if (event.dataTransfer.files.length > 0) {
      void handleFiles(event.dataTransfer.files);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteAttachment({
        checklistId,
        itemId,
        attachmentId: toDelete.id,
      });
      notify('success', 'Anexo removido', toDelete.fileName);
      setToDelete(null);
    } catch (error) {
      notify('error', 'Falha ao remover anexo', error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setDeleting(false);
    }
  };

  const openUrl = (attachment: Attachment) => attachment.dataUrl || attachment.driveUrl;

  const previewImageUrl = preview
    ? preview.dataUrl ||
      (preview.driveFileId
        ? `https://drive.google.com/thumbnail?id=${preview.driveFileId}&sz=w1600`
        : '')
    : '';
  const previewVideoUrl = preview
    ? preview.dataUrl ||
      (preview.driveFileId ? `https://drive.google.com/file/d/${preview.driveFileId}/preview` : '')
    : '';

  const imageAttachments = attachments.filter((attachment) => attachment.kind === 'image');
  const currentImageIndex = preview
    ? imageAttachments.findIndex((attachment) => attachment.id === preview.id)
    : -1;
  const showImageNavigation =
    preview?.kind === 'image' && currentImageIndex >= 0 && imageAttachments.length > 1;

  const goToImage = (offset: number) => {
    const next = imageAttachments[currentImageIndex + offset];
    if (next) setPreview(next);
  };

  useEffect(() => {
    if (!preview || preview.kind !== 'image' || imageAttachments.length < 2) return;
    const images = attachments.filter((attachment) => attachment.kind === 'image');
    const index = images.findIndex((attachment) => attachment.id === preview.id);
    if (index < 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' && index > 0) {
        event.preventDefault();
        setPreview(images[index - 1]);
      }
      if (event.key === 'ArrowRight' && index < images.length - 1) {
        event.preventDefault();
        setPreview(images[index + 1]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [preview, attachments]);

  let overallPercent = 0;
  if (uploading) {
    const fraction =
      uploading.phase === 'reading'
        ? (uploading.readPercent / 100) * 0.5
        : uploading.phase === 'uploading'
          ? 0.85
          : 1;
    const completedValue =
      uploading.phase === 'done' ? uploading.completed : uploading.completed + fraction;
    overallPercent = Math.min(100, Math.round((completedValue / uploading.total) * 100));
  }

  const uploadLabel = uploading
    ? uploading.phase === 'reading'
      ? `Lendo ${uploading.fileName} — ${uploading.readPercent}%`
      : uploading.phase === 'uploading'
        ? `Enviando ${uploading.fileName} para o Drive…`
        : `${uploading.fileName} — concluído`
    : '';

  return (
    <div
      className={`item-attachments${dragActive ? ' item-attachments--dragging' : ''}`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dragActive && (
        <div className="attachments-drop-overlay" aria-hidden="true">
          <Upload size={24} />
          <span>Solte os arquivos para anexar</span>
        </div>
      )}
      <div className="attachments-head">
        <div className="attachments-title">
          Anexos
          {attachments.length > 0 && (
            <Tag type="gray" size="sm">
              {attachments.length}
            </Tag>
          )}
          {hasEvidenceLimit && (
            <Tag
              type={minCount > 0 && evidenceCount < minCount ? 'red' : 'blue'}
              size="sm"
            >
              {evidenceCount}
              {maxCount > 0 ? `/${maxCount}` : ''} {evidenceUnit(evidenceType, evidenceCount)}
              {minCount > 0 ? ` (mín. ${minCount})` : ''}
            </Tag>
          )}
        </div>
        <div className="attachments-actions">
          <Button
            kind="ghost"
            size="sm"
            renderIcon={Add}
            disabled={Boolean(uploading)}
            onClick={() => inputRef.current?.click()}
          >
            Anexar
          </Button>
          <input
            ref={inputRef}
            type="file"
            multiple
            hidden
            accept={inputAccept}
            onChange={(event) => void handleFiles(event.target.files)}
          />
        </div>
      </div>

      {uploading && (
        <div className="attachments-progress" role="status" aria-live="polite">
          <div className="attachments-progress-header">
            <span className="attachments-progress-label">{uploadLabel}</span>
            <span className="attachments-progress-percent">{overallPercent}%</span>
          </div>
          <ProgressBar
            label="Progresso do upload"
            hideLabel
            value={overallPercent}
            max={100}
            size="small"
            status="active"
          />
          <div className="attachments-progress-meta">
            <span>
              {uploading.completed} de {uploading.total}{' '}
              {uploading.total === 1 ? 'arquivo concluído' : 'arquivos concluídos'}
            </span>
            {uploading.phase === 'reading' && (
              <span>
                {formatFileSize(uploading.fileSize)} · {uploading.readPercent}% lido
              </span>
            )}
            {uploading.phase === 'uploading' && (
              <InlineLoading status="active" description="Enviando para o Drive…" />
            )}
          </div>
        </div>
      )}

      {itemId && expectedKind && (
        <p className="attachments-hint">
          Este item aceita apenas {evidenceInfo.plural}.
          {hasEvidenceLimit ? ` ${limitLabel}.` : ''}
          {minCount > 0 && evidenceCount < minCount
            ? ` Faltam ${minCount - evidenceCount} ${evidenceUnit(
                evidenceType,
                minCount - evidenceCount,
              )} para atingir o mínimo.`
            : ''}
        </p>
      )}

      {attachments.length === 0 ? (
        <p className="attachments-hint">
          Arraste e solte arquivos aqui ou use Anexar. Tamanho máximo por arquivo: {maxFileLabel}.
        </p>
      ) : (
        <div className="attachment-grid">
          {attachments.map((attachment) => (
            <div className="attachment-card" key={attachment.id}>
              <button
                type="button"
                className="attachment-thumb-button"
                onClick={() => setPreview(attachment)}
                aria-label={`Visualizar ${attachment.fileName}`}
              >
                <AttachmentThumb attachment={attachment} />
              </button>
              <div className="attachment-info">
                <span className="attachment-name" title={attachment.fileName}>
                  {attachment.fileName}
                </span>
                <span className="attachment-meta">
                  {formatFileSize(attachment.size)}
                  {attachment.uploadedBy ? ` · ${attachment.uploadedBy}` : ''}
                </span>
              </div>
              <div className="attachment-buttons">
                <Button
                  kind="ghost"
                  size="sm"
                  hasIconOnly
                  renderIcon={View}
                  iconDescription="Visualizar anexo"
                  onClick={() => setPreview(attachment)}
                />
                <Button
                  kind="ghost"
                  size="sm"
                  hasIconOnly
                  renderIcon={Launch}
                  iconDescription="Abrir no Drive"
                  href={openUrl(attachment) || undefined}
                  target="_blank"
                  rel="noreferrer"
                  disabled={!openUrl(attachment)}
                />
                <Button
                  kind="ghost"
                  size="sm"
                  hasIconOnly
                  renderIcon={TrashCan}
                  iconDescription="Remover anexo"
                  onClick={() => setToDelete(attachment)}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(preview)}
        passiveModal
        modalHeading={preview?.fileName || 'Anexo'}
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
        {preview?.kind === 'image' && previewImageUrl && (
          <div className="attachment-preview-stage">
            {showImageNavigation && (
              <Button
                kind="ghost"
                size="lg"
                hasIconOnly
                renderIcon={ChevronLeft}
                iconDescription="Foto anterior"
                className="attachment-preview-nav attachment-preview-nav--prev"
                disabled={currentImageIndex === 0}
                onClick={() => goToImage(-1)}
              />
            )}
            <img
              className="attachment-preview-image"
              src={previewImageUrl}
              alt={preview.fileName}
            />
            {showImageNavigation && (
              <>
                <Button
                  kind="ghost"
                  size="lg"
                  hasIconOnly
                  renderIcon={ChevronRight}
                  iconDescription="Próxima foto"
                  className="attachment-preview-nav attachment-preview-nav--next"
                  disabled={currentImageIndex === imageAttachments.length - 1}
                  onClick={() => goToImage(1)}
                />
                <span className="attachment-preview-counter">
                  {currentImageIndex + 1} de {imageAttachments.length}
                </span>
              </>
            )}
          </div>
        )}
        {preview?.kind === 'video' && previewVideoUrl && (
          preview.dataUrl ? (
            <video className="attachment-preview-video" src={previewVideoUrl} controls />
          ) : (
            <iframe
              className="attachment-preview-video"
              src={previewVideoUrl}
              title={preview.fileName}
              allow="autoplay; fullscreen"
            />
          )
        )}
        {preview && preview.kind === 'file' && (
          <div className="attachment-preview-file">
            <Document size={32} />
            <p>Este tipo de arquivo não tem pré-visualização aqui.</p>
            <Button
              kind="tertiary"
              renderIcon={Launch}
              href={openUrl(preview) || undefined}
              target="_blank"
              rel="noreferrer"
              disabled={!openUrl(preview)}
            >
              Abrir arquivo
            </Button>
          </div>
        )}
        {preview && preview.kind !== 'file' && (
          <Button
            kind="ghost"
            size="sm"
            renderIcon={Launch}
            className="attachment-preview-open"
            href={openUrl(preview) || undefined}
            target="_blank"
            rel="noreferrer"
            disabled={!openUrl(preview)}
          >
            Abrir no Drive
          </Button>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(toDelete)}
        heading="Remover anexo?"
        label="Anexo do item"
        confirmText="Remover"
        danger
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      >
        <p>
          O arquivo <strong>{toDelete?.fileName}</strong> será movido para a lixeira do Drive e
          removido deste checklist.
        </p>
      </ConfirmModal>
    </div>
  );
}
