"use client";
import React from 'react';

interface PaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  itemLabel?: string;
  pageSizeOptions?: number[];
}

export default function PaginationBar({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'registros',
  pageSizeOptions = [10, 15, 25, 50],
}: PaginationBarProps) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  // Build compact page list with ellipsis
  const getPageNumbers = (): (number | '...')[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | '...')[] = [1];
    if (safePage > 3) pages.push('...');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    if (safePage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
    return pages;
  };

  return (
    <div className="mq-pagination-bar">
      <div className="mq-pagination-info">
        Mostrando <strong>{startIdx}–{endIdx}</strong> de <strong>{totalItems}</strong> {itemLabel}
      </div>

      <div className="mq-pagination-controls">
        <label className="mq-pagination-size">
          Por página:
          <select
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>

        <div className="mq-pagination-pages">
          <button
            type="button"
            className="mq-page-btn"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            title="Página anterior"
          >
            <i className="fa-solid fa-chevron-left"></i>
          </button>

          {getPageNumbers().map((p, idx) =>
            p === '...' ? (
              <span key={`e-${idx}`} className="mq-page-ellipsis">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                className={`mq-page-btn ${p === safePage ? 'active' : ''}`}
                onClick={() => onPageChange(p)}
              >
                {p}
              </button>
            )
          )}

          <button
            type="button"
            className="mq-page-btn"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            title="Página siguiente"
          >
            <i className="fa-solid fa-chevron-right"></i>
          </button>
        </div>
      </div>
    </div>
  );
}

