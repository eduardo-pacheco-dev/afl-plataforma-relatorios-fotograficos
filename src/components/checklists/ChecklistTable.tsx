import { useEffect, useState } from 'react';
import {
  Button,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { ArrowRight, TrashCan } from '@carbon/icons-react';
import type { Checklist } from '../../types';
import { ChecklistStatusTag } from '../StatusTag';
import { ReviewBar } from '../ReviewBar';
import { formatDateTime, formatRevision, relativeTime } from '../../lib/format';

type SortColumn = 'updated' | 'title' | 'progress' | 'status' | 'aflCode';
type SortDirection = 'asc' | 'desc';

interface ChecklistTableProps {
  checklists: Checklist[];
  sort: { column: SortColumn; direction: SortDirection };
  onSort: (column: SortColumn) => void;
  onOpen: (checklist: Checklist) => void;
  onDelete: (checklist: Checklist) => void;
}

export function ChecklistTable({ checklists, sort, onSort, onOpen, onDelete }: ChecklistTableProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setPage(1);
  }, [checklists]);

  const totalPages = Math.max(1, Math.ceil(checklists.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visible = checklists.slice((safePage - 1) * pageSize, safePage * pageSize);

  const sortDirection = (column: SortColumn): 'ASC' | 'DESC' | 'NONE' => {
    if (sort.column !== column) return 'NONE';
    return sort.direction === 'asc' ? 'ASC' : 'DESC';
  };

  return (
    <>
      <Table size="md" useZebraStyles aria-label="Checklists" className="checklist-table">
        <TableHead>
          <TableRow>
            <TableHeader
              isSortable
              isSortHeader={sort.column === 'title'}
              sortDirection={sortDirection('title')}
              onClick={() => onSort('title')}
            >
              Checklist
            </TableHeader>
            <TableHeader>Cliente</TableHeader>
            <TableHeader
              isSortable
              isSortHeader={sort.column === 'aflCode'}
              sortDirection={sortDirection('aflCode')}
              onClick={() => onSort('aflCode')}
            >
              Identificação
            </TableHeader>
            <TableHeader>Responsável</TableHeader>
            <TableHeader
              isSortable
              isSortHeader={sort.column === 'progress'}
              sortDirection={sortDirection('progress')}
              onClick={() => onSort('progress')}
            >
              Avaliação
            </TableHeader>
            <TableHeader
              isSortable
              isSortHeader={sort.column === 'status'}
              sortDirection={sortDirection('status')}
              onClick={() => onSort('status')}
            >
              Status
            </TableHeader>
            <TableHeader
              isSortable
              isSortHeader={sort.column === 'updated'}
              sortDirection={sortDirection('updated')}
              onClick={() => onSort('updated')}
            >
              Atualizado
            </TableHeader>
            <TableHeader>Ações</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {visible.map((checklist) => {
            const rejected = checklist.items.filter((item) => item.status === 'reprovado').length;
            const reviewed = checklist.items.filter((item) => item.status !== 'pendente').length;
            const percent = checklist.items.length
              ? Math.round((reviewed / checklist.items.length) * 100)
              : 0;
            return (
              <TableRow key={checklist.id}>
                <TableCell>
                  <div className="cell-title">
                    <button
                      type="button"
                      className="cell-title-link"
                      onClick={() => onOpen(checklist)}
                    >
                      {checklist.title}
                    </button>
                    <span className="cell-subtitle">{checklist.templateName}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <span className={checklist.client ? '' : 'cell-muted'}>
                    {checklist.client || '—'}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="identifier-cell">
                    <span>
                      <span className="identifier-label">AFL Code</span>
                      {checklist.aflCode || '—'}
                    </span>
                    <span>
                      <span className="identifier-label">OC</span>
                      {checklist.oc || '—'}
                    </span>
                    <span>
                      <span className="identifier-label">Site ID</span>
                      {checklist.siteId || '—'}
                    </span>
                    <span>
                      <span className="identifier-label">END ID</span>
                      {checklist.endId || '—'}
                    </span>
                    <span>
                      <span className="identifier-label">Revisão</span>
                      {formatRevision(checklist.revision)}
                    </span>
                    {checklist.isMicrowave && (
                      <>
                        <span>
                          <span className="identifier-label">Microwave</span>
                          {checklist.end ? `Ponta ${checklist.end}` : 'Sim'}
                        </span>
                        <span>
                          <span className="identifier-label">Chave do enlace</span>
                          {checklist.linkKey || '—'}
                        </span>
                      </>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <span className={checklist.assignee ? '' : 'cell-muted'}>
                    {checklist.assignee || 'Sem responsável'}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="table-review">
                    <ReviewBar items={checklist.items} compact />
                    <div className="table-review-meta">
                      <span>
                        {reviewed}/{checklist.items.length} avaliados · {percent}%
                      </span>
                      {rejected > 0 && (
                        <Tag type="red" size="sm">
                          {rejected} reprovado{rejected > 1 ? 's' : ''}
                        </Tag>
                      )}
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <ChecklistStatusTag status={checklist.status} />
                </TableCell>
                <TableCell>
                  <span title={formatDateTime(checklist.updatedAt)}>
                    {relativeTime(checklist.updatedAt)}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="row-actions">
                    <Button
                      kind="ghost"
                      size="sm"
                      renderIcon={ArrowRight}
                      onClick={() => onOpen(checklist)}
                    >
                      Abrir
                    </Button>
                    <Button
                      kind="ghost"
                      size="sm"
                      hasIconOnly
                      renderIcon={TrashCan}
                      iconDescription="Excluir checklist"
                      onClick={() => onDelete(checklist)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="table-pagination">
        <Pagination
          page={safePage}
          pageSize={pageSize}
          pageSizes={[10, 15, 25, 50]}
          totalItems={checklists.length}
          itemsPerPageText="Checklists por página"
          itemRangeText={(min, max, total) =>
            `${min}–${max} de ${total} ${total === 1 ? 'checklist' : 'checklists'}`
          }
          pageRangeText={(_current, total) => `de ${total} ${total === 1 ? 'página' : 'páginas'}`}
          pageNumberText="Número da página"
          pageText={(current) => `Página ${current}`}
          pageSelectLabelText={(total) => `Selecionar página de ${total}`}
          onChange={({ page: nextPage, pageSize: nextSize }) => {
            setPage(nextPage);
            setPageSize(nextSize);
          }}
        />
      </div>
    </>
  );
}
