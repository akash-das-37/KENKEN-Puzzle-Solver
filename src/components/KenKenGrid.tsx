import React, { useState } from 'react';
import type { Puzzle, Cage, Operation, LabelCandidate } from '../engine/types';
import { cagesToEdges, edgesToCages } from '../engine/gridUtils';
import { X, Check, Sparkles, Image as ImageIcon } from 'lucide-react';

interface KenKenGridProps {
  puzzle: Puzzle;
  solution?: number[][];
  onPuzzleChange?: (newPuzzle: Puzzle) => void;
  selectedCageId?: number | null;
  onSelectCage?: (cage: Cage | null) => void;
}

export const KenKenGrid: React.FC<KenKenGridProps> = ({ 
  puzzle, 
  solution, 
  onPuzzleChange,
  selectedCageId,
  onSelectCage
}) => {
  const size = puzzle.size;
  const [internalEditingCage, setInternalEditingCage] = useState<Cage | null>(null);
  const [targetInput, setTargetInput] = useState<string>('');
  const [selectedOp, setSelectedOp] = useState<Operation>('none');

  const editingCage = internalEditingCage;
  
  // Mapping of cell -> cage
  const cellToCage = new Map<string, Cage>();
  puzzle.cages.forEach(cage => {
    cage.cells.forEach(cell => {
      cellToCage.set(`${cell.r},${cell.c}`, cage);
    });
  });

  const isCageBorder = (r: number, c: number, dr: number, dc: number) => {
    const cage1 = cellToCage.get(`${r},${c}`);
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) return true;
    const cage2 = cellToCage.get(`${nr},${nc}`);
    return cage1 !== cage2;
  };

  const handleBorderClick = (r: number, c: number, dr: number, dc: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onPuzzleChange) return;
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) return;
    
    const { hEdges, vEdges } = cagesToEdges(size, puzzle.cages);
    if (dr === 1) hEdges[r][c] = !hEdges[r][c];
    if (dr === -1) hEdges[nr][c] = !hEdges[nr][c];
    if (dc === 1) vEdges[r][c] = !vEdges[r][c];
    if (dc === -1) vEdges[r][nc] = !vEdges[r][nc];

    const newCages = edgesToCages(size, hEdges, vEdges, puzzle.cages);
    onPuzzleChange({ ...puzzle, cages: newCages });
  };

  const openLabelEditor = (cage: Cage, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!onPuzzleChange) return;
    setInternalEditingCage(cage);
    setTargetInput(cage.target !== null ? `${cage.target}` : '');
    setSelectedOp(cage.operation || 'none');
    onSelectCage?.(cage);
  };

  const closeLabelEditor = () => {
    setInternalEditingCage(null);
    onSelectCage?.(null);
  };

  const selectCandidate = (cand: LabelCandidate) => {
    if (!editingCage || !onPuzzleChange) return;
    const newCages = puzzle.cages.map(c => c.id === editingCage.id ? {
      ...c,
      target: cand.target,
      operation: cand.operation,
      manuallyEdited: true,
      locked: true,
      recognition: c.recognition ? {
        ...c.recognition,
        status: 'MANUALLY_CORRECTED' as const,
        source: 'manual' as const
      } : undefined
    } : c);
    onPuzzleChange({ ...puzzle, cages: newCages });
    closeLabelEditor();
  };

  const saveManualEdit = () => {
    if (!editingCage || !onPuzzleChange) return;
    const num = parseInt(targetInput.trim(), 10);
    const target = !isNaN(num) && num > 0 ? num : null;
    const op = editingCage.cells.length === 1 ? 'none' : selectedOp;

    const newCages = puzzle.cages.map(c => c.id === editingCage.id ? {
      ...c,
      target,
      operation: op,
      manuallyEdited: true,
      locked: true,
      recognition: c.recognition ? {
        ...c.recognition,
        status: 'MANUALLY_CORRECTED' as const,
        source: 'manual' as const
      } : undefined
    } : c);
    onPuzzleChange({ ...puzzle, cages: newCages });
    closeLabelEditor();
  };

  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: '500px', margin: '0 auto' }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${size}, 1fr)`,
        gap: 0,
        backgroundColor: '#ffffff',
        border: '4px solid #ffffff',
        aspectRatio: '1/1',
        width: '100%',
        borderRadius: '8px',
        overflow: 'hidden'
      }}>
        {Array.from({ length: size * size }).map((_, i) => {
          const r = Math.floor(i / size);
          const c = i % size;
          const cage = cellToCage.get(`${r},${c}`);
          
          let isLabelCell = false;
          if (cage) {
            const sortedCells = [...cage.cells].sort((a, b) => {
              if (a.r !== b.r) return a.r - b.r;
              return a.c - b.c;
            });
            isLabelCell = sortedCells[0].r === r && sortedCells[0].c === c;
          }

          const borderTop = isCageBorder(r, c, -1, 0) ? '3.5px solid #ffffff' : '1px solid rgba(255,255,255,0.15)';
          const borderBottom = isCageBorder(r, c, 1, 0) ? '3.5px solid #ffffff' : '1px solid rgba(255,255,255,0.15)';
          const borderLeft = isCageBorder(r, c, 0, -1) ? '3.5px solid #ffffff' : '1px solid rgba(255,255,255,0.15)';
          const borderRight = isCageBorder(r, c, 0, 1) ? '3.5px solid #ffffff' : '1px solid rgba(255,255,255,0.15)';

          const status = cage?.recognition?.status;
          const isUncertain = cage && (cage.target === null || status === 'UNCERTAIN' || status === 'MISSING');
          const isManuallyEdited = cage?.manuallyEdited;
          const isSelected = selectedCageId !== undefined && cage?.id === selectedCageId;

          return (
            <div key={`${r},${c}`} style={{
              backgroundColor: isSelected ? 'rgba(139, 92, 246, 0.28)' : '#0c0d14',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2rem',
              fontWeight: 'bold',
              color: solution ? '#a855f7' : 'transparent',
              boxSizing: 'border-box',
              transition: 'background-color 0.2s'
            }}>
              {/* Clickable border overlays */}
              {onPuzzleChange && (
                <>
                  <div onClick={(e) => handleBorderClick(r, c, -1, 0, e)} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '10px', cursor: 'ns-resize', zIndex: 10 }} />
                  <div onClick={(e) => handleBorderClick(r, c, 1, 0, e)} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '10px', cursor: 'ns-resize', zIndex: 10 }} />
                  <div onClick={(e) => handleBorderClick(r, c, 0, -1, e)} style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: '10px', cursor: 'ew-resize', zIndex: 10 }} />
                  <div onClick={(e) => handleBorderClick(r, c, 0, 1, e)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: '10px', cursor: 'ew-resize', zIndex: 10 }} />
                </>
              )}

              <div style={{
                 position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                 borderTop, borderBottom, borderLeft, borderRight,
                 pointerEvents: 'none'
              }} />
              
              {isLabelCell && cage && (
                <div 
                  onClick={(e) => openLabelEditor(cage, e)}
                  title={onPuzzleChange ? "Click to view candidates or edit label" : undefined}
                  style={{
                    position: 'absolute',
                    top: '4px',
                    left: '6px',
                    fontSize: '0.95rem',
                    fontWeight: '700',
                    color: isUncertain ? '#f59e0b' : isManuallyEdited ? '#c084fc' : '#ffffff',
                    lineHeight: 1,
                    cursor: onPuzzleChange ? 'pointer' : 'default',
                    zIndex: 20,
                    backgroundColor: isUncertain 
                      ? 'rgba(245, 158, 11, 0.28)' 
                      : isManuallyEdited
                      ? 'rgba(192, 132, 252, 0.25)'
                      : onPuzzleChange ? 'rgba(255,255,255,0.1)' : 'transparent',
                    border: isUncertain 
                      ? '1.5px dashed #f59e0b' 
                      : isManuallyEdited
                      ? '1px solid #c084fc'
                      : '1px solid transparent',
                    padding: '2px 5px',
                    borderRadius: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '3px',
                    boxShadow: isUncertain ? '0 0 8px rgba(245, 158, 11, 0.4)' : 'none',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {isUncertain && <span style={{ fontSize: '0.75rem' }}>⚠</span>}
                  <span>
                    {cage.operation === '*' ? '×' : cage.operation === '/' ? '÷' : cage.operation !== 'none' ? cage.operation : ''}
                    {cage.target !== null ? cage.target : '?'}
                  </span>
                </div>
              )}
              
              {solution && solution[r] && solution[r][c] !== undefined && solution[r][c]}
            </div>
          );
        })}
      </div>

      {/* Interactive Candidate Picker & Manual Editor Modal with Enlarged Crop Preview */}
      {editingCage && (
        <div 
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeLabelEditor();
          }}
          style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.82)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000
        }}>
          <div className="glass" style={{
            backgroundColor: '#12141c',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            borderRadius: '20px',
            padding: '1.5rem',
            width: '92%',
            maxWidth: '430px',
            boxShadow: '0 25px 50px rgba(0, 0, 0, 0.7)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#ffffff' }}>
                  Cage #{editingCage.id} Label Review
                </h3>
                <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                  {editingCage.cells.length} cells • {editingCage.cells.map(c => `R${c.r + 1}C${c.c + 1}`).join(', ')}
                </span>
              </div>
              <button 
                onClick={closeLabelEditor} 
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Enlarged Original Label Crop Preview */}
            {editingCage.recognition?.originalCropDataUrl && (
              <div style={{ marginBottom: '1.25rem', textAlign: 'center', backgroundColor: '#090a10', padding: '0.75rem', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#94a3b8', fontSize: '0.78rem', marginBottom: '0.4rem' }}>
                  <ImageIcon size={14} />
                  <span>Enlarged Original Crop (Cell R{editingCage.cells[0].r + 1}C{editingCage.cells[0].c + 1})</span>
                </div>
                <img 
                  src={editingCage.recognition.originalCropDataUrl} 
                  alt="Original Crop"
                  style={{
                    maxHeight: '75px',
                    borderRadius: '6px',
                    imageRendering: 'pixelated',
                    border: '1px solid rgba(255,255,255,0.2)'
                  }}
                />
              </div>
            )}

            {/* AI / Mathematical Candidates (1-Click Selection) */}
            {editingCage.recognition?.candidates && editingCage.recognition.candidates.length > 0 && (
              <div style={{ marginBottom: '1.25rem', padding: '0.75rem', backgroundColor: 'rgba(139, 92, 246, 0.08)', borderRadius: '12px', border: '1px solid rgba(139, 92, 246, 0.25)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.5rem', color: '#c084fc', fontSize: '0.85rem', fontWeight: 600 }}>
                  <Sparkles size={16} />
                  <span>Suggested Interpretations (1-Click Select)</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {editingCage.recognition.candidates.slice(0, 4).map((cand, idx) => {
                    const opLabel = cand.operation === '*' ? '×' : cand.operation === '/' ? '÷' : cand.operation !== 'none' ? cand.operation : '';
                    const isCurrent = editingCage.target === cand.target && editingCage.operation === cand.operation;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => selectCandidate(cand)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '8px',
                          border: isCurrent ? '2px solid #8b5cf6' : '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: isCurrent ? 'rgba(139, 92, 246, 0.25)' : 'rgba(255,255,255,0.04)',
                          color: '#ffffff',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <span style={{ fontWeight: 700, fontSize: '1.05rem', color: '#38bdf8' }}>
                          {opLabel}{cand.target}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                            {cand.score}% score
                          </span>
                          <span style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: isCurrent ? '#8b5cf6' : 'rgba(255,255,255,0.1)',
                            fontSize: '0.75rem',
                            fontWeight: 600
                          }}>
                            {isCurrent ? 'Current' : 'Select'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Manual Target Number Input Form */}
            <form onSubmit={(e) => { e.preventDefault(); saveManualEdit(); }}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.85rem', color: '#94a3b8' }}>
                  Manual Target Number:
                </label>
                <input
                  type="number"
                  min="1"
                  autoFocus
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      saveManualEdit();
                    }
                  }}
                  placeholder="e.g. 12, 120, 2592"
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem',
                    fontSize: '1.1rem',
                    fontWeight: '600',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.2)',
                    backgroundColor: 'rgba(255,255,255,0.05)',
                    color: '#ffffff',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Operation Selector */}
              {editingCage.cells.length > 1 && (
                <div style={{ marginBottom: '1.25rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.85rem', color: '#94a3b8' }}>
                    Operation:
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px' }}>
                    {(['+', '-', '*', '/', 'none'] as Operation[]).map(op => {
                      const label = op === '*' ? '×' : op === '/' ? '÷' : op === 'none' ? 'None' : op;
                      const isSelected = selectedOp === op;
                      return (
                        <button
                          key={op}
                          type="button"
                          onClick={() => setSelectedOp(op)}
                          style={{
                            padding: '0.45rem 0',
                            borderRadius: '6px',
                            border: isSelected ? '2px solid #8b5cf6' : '1px solid rgba(255,255,255,0.1)',
                            backgroundColor: isSelected ? 'rgba(139, 92, 246, 0.3)' : 'rgba(255,255,255,0.05)',
                            color: isSelected ? '#ffffff' : '#94a3b8',
                            fontWeight: '700',
                            fontSize: '0.95rem',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Save & Cancel */}
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={closeLabelEditor}
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.1)',
                    backgroundColor: 'rgba(255,255,255,0.05)',
                    color: '#94a3b8',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#8b5cf6',
                    color: '#ffffff',
                    fontWeight: '600',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    cursor: 'pointer'
                  }}
                >
                  <Check size={18} />
                  Save Label (Enter)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
