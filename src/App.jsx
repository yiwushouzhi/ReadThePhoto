import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Check, ChevronLeft, Copy, Download, ImagePlus,
  Minus, NotebookPen, Plus, RotateCcw, RotateCw, Star,
  Send, Share2, X, MessageCircle, MoreHorizontal, Trash2, Wifi, WifiOff
} from 'lucide-react';
import { fetchThemes, pushThemes, isOnline } from './sync.js';

const STORAGE_KEY = 'guanpian.v1';
const MAX_STARS = 5;

const defaultThemes = [
  {
    id: 'mountain', title: '山野来信', subtitle: '在海拔四千米，收集风的形状',
    note: '风穿过垭口的时候，经幡响得像一封被拆开的信。\n\n下次再来，要带上那本没读完的书。',
    noteUpdated: '11月28日', date: '2026.11', lastViewedIdx: -1,
    photos: [
      { id: 'm1', orientation: 'landscape', src: 'https://picsum.photos/seed/guanpian-m1/800/600', score: 0 },
      { id: 'm2', orientation: 'portrait', src: 'https://picsum.photos/seed/guanpian-m2/600/800', score: 0 },
      { id: 'm3', orientation: 'landscape', src: 'https://picsum.photos/seed/guanpian-m3/800/600', score: 0 },
      { id: 'm4', orientation: 'portrait', src: 'https://picsum.photos/seed/guanpian-m4/600/800', score: 0 },
    ],
  },
  {
    id: 'city', title: '城市切片', subtitle: '霓虹熄灭前，路过一千种生活',
    note: '雨把街道变成了另一座城市。红色招牌落在积水里，行人踩着碎光回家。',
    noteUpdated: '10月19日', date: '2026.10', lastViewedIdx: -1,
    photos: [
      { id: 'c1', orientation: 'portrait', src: 'https://picsum.photos/seed/guanpian-c1/600/800', score: 0 },
      { id: 'c2', orientation: 'landscape', src: 'https://picsum.photos/seed/guanpian-c2/800/600', score: 0 },
      { id: 'c3', orientation: 'portrait', src: 'https://picsum.photos/seed/guanpian-c3/600/800', score: 0 },
    ],
  },
];

const palette = ['#9a4f3c', '#335c5a', '#526c86', '#9a7b38', '#6c554c'];
const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

function loadThemes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch { /* ignore */ }
  return defaultThemes;
}

// Polyfill file blob URLs (localStorage can't store blob URLs).
// For imported images, store data URLs so they persist across reloads.
async function fileToPhoto(file) {
  const readData = (f) => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(f);
  });
  const src = await readData(file);
  const img = new Image();
  return new Promise((resolve) => {
    img.onload = () => resolve({
      id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      src: src || URL.createObjectURL(file),
      orientation: img.naturalWidth > img.naturalHeight ? 'landscape' : 'portrait',
      score: 0,
    });
    img.onerror = () => resolve({ id: `p-${Date.now()}`, src, orientation: 'portrait', score: 0 });
    img.src = src || '';
  });
}

export default function App() {
  const [themes, setThemes] = useState(() => loadThemes());
  const [viewerId, setViewerId] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [zoomMap, setZoomMap] = useState({});
  const [noteOpen, setNoteOpen] = useState(false);
  const [libraryNoteId, setLibraryNoteId] = useState(null);
  const [noteMode, setNoteMode] = useState('view');
  const [shareId, setShareId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [color, setColor] = useState(palette[0]);
  const [draftPhotos, setDraftPhotos] = useState([]);
  const [importTarget, setImportTarget] = useState(null);
  const [toast, setToast] = useState('');

  const [serverOnline, setServerOnline] = useState(false);
  const [lastServerUpdate, setLastServerUpdate] = useState(0);

  const importRef = useRef(null);
  const createRef = useRef(null);
  const scrollRef = useRef(null);
  const pinchRef = useRef(null);
  const lastTap = useRef({});
  const pushTimer = useRef(null);
  const localUpdatedAtRef = useRef(Date.now());
  const bootDoneRef = useRef(false);

  const theme = themes.find(t => t.id === viewerId);
  const photo = theme?.photos[currentIdx];
  const scale = photo ? zoomMap[photo.id] || 1 : 1;
  const libTheme = themes.find(t => t.id === libraryNoteId);
  const shareTheme = themes.find(t => t.id === shareId);

  // Persist to localStorage
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(themes)); }
    catch { /* quota exceeded or disabled */ }
  }, [themes]);

  // Cross-tab sync via localStorage
  useEffect(() => {
    const handler = (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try { setThemes(JSON.parse(e.newValue)); } catch { /* ignore */ }
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, []);

  // === Backend sync: boot pull ===
  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      try {
        const data = await fetchThemes();
        if (cancelled) return;
        const localUpdatedAt = parseInt(localStorage.getItem('guanpian.v1.ts') || '0', 10);
        if (data.themes?.length && data.updatedAt >= localUpdatedAt) {
          setThemes(data.themes);
          setLastServerUpdate(data.updatedAt);
          localStorage.setItem('guanpian.v1.ts', String(data.updatedAt));
        }
        setServerOnline(true);
      } catch {
        setServerOnline(false);
      } finally {
        bootDoneRef.current = true;
      }
    };
    boot();
    return () => { cancelled = true; bootDoneRef.current = true; };
  }, []);

  // === Push to backend (debounced, conflict-aware) ===
  useEffect(() => {
    // Skip pushes triggered by initial boot — boot pull already determined the right state
    if (!bootDoneRef.current) return;
    localUpdatedAtRef.current = Date.now();
    localStorage.setItem('guanpian.v1.ts', String(localUpdatedAtRef.current));
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(async () => {
      try {
        const res = await pushThemes(themes, localUpdatedAtRef.current);
        setServerOnline(true);
        setLastServerUpdate(res.updatedAt);
        if (res.action === 'rejected' && res.themes) {
          setThemes(res.themes);
          localStorage.setItem('guanpian.v1.ts', String(res.updatedAt));
        }
      } catch {
        setServerOnline(false);
      }
    }, 1500);
    return () => { if (pushTimer.current) clearTimeout(pushTimer.current); };
  }, [themes]);

  // === Periodic pull + visibility pull ===
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const data = await fetchThemes();
        if (cancelled) return;
        setServerOnline(true);
        if (data.updatedAt > lastServerUpdate) {
          setThemes(data.themes);
          setLastServerUpdate(data.updatedAt);
          localStorage.setItem('guanpian.v1.ts', String(data.updatedAt));
        }
      } catch {
        setServerOnline(false);
      }
    };
    const interval = setInterval(poll, 30000);
    const onVisible = () => { if (document.visibilityState === 'visible') poll(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [lastServerUpdate]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  // Scroll to currentIdx when viewer opens or note opens
  useEffect(() => {
    if (!viewerId || !scrollRef.current) return;
    const el = scrollRef.current;
    const target = currentIdx * el.clientHeight;
    requestAnimationFrame(() => el.scrollTo({ top: target, behavior: 'auto' }));
  }, [viewerId]);

  useEffect(() => {
    if (!viewerId || !scrollRef.current) return;
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      el.scrollTo({ top: currentIdx * el.clientHeight, behavior: 'auto' });
    });
  }, [currentIdx, noteOpen]);

  const notify = (msg) => { setToast(''); requestAnimationFrame(() => setToast(msg)); };

  const updateTheme = (id, fn) =>
    setThemes(items => items.map(t => t.id === id ? fn(t) : t));

  const updateNote = (id, note) =>
    updateTheme(id, t => ({ ...t, note, noteUpdated: '刚刚' }));

  const handleImport = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || !importTarget) return;
    const photos = await Promise.all(files.map(fileToPhoto));
    updateTheme(importTarget, t => ({ ...t, photos: [...t.photos, ...photos] }));
    notify(`已导入 ${photos.length} 张照片`);
  };

  const handleDraft = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const photos = await Promise.all(files.map(fileToPhoto));
    setDraftPhotos(items => [...items, ...photos]);
  };

  const createTheme = () => {
    const newTheme = {
      id: `theme-${Date.now()}`,
      title: title.trim() || '未命名主题',
      subtitle: draftPhotos.length ? '一段新故事，正在显影' : '导入照片，开始一段新故事',
      date: new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit' }).replace(/\//g, '.'),
      note: '', noteUpdated: '', photos: draftPhotos, lastViewedIdx: -1,
    };
    setThemes(items => [newTheme, ...items]);
    setCreateOpen(false);
    setDraftPhotos([]);
    notify(`主题「${newTheme.title}」已创建`);
  };

  const deleteTheme = (id) => {
    setThemes(items => items.filter(t => t.id !== id));
    notify('主题已删除');
  };

  const openViewer = (id) => {
    const t = themes.find(x => x.id === id);
    if (!t?.photos.length) {
      notify('先为这个主题导入照片');
      setImportTarget(id);
      importRef.current?.click();
      return;
    }
    const resumeIdx = clamp(t.lastViewedIdx || 0, 0, t.photos.length - 1);
    setCurrentIdx(resumeIdx);
    setZoomMap({});
    setNoteOpen(false);
    setViewerId(id);
  };

  // Save viewing progress when currentIdx changes in viewer
  useEffect(() => {
    if (!viewerId || !theme?.photos.length) return;
    updateTheme(viewerId, t => ({ ...t, lastViewedIdx: currentIdx }));
  }, [currentIdx, viewerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const setZoom = (pid, v) =>
    setZoomMap(items => ({ ...items, [pid]: clamp(v, 1, 4) }));

  const resetZoom = (pid = photo?.id) => {
    if (!pid) return;
    setZoom(pid, 1);
    notify('双击复位 · 100%');
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el?.clientHeight) return;
    const idx = clamp(Math.round(el.scrollTop / el.clientHeight), 0, (theme?.photos.length || 1) - 1);
    setCurrentIdx(i => i === idx ? i : idx);
  };

  const scrollTo = (i) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: i * el.clientHeight, behavior: 'smooth' });
    setCurrentIdx(i);
  };

  const toggleOrientation = () => {
    if (!theme || !photo) return;
    const idx = currentIdx;
    const curId = photo.id;
    updateTheme(theme.id, t => ({
      ...t,
      photos: t.photos.map((p, i) => i === idx
        ? { ...p, orientation: p.orientation === 'portrait' ? 'landscape' : 'portrait' }
        : p),
    }));
    resetZoom(curId);
  };

  const setScore = (score) => {
    if (!theme || !photo) return;
    const idx = currentIdx;
    updateTheme(theme.id, t => ({
      ...t,
      photos: t.photos.map((p, i) => i === idx ? { ...p, score } : p),
    }));
  };

  const handleTouchStart = (e, p) => {
    if (e.touches.length === 1 && (zoomMap[p.id] || 1) > 1) {
      const now = Date.now();
      const last = lastTap.current[p.id] || 0;
      if (now - last < 300) { resetZoom(p.id); lastTap.current[p.id] = 0; }
      else lastTap.current[p.id] = now;
    }
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      pinchRef.current = {
        photoId: p.id,
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        scale: zoomMap[p.id] || 1,
      };
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length !== 2 || !pinchRef.current) return;
    e.preventDefault();
    const [a, b] = e.touches;
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    setZoom(pinchRef.current.photoId, pinchRef.current.scale * (d / pinchRef.current.dist));
  };

  const noteText = (t) => `${t.title}\n${t.subtitle}\n\n${t.note || '这个主题还没有笔记。'}\n\n—— 来自「观片」`;

  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
  };

  const exportNote = (t) => {
    const blob = new Blob([noteText(t)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${t.title}-主题笔记.txt`;
    a.click(); URL.revokeObjectURL(url);
    notify('笔记已导出为 TXT');
  };

  const shareNote = async (channel) => {
    if (!shareTheme) return;
    if (channel === '系统分享' && navigator.share) {
      try { await navigator.share({ title: `${shareTheme.title}`, text: noteText(shareTheme) }); }
      catch { /* user abort */ }
      setShareId(null);
      return;
    }
    await copyText(noteText(shareTheme));
    setShareId(null);
    notify(channel === '复制' ? '已复制' : `已复制，可粘贴到${channel}`);
  };

  // Progress helpers
  const getProgress = (t) => {
    const total = t.photos.length;
    if (!total) return { viewed: 0, total: 0, ratio: 0 };
    const viewed = Math.min(total, Math.max((t.lastViewedIdx ?? -1) + 1, 0));
    return { viewed, total, ratio: viewed / total };
  };

  const getAvgScore = (t) => {
    const rated = t.photos.filter(p => (p.score || 0) > 0);
    if (!rated.length) return null;
    const sum = rated.reduce((s, p) => s + (p.score || 0), 0);
    return (sum / rated.length).toFixed(1);
  };

  // ===== RENDER =====
  return (
    <div className="app">
      {/* ===== LIBRARY ===== */}
      {!viewerId && (
        <section className="library">
          <header className="library-header">
            <div className="brand">
              <span className="brand-seal">观</span>
              <div><strong>观片</strong><small>READ THE PHOTO</small></div>
            </div>
            <div className="header-actions">
              <span className={`sync-dot ${serverOnline ? 'online' : 'offline'}`} title={serverOnline ? '已连接 · 多设备同步中' : '离线 · 本地存储'}>
                {serverOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
              </span>
              <button className="round-btn" onClick={() => { setCreateOpen(true); setTitle(''); setColor(palette[0]); setDraftPhotos([]); }}>
                <Plus size={20} />
              </button>
            </div>
          </header>
          <div className="library-scroll">
            <div className="intro">
              <span className="intro-kicker">MY PHOTO JOURNAL</span>
              <h1>照片有序，<br /><em>故事有声。</em></h1>
              <div className="intro-stats">
                <span>{String(themes.length).padStart(2, '0')} 个主题</span>
                <span>{String(themes.reduce((s, t) => s + t.photos.length, 0)).padStart(2, '0')} 张照片</span>
              </div>
            </div>
            <div className="theme-list">
              {themes.map((t, i) => {
                const prog = getProgress(t);
                const avg = getAvgScore(t);
                return (
                  <article className="theme-card" key={t.id}>
                    <div className="theme-cover" onClick={() => openViewer(t.id)}>
                      {t.photos[0] ? <img src={t.photos[0].src} alt={t.title} /> : (
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.4)', background: '#3a3833' }}>
                          <span style={{ fontFamily: 'Noto Serif SC, serif', fontSize: 80 }}>{t.title.slice(0,1)}</span>
                        </div>
                      )}
                      <div className="cover-gradient" />
                      <span className="cover-index">{String(i+1).padStart(2,'0')}</span>
                      {prog.ratio > 0 && (
                        <span className="cover-progress" style={{ '--ratio': prog.ratio }}>
                          <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.915" className="bg" /><circle cx="18" cy="18" r="15.915" className="fg" /></svg>
                          {prog.viewed}/{prog.total}
                        </span>
                      )}
                      {avg && (
                        <span className="cover-score"><Star size={12} fill="currentColor" />{avg}</span>
                      )}
                      <div className="cover-tags">
                        <button className={`cover-note ${t.note ? 'has-note' : ''}`} onClick={e => { e.stopPropagation(); setLibraryNoteId(t.id); setNoteMode('view'); }}>
                          <NotebookPen size={13} />
                        </button>
                        <button className="cover-del" onClick={e => { e.stopPropagation(); if (confirm(`删除主题「${t.title}」？此操作不可恢复`)) deleteTheme(t.id); }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <div className="cover-text">
                        <h2>{t.title}</h2>
                        <p>{t.subtitle}</p>
                      </div>
                    </div>
                    <div className="card-footer">
                      <div className="card-stats">
                        <b>{String(t.photos.length).padStart(2,'0')}</b>
                        <span>张照片
                          {prog.ratio > 0 && <small className="prog-text">· 已看 {Math.round(prog.ratio * 100)}%</small>}
                          <small>{t.date}</small>
                        </span>
                      </div>
                      <button className="import-btn" onClick={() => { setImportTarget(t.id); importRef.current?.click(); }}>
                        <ImagePlus size={14} />批量导入
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ===== VIEWER ===== */}
      {viewerId && theme && (
        <section className="viewer">
          <header className="viewer-header">
            <button className="dark-btn" onClick={() => { setViewerId(null); setZoomMap({}); setNoteOpen(false); }}>
              <ChevronLeft size={22} />
            </button>
            <div>
              <strong>{theme.title}</strong>
              <span>{String(currentIdx+1).padStart(2,'0')} / {String(theme.photos.length).padStart(2,'0')}</span>
            </div>
            <button className="dark-btn" onClick={() => { setImportTarget(theme.id); importRef.current?.click(); }}>
              <ImagePlus size={18} />
            </button>
          </header>

          <div className="viewer-stage" style={noteOpen ? { flex: '0 1 220px' } : {}}>
            <div className="viewer-scroll" ref={scrollRef} onScroll={handleScroll}
                 onTouchEnd={() => { pinchRef.current = null; }}>
              {theme.photos.map((p, idx) => {
                const pScale = zoomMap[p.id] || 1;
                return (
                  <div className="photo-slide" key={p.id}>
                    <div className={`photo-frame ${p.orientation} ${pScale > 1 ? 'is-zoomed' : ''}`}
                         onDoubleClick={() => resetZoom(p.id)}
                         onTouchStart={e => handleTouchStart(e, p)}
                         onTouchMove={handleTouchMove}
                         onWheel={e => { if (e.ctrlKey) { e.preventDefault(); setZoom(p.id, (zoomMap[p.id]||1) - e.deltaY*0.006); } }}>
                      <img src={p.src} alt={`${theme.title} ${idx+1}`} draggable={false}
                           style={{ transform: `scale(${zoomMap[p.id]||1})` }} />
                      {/* Sequence badge */}
                      <span className="photo-seq">
                        {String(idx+1).padStart(2,'0')}<small>/{String(theme.photos.length).padStart(2,'0')}</small>
                      </span>
                      {/* Score overlay — always visible */}
                      {(p.score || 0) > 0 && (
                        <span className="photo-score">
                          {Array.from({ length: MAX_STARS }).map((_, i) => (
                            <Star key={i} size={11} fill={i < p.score ? '#e0a04b' : 'none'} stroke={i < p.score ? '#e0a04b' : 'rgba(255,255,255,0.4)'} />
                          ))}
                        </span>
                      )}
                      {pScale > 1 && <span className="zoom-hint">双击复位 · {Math.round(pScale*100)}%</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="photo-progress">
              {theme.photos.map((p, idx) => (
                <button key={p.id} className={idx === currentIdx ? 'active' : ''} onClick={() => scrollTo(idx)} />
              ))}
            </div>

            {!noteOpen && (
              <button className={`photo-note-fab ${theme.note ? 'has-note' : ''}`} onClick={() => setNoteOpen(true)}>
                <NotebookPen size={16} />笔记
              </button>
            )}
          </div>

          {noteOpen && (
            <section className="viewer-note-dock">
              <div className="note-dock-header">
                <div><span className="note-dot" /><b>主题笔记</b><small>自动保存</small></div>
                <div>
                  <button onClick={() => exportNote(theme)}><Download size={16} /></button>
                  <button onClick={() => setShareId(theme.id)}><Share2 size={16} /></button>
                  <button onClick={() => setNoteOpen(false)}><X size={17} /></button>
                </div>
              </div>
              <textarea value={theme.note} onChange={e => updateNote(theme.id, e.target.value)}
                        placeholder="记录这一组照片背后的故事……" />
              <div className="note-dock-footer">
                <span>图片区域已缩小，不遮挡照片</span>
                <button onClick={() => setNoteOpen(false)}>完成</button>
              </div>
            </section>
          )}

          <footer className="viewer-toolbar">
            <button onClick={toggleOrientation}>
              {photo?.orientation === 'portrait' ? <RotateCw size={16} /> : <RotateCcw size={16} />}
              {photo?.orientation === 'portrait' ? '竖屏' : '横屏'}
            </button>

            <div className="rating-controls" onClick={e => e.stopPropagation()}>
              {Array.from({ length: MAX_STARS }).map((_, i) => (
                <button
                  key={i}
                  className={`rating-star ${(photo?.score || 0) > i ? 'on' : ''}`}
                  onClick={() => setScore((photo?.score || 0) === i + 1 ? 0 : i + 1)}
                  aria-label={`${i+1} 星`}
                >
                  <Star size={17} fill={(photo?.score || 0) > i ? '#e0a04b' : 'none'} stroke={(photo?.score || 0) > i ? '#e0a04b' : '#9a9b92'} strokeWidth={1.8} />
                </button>
              ))}
            </div>

            <div className="zoom-controls">
              <button onClick={() => setZoom(photo.id, scale - 0.25)} disabled={scale <= 1}><Minus size={16} /></button>
              <button className="zoom-value" onClick={() => resetZoom()}>{Math.round(scale*100)}<small>%</small></button>
              <button onClick={() => setZoom(photo.id, scale + 0.25)} disabled={scale >= 4}><Plus size={16} /></button>
            </div>
          </footer>
        </section>
      )}

      {/* ===== CREATE SHEET ===== */}
      {createOpen && (
        <div className="backdrop" onMouseDown={e => e.target === e.currentTarget && setCreateOpen(false)}>
          <section className="bottom-sheet">
            <div className="sheet-handle" />
            <header className="sheet-header">
              <div><span>NEW COLLECTION</span><h2>创建一个新主题</h2></div>
              <button className="sheet-close" onClick={() => setCreateOpen(false)}><X size={18} /></button>
            </header>
            <div className="field-label">主题名称</div>
            <input className="title-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="例如：周末去海边" autoFocus />
            <div className="field-label"><span>主题气质</span><small>选择一枚主题色</small></div>
            <div className="color-picker">
              {palette.map(c => (
                <button key={c} style={{ background: c }} className={color === c ? 'selected' : ''} onClick={() => setColor(c)}>
                  {color === c && <Check size={14} color="#fff" />}
                </button>
              ))}
            </div>
            <button className="batch-picker" onClick={() => createRef.current?.click()}>
              <span><ImagePlus size={20} /></span>
              <div>
                <b>{draftPhotos.length ? `已选 ${draftPhotos.length} 张照片` : '批量导入照片'}</b>
                <small>支持 JPG、PNG、HEIC 等格式（自动保存到本设备）</small>
              </div>
              <Plus size={18} />
            </button>
            <input ref={createRef} className="hidden-input" type="file" accept="image/*,.heic,.heif" multiple onChange={handleDraft} />
            <button className="primary-btn" onClick={createTheme}>创建主题 <ArrowUpRight size={16} /></button>
          </section>
        </div>
      )}

      {/* ===== LIBRARY NOTE SHEET ===== */}
      {libTheme && (
        <div className="backdrop" onMouseDown={e => e.target === e.currentTarget && setLibraryNoteId(null)}>
          <section className="bottom-sheet">
            <div className="sheet-handle" />
            <header className="note-sheet-head">
              <div>
                <span>THEME NOTE</span>
                <h2>{libTheme.title}</h2>
              </div>
              <button className="sheet-close" onClick={() => setLibraryNoteId(null)}><X size={18} /></button>
            </header>
            {noteMode === 'view' ? (
              <div className={`note-reading ${!libTheme.note ? 'empty' : ''}`} onClick={() => setNoteMode('edit')}>
                {libTheme.note
                  ? libTheme.note.split('\n').map((line, i) => <p key={i}>{line || '\u00a0'}</p>)
                  : <><NotebookPen size={24} /><p>还没有主题笔记。<br />轻点这里，写下照片背后的故事。</p></>
                }
              </div>
            ) : (
              <textarea className="note-editor" value={libTheme.note} onChange={e => updateNote(libTheme.id, e.target.value)} autoFocus />
            )}
            <div className="note-sheet-actions">
              <button onClick={() => exportNote(libTheme)}><Download size={16} />导出</button>
              <button onClick={() => setShareId(libTheme.id)}><Share2 size={16} />转发</button>
              <button className="primary-action" onClick={() => setNoteMode(m => m === 'view' ? 'edit' : 'view')}>
                {noteMode === 'view' ? <NotebookPen size={16} /> : <Check size={16} />}
                {noteMode === 'view' ? '编辑笔记' : '完成'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ===== SHARE SHEET ===== */}
      {shareTheme && (
        <div className="backdrop" onMouseDown={e => e.target === e.currentTarget && setShareId(null)}>
          <section className="bottom-sheet">
            <div className="sheet-handle" />
            <header className="sheet-header">
              <div><span>SHARE THE STORY</span><h2>转发主题笔记</h2></div>
              <button className="sheet-close" onClick={() => setShareId(null)}><X size={18} /></button>
            </header>
            <div className="share-preview">
              <NotebookPen size={18} color="#9a4f3c" />
              <div>
                <b>{shareTheme.title} · 主题笔记</b>
                <p>{shareTheme.note || '这个主题还没有笔记。'}</p>
              </div>
            </div>
            <div className="share-options">
              <button onClick={() => shareNote('微信')}><span className="share-icon wechat"><MessageCircle size={22} /></span><b>微信</b></button>
              <button onClick={() => shareNote('钉钉')}><span className="share-icon dingtalk"><Send size={21} /></span><b>钉钉</b></button>
              <button onClick={() => shareNote('系统分享')}><span className="share-icon system"><MoreHorizontal size={22} /></span><b>系统</b></button>
              <button onClick={() => shareNote('复制')}><span className="share-icon copy"><Copy size={20} /></span><b>复制</b></button>
            </div>
            <p className="share-explain">微信 / 钉钉会复制完整笔记，打开应用后粘贴即可转发</p>
          </section>
        </div>
      )}

      {toast && <div className="toast"><Check size={14} /><span>{toast}</span></div>}

      <input ref={importRef} className="hidden-input" type="file" accept="image/*,.heic,.heif" multiple onChange={handleImport} />
    </div>
  );
}
