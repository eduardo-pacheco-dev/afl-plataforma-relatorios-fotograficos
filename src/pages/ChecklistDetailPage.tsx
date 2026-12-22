import { useState } from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  Button,
  InlineNotification,
  Modal,
  OverflowMenu,
  OverflowMenuItem,
  Tag,
  TextArea,
  TextInput,
  Tile,
} from '@carbon/react';
import {
  ArrowLeft,
  Chat,
  Checkmark,
  Close,
  Copy,
  Download,
  Launch,
  Task,
  TrashCan,
  WarningAlt,
} from '@carbon/icons-react';
import { useNavigate, useParams } from 'react-router-dom';
import type { ChecklistExport, ChecklistItem, ChecklistPdfExport, FieldLinkResult } from '../types';
import { useData } from '../context/DataContext';
import { useNotifications } from '../context/NotificationContext';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { ChecklistStatusTag, ReviewStatusTag } from '../components/StatusTag';
import { ReviewBar } from '../components/ReviewBar';
import { ChecklistAttachments } from '../components/checklists/ChecklistAttachments';
import { formatDateTime, formatFileSize, formatRevision, nextRevision } from '../lib/format';
import {
  evidenceLimitText,
  evidenceRequirementError,
  getEvidenceTypeInfo,
  normalizeEvidenceType,
  normalizeQuantity,
  normalizeYesNoAnswer,
  yesNoAnswerLabel,
} from '../lib/evidence';

function groupBySection(items: ChecklistItem[]): { section: string; items: ChecklistItem[] }[] {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const groups: { section: string; items: ChecklistItem[] }[] = [];
  sorted.forEach((item) => {
    const section = item.section || 'Geral';
    const group = groups.find((entry) => entry.section === section);
    if (group) group.items.push(item);
    else groups.push({ section, items: [item] });
  });
  return groups;
}

export function ChecklistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    getChecklist,
    updateChecklist,
    reviewItem,
    updateItemComment,
    completeChecklist,
    reopenChecklist,
    deleteChecklist,
    exportChecklist,
    exportChecklistPdf,
    exportChecklistXlsx,
    createFieldLink,
  } = useData();
  const { notify } = useNotifications();
  const checklist = id ? getChecklist(id) : undefined;

  const [rejectTarget, setRejectTarget] = useState<ChecklistItem | null>(null);
  const [reason, setReason] = useState('');
  const [commentTarget, setCommentTarget] = useState<ChecklistItem | null>(null);
  const [comment, setComment] = useState('');
  const [commenting, setCommenting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editClient, setEditClient] = useState('');
  const [editAflCode, setEditAflCode] = useState('');
  const [editOc, setEditOc] = useState('');
  const [editSiteId, setEditSiteId] = useState('');
  const [editEndId, setEditEndId] = useState('');
  const [editAssignee, setEditAssignee] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editLinkKey, setEditLinkKey] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<ChecklistExport | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [pdfExporting, setPdfExporting] = useState(false);
  const [pdfResult, setPdfResult] = useState<ChecklistPdfExport | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [xlsxExporting, setXlsxExporting] = useState(false);
  const [xlsxResult, setXlsxResult] = useState<ChecklistPdfExport | null>(null);
  const [xlsxError, setXlsxError] = useState<string | null>(null);
  const [fieldLink, setFieldLink] = useState<FieldLinkResult | null>(null);
  const [fieldLinkOpen, setFieldLinkOpen] = useState(false);
  const [fieldLinkLoading, setFieldLinkLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const summary = (() => {
    const items = checklist?.items ?? [];
    const approved = items.filter((item) => item.status === 'aprovado').length;
    const rejected = items.filter((item) => item.status === 'reprovado').length;
    const pending = items.filter((item) => item.status === 'pendente').length;
    const reviewed = approved + rejected;
    const percent = items.length ? Math.round((reviewed / items.length) * 100) : 0;
    return { approved, rejected, pending, reviewed, total: items.length, percent };
  })();

  const sections = groupBySection(checklist?.items ?? []);
  const approvedMissingEvidence = (checklist?.items ?? []).filter(
    (item) => item.status === 'aprovado' && evidenceRequirementError(item, 'concluir') !== null,
  );

  if (!checklist) {
    return (
      <div className="page">
        <Breadcrumb className="page-breadcrumb" noTrailingSlash>
          <BreadcrumbItem href="#/">Relatórios</BreadcrumbItem>
          <BreadcrumbItem isCurrentPage>Não encontrado</BreadcrumbItem>
        </Breadcrumb>
        <EmptyState
          icon={Task}
          title="Relatório não encontrado"
          description="Ele pode ter sido excluído ou o link está incorreto."
          actionLabel="Voltar para relatórios"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }

  const isComplete = checklist.status === 'concluido';

  const approve = async (item: ChecklistItem) => {
    setBusyItemId(item.id);
    setActionError(null);
    try {
      await reviewItem({ checklistId: checklist.id, itemId: item.id, status: 'aprovado' });
      notify('success', 'Item aprovado', item.title);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível aprovar o item.';
      setActionError(message);
      notify('error', 'Falha ao aprovar', message);
    } finally {
      setBusyItemId(null);
    }
  };

  const saveYesNo = async (item: ChecklistItem, answer: 'sim' | 'nao') => {
    setBusyItemId(item.id);
    setActionError(null);
    try {
      await updateItemComment({ checklistId: checklist.id, itemId: item.id, comment: answer });
      notify(
        'success',
        answer === 'sim' ? 'Resposta Sim registrada' : 'Resposta Não registrada',
        item.title,
      );
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível registrar a resposta.';
      setActionError(message);
      notify('error', 'Falha ao registrar resposta', message);
    } finally {
      setBusyItemId(null);
    }
  };

  const saveQuantity = async (item: ChecklistItem, rawValue: string) => {
    const parsed = normalizeQuantity(rawValue);
    if (!parsed.valid) {
      const message = 'Informe uma quantidade numérica maior ou igual a zero.';
      setActionError(message);
      notify('error', 'Quantidade inválida', message);
      return;
    }
    setBusyItemId(item.id);
    setActionError(null);
    try {
      await updateItemComment({ checklistId: checklist.id, itemId: item.id, comment: parsed.value });
      setQuantityDrafts((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      notify(
        'success',
        parsed.number === null ? 'Quantidade removida' : 'Quantidade registrada',
        item.title,
      );
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível salvar a quantidade.';
      setActionError(message);
      notify('error', 'Falha ao salvar quantidade', message);
    } finally {
      setBusyItemId(null);
    }
  };

  const openReject = (item: ChecklistItem) => {
    setRejectTarget(item);
    setReason(item.reason || '');
  };

  const openComment = (item: ChecklistItem) => {
    setCommentTarget(item);
    setComment(item.comment || '');
    setActionError(null);
  };

  const saveComment = async () => {
    if (!commentTarget) return;
    setCommenting(true);
    setActionError(null);
    try {
      await updateItemComment({
        checklistId: checklist.id,
        itemId: commentTarget.id,
        comment,
      });
      const isText = normalizeEvidenceType(commentTarget.evidenceType) === 'text';
      notify(
        'success',
        isText
          ? comment.trim()
            ? 'Evidência textual salva'
            : 'Evidência textual removida'
          : comment.trim()
            ? 'Comentário salvo'
            : 'Comentário removido',
        commentTarget.title,
      );
      setCommentTarget(null);
      setComment('');
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : normalizeEvidenceType(commentTarget.evidenceType) === 'text'
            ? 'Não foi possível salvar a evidência textual.'
            : 'Não foi possível salvar o comentário.';
      setActionError(message);
      notify('error', 'Falha ao salvar', message);
    } finally {
      setCommenting(false);
    }
  };

  const openEdit = () => {
    setEditTitle(checklist.title);
    setEditClient(checklist.client);
    setEditAflCode(checklist.aflCode);
    setEditOc(checklist.oc);
    setEditSiteId(checklist.siteId);
    setEditEndId(checklist.endId || '');
    setEditAssignee(checklist.assignee);
    setEditNotes(checklist.notes);
    setEditLinkKey(checklist.linkKey || '');
    setEditError(null);
    setEditOpen(true);
  };

  const saveEdit = async () => {
    if (!editTitle.trim()) return;
    setEditSaving(true);
    setEditError(null);
    try {
      await updateChecklist({
        id: checklist.id,
        title: editTitle,
        client: editClient,
        aflCode: editAflCode,
        oc: editOc,
        siteId: editSiteId,
        endId: editEndId,
        assignee: editAssignee,
        notes: editNotes,
        linkKey: editLinkKey,
      });
      notify('success', 'Relatório atualizado', 'As alterações foram registradas no histórico.');
      setEditOpen(false);
    } catch (caught) {
      setEditError(caught instanceof Error ? caught.message : 'Não foi possível atualizar o relatório.');
    } finally {
      setEditSaving(false);
    }
  };

  const submitReject = async () => {
    if (!rejectTarget) return;
    if (!reason.trim()) return;
    setReviewing(true);
    setActionError(null);
    try {
      await reviewItem({
        checklistId: checklist.id,
        itemId: rejectTarget.id,
        status: 'reprovado',
        reason,
      });
      notify('success', 'Item reprovado', 'O motivo foi registrado no histórico.');
      setRejectTarget(null);
      setReason('');
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível reprovar o item.';
      setActionError(message);
      notify('error', 'Falha ao reprovar', message);
    } finally {
      setReviewing(false);
    }
  };

  const finish = async () => {
    setCompleting(true);
    setActionError(null);
    try {
      await completeChecklist(checklist.id);
      notify('success', 'Relatório concluído', 'O resultado final foi registrado no histórico.');
      setCompleteOpen(false);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível concluir o relatório.';
      setActionError(message);
      notify('error', 'Falha ao concluir', message);
    } finally {
      setCompleting(false);
    }
  };

  const reopen = async () => {
    setReopening(true);
    setActionError(null);
    try {
      await reopenChecklist(checklist.id);
      setExportResult(null);
      setExportError(null);
      notify('info', 'Relatório reaberto', 'Os itens voltaram a poder ser avaliados.');
      setReopenOpen(false);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível reabrir o relatório.';
      setActionError(message);
      notify('error', 'Falha ao reabrir', message);
    } finally {
      setReopening(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteChecklist(checklist.id);
      notify('success', 'Relatório excluído', 'O histórico de ações foi preservado.');
      navigate('/');
    } catch (caught) {
      notify('error', 'Falha ao excluir', caught instanceof Error ? caught.message : 'Tente novamente.');
      setDeleting(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const result = await exportChecklist(checklist.id);
      setExportResult(result);
      notify(
        'success',
        'Exportação gerada',
        result.mode === 'parts'
          ? `${result.parts.length} partes ZIP estão disponíveis na página externa.`
          : 'O link externo para download está disponível.',
      );
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível exportar o relatório.';
      setExportError(message);
      notify('error', 'Falha ao exportar', message);
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setPdfExporting(true);
    setPdfError(null);
    try {
      const result = await exportChecklistPdf(checklist.id);
      setPdfResult(result);
      notify('success', 'PDF gerado', result.fileName);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível gerar o PDF.';
      setPdfError(message);
      notify('error', 'Falha ao gerar PDF', message);
    } finally {
      setPdfExporting(false);
    }
  };

  const handleExportXlsx = async () => {
    setXlsxExporting(true);
    setXlsxError(null);
    try {
      const result = await exportChecklistXlsx(checklist.id);
      setXlsxResult(result);
      notify('success', 'Planilha XLSX gerada', result.fileName);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Não foi possível gerar o XLSX.';
      setXlsxError(message);
      notify('error', 'Falha ao gerar XLSX', message);
    } finally {
      setXlsxExporting(false);
    }
  };

  const handleExportTxt = () => {
    const pending = checklist.items.filter((item) => item.status === 'pendente');
    const rejected = checklist.items.filter((item) => item.status === 'reprovado');
    const targetItems = checklist.items
      .filter((item) => item.status === 'pendente' || item.status === 'reprovado')
      .sort((a, b) => a.order - b.order);
    const lines: string[] = [
      `📋 Pendências e reprovações — ${checklist.title} (${formatRevision(checklist.revision)})`,
      `⏳ Pendentes: ${pending.length}  |  ❌ Reprovados: ${rejected.length}`,
      '',
    ];

    if (targetItems.length === 0) {
      lines.push('✅ Nenhum item pendente ou reprovado.');
    } else {
      let currentSection = '';
      targetItems.forEach((item) => {
        const section = item.section || 'Geral';
        if (section !== currentSection) {
          currentSection = section;
          lines.push(`📂 ${section}`);
        }
        if (item.status === 'reprovado') {
          lines.push(`❌ ${item.title}`);
          if (item.reason) lines.push(`   🚫 Motivo: ${item.reason}`);
        } else {
          lines.push(`⏳ ${item.title}`);
        }
        if (item.comment) {
          const isText = normalizeEvidenceType(item.evidenceType) === 'text';
          lines.push(`   ${isText ? '📝' : '💬'} ${item.comment}`);
        }
      });
    }

    const content = `\uFEFF${lines.join('\r\n')}\r\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeTitle =
      checklist.title
        .replace(/[\\/:*?"<>|]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120) || 'relatorio';
    link.href = url;
    link.download = `${safeTitle} - Rev ${checklist.revision} - pendencias.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(
      'success',
      'TXT de pendências exportado',
      `${targetItems.length} ${targetItems.length === 1 ? 'item listado' : 'itens listados'}.`,
    );
  };

  const copyExportLink = async () => {
    if (!exportResult) return;
    const pageUrl =
      exportResult.pageUrl ||
      `${window.location.href.split('#')[0]}#/export/${exportResult.token}`;
    try {
      await navigator.clipboard.writeText(pageUrl);
      notify('success', 'Link copiado', 'Cole o link para compartilhar a página de download.');
    } catch {
      notify('error', 'Não foi possível copiar', 'Abra o link e copie manualmente.');
    }
  };

  const shareBaseUrl = `${window.location.origin}${window.location.pathname}`;
  const exportPageUrl = exportResult
    ? exportResult.pageUrl || `${shareBaseUrl}?exportacao=${encodeURIComponent(exportResult.token)}`
    : '';

  const fieldLinkUrl = fieldLink
    ? fieldLink.pageUrl || `${shareBaseUrl}?campo=${encodeURIComponent(fieldLink.token)}`
    : '';

  const openFieldLink = async () => {
    setFieldLinkLoading(true);
    setActionError(null);
    try {
      const result = await createFieldLink(checklist.id);
      setFieldLink(result);
      setFieldLinkOpen(true);
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : 'Não foi possível gerar o link de campo.';
      setActionError(message);
      notify('error', 'Falha ao gerar link do técnico', message);
    } finally {
      setFieldLinkLoading(false);
    }
  };

  const copyFieldLink = async () => {
    if (!fieldLinkUrl) return;
    try {
      await navigator.clipboard.writeText(fieldLinkUrl);
      notify('success', 'Link copiado', 'Envie o link para o técnico em campo.');
    } catch {
      notify('error', 'Não foi possível copiar', 'Abra o link e copie manualmente.');
    }
  };

  return (
    <div className="page">
      <Breadcrumb className="page-breadcrumb" noTrailingSlash>
        <BreadcrumbItem href="#/">Relatórios</BreadcrumbItem>
        <BreadcrumbItem isCurrentPage>{checklist.title}</BreadcrumbItem>
      </Breadcrumb>

      <header className="detail-header">
        <div className="detail-header-text">
          <div className="detail-tags">
            <ChecklistStatusTag status={checklist.status} />
            <Tag type="blue">{formatRevision(checklist.revision)}</Tag>
            {checklist.isMicrowave && (
              <Tag type="magenta">
                Microwave{checklist.end ? ` · Ponta ${checklist.end}` : ''}
              </Tag>
            )}
            <Tag type="cool-gray">{checklist.templateName}</Tag>
            {summary.rejected > 0 && (
              <Tag type="red">
                {summary.rejected} {summary.rejected === 1 ? 'reprovação' : 'reprovações'}
              </Tag>
            )}
          </div>
          <h1 className="detail-title">{checklist.title}</h1>
          {checklist.notes && <p className="detail-notes">{checklist.notes}</p>}
        </div>
        <div className="detail-actions">
          <OverflowMenu
            ariaLabel="Ações do relatório"
            iconDescription="Ações do relatório"
            flipped
            size="md"
            menuOptionsClass="detail-actions-menu"
          >
            <OverflowMenuItem
              itemText={pdfExporting ? 'Gerando PDF…' : 'Exportar PDF'}
              disabled={pdfExporting}
              onClick={() => void handleExportPdf()}
            />
            <OverflowMenuItem
              itemText={xlsxExporting ? 'Gerando XLSX…' : 'Exportar XLSX'}
              disabled={xlsxExporting}
              onClick={() => void handleExportXlsx()}
            />
            <OverflowMenuItem
              itemText="Exportar TXT (pendências e reprovações)"
              onClick={handleExportTxt}
            />
            <OverflowMenuItem
              itemText={fieldLinkLoading ? 'Carregando link externo…' : 'Link externo do relatório'}
              disabled={fieldLinkLoading}
              onClick={() => void openFieldLink()}
            />
            <OverflowMenuItem
              itemText={editOpen ? 'Fechar edição' : 'Editar'}
              disabled={editSaving}
              onClick={() => {
                if (editOpen) {
                  if (!editSaving) setEditOpen(false);
                } else {
                  openEdit();
                }
              }}
            />
            {isComplete ? (
              <OverflowMenuItem
                itemText="Reabrir relatório"
                onClick={() => setReopenOpen(true)}
              />
            ) : (
              <OverflowMenuItem
                itemText="Finalizar relatório"
                disabled={
                  summary.pending > 0 || summary.total === 0 || approvedMissingEvidence.length > 0
                }
                onClick={() => setCompleteOpen(true)}
              />
            )}
            <OverflowMenuItem
              itemText="Excluir relatório"
              hasDivider
              isDelete
              onClick={() => setDeleteOpen(true)}
            />
          </OverflowMenu>
        </div>
      </header>

      {!isComplete && summary.pending > 0 && (
        <p className="detail-action-hint">
          {summary.pending} {summary.pending === 1 ? 'item pendente' : 'itens pendentes'} — avalie todos os itens
          para habilitar a conclusão.
        </p>
      )}
      {!isComplete && approvedMissingEvidence.length > 0 && (
        <p className="detail-action-hint">
          {approvedMissingEvidence.length}{' '}
          {approvedMissingEvidence.length === 1
            ? 'item aprovado não atende à evidência mínima exigida'
            : 'itens aprovados não atendem à evidência mínima exigida'}{' '}
          — complete as evidências necessárias para habilitar a conclusão.
        </p>
      )}

      {actionError && (
        <InlineNotification
          kind="error"
          title="Ação não concluída"
          subtitle={actionError}
          lowContrast
          onCloseButtonClick={() => setActionError(null)}
          className="page-notification"
        />
      )}

      {pdfError && (
        <InlineNotification
          kind="error"
          title="Não foi possível gerar o PDF"
          subtitle={pdfError}
          lowContrast
          onCloseButtonClick={() => setPdfError(null)}
          className="page-notification"
        />
      )}

      {pdfResult && (
        <div className="pdf-result-bar">
          <span>
            <strong>PDF gerado:</strong> {pdfResult.fileName} · {formatFileSize(pdfResult.size)}
          </span>
          <div className="pdf-result-actions">
            <Button
              kind="primary"
              size="sm"
              renderIcon={Download}
              href={pdfResult.downloadUrl}
              target="_blank"
              rel="noreferrer"
            >
              Baixar PDF
            </Button>
            <Button
              kind="ghost"
              size="sm"
              renderIcon={Launch}
              href={pdfResult.url}
              target="_blank"
              rel="noreferrer"
            >
              Abrir no Drive
            </Button>
          </div>
        </div>
      )}

      {xlsxError && (
        <InlineNotification
          kind="error"
          title="Não foi possível gerar o XLSX"
          subtitle={xlsxError}
          lowContrast
          onCloseButtonClick={() => setXlsxError(null)}
          className="page-notification"
        />
      )}

      {xlsxResult && (
        <div className="pdf-result-bar">
          <span>
            <strong>XLSX gerado:</strong> {xlsxResult.fileName} · {formatFileSize(xlsxResult.size)}
          </span>
          <div className="pdf-result-actions">
            <Button
              kind="primary"
              size="sm"
              renderIcon={Download}
              href={xlsxResult.downloadUrl}
              target="_blank"
              rel="noreferrer"
            >
              Baixar XLSX
            </Button>
            <Button
              kind="ghost"
              size="sm"
              renderIcon={Launch}
              href={xlsxResult.url}
              target="_blank"
              rel="noreferrer"
            >
              Abrir no Drive
            </Button>
          </div>
        </div>
      )}

      <Tile className="progress-panel">
        <div className="progress-copy">
          <p className="progress-label">Progresso da avaliação</p>
          <p className="progress-value">{summary.percent}%</p>
          <p className="progress-detail">
            {summary.reviewed} de {summary.total} itens avaliados
          </p>
        </div>
        <div className="progress-visual">
          <ReviewBar items={checklist.items} showLegend />
          {isComplete && checklist.completedAt && (
            <p className="progress-completed">
              <Checkmark size={16} /> Concluído em {formatDateTime(checklist.completedAt)}
            </p>
          )}
        </div>
      </Tile>

      <div className="detail-layout">
        <aside className="detail-aside">
          {editOpen ? (
            <Tile className="detail-meta-card detail-edit-card">
              <h2 className="card-heading">Informações do relatório</h2>
              {editError && (
                <InlineNotification
                  kind="error"
                  title="Não foi possível salvar"
                  subtitle={editError}
                  lowContrast
                  hideCloseButton
                  className="modal-notification"
                />
              )}
              <div className="modal-form detail-edit-form">
                <TextInput
                  id="edit-checklist-title"
                  labelText="Título do relatório"
                  value={editTitle}
                  maxLength={160}
                  onChange={(event) => setEditTitle(event.target.value)}
                />
                <TextInput
                  id="edit-checklist-client"
                  labelText="Cliente"
                  value={editClient}
                  maxLength={120}
                  onChange={(event) => setEditClient(event.target.value)}
                />
                <TextInput
                  id="edit-checklist-afl-code"
                  labelText="AFL Code"
                  value={editAflCode}
                  maxLength={80}
                  onChange={(event) => setEditAflCode(event.target.value)}
                />
                <TextInput
                  id="edit-checklist-oc"
                  labelText="OC"
                  value={editOc}
                  maxLength={80}
                  onChange={(event) => setEditOc(event.target.value)}
                />
                <TextInput
                  id="edit-checklist-site-id"
                  labelText="Site ID"
                  value={editSiteId}
                  maxLength={80}
                  onChange={(event) => setEditSiteId(event.target.value)}
                />
                <TextInput
                  id="edit-checklist-end-id"
                  labelText="END ID"
                  value={editEndId}
                  maxLength={80}
                  onChange={(event) => setEditEndId(event.target.value)}
                />
                {checklist.isMicrowave && (
                  <TextInput
                    id="edit-checklist-link-key"
                    labelText="Chave do enlace"
                    value={editLinkKey}
                    maxLength={120}
                    onChange={(event) => setEditLinkKey(event.target.value)}
                  />
                )}
                <TextInput
                  id="edit-checklist-assignee"
                  labelText="Responsável"
                  value={editAssignee}
                  maxLength={120}
                  onChange={(event) => setEditAssignee(event.target.value)}
                />
                <TextArea
                  id="edit-checklist-notes"
                  labelText="Observações"
                  value={editNotes}
                  rows={3}
                  maxLength={1000}
                  onChange={(event) => setEditNotes(event.target.value)}
                />
              </div>
              <div className="detail-edit-actions">
                <Button
                  kind="secondary"
                  onClick={() => {
                    if (!editSaving) setEditOpen(false);
                  }}
                  disabled={editSaving}
                >
                  Cancelar
                </Button>
                <Button
                  kind="primary"
                  onClick={() => void saveEdit()}
                  disabled={editSaving || !editTitle.trim()}
                >
                  {editSaving ? 'Salvando…' : 'Salvar alterações'}
                </Button>
              </div>
            </Tile>
          ) : (
          <Tile className="detail-meta-card">
            <h2 className="card-heading">Informações do relatório</h2>
            <dl className="detail-meta">
              <div>
                <dt>Cliente</dt>
                <dd>{checklist.client || 'Não informado'}</dd>
              </div>
              <div>
                <dt>AFL Code</dt>
                <dd>{checklist.aflCode || 'Não informado'}</dd>
              </div>
              <div>
                <dt>OC</dt>
                <dd>{checklist.oc || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Site ID</dt>
                <dd>{checklist.siteId || 'Não informado'}</dd>
              </div>
              <div>
                <dt>END ID</dt>
                <dd>{checklist.endId || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Responsável</dt>
                <dd>{checklist.assignee || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Template de origem</dt>
                <dd>{checklist.templateName}</dd>
              </div>
              <div>
                <dt>Revisão</dt>
                <dd>{formatRevision(checklist.revision)}</dd>
              </div>
              {checklist.isMicrowave && (
                <>
                  <div>
                    <dt>Microwave</dt>
                    <dd>Sim</dd>
                  </div>
                  <div>
                    <dt>Ponta</dt>
                    <dd>{checklist.end ? `Ponta ${checklist.end}` : 'Não informada'}</dd>
                  </div>
                  <div>
                    <dt>Chave do enlace</dt>
                    <dd>{checklist.linkKey || 'Não informada'}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>Criado em</dt>
                <dd>{formatDateTime(checklist.createdAt)}</dd>
              </div>
              <div>
                <dt>Última atualização</dt>
                <dd>{formatDateTime(checklist.updatedAt)}</dd>
              </div>
              <div>
                <dt>Conclusão</dt>
                <dd>{checklist.completedAt ? formatDateTime(checklist.completedAt) : 'Ainda não concluído'}</dd>
              </div>
              <div>
                <dt>Itens obrigatórios</dt>
                <dd>{checklist.items.filter((item) => item.required).length}</dd>
              </div>
            </dl>
          </Tile>
          )}
        </aside>

        <div className="detail-main">
      <Tile className="checklist-attachments-panel">
        <div className="checklist-attachments-heading">
          <h2>Anexos do relatório</h2>
          <p>Fotos, vídeos ou arquivos gerais deste relatório, fora dos itens individuais.</p>
        </div>
        <ChecklistAttachments
          checklistId={checklist.id}
          itemId=""
          itemTitle="Anexos do relatório"
          attachments={checklist.attachments || []}
        />
      </Tile>

      {isComplete && (
        <Tile className="export-panel">
          <div className="export-panel-head">
            <div className="export-panel-copy">
              <h2>Exportar relatório</h2>
              <p>
                Gera um ZIP — ou partes ZIP de até 40 MB em exportações grandes — com todos os
                anexos, o resumo dos itens e os dados do relatório. O link externo pode ser
                compartilhado.
              </p>
            </div>
            <Button
              kind="tertiary"
              renderIcon={Download}
              disabled={exporting}
              onClick={() => void handleExport()}
            >
              {exporting ? 'Gerando…' : exportResult ? 'Gerar novo' : 'Gerar exportação'}
            </Button>
          </div>

          {exportError && (
            <InlineNotification
              kind="error"
              title="Não foi possível exportar"
              subtitle={exportError}
              lowContrast
              onCloseButtonClick={() => setExportError(null)}
              className="export-error"
            />
          )}

          {exportResult && (
            <div className="export-result">
              <div className="export-result-info">
                <strong>{exportResult.fileName}</strong>
                <span>
                  {formatFileSize(exportResult.size)} · {exportResult.attachmentCount}{' '}
                  {exportResult.attachmentCount === 1 ? 'anexo' : 'anexos'}
                  {exportResult.mode === 'parts' && ` · ${exportResult.parts.length} partes`} ·{' '}
                  {formatDateTime(exportResult.createdAt)}
                </span>
                {exportResult.mode === 'parts' && (
                  <span>
                    Exportação grande: baixe as partes pela página externa.
                  </span>
                )}
              </div>
              <div className="export-result-actions">
                <Button
                  kind="primary"
                  size="sm"
                  renderIcon={Launch}
                  href={exportPageUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir página externa
                </Button>
                {exportResult.mode === 'zip' && (
                  <Button
                    kind="tertiary"
                    size="sm"
                    renderIcon={Download}
                    href={exportResult.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Baixar ZIP
                  </Button>
                )}
                <Button
                  kind="ghost"
                  size="sm"
                  renderIcon={Copy}
                  onClick={() => void copyExportLink()}
                >
                  Copiar link
                </Button>
              </div>
            </div>
          )}
        </Tile>
      )}

      <div className="review-sections">
        {sections.map((group) => {
          const approved = group.items.filter((item) => item.status === 'aprovado').length;
          return (
            <section className="review-section" key={group.section} aria-label={`Seção ${group.section}`}>
              <header className="review-section-head">
                <h2>{group.section}</h2>
                <span className="review-section-count">
                  {approved}/{group.items.length} aprovados
                </span>
              </header>

              <div className="review-item-list">
                {group.items.map((item) => {
                  const busy = busyItemId === item.id;
                  const evidenceType = normalizeEvidenceType(item.evidenceType);
                  const evidenceInfo = getEvidenceTypeInfo(evidenceType);
                  const limitText = evidenceLimitText(
                    evidenceType,
                    item.minCount ?? 0,
                    item.maxCount ?? 0,
                  );
                  const evidenceError = evidenceRequirementError(item, 'aprovar');
                  const isTextEvidence = evidenceType === 'text';
                  const isYesNoEvidence = evidenceType === 'yesno';
                  const isQuantityEvidence = evidenceType === 'quantity';
                  const yesNoAnswer = normalizeYesNoAnswer(item.comment);
                  const quantityDraft = quantityDrafts[item.id] ?? item.comment ?? '';
                  const parsedQuantityDraft = normalizeQuantity(quantityDraft);
                  return (
                    <article className={`review-item review-item--${item.status}`} key={item.id}>
                      <div className="review-item-body">
                        <div className="review-item-title-row">
                          <h3>{item.title}</h3>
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
                          <ReviewStatusTag status={item.status} size="sm" />
                        </div>
                        {item.description && <p className="review-item-description">{item.description}</p>}

                        {item.status !== 'pendente' && (
                          <p className="review-signature">
                            {item.status === 'aprovado' ? 'Aprovado' : 'Reprovado'} por{' '}
                            <strong>{item.reviewedBy || '—'}</strong> em {formatDateTime(item.reviewedAt)}
                          </p>
                        )}

                        {item.status === 'reprovado' && item.reason && (
                          <div className="rejection-box">
                            <div className="rejection-box-title">
                              <WarningAlt size={16} />
                              Motivo da reprovação
                            </div>
                            <p>{item.reason}</p>
                          </div>
                        )}

                        {isYesNoEvidence ? (
                          <div className="yesno-evidence">
                            <span className="yesno-evidence-label">Resposta:</span>
                            {yesNoAnswer ? (
                              <Tag type={yesNoAnswer === 'sim' ? 'green' : 'red'} size="sm">
                                {yesNoAnswerLabel(item.comment)}
                              </Tag>
                            ) : (
                              <Tag type="gray" size="sm">
                                Sem resposta
                              </Tag>
                            )}
                          </div>
                        ) : isQuantityEvidence ? (
                          <div className="quantity-evidence">
                            <span className="yesno-evidence-label">Quantidade:</span>
                            {isComplete ? (
                              parsedQuantityDraft.number === null ? (
                                <Tag type="gray" size="sm">
                                  Sem quantidade
                                </Tag>
                              ) : (
                                <Tag type="blue" size="sm">
                                  {parsedQuantityDraft.value}
                                </Tag>
                              )
                            ) : (
                              <>
                                <TextInput
                                  id={`quantity-${item.id}`}
                                  labelText="Quantidade"
                                  type="number"
                                  min={0}
                                  step="any"
                                  placeholder="Informe a quantidade"
                                  value={quantityDraft}
                                  invalid={!parsedQuantityDraft.valid}
                                  invalidText="Informe um número maior ou igual a zero."
                                  onChange={(event) =>
                                    setQuantityDrafts((current) => ({
                                      ...current,
                                      [item.id]: event.target.value,
                                    }))
                                  }
                                />
                                <Button
                                  kind="primary"
                                  size="sm"
                                  disabled={busy || !parsedQuantityDraft.valid}
                                  onClick={() => void saveQuantity(item, quantityDraft)}
                                >
                                  {busy ? 'Salvando…' : 'Salvar quantidade'}
                                </Button>
                              </>
                            )}
                          </div>
                        ) : (
                          item.comment && (
                            <div className="comment-box">
                              <div className="comment-box-title">
                                <Chat size={16} />
                                {isTextEvidence ? 'Evidência textual' : 'Comentário'}
                              </div>
                              <p>{item.comment}</p>
                            </div>
                          )
                        )}

                        {isTextEvidence ? (
                          <p className="attachments-hint">
                            Este item usa evidência textual.
                            {limitText ? ` ${limitText}.` : ''} Use o botão{' '}
                            {item.comment ? '“Editar texto”' : '“Adicionar texto”'} abaixo.
                          </p>
                        ) : isYesNoEvidence || isQuantityEvidence ? null : (
                          <ChecklistAttachments
                            checklistId={checklist.id}
                            itemId={item.id}
                            itemTitle={item.title}
                            attachments={item.attachments || []}
                            evidenceType={evidenceType}
                            minCount={item.minCount ?? 0}
                            maxCount={item.maxCount ?? 0}
                          />
                        )}
                      </div>

                      {!isComplete && (
                        <div className="review-item-actions">
                          {isYesNoEvidence && (
                            <>
                              <Button
                                kind={yesNoAnswer === 'sim' ? 'primary' : 'tertiary'}
                                size="sm"
                                renderIcon={Checkmark}
                                disabled={busy}
                                onClick={() => void saveYesNo(item, 'sim')}
                              >
                                Sim
                              </Button>
                              <Button
                                kind={yesNoAnswer === 'nao' ? 'danger' : 'tertiary'}
                                size="sm"
                                renderIcon={Close}
                                disabled={busy}
                                onClick={() => void saveYesNo(item, 'nao')}
                              >
                                Não
                              </Button>
                            </>
                          )}
                          <Button
                            kind={item.status === 'aprovado' ? 'primary' : 'tertiary'}
                            size="sm"
                            renderIcon={Checkmark}
                            disabled={busy || Boolean(evidenceError)}
                            title={evidenceError ?? undefined}
                            onClick={() => void approve(item)}
                          >
                            {busy ? 'Salvando…' : item.status === 'aprovado' ? 'Aprovado' : 'Aprovar'}
                          </Button>
                          <Button
                            kind="danger"
                            size="sm"
                            renderIcon={Close}
                            disabled={busy}
                            onClick={() => openReject(item)}
                          >
                            {item.status === 'reprovado' ? 'Editar motivo' : 'Reprovar'}
                          </Button>
                          {!isYesNoEvidence && !isQuantityEvidence && (
                            <Button
                              kind="ghost"
                              size="sm"
                              renderIcon={Chat}
                              disabled={busy}
                              onClick={() => openComment(item)}
                            >
                              {isTextEvidence
                                ? item.comment
                                  ? 'Editar texto'
                                  : 'Adicionar texto'
                                : item.comment
                                  ? 'Editar comentário'
                                  : 'Comentar'}
                            </Button>
                          )}
                        </div>
                      )}

                      {isComplete && !isYesNoEvidence && !isQuantityEvidence && (
                        <div className="review-item-actions">
                          <Button
                            kind="ghost"
                            size="sm"
                            renderIcon={Chat}
                            disabled={busy}
                            onClick={() => openComment(item)}
                          >
                            {isTextEvidence
                              ? item.comment
                                ? 'Editar texto'
                                : 'Adicionar texto'
                              : item.comment
                                ? 'Editar comentário'
                                : 'Comentar'}
                          </Button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
        </div>
      </div>

      <div className="detail-footer">
        <Button kind="ghost" renderIcon={ArrowLeft} onClick={() => navigate('/')}>
          Voltar para relatórios
        </Button>
        <Button kind="ghost" renderIcon={TrashCan} onClick={() => setDeleteOpen(true)}>
          Excluir relatório
        </Button>
      </div>

      <Modal
        open={Boolean(rejectTarget)}
        danger
        modalHeading="Reprovar item"
        modalLabel={rejectTarget?.section}
        primaryButtonText={reviewing ? 'Salvando…' : 'Reprovar item'}
        secondaryButtonText="Cancelar"
        primaryButtonDisabled={!reason.trim() || reviewing}
        onRequestSubmit={() => void submitReject()}
        onRequestClose={() => {
          if (!reviewing) {
            setRejectTarget(null);
            setReason('');
          }
        }}
      >
        <p className="modal-copy">
          <strong>{rejectTarget?.title}</strong>
          <br />O motivo é obrigatório, fica visível no relatório e é registrado no histórico.
        </p>
        <TextArea
          id="reject-reason"
          labelText="Motivo da reprovação"
          placeholder="Descreva o que precisa ser corrigido antes de aprovar este item."
          value={reason}
          rows={4}
          maxLength={800}
          invalid={!reason.trim()}
          invalidText="Informe o motivo da reprovação."
          onChange={(event) => setReason(event.target.value)}
        />
        <p className="char-count">{reason.length}/800</p>
      </Modal>

      {(() => {
        const targetIsText = normalizeEvidenceType(commentTarget?.evidenceType) === 'text';
        const targetMax = targetIsText ? commentTarget?.maxCount ?? 0 : 0;
        const commentLimit = targetMax > 0 ? Math.min(targetMax, 5000) : 1000;
        const overLimit = targetMax > 0 && comment.trim().length > targetMax;
        return (
          <Modal
            open={Boolean(commentTarget)}
            modalHeading={targetIsText ? 'Evidência textual do item' : 'Comentário do item'}
            modalLabel={commentTarget?.section}
            primaryButtonText={
              commenting ? 'Salvando…' : targetIsText ? 'Salvar texto' : 'Salvar comentário'
            }
            secondaryButtonText="Cancelar"
            primaryButtonDisabled={commenting || overLimit}
            onRequestSubmit={() => void saveComment()}
            onRequestClose={() => {
              if (!commenting) {
                setCommentTarget(null);
                setComment('');
              }
            }}
          >
            <p className="modal-copy">
              <strong>{commentTarget?.title}</strong>
              <br />
              {targetIsText
                ? 'O texto é a evidência deste item e é registrado no histórico.'
                : 'O comentário fica visível no item e é registrado no histórico. Deixe em branco para remover.'}
            </p>
            <TextArea
              id="item-comment"
              labelText={targetIsText ? 'Evidência textual' : 'Comentário'}
              placeholder={
                targetIsText
                  ? 'Descreva a evidência observada para este item.'
                  : 'Adicione uma observação para este item.'
              }
              value={comment}
              rows={4}
              maxLength={commentLimit}
              invalid={overLimit}
              invalidText={`Máximo de ${targetMax} caracteres.`}
              onChange={(event) => setComment(event.target.value)}
            />
            <p className="char-count">
              {comment.trim().length}/{commentLimit}
            </p>
          </Modal>
        );
      })()}

      <ConfirmModal
        open={completeOpen}
        heading="Finalizar relatório?"
        label="Conclusão"
        confirmText="Finalizar"
        busy={completing}
        onConfirm={() => void finish()}
        onClose={() => setCompleteOpen(false)}
      >
        <p>
          O relatório será marcado como <strong>concluído</strong> com {summary.approved} itens aprovados e{' '}
          {summary.rejected} reprovados. Se precisar corrigir algo depois, use “Reabrir relatório”.
        </p>
      </ConfirmModal>

      <ConfirmModal
        open={reopenOpen}
        heading="Reabrir relatório?"
        label="Nova rodada de avaliação"
        confirmText="Reabrir"
        busy={reopening}
        onConfirm={() => void reopen()}
        onClose={() => setReopenOpen(false)}
      >
        <p>
          O relatório volta para o status <strong>em andamento</strong> e passa para a revisão{' '}
          <strong>{formatRevision(nextRevision(checklist.revision))}</strong>. Os itens já avaliados serão
          mantidos e poderão ser aprovados ou reprovados novamente.
        </p>
      </ConfirmModal>

      <ConfirmModal
        open={deleteOpen}
        heading="Excluir relatório?"
        label="Ação permanente"
        confirmText="Excluir"
        danger
        busy={deleting}
        onConfirm={() => void remove()}
        onClose={() => setDeleteOpen(false)}
      >
        <p>
          O relatório <strong>{checklist.title}</strong> e seus itens serão removidos. O histórico de ações será
          mantido para auditoria.
        </p>
      </ConfirmModal>

      <Modal
        open={fieldLinkOpen && Boolean(fieldLink)}
        passiveModal
        modalHeading="Link externo do relatório"
        modalLabel={checklist.title}
        onRequestClose={() => setFieldLinkOpen(false)}
        size="md"
      >
        <p className="modal-copy">
          Este é o <strong>único link externo</strong> deste relatório. Compartilhe-o com o
          técnico: ele poderá enviar fotos, vídeos e documentos diretamente para os itens, sem
          precisar de login no sistema. O mesmo link continua valendo após reaberturas e novas
          revisões.
        </p>
        <TextInput
          id="field-share-link"
          labelText="Link externo"
          value={fieldLinkUrl}
          readOnly
          onClick={(event) => (event.target as HTMLInputElement).select()}
        />
        <div className="field-link-actions">
          <Button kind="primary" renderIcon={Copy} onClick={() => void copyFieldLink()}>
            Copiar link
          </Button>
          <Button
            kind="tertiary"
            renderIcon={Launch}
            href={fieldLinkUrl}
            target="_blank"
            rel="noreferrer"
          >
            Abrir página
          </Button>
        </div>
        <p className="field-link-note">
          O técnico verá apenas os dados de identificação do relatório e os itens que aceitam
          arquivos. Se o relatório for concluído, o envio é bloqueado automaticamente.
        </p>
      </Modal>
    </div>
  );
}
