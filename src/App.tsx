import { useState, useMemo } from 'react';
import { 
  Upload, Camera, ArrowRight, CheckCircle2, AlertCircle, 
  Eye, EyeOff, Sparkles, Check, Copy, AlertTriangle, 
  ListChecks, ShieldCheck, RotateCcw, X, Wand2
} from 'lucide-react';
import { processImage } from './engine/imageProcessor';
import { solveKenKen } from './engine/kenkenSolver';
import { validatePuzzleForSolving } from './engine/cv/puzzleValidator';
import { autoResolvePuzzleLabels } from './engine/cv/globalLabelResolver';
import type { Puzzle, SolverResult } from './engine/types';
import { KenKenGrid } from './components/KenKenGrid';
import './index.css';

type ViewState = 'upload' | 'processing' | 'verification' | 'solver';

function App() {
  const [view, setView] = useState<ViewState>('upload');
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [progressMsg, setProgressMsg] = useState('');
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);
  const [showDebug, setShowDebug] = useState(false);
  const [showValidationModal, setShowValidationModal] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [activeSolutionIdx, setActiveSolutionIdx] = useState(0);
  const [autoResolveNotice, setAutoResolveNotice] = useState<string | null>(null);
  const [selectedCageId, setSelectedCageId] = useState<number | null>(null);

  // Live validation on canonical puzzle object
  const validation = useMemo(() => {
    if (!puzzle) return null;
    return validatePuzzleForSolving(puzzle);
  }, [puzzle]);

  // Count confirmed vs uncertain labels
  const labelCounts = useMemo(() => {
    if (!puzzle) return { confirmed: 0, uncertain: 0, total: 0 };
    let confirmed = 0;
    let uncertain = 0;
    for (const c of puzzle.cages) {
      if (c.target !== null && (c.recognition?.status === 'CONFIRMED' || c.manuallyEdited)) {
        confirmed++;
      } else {
        uncertain++;
      }
    }
    return { confirmed, uncertain, total: puzzle.cages.length };
  }, [puzzle]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setImageSrc(url);
      startProcessing(url);
    }
  };

  const startProcessing = async (url: string, forceSize?: number) => {
    setView('processing');
    try {
      const img = new Image();
      img.src = url;
      await new Promise((resolve) => { img.onload = resolve; });
      
      const detectedPuzzle = await processImage(img, forceSize, setProgressMsg);
      setPuzzle(detectedPuzzle);
      setView('verification');
    } catch (err: any) {
      alert("Error processing image: " + err.message);
      setView('upload');
    }
  };

  const handleAutoResolve = () => {
    if (!puzzle) return;
    const result = autoResolvePuzzleLabels(puzzle);
    setPuzzle(result.puzzle);
    setAutoResolveNotice(result.message);
    setTimeout(() => setAutoResolveNotice(null), 4000);
  };

  const handleReviewUncertain = () => {
    if (!puzzle) return;
    const firstUncertain = puzzle.cages.find(c => c.target === null || (c.recognition?.status !== 'CONFIRMED' && !c.manuallyEdited));
    if (firstUncertain) {
      setSelectedCageId(firstUncertain.id);
    }
  };

  const handleSolve = () => {
    if (!puzzle) return;
    
    console.log("PUZZLE SENT TO SOLVER:", JSON.stringify(puzzle, null, 2));
    const val = validatePuzzleForSolving(puzzle);
    console.log("VALIDATION:", val);

    if (!val.valid) {
      setShowValidationModal(true);
      return;
    }
    
    try {
      const result = solveKenKen(puzzle, true);
      setSolverResult(result);
      setActiveSolutionIdx(0);
      setView('solver');
    } catch (err: any) {
      console.error("Solver exception:", err);
      setSolverResult({
        status: 'error',
        solutions: [],
        steps: [],
        error: `Unexpected solver error: ${err.message}`
      });
      setView('solver');
    }
  };

  const copyPuzzleJson = () => {
    if (!puzzle) return;
    navigator.clipboard.writeText(JSON.stringify(puzzle, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  return (
    <div className="app-container" style={{ minHeight: '100vh', padding: '2rem 1rem' }}>
      
      {/* Header */}
      <header style={{ display: 'flex', justifyContent: 'center', marginBottom: '2.5rem' }}>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 800, margin: 0 }} className="gradient-text">
          KenKen Solver
        </h1>
      </header>

      {/* Main Content Area */}
      <main style={{ maxWidth: '920px', margin: '0 auto' }}>
        
        {/* 1. UPLOAD VIEW */}
        {view === 'upload' && (
          <div className="upload-view glass" style={{ padding: '3.5rem 2rem', textAlign: 'center', borderRadius: '24px' }}>
            <h2 style={{ fontSize: '2.25rem', marginBottom: '0.75rem', fontWeight: 700 }}>Solve Your KenKen</h2>
            <p style={{ color: 'var(--color-muted)', marginBottom: '2.5rem', fontSize: '1.05rem' }}>
              Upload a puzzle image and get the complete verified solution in seconds.
            </p>
            
            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <label style={{
                display: 'flex', alignItems: 'center', gap: '0.6rem', 
                backgroundColor: 'var(--color-primary)', padding: '1rem 2.25rem',
                borderRadius: '12px', cursor: 'pointer', fontWeight: 600,
                fontSize: '1.05rem', transition: 'transform 0.2s',
                boxShadow: '0 8px 20px rgba(139, 92, 246, 0.35)'
              }}>
                <Upload size={22} />
                Upload Image
                <input type="file" accept="image/*" onChange={handleFileUpload} style={{ display: 'none' }} />
              </label>

              <button 
                onClick={() => {
                  const input = document.createElement('input');
                  input.type = 'file';
                  input.accept = 'image/*';
                  input.capture = 'environment';
                  input.onchange = (e: any) => handleFileUpload(e);
                  input.click();
                }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.6rem', 
                  backgroundColor: 'rgba(255,255,255,0.08)', padding: '1rem 2rem',
                  borderRadius: '12px', cursor: 'pointer', fontWeight: 600,
                  fontSize: '1.05rem', border: '1px solid rgba(255,255,255,0.15)',
                  color: '#ffffff'
                }}
              >
                <Camera size={22} />
                Use Camera
              </button>
            </div>
            
            <div style={{ marginTop: '3rem', color: 'var(--color-muted)', fontSize: '0.95rem' }}>
              Supported puzzle sizes: <strong>3×3</strong>, <strong>4×4</strong>, <strong>5×5</strong>, <strong>6×6</strong>, <strong>7×7</strong>, <strong>8×8</strong>, <strong>9×9</strong> (100% Local In-Browser Recognition)
            </div>
          </div>
        )}

        {/* 2. PROCESSING VIEW */}
        {view === 'processing' && (
          <div className="processing-view glass" style={{ padding: '4rem 2rem', textAlign: 'center', borderRadius: '24px' }}>
             <div className="spinner" style={{ 
               width: '56px', height: '56px', border: '4px solid rgba(255,255,255,0.1)', 
               borderTopColor: 'var(--color-primary)', borderRadius: '50%', margin: '0 auto 2rem',
               animation: 'spin 0.85s linear infinite'
             }} />
             <h3 style={{ fontSize: '1.6rem', marginBottom: '0.75rem', fontWeight: 700 }}>Analyzing Puzzle with Local CV...</h3>
             <p style={{ color: 'var(--color-secondary)', fontWeight: 500, fontSize: '1.05rem' }}>{progressMsg}</p>
          </div>
        )}

        {/* 3. VERIFICATION VIEW */}
        {view === 'verification' && puzzle && validation && (
          <div className="verification-view" style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
             <div className="glass" style={{ padding: '2rem', borderRadius: '24px' }}>
               
               {/* View Header */}
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
                 <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '1.5rem' }}>
                   <CheckCircle2 color="var(--color-success)" size={26} />
                   Detected Structure
                 </h2>
                 <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                   
                   {/* Size override */}
                   <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                     <label style={{ fontSize: '0.85rem', color: 'var(--color-muted)' }}>Grid Size:</label>
                     <select 
                       value={puzzle.size} 
                       onChange={(e) => startProcessing(imageSrc!, parseInt(e.target.value))}
                       style={{ background: '#181b26', color: 'white', border: '1px solid rgba(255,255,255,0.2)', padding: '0.35rem 0.6rem', borderRadius: '8px', fontWeight: 600, fontSize: '0.85rem' }}
                     >
                       <option value={3}>3×3</option>
                       <option value={4}>4×4</option>
                       <option value={5}>5×5</option>
                       <option value={6}>6×6</option>
                       <option value={7}>7×7</option>
                       <option value={8}>8×8</option>
                       <option value={9}>9×9</option>
                     </select>
                   </div>

                   {/* Auto-Resolve Labels Button */}
                   <button
                     onClick={handleAutoResolve}
                     style={{
                       display: 'flex', alignItems: 'center', gap: '0.4rem',
                       background: 'rgba(139, 92, 246, 0.2)', border: '1px solid rgba(139, 92, 246, 0.4)',
                       color: '#c084fc', padding: '0.4rem 0.75rem', borderRadius: '8px', cursor: 'pointer',
                       fontSize: '0.85rem', fontWeight: 600
                     }}
                   >
                     <Wand2 size={16} />
                     Auto-Resolve
                   </button>

                   {/* Validate Checklist button */}
                   <button
                     onClick={() => setShowValidationModal(true)}
                     style={{
                       display: 'flex', alignItems: 'center', gap: '0.4rem',
                       background: validation.valid ? 'rgba(34, 197, 94, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                       border: validation.valid ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid rgba(245, 158, 11, 0.4)',
                       color: validation.valid ? '#4ade80' : '#fbbf24',
                       padding: '0.4rem 0.75rem', borderRadius: '8px', cursor: 'pointer',
                       fontSize: '0.85rem', fontWeight: 600
                     }}
                   >
                     <ShieldCheck size={16} />
                     Validate Puzzle
                   </button>

                   {/* Debug View Toggle */}
                   <button
                     onClick={() => setShowDebug(!showDebug)}
                     style={{
                       display: 'flex', alignItems: 'center', gap: '0.4rem',
                       background: showDebug ? 'rgba(139, 92, 246, 0.25)' : 'rgba(255,255,255,0.06)',
                       border: showDebug ? '1px solid #8b5cf6' : '1px solid rgba(255,255,255,0.12)',
                       color: showDebug ? '#c084fc' : '#94a3b8',
                       padding: '0.4rem 0.75rem', borderRadius: '8px', cursor: 'pointer',
                       fontSize: '0.85rem', fontWeight: 600
                     }}
                   >
                     {showDebug ? <EyeOff size={16} /> : <Eye size={16} />}
                     {showDebug ? 'Hide Debug' : 'Debug View'}
                   </button>
                 </div>
               </div>

               {/* Auto-Resolve Toast Notice */}
               {autoResolveNotice && (
                 <div style={{
                   padding: '0.75rem 1.25rem', backgroundColor: 'rgba(139, 92, 246, 0.2)',
                   border: '1px solid rgba(139, 92, 246, 0.5)', borderRadius: '12px',
                   marginBottom: '1.25rem', color: '#e9d5ff', fontSize: '0.9rem',
                   display: 'flex', alignItems: 'center', gap: '0.5rem'
                 }}>
                   <Sparkles size={18} color="#c084fc" />
                   <span>{autoResolveNotice}</span>
                 </div>
               )}

               {/* Streamlined Confirmation Banner */}
               <div style={{
                 display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem',
                 padding: '0.85rem 1.25rem',
                 backgroundColor: labelCounts.uncertain === 0 ? 'rgba(34, 197, 94, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                 border: labelCounts.uncertain === 0 ? '1px solid rgba(34, 197, 94, 0.35)' : '1px solid rgba(245, 158, 11, 0.35)',
                 borderRadius: '12px', marginBottom: '1.5rem', fontSize: '0.92rem'
               }}>
                 <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                   {labelCounts.uncertain === 0 ? (
                     <CheckCircle2 color="#4ade80" size={20} />
                   ) : (
                     <AlertTriangle color="#fbbf24" size={20} />
                   )}
                   <span style={{ color: labelCounts.uncertain === 0 ? '#4ade80' : '#fbbf24' }}>
                     <strong>{labelCounts.confirmed} / {labelCounts.total}</strong> labels automatically recognized.
                     {labelCounts.uncertain > 0 && ` (${labelCounts.uncertain} need confirmation)`}
                   </span>
                 </div>
                 
                 {labelCounts.uncertain > 0 && (
                   <button
                     onClick={handleReviewUncertain}
                     style={{
                       backgroundColor: '#f59e0b', color: '#000000', border: 'none',
                       padding: '0.4rem 0.85rem', borderRadius: '8px', fontWeight: 700,
                       fontSize: '0.85rem', cursor: 'pointer'
                     }}
                   >
                     Review {labelCounts.uncertain} Label(s)
                   </button>
                 )}
               </div>
               
               {/* 2-Column Display: Original vs Detected Interactive Grid */}
               <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2rem' }}>
                 {/* Original Image preview */}
                 <div>
                   <h4 style={{ color: 'var(--color-muted)', marginBottom: '0.75rem', fontSize: '0.95rem' }}>Original Image</h4>
                   {imageSrc && (
                     <div style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.15)', aspectRatio: '1/1', backgroundColor: '#000' }}>
                       <img src={imageSrc} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                     </div>
                   )}
                   
                   {/* 5-Part Detailed Confidence Breakdown */}
                   {puzzle.confidence && (
                     <div style={{ marginTop: '1rem', padding: '1rem', backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: '12px', fontSize: '0.84rem' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', color: '#cbd5e1', fontWeight: 500 }}>
                           <span>Grid: <strong style={{ color: '#22c55e' }}>{puzzle.confidence.grid}%</strong></span>
                           <span>Cages: <strong style={{ color: '#22c55e' }}>{puzzle.confidence.cages}%</strong></span>
                           <span>Operators: <strong style={{ color: (puzzle.confidence.operators || 85) > 70 ? '#22c55e' : '#fbbf24' }}>{puzzle.confidence.operators || 85}%</strong></span>
                           <span>Numbers: <strong style={{ color: (puzzle.confidence.numbers || 80) > 70 ? '#22c55e' : '#fbbf24' }}>{puzzle.confidence.numbers || 80}%</strong></span>
                        </div>
                        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', marginTop: '0.5rem', paddingTop: '0.5rem', display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#ffffff' }}>
                           <span>Overall Confidence:</span>
                           <span style={{ color: puzzle.confidence.overall > 75 ? '#22c55e' : '#fbbf24' }}>{puzzle.confidence.overall}%</span>
                        </div>
                     </div>
                   )}
                 </div>
                 
                 {/* Grid preview */}
                 <div>
                   <h4 style={{ color: 'var(--color-muted)', marginBottom: '0.75rem', fontSize: '0.95rem' }}>
                     Interactive Grid <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>(Click any label to review)</span>
                   </h4>
                   <KenKenGrid 
                     puzzle={puzzle} 
                     onPuzzleChange={setPuzzle}
                     selectedCageId={selectedCageId}
                     onSelectCage={(c) => setSelectedCageId(c ? c.id : null)}
                   />
                 </div>
               </div>

               {/* Expanded Debug & Recognition Test Panel */}
               {showDebug && (
                 <div style={{ marginTop: '2.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                   
                   {/* Recognition Test Inspector */}
                   <div style={{ padding: '1.25rem', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                     <h4 style={{ margin: '0 0 1rem 0', color: '#c084fc', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                       <Sparkles size={18} />
                       Label Recognition Test & Multi-ROI Inspection
                     </h4>
                     <div style={{ overflowX: 'auto' }}>
                       <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                         <thead>
                           <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.15)', color: '#94a3b8' }}>
                             <th style={{ padding: '6px' }}>Cage</th>
                             <th style={{ padding: '6px' }}>Original Crop</th>
                             <th style={{ padding: '6px' }}>Preprocessed</th>
                             <th style={{ padding: '6px' }}>Operator</th>
                             <th style={{ padding: '6px' }}>Selected</th>
                             <th style={{ padding: '6px' }}>Status</th>
                             <th style={{ padding: '6px' }}>Candidates (Score)</th>
                           </tr>
                         </thead>
                         <tbody>
                           {puzzle.cages.map((cage) => {
                             const rec = cage.recognition;
                             return (
                               <tr key={cage.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                 <td style={{ padding: '6px', fontWeight: 600 }}>#{cage.id} ({cage.cells.length}c)</td>
                                 <td style={{ padding: '6px' }}>
                                   {rec?.originalCropDataUrl ? (
                                     <img src={rec.originalCropDataUrl} alt="crop" style={{ height: '24px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.2)' }} />
                                   ) : '—'}
                                 </td>
                                 <td style={{ padding: '6px' }}>
                                   {rec?.roiDataUrl ? (
                                     <img src={rec.roiDataUrl} alt="bin" style={{ height: '24px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.2)' }} />
                                   ) : '—'}
                                 </td>
                                 <td style={{ padding: '6px' }}>
                                   {rec?.operatorRoiDataUrl ? (
                                     <img src={rec.operatorRoiDataUrl} alt="op" style={{ height: '20px', borderRadius: '3px', background: '#000' }} />
                                   ) : '—'}
                                 </td>
                                 <td style={{ padding: '6px', fontWeight: 700, color: '#38bdf8' }}>
                                   {cage.operation !== 'none' ? (cage.operation === '*' ? '×' : cage.operation === '/' ? '÷' : cage.operation) : ''}
                                   {cage.target !== null ? cage.target : '?'}
                                 </td>
                                 <td style={{ padding: '6px' }}>
                                   <span style={{
                                     padding: '2px 6px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600,
                                     backgroundColor: rec?.status === 'CONFIRMED' ? 'rgba(34,197,94,0.2)' : rec?.status === 'LIKELY' ? 'rgba(56,189,248,0.2)' : 'rgba(245,158,11,0.2)',
                                     color: rec?.status === 'CONFIRMED' ? '#4ade80' : rec?.status === 'LIKELY' ? '#38bdf8' : '#fbbf24'
                                   }}>
                                     {rec?.status || (cage.manuallyEdited ? 'MANUAL' : 'UNCERTAIN')}
                                   </span>
                                 </td>
                                 <td style={{ padding: '6px', color: '#94a3b8' }}>
                                   {rec?.candidates && rec.candidates.length > 0 ? (
                                     rec.candidates.map(c => `${c.operation !== 'none' ? (c.operation === '*' ? '×' : c.operation === '/' ? '÷' : c.operation) : ''}${c.target} (${c.score}%)`).join(', ')
                                   ) : (
                                     '—'
                                   )}
                                 </td>
                               </tr>
                             );
                           })}
                         </tbody>
                       </table>
                     </div>
                   </div>

                   {/* Canonical Puzzle JSON */}
                   <div style={{ padding: '1.25rem', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                     <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                       <h4 style={{ margin: 0, color: '#c084fc', fontSize: '1rem' }}>Canonical Puzzle JSON</h4>
                       <button
                         onClick={copyPuzzleJson}
                         style={{
                           display: 'flex', alignItems: 'center', gap: '0.4rem',
                           background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
                           color: '#ffffff', padding: '0.35rem 0.75rem', borderRadius: '6px', cursor: 'pointer',
                           fontSize: '0.8rem', fontWeight: 600
                         }}
                       >
                         {copiedJson ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
                         {copiedJson ? 'Copied!' : 'Copy Puzzle JSON'}
                       </button>
                     </div>
                     <pre style={{
                       margin: 0, padding: '1rem', backgroundColor: '#090a10',
                       borderRadius: '8px', overflowX: 'auto', fontSize: '0.8rem',
                       color: '#38bdf8', maxHeight: '240px'
                     }}>
                       {JSON.stringify(puzzle, null, 2)}
                     </pre>
                   </div>
                 </div>
               )}

               {/* Action Buttons */}
               <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem' }}>
                  <button 
                    onClick={() => setView('upload')} 
                    style={{ padding: '0.85rem 1.75rem', borderRadius: '12px', backgroundColor: 'rgba(255,255,255,0.08)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Cancel
                  </button>
                  
                  <button 
                    onClick={handleSolve} 
                    disabled={!validation.valid}
                    title={!validation.valid ? "Resolve incomplete cage targets before solving" : undefined}
                    style={{ 
                      padding: '0.85rem 2.25rem', borderRadius: '12px', 
                      backgroundColor: validation.valid ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)', 
                      color: validation.valid ? '#ffffff' : '#64748b',
                      display: 'flex', gap: '0.5rem', alignItems: 'center', fontWeight: 'bold', 
                      border: 'none', cursor: validation.valid ? 'pointer' : 'not-allowed', 
                      boxShadow: validation.valid ? '0 8px 20px rgba(139, 92, 246, 0.35)' : 'none',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {validation.valid ? (
                      <>
                        Looks Correct - Solve
                        <ArrowRight size={18} />
                      </>
                    ) : (
                      <>
                        Fix {validation.summary.incompleteCagesCount} Issue(s) to Solve
                        <AlertTriangle size={18} />
                      </>
                    )}
                  </button>
               </div>
             </div>
          </div>
        )}

        {/* 4. SOLVER RESULT VIEW */}
        {view === 'solver' && solverResult && puzzle && (
           <div className="solver-view glass" style={{ padding: '2.5rem', borderRadius: '24px' }}>
              
              {/* State A: SOLVED */}
              {solverResult.status === 'solved' && (
                <div>
                  <h2 style={{ marginTop: 0, textAlign: 'center', fontSize: '2.1rem', fontWeight: 800, color: '#4ade80', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <CheckCircle2 size={32} />
                    Solution Found!
                  </h2>
                  <p style={{ textAlign: 'center', color: 'var(--color-muted)', marginBottom: '2rem' }}>
                    Unique mathematical solution confirmed for the {puzzle.size}×{puzzle.size} puzzle.
                  </p>
                  
                  <div style={{ margin: '0 auto', maxWidth: '480px' }}>
                    <KenKenGrid puzzle={puzzle} solution={solverResult.solutions[0]} />
                  </div>
                </div>
              )}

              {/* State B: MULTIPLE SOLUTIONS */}
              {solverResult.status === 'multiple_solutions' && (
                <div>
                  <h2 style={{ marginTop: 0, textAlign: 'center', fontSize: '2rem', fontWeight: 800, color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <CheckCircle2 size={30} />
                    Multiple Solutions Found ({solverResult.solutions.length})
                  </h2>
                  <p style={{ textAlign: 'center', color: 'var(--color-muted)', marginBottom: '1.5rem' }}>
                    This puzzle configuration has multiple valid solutions.
                  </p>

                  <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
                    {solverResult.solutions.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => setActiveSolutionIdx(idx)}
                        style={{
                          padding: '0.5rem 1rem',
                          borderRadius: '8px',
                          border: activeSolutionIdx === idx ? '2px solid #8b5cf6' : '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: activeSolutionIdx === idx ? 'rgba(139, 92, 246, 0.3)' : 'rgba(255,255,255,0.05)',
                          color: '#ffffff',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        Solution #{idx + 1}
                      </button>
                    ))}
                  </div>
                  
                  <div style={{ margin: '0 auto', maxWidth: '480px' }}>
                    <KenKenGrid puzzle={puzzle} solution={solverResult.solutions[activeSolutionIdx]} />
                  </div>
                </div>
              )}

              {/* State C: NO SOLUTION / CONTRADICTION */}
              {solverResult.status === 'no_solution' && (
                <div style={{ textAlign: 'center' }}>
                  <h2 style={{ marginTop: 0, fontSize: '2.1rem', fontWeight: 800, color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={32} />
                    No Valid Solution
                  </h2>
                  <p style={{ color: '#cbd5e1', fontSize: '1.05rem', marginBottom: '2rem' }}>
                    The puzzle data currently entered is mathematically inconsistent.
                  </p>

                  {solverResult.diagnostic && (
                    <div style={{
                      maxWidth: '520px', margin: '0 auto 2rem auto', textAlign: 'left',
                      backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)',
                      borderRadius: '16px', padding: '1.5rem'
                    }}>
                      <h4 style={{ margin: '0 0 0.75rem 0', color: '#fca5a5', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <AlertTriangle size={18} />
                        Diagnostic Analysis
                      </h4>
                      
                      {solverResult.diagnostic.conflictingCage && (
                        <div style={{ marginBottom: '0.75rem', padding: '0.75rem', backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: '8px', fontSize: '0.9rem' }}>
                          <div><strong>Conflicting Cage:</strong> #{solverResult.diagnostic.conflictingCage.id}</div>
                          <div><strong>Target:</strong> {solverResult.diagnostic.conflictingCage.operation !== 'none' ? solverResult.diagnostic.conflictingCage.operation : ''}{solverResult.diagnostic.conflictingCage.target}</div>
                          <div><strong>Cells:</strong> {solverResult.diagnostic.conflictingCage.cells.map(c => `R${c.r + 1}C${c.c + 1}`).join(', ')}</div>
                        </div>
                      )}

                      <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.92rem', color: '#e2e8f0' }}>
                        <strong>Reason:</strong> {solverResult.diagnostic.reason}
                      </p>
                      {solverResult.diagnostic.suggestedAction && (
                        <p style={{ margin: 0, fontSize: '0.88rem', color: '#94a3b8' }}>
                          <strong>Suggestion:</strong> {solverResult.diagnostic.suggestedAction}
                        </p>
                      )}
                    </div>
                  )}

                  <div style={{ margin: '0 auto', maxWidth: '480px', opacity: 0.85 }}>
                    <KenKenGrid puzzle={puzzle} />
                  </div>
                </div>
              )}

              {/* State D: INCOMPLETE */}
              {solverResult.status === 'incomplete' && (
                <div style={{ textAlign: 'center' }}>
                  <h2 style={{ marginTop: 0, fontSize: '2rem', fontWeight: 800, color: '#fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <AlertTriangle size={32} />
                    Puzzle Information Incomplete
                  </h2>
                  <p style={{ color: '#cbd5e1', fontSize: '1.05rem', marginBottom: '2rem' }}>
                    Please complete all highlighted cage labels before solving.
                  </p>
                </div>
              )}

              {/* State E: SOLVER ERROR */}
              {solverResult.status === 'error' && (
                <div style={{ textAlign: 'center' }}>
                  <h2 style={{ marginTop: 0, fontSize: '2rem', fontWeight: 800, color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={32} />
                    Solver Error
                  </h2>
                  <p style={{ color: '#cbd5e1', fontSize: '1.05rem', marginBottom: '1.5rem' }}>
                    {solverResult.error || "An unexpected error occurred during solving."}
                  </p>
                </div>
              )}
              
              {/* Solver Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', marginTop: '2.5rem' }}>
                <button 
                  onClick={() => setView('verification')} 
                  style={{ padding: '0.85rem 1.75rem', borderRadius: '12px', backgroundColor: 'rgba(255,255,255,0.08)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  <RotateCcw size={18} />
                  Back to Verification
                </button>
                <button 
                  onClick={() => setView('upload')} 
                  style={{ padding: '0.85rem 2rem', borderRadius: '12px', backgroundColor: 'var(--color-primary)', color: '#ffffff', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '1rem', boxShadow: '0 8px 20px rgba(139, 92, 246, 0.35)' }}
                >
                  Solve Another Puzzle
                </button>
              </div>
           </div>
        )}

      </main>

      {/* VALIDATION CHECKLIST MODAL */}
      {showValidationModal && validation && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.8)', backdropFilter: 'blur(5px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center',
          zIndex: 1000
        }}>
          <div className="glass" style={{
            backgroundColor: '#11131c', border: '1px solid rgba(255, 255, 255, 0.15)',
            borderRadius: '20px', padding: '2rem', width: '90%', maxWidth: '480px',
            boxShadow: '0 25px 50px rgba(0,0,0,0.6)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.3rem', color: '#ffffff', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ListChecks size={22} color="#8b5cf6" />
                Puzzle Validation
              </h3>
              <button 
                onClick={() => setShowValidationModal(false)} 
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
              >
                <X size={22} />
              </button>
            </div>

            {/* Checklist items */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginBottom: '1.75rem' }}>
              {validation.summary.checklist.map((item, idx) => (
                <div key={idx} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '0.65rem 0.9rem', backgroundColor: 'rgba(255,255,255,0.03)',
                  borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)'
                }}>
                  <span style={{ fontSize: '0.95rem', color: '#e2e8f0', fontWeight: 500 }}>
                    {item.label}
                  </span>
                  {item.passed ? (
                    <span style={{ color: '#22c55e', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.85rem', fontWeight: 600 }}>
                      <Check size={16} /> Passed
                    </span>
                  ) : (
                    <span style={{ color: '#f87171', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.85rem', fontWeight: 600 }}>
                      <X size={16} /> Failed
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Error details if any */}
            {!validation.valid && (
              <div style={{
                maxHeight: '150px', overflowY: 'auto', padding: '0.75rem',
                backgroundColor: 'rgba(239, 68, 68, 0.08)', borderRadius: '8px',
                border: '1px solid rgba(239, 68, 68, 0.25)', marginBottom: '1.5rem',
                fontSize: '0.85rem', color: '#fca5a5'
              }}>
                <div style={{ fontWeight: 700, marginBottom: '0.35rem' }}>Action Items:</div>
                <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
                  {validation.errors.map((e, idx) => (
                    <li key={idx} style={{ marginBottom: '3px' }}>{e.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <button
              onClick={() => setShowValidationModal(false)}
              style={{
                width: '100%', padding: '0.8rem', borderRadius: '10px',
                backgroundColor: validation.valid ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)',
                color: '#ffffff', fontWeight: 600, border: 'none', cursor: 'pointer'
              }}
            >
              {validation.valid ? 'Ready to Solve!' : 'Got It, I will Fix Labels'}
            </button>
          </div>
        </div>
      )}
      
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

export default App;
