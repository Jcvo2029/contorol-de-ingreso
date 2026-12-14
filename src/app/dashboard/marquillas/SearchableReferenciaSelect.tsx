"use client";
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MarquillaReferencia } from './types';

interface Props {
  value: string;
  referencias: MarquillaReferencia[];
  onChangeText: (text: string) => void;
  onSelectReferencia: (ref: MarquillaReferencia) => void;
  placeholder?: string;
}

export default function SearchableReferenciaSelect({
  value,
  referencias,
  onChangeText,
  onSelectReferencia,
  placeholder = '-- Buscar o seleccionar referencia --',
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    const matches = q
      ? referencias.filter(
          (r) =>
            (r.referencia || '').toLowerCase().includes(q) ||
            (r.medida || '').toLowerCase().includes(q) ||
            (r.area || '').toLowerCase().includes(q) ||
            (r.codigoSiesa || '').toLowerCase().includes(q)
        )
      : referencias;
    return matches.slice(0, 80);
  }, [referencias, searchTerm]);

  const totalMatches = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return referencias.length;
    return referencias.filter(
      (r) =>
        (r.referencia || '').toLowerCase().includes(q) ||
        (r.medida || '').toLowerCase().includes(q) ||
        (r.area || '').toLowerCase().includes(q) ||
        (r.codigoSiesa || '').toLowerCase().includes(q)
    ).length;
  }, [referencias, searchTerm]);

  const cleanSearch = searchTerm.trim().toUpperCase();
  const hasExactMatch =
    cleanSearch.length > 0 &&
    referencias.some((r) => (r.referencia || '').toUpperCase() === cleanSearch);

  const getAreaColors = (area: string) => {
    if (area === 'Toalla') return { bg: '#dbeafe', color: '#1d4ed8' };
    if (area === 'Hamaca') return { bg: '#fce7f3', color: '#be185d' };
    return { bg: '#ede9fe', color: '#6d28d9' };
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      {/* Trigger Box */}
      <div
        onClick={() => setIsOpen((o) => !o)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '9px 12px',
          borderRadius: '8px',
          border: isOpen ? '1px solid #209D88' : '1px solid #cbd5e1',
          boxShadow: isOpen ? '0 0 0 3px rgba(32, 157, 136, 0.14)' : 'none',
          background: '#ffffff',
          cursor: 'pointer',
          fontSize: '0.9rem',
          minHeight: '40px',
          boxSizing: 'border-box',
          userSelect: 'none',
          gap: '8px',
        }}
      >
        <span
          style={{
            color: value ? '#0f172a' : '#94a3b8',
            fontWeight: value ? 600 : 400,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            flex: 1,
          }}
        >
          {value || placeholder}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChangeText('');
                setSearchTerm('');
              }}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '50%',
                width: '20px',
                height: '20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b',
                cursor: 'pointer',
                fontSize: '11px',
                padding: 0,
              }}
              title="Limpiar referencia"
            >
              ✕
            </button>
          )}
          <i
            className="fa-solid fa-chevron-down"
            style={{
              fontSize: '11px',
              color: '#94a3b8',
              transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease',
            }}
          />
        </div>
      </div>

      {/* Dropdown Panel */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            minWidth: '300px',
            background: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #cbd5e1',
            boxShadow: '0 14px 28px -6px rgba(15, 23, 42, 0.16)',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Search Input */}
          <div
            style={{
              padding: '8px 10px',
              borderBottom: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: '#f8fafc',
            }}
          >
            <i className="fa-solid fa-magnifying-glass" style={{ color: '#94a3b8', fontSize: '12px' }} />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por referencia, medida, área o SIESA..."
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                border: 'none',
                background: 'transparent',
                outline: 'none',
                fontSize: '0.86rem',
                color: '#0f172a',
                padding: '3px 0',
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSearchTerm('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  fontSize: '12px',
                  padding: '2px 4px',
                }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Allow custom new reference */}
          {cleanSearch.length > 0 && !hasExactMatch && (
            <div
              onClick={() => {
                onChangeText(cleanSearch);
                setIsOpen(false);
                setSearchTerm('');
              }}
              style={{
                padding: '8px 12px',
                fontSize: '0.82rem',
                background: '#f0fdfa',
                color: '#0f766e',
                fontWeight: 700,
                cursor: 'pointer',
                borderBottom: '1px solid #ccfbf1',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>Usar nueva referencia: &quot;{cleanSearch}&quot;</span>
            </div>
          )}

          {/* Results List */}
          <div style={{ maxHeight: '250px', overflowY: 'auto', padding: '4px 0' }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '14px', textAlign: 'center', fontSize: '0.84rem', color: '#94a3b8' }}>
                No se encontraron referencias para &quot;{searchTerm}&quot;
              </div>
            ) : (
              <>
                {filtered.map((r) => {
                  const badge = getAreaColors(r.area);
                  const isSelected = value.toUpperCase() === r.referencia.toUpperCase();
                  return (
                    <div
                      key={r.id}
                      onClick={() => {
                        onSelectReferencia(r);
                        setIsOpen(false);
                        setSearchTerm('');
                      }}
                      style={{
                        padding: '8px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        background: isSelected ? '#f0fdfa' : 'transparent',
                        borderBottom: '1px solid #f8fafc',
                      }}
                      onMouseEnter={(e) => {
                        if (!isSelected) e.currentTarget.style.background = '#f8fafc';
                      }}
                      onMouseLeave={(e) => {
                        if (!isSelected) e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            fontSize: '0.85rem',
                            fontWeight: 700,
                            color: '#0f172a',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {r.referencia}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {r.medida ? `Medida: ${r.medida}` : 'Sin medida'}
                          {r.presentacion ? ` • ${r.presentacion}` : ''}
                          {r.codigoSiesa ? ` • ${r.codigoSiesa}` : ''}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          background: badge.bg,
                          color: badge.color,
                          flexShrink: 0,
                        }}
                      >
                        {r.area}
                      </span>
                    </div>
                  );
                })}
                {totalMatches > filtered.length && (
                  <div style={{ padding: '6px 12px', fontSize: '0.74rem', color: '#64748b', textAlign: 'center', background: '#f8fafc' }}>
                    Mostrando {filtered.length} de {totalMatches} — escribe para filtrar más rápido
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

