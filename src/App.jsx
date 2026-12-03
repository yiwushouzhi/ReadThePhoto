import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Check, ChevronLeft, Copy, Download, ImagePlus, Loader2,
  Minus, NotebookPen, Plus, RotateCcw, RotateCw, Star, Send, Share2,
  Trash2, Wifi, WifiOff, X, MessageCircle, MoreHorizontal, Images
} from 'lucide-react';

const STORE_KEY = 'guanpian.v1';
const TS_KEY = 'guanpian.v1.ts';
const MAX_STARS = 5;
const PALETTE = ['#9a4f3c', '#335c5a', '#526c86', '#9a7b38', '#5d4a63'];
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const uid = () => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const img = (seed, w, h) => `https://picsum.photos/seed/${seed}/${w}/${h}`;

const DEFAULT_THEMES = [
  {
    id: 'mountain', title: '山野来信', subtitle: '在海拔四千米，收集风的形状',
    note: '风穿过垭口的时候，经幡响得像一封被拆开的信。\n\n下次再来，要带上那本没读完的书。',
    noteUpdated: '11月28日', date: '2026.11', color: '#9a4f3c', lastViewedIdx: 0,
    photos: [
      { id: 'm1', src: img('guanpian-m1', 1200, 900), orientation: 'landscape', score: 4 },
      { id: 'm2', src: img('guanpian-m2', 900, 1200), orientation: 'portrait', score: 0 },
      { id: 'm3', src: img('guanpian-m3', 1200, 900), orientation: 'landscape', score: 5 },
      { id: 'm4', src: img('guanpian-m4', 900, 1200), orientation: 'portrait', score: 0 },
    ],
  },
  {
    id: 'city', title: '城市切片', subtitle: '霓虹熄灭前，路过一千种生活',
    note: '雨把街道变成了另一座城市。红色招牌落在积水里，行人踩着碎光回家。',
    noteUpdated: '10月19日', date: '2026.10', color: '#335c5a', lastViewedIdx: 0,
    photos: [
      { id: 'c1', src: img('guanpian-c1', 900, 1200), orientation: 'portrait', score: 0 },
      { id: 'c2', src: img('guanpian-c2', 1200, 900), orientation: 'landscape', score: 0 },
      { id: 'c3', src: img('guanpian-c3', 900, 1200), orientation: 'portrait', score: 0 },
    ],
  },
];

async function api(path, options) {
  const res = await fetch(path, { cache: 'no-store', ...options });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function readLocal() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : null;
  } catch {
    return null;
  }
}

// Compress imported image to a reasonable size so it can sync between devices.
function fileToPhoto(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const image = new Image();
      image.onload = () => {
        try {
          const max = 1600;
          const ratio = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
          const w = Math.round(image.naturalWidth * ratio);
          const h = Math.round(image.naturalHeight * ratio);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(image, 0, 0, w, h);
          const src = canvas.toDataURL('image/jpeg', 0.84);
          resolve({ id: uid(), src, orientation: w >= h ? 'landscape' : 'portrait', score: 0 });
        } catch {
          resolve({ id: uid(), src: dataUrl, orientation: 'portrait', score: 0 });
        }
      };
      image.onerror = () => resolve({ id: uid(), src: dataUrl, orientation: 'portrait', score: 0 });
      image.src = dataUrl;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [themes, setThemes] = useState(() => readLocal() || DEFAULT_THEMES);
  const [online, setOnline] = useState(false);
  const [booting, setBooting] = useState(true);

  const [viewerId, setViewerId] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [zoomMap, setZoomMap] = useState({});
  const [noteOpen, setNoteOpen] = useState(false);

  const [noteSheetId, setNoteSheetId] = useState(null);
  const [noteMode, setNoteMode] = useState('view');
  const [shareId, setShareId] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [color, setColor] = useState(PALETTE[0]);
  const [draftPhotos, setDraftPhotos] = useState([]);

  const [toast, setToast] = useState('');

  const themesRef = useRef(themes);
  const localTs = useRef(0);
  const fileInputRef = useRef(null);
  const draftInputRef = useRef(null);
  const importTargetRef = useRef(null);
  const scrollRef = useRef(null);
  const pinchRef = useRef(null);
  const lastTapRef = useRef({});
  const fullPushTimer = useRef(null);
  const lastLocalChange = useRef(0);
  const serverTs = useRef(0);
  const bootDone = useRef(false);

  themesRef.current = themes;

  const theme = themes.find((t) => t.id === viewerId);
  const photo = theme?.photos[currentIdx];
  const scale = photo ? zoomMap[photo.id] || 1 : 1;
  const noteSheetTheme = themes.find((t) => t.id === noteSheetId);
  const shareTheme = themes.find((t) => t.id === shareId);

  const notify = useCallback((msg) => {
    setToast('');
    requestAnimationFrame(() => setToast(msg));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  const cacheLocal = (data) => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      localStorage.setItem(TS_KEY, String(Date.now()));
    } catch {
      /* storage quota */
    }
  };

  const adopt = (data) => {
    themesRef.current = data;
    setThemes(data);
    cacheLocal(data);
  };

  // ---------- sync ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api('/api/themes');
        if (cancelled) return;
        serverTs.current = data.updatedAt || 0;
        const hasServer = Array.isArray(data.themes) && data.themes.length > 0;
        const local = readLocal();
        if (hasServer) {
          adopt(data.themes);
        } else {
          // fresh server: seed with this device's data (or the demo set)
          const seed = local || DEFAULT_THEMES;
          localTs.current = Date.now();
          const res = await api('/api/themes', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ themes: seed, updatedAt: localTs.current }),
          });
          serverTs.current = res.updatedAt || localTs.current;
          adopt(seed);
        }
        setOnline(true);
      } catch {
        if (!cancelled) setOnline(false);
      } finally {
        if (!cancelled) {
          bootDone.current = true;
          setBooting(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const scheduleFullPush = useCallback((data) => {
    localTs.current = Date.now();
    lastLocalChange.current = Date.now();
    cacheLocal(data);
    if (fullPushTimer.current) clearTimeout(fullPushTimer.current);
    fullPushTimer.current = setTimeout(async () => {
      try {
        const res = await api('/api/themes', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ themes: data, updatedAt: localTs.current }),
        });
        serverTs.current = res.updatedAt;
        setOnline(true);
        if (res.action === 'rejected' && res.themes) adopt(res.themes);
      } catch {
        setOnline(false);
      }
    }, 1200);
  }, []);

  const mutateTheme = useCallback((id, updater, patchFields) => {
    const next = themesRef.current.map((t) => (t.id === id ? updater(t) : t));
    themesRef.current = next;
    setThemes(next);
    lastLocalChange.current = Date.now();
    cacheLocal(next);

    const updated = next.find((t) => t.id === id);
    if (!updated) return;

    if (patchFields) {
      const partial = {};
      patchFields.forEach((k) => { partial[k] = updated[k]; });
      api(`/api/themes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partial),
      }).then((res) => {
        serverTs.current = res.updatedAt || serverTs.current;
        setOnline(true);
      }).catch(() => setOnline(false));
    } else {
      scheduleFullPush(next);
    }
  }, [scheduleFullPush]);

  // poll for changes from other devices
  useEffect(() => {
    const pull = async () => {
      try {
        const data = await api('/api/themes');
        setOnline(true);
        if (!data.updatedAt || data.updatedAt <= serverTs.current) return;
        if (Date.now() - lastLocalChange.current < 4000) return;
        serverTs.current = data.updatedAt;
        if (Array.isArray(data.themes) && data.themes.length) adopt(data.themes);
      } catch {
        setOnline(false);
      }
    };
    const timer = setInterval(pull, 20000);
    const onVisible = () => { if (document.visibilityState === 'visible') pull(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // ---------- importing ----------
  const startImport = (themeId) => {
    importTargetRef.current = themeId;
    fileInputRef.current?.click();
  };

  const onImportFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const target = importTargetRef.current;
    if (!files.length || !target) return;
    notify(`正在处理 ${files.length} 张照片…`);
    const photos = (await Promise.all(files.map(fileToPhoto))).filter(Boolean);
    mutateTheme(target, (t) => ({ ...t, photos: [...t.photos, ...photos] }), ['photos']);
    notify(`已导入 ${photos.length} 张照片`);
  };

  const onDraftFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const photos = (await Promise.all(files.map(fileToPhoto))).filter(Boolean);
    setDraftPhotos((prev) => [...prev, ...photos]);
  };

  // ---------- theme actions ----------
  const createTheme = () => {
    const newTheme = {
      id: `theme-${Date.now().toString(36)}`,
      title: title.trim() || '未命名主题',
      subtitle: draftPhotos.length ? '一组新的照片故事' : '导入照片，开始一段新故事',
      note: '',
      noteUpdated: '',
      date: new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit' }).replace(/\//g, '.'),
      color,
      lastViewedIdx: 0,
      photos: draftPhotos,
    };
    const next = [newTheme, ...themesRef.current];
    themesRef.current = next;
    setThemes(next);
    scheduleFullPush(next);
    setCreateOpen(false);
    setTitle('');
    setDraftPhotos([]);
    notify(`主题「${newTheme.title}」已创建`);
  };

  const deleteTheme = (id) => {
    const target = themesRef.current.find((t) => t.id === id);
    if (!target) return;
    if (!window.confirm(`删除主题「${target.title}」？此操作不可恢复`)) return;
    const next = themesRef.current.filter((t) => t.id !== id);
    themesRef.current = next;
    setThemes(next);
    scheduleFullPush(next);
    if (viewerId === id) setViewerId(null);
    notify('主题已删除');
  };

  const openViewer = (id) => {
    const t = themesRef.current.find((x) => x.id === id);
    if (!t) return;
    if (!t.photos.length) {
      notify('先为这个主题导入照片');
      startImport(id);
      return;
    }
    const idx = clamp(t.lastViewedIdx || 0, 0, t.photos.length - 1);
    setCurrentIdx(idx);
    setZoomMap({});
    setNoteOpen(false);
    setViewerId(id);
  };

  useEffect(() => {
    if (!viewerId || !scrollRef.current) return;
    const el = scrollRef.current;
    requestAnimationFrame(() => el.scrollTo({ top: currentIdx * el.clientHeight }));
  }, [viewerId]);

  useEffect(() => {
    if (!noteOpen || !scrollRef.current) return;
    const el = scrollRef.current;
    requestAnimationFrame(() => el.scrollTo({ top: currentIdx * el.clientHeight }));
  }, [noteOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveProgress = (idx) => {
    if (!viewerId) return;
    mutateTheme(viewerId, (t) => ({ ...t, lastViewedIdx: idx }), ['lastViewedIdx']);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el?.clientHeight) return;
    const idx = clamp(Math.round(el.scrollTop / el.clientHeight), 0, (theme?.photos.length || 1) - 1);
    if (idx !== currentIdx) {
      setCurrentIdx(idx);
      saveProgress(idx);
    }
  };

  const scrollToIdx = (idx) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: idx * el.clientHeight, behavior: 'smooth' });
    setCurrentIdx(idx);
    saveProgress(idx);
  };

  const setZoom = (pid, value) => {
    setZoomMap((prev) => ({ ...prev, [pid]: clamp(value, 1, 4) }));
  };

  const resetZoom = (pid = photo?.id, silent = false) => {
    if (!pid) return;
    setZoom(pid, 1);
    if (!silent) notify('已复位 · 100%');
  };

  const toggleOrientation = () => {
    if (!theme || !photo) return;
    const pid = photo.id;
    mutateTheme(theme.id, (t) => ({
      ...t,
      photos: t.photos.map((p) => (p.id === pid
        ? { ...p, orientation: p.orientation === 'portrait' ? 'landscape' : 'portrait' }
        : p)),
    }), ['photos']);
    resetZoom(pid, true);
  };

  const setScore = (score) => {
    if (!theme || !photo) return;
    const pid = photo.id;
    mutateTheme(theme.id, (t) => ({
      ...t,
      photos: t.photos.map((p) => (p.id === pid ? { ...p, score } : p)),
    }), ['photos']);
  };

  const updateNote = (id, note) => {
    mutateTheme(id, (t) => ({ ...t, note, noteUpdated: '刚刚' }), ['note', 'noteUpdated']);
  };

  // touch / zoom gestures
  const onTouchStart = (e, p) => {
    if (e.touches.length === 1 && (zoomMap[p.id] || 1) > 1) {
      const now = Date.now();
      if (now - (lastTapRef.current[p.id] || 0) < 300) {
        resetZoom(p.id, true);
        lastTapRef.current[p.id] = 0;
      } else {
        lastTapRef.current[p.id] = now;
      }
    }
    if (e.touches.length === 2) {
      const [a, b] = e.touches;
      pinchRef.current = {
        id: p.id,
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        base: zoomMap[p.id] || 1,
      };
    }
  };

  const onTouchMove = (e) => {
    if (e.touches.length !== 2 || !pinchRef.current) return;
    e.preventDefault();
    const [a, b] = e.touches;
    const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    setZoom(pinchRef.current.id, pinchRef.current.base * (dist / pinchRef.current.dist));
  };

  // ---------- note export / share ----------
  const noteText = (t) => {
    const rated = t.photos.filter((p) => (p.score || 0) > 0);
    const avg = rated.length
      ? (rated.reduce((s, p) => s + p.score, 0) / rated.length).toFixed(1)
      : null;
    return [
      `《${t.title}》`,
      t.subtitle,
      '',
      t.note || '（这个主题还没有笔记）',
      '',
      `照片 ${t.photos.length} 张${avg ? ` · 平均评分 ${avg}` : ''}`,
      '—— 来自「观片」',
    ].join('\n');
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
  };

  const exportNote = (t) => {
    const blob = new Blob([noteText(t)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${t.title}-笔记.txt`;
    a.click();
    URL.revokeObjectURL(url);
    notify('已导出 TXT 文件');
  };

  const shareNote = async (channel) => {
    if (!shareTheme) return;
    if (channel === '系统' && navigator.share) {
      try {
        await navigator.share({ title: shareTheme.title, text: noteText(shareTheme) });
      } catch { /* cancelled */ }
      setShareId(null);
      return;
    }
    await copyText(noteText(shareTheme));
    setShareId(null);
    notify(channel === '复制' ? '已复制到剪贴板' : `已复制，粘贴到${channel}即可发送`);
  };

  // ---------- derived ----------
  const progressOf = (t) => {
    const total = t.photos.length;
    if (!total) return { viewed: 0, total: 0, ratio: 0 };
    const viewed = clamp((t.lastViewedIdx ?? 0) + 1, 0, total);
    return { viewed, total, ratio: viewed / total };
  };

  const avgScoreOf = (t) => {
    const rated = t.photos.filter((p) => (p.score || 0) > 0);
    if (!rated.length) return null;
    return (rated.reduce((s, p) => s + p.score, 0) / rated.length).toFixed(1);
  };

  return (
    <div className={`app ${viewerId ? 'viewing' : ''}`}>
      {!viewerId && (
        <section className="library">
          <header className="library-header">
            <div className="brand">
              <span className="brand-seal">观</span>
              <div>
                <strong>观片</strong>
                <small>READ THE PHOTO</small>
              </div>
            </div>
            <div className="header-actions">
              <span className={`sync-dot ${online ? 'online' : 'offline'}`} title={online ? '已连接云同步' : '离线 · 仅本机'}>
                {booting ? <Loader2 size={13} className="spin" /> : online ? <Wifi size={13} /> : <WifiOff size={13} />}
              </span>
              <button
                className="round-btn"
                onClick={() => {
                  setCreateOpen(true);
                  setTitle('');
                  setColor(PALETTE[0]);
                  setDraftPhotos([]);
                }}
                aria-label="新建主题"
              >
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
                const prog = progressOf(t);
                const avg = avgScoreOf(t);
                return (
                  <article className="theme-card" key={t.id}>
                    <div className="theme-cover" onClick={() => openViewer(t.id)}>
                      {t.photos[0] ? (
                        <img src={t.photos[0].src} alt={t.title} loading="lazy" />
                      ) : (
                        <div className="cover-empty" style={{ color: t.color }}>
                          <Images size={34} />
                          <span>还没有照片</span>
                        </div>
                      )}
                      <div className="cover-gradient" />
                      <span className="cover-index">{String(i + 1).padStart(2, '0')}</span>

                      {prog.viewed > 0 && (
                        <span
                          className="cover-ring"
                          style={{ '--p': `${Math.round(prog.ratio * 360)}deg`, '--c': t.color }}
                          title={`已看 ${prog.viewed}/${prog.total}`}
                        >
                          <b>{prog.viewed}/{prog.total}</b>
                        </span>
                      )}

                      {avg && (
                        <span className="cover-score">
                          <Star size={11} fill="currentColor" />{avg}
                        </span>
                      )}

                      <div className="cover-tags" onClick={(e) => e.stopPropagation()}>
                        <button
                          className={`tag-btn ${t.note ? 'has-note' : ''}`}
                          onClick={() => { setNoteSheetId(t.id); setNoteMode('view'); }}
                          aria-label="主题笔记"
                        >
                          <NotebookPen size={13} />
                        </button>
                        <button className="tag-btn" onClick={() => deleteTheme(t.id)} aria-label="删除主题">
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
                        <b>{String(t.photos.length).padStart(2, '0')}</b>
                        <span>
                          张照片
                          <small>
                            {prog.viewed > 0 ? `已看 ${Math.round(prog.ratio * 100)}% · ` : ''}
                            {t.date}
                          </small>
                        </span>
                      </div>
                      <button className="import-btn" onClick={() => startImport(t.id)}>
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

      {viewerId && theme && (
        <section className="viewer">
          <header className="viewer-header">
            <button className="dark-btn" onClick={() => { setViewerId(null); setZoomMap({}); setNoteOpen(false); }} aria-label="返回">
              <ChevronLeft size={22} />
            </button>
            <div>
              <strong>{theme.title}</strong>
              <span>{String(currentIdx + 1).padStart(2, '0')} / {String(theme.photos.length).padStart(2, '0')}</span>
            </div>
            <button className="dark-btn" onClick={() => startImport(theme.id)} aria-label="导入照片">
              <ImagePlus size={18} />
            </button>
          </header>

          <div className={`viewer-stage ${noteOpen ? 'with-note' : ''}`}>
            <div
              className="viewer-scroll"
              ref={scrollRef}
              onScroll={handleScroll}
              onTouchEnd={() => { pinchRef.current = null; }}
            >
              {theme.photos.map((p, idx) => {
                const pScale = zoomMap[p.id] || 1;
                return (
                  <div className="photo-slide" key={p.id}>
                    <div
                      className={`photo-frame ${p.orientation} ${pScale > 1 ? 'zoomed' : ''}`}
                      onDoubleClick={() => resetZoom(p.id)}
                      onTouchStart={(e) => onTouchStart(e, p)}
                      onTouchMove={onTouchMove}
                      onWheel={(e) => {
                        if (e.ctrlKey) {
                          e.preventDefault();
                          setZoom(p.id, (zoomMap[p.id] || 1) - e.deltaY * 0.006);
                        }
                      }}
                    >
                      <img
                        src={p.src}
                        alt={`${theme.title} ${idx + 1}`}
                        draggable={false}
                        loading="lazy"
                        style={{ transform: `scale(${pScale})` }}
                      />
                      <span className="photo-seq">
                        {String(idx + 1).padStart(2, '0')}
                        <small>/{String(theme.photos.length).padStart(2, '0')}</small>
                      </span>
                      {(p.score || 0) > 0 && (
                        <span className="photo-score">
                          {Array.from({ length: MAX_STARS }).map((_, s) => (
                            <Star
                              key={s}
                              size={11}
                              fill={s < p.score ? '#e0a04b' : 'none'}
                              stroke={s < p.score ? '#e0a04b' : 'rgba(255,255,255,.35)'}
                            />
                          ))}
                        </span>
                      )}
                      {pScale > 1 && <span className="zoom-hint">双击复位 · {Math.round(pScale * 100)}%</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="photo-progress">
              {theme.photos.map((p, idx) => (
                <button
                  key={p.id}
                  className={idx === currentIdx ? 'active' : ''}
                  onClick={() => scrollToIdx(idx)}
                  aria-label={`第 ${idx + 1} 张`}
                />
              ))}
            </div>

            {!noteOpen && (
              <button
                className={`photo-note-fab ${theme.note ? 'has-note' : ''}`}
                onClick={() => setNoteOpen(true)}
              >
                <NotebookPen size={16} />笔记
              </button>
            )}
          </div>

          {noteOpen && (
            <section className="note-dock">
              <div className="note-dock-header">
                <div>
                  <span className="note-dot" />
                  <b>主题笔记</b>
                  <small>自动保存</small>
                </div>
                <div className="note-dock-actions">
                  <button onClick={() => exportNote(theme)} aria-label="导出"><Download size={15} /></button>
                  <button onClick={() => setShareId(theme.id)} aria-label="转发"><Share2 size={15} /></button>
                  <button onClick={() => setNoteOpen(false)} aria-label="关闭"><X size={16} /></button>
                </div>
              </div>
              <textarea
                value={theme.note}
                onChange={(e) => updateNote(theme.id, e.target.value)}
                placeholder="写下这组照片背后的故事…"
              />
              <div className="note-dock-footer">
                <span>照片区域已缩小，不会被输入框遮挡</span>
                <button onClick={() => setNoteOpen(false)}>完成</button>
              </div>
            </section>
          )}

          <footer className="viewer-toolbar">
            <button className="tool-btn" onClick={toggleOrientation}>
              {photo?.orientation === 'portrait' ? <RotateCw size={15} /> : <RotateCcw size={15} />}
              {photo?.orientation === 'portrait' ? '竖屏' : '横屏'}
            </button>

            <div className="rating">
              {Array.from({ length: MAX_STARS }).map((_, i) => {
                const on = (photo?.score || 0) > i;
                return (
                  <button
                    key={i}
                    className={on ? 'on' : ''}
                    onClick={() => setScore((photo?.score || 0) === i + 1 ? 0 : i + 1)}
                    aria-label={`${i + 1} 星`}
                  >
                    <Star size={17} fill={on ? '#e0a04b' : 'none'} stroke={on ? '#e0a04b' : '#9a9b92'} strokeWidth={1.8} />
                  </button>
                );
              })}
            </div>

            <div className="zoom-group">
              <button onClick={() => setZoom(photo.id, scale - 0.25)} disabled={scale <= 1} aria-label="缩小">
                <Minus size={15} />
              </button>
              <button className="zoom-value" onClick={() => resetZoom()}>{Math.round(scale * 100)}<small>%</small></button>
              <button onClick={() => setZoom(photo.id, scale + 0.25)} disabled={scale >= 4} aria-label="放大">
                <Plus size={15} />
              </button>
            </div>
          </footer>
        </section>
      )}

      {createOpen && (
        <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && setCreateOpen(false)}>
          <section className="bottom-sheet">
            <div className="sheet-handle" />
            <header className="sheet-header">
              <div><span>NEW COLLECTION</span><h2>创建新主题</h2></div>
              <button className="sheet-close" onClick={() => setCreateOpen(false)}><X size={18} /></button>
            </header>

            <div className="field-label">主题名称</div>
            <input
              className="title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：周末去海边"
              autoFocus
            />

            <div className="field-label"><span>主题色</span><small>选一枚标记色</small></div>
            <div className="color-picker">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  style={{ background: c }}
                  className={color === c ? 'selected' : ''}
                  onClick={() => setColor(c)}
                >
                  {color === c && <Check size={14} color="#fff" />}
                </button>
              ))}
            </div>

            <button className="batch-picker" onClick={() => draftInputRef.current?.click()}>
              <span><ImagePlus size={20} /></span>
              <div>
                <b>{draftPhotos.length ? `已选择 ${draftPhotos.length} 张照片` : '批量导入照片'}</b>
                <small>支持 JPG / PNG / HEIC，自动压缩后同步</small>
              </div>
              <Plus size={18} />
            </button>

            <button className="primary-btn" onClick={createTheme}>
              创建主题 <ArrowUpRight size={16} />
            </button>
          </section>
        </div>
      )}

      {noteSheetTheme && (
        <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && setNoteSheetId(null)}>
          <section className="bottom-sheet">
            <div className="sheet-handle" />
            <header className="note-sheet-head">
              <div><span>THEME NOTE</span><h2>{noteSheetTheme.title}</h2></div>
              <button className="sheet-close" onClick={() => setNoteSheetId(null)}><X size={18} /></button>
            </header>

            {noteMode === 'view' ? (
              <div
                className={`note-reading ${noteSheetTheme.note ? '' : 'empty'}`}
                onClick={() => setNoteMode('edit')}
              >
                {noteSheetTheme.note ? (
                  noteSheetTheme.note.split('\n').map((line, i) => <p key={i}>{line || '\u00a0'}</p>)
                ) : (
                  <>
                    <NotebookPen size={22} />
                    <p>还没有主题笔记，点这里开始写。</p>
                  </>
                )}
              </div>
            ) : (
              <textarea
                className="note-editor"
                value={noteSheetTheme.note}
                onChange={(e) => updateNote(noteSheetTheme.id, e.target.value)}
                autoFocus
              />
            )}

            <div className="note-sheet-actions">
              <button onClick={() => exportNote(noteSheetTheme)}><Download size={15} />导出</button>
              <button onClick={() => setShareId(noteSheetTheme.id)}><Share2 size={15} />转发</button>
              <button
                className="primary-action"
                onClick={() => setNoteMode((m) => (m === 'view' ? 'edit' : 'view'))}
              >
                {noteMode === 'view' ? <NotebookPen size={15} /> : <Check size={15} />}
                {noteMode === 'view' ? '编辑笔记' : '完成'}
              </button>
            </div>
          </section>
        </div>
      )}

      {shareTheme && (
        <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && setShareId(null)}>
          <section className="bottom-sheet">
            <div className="sheet-handle" />
            <header className="sheet-header">
              <div><span>SHARE THE STORY</span><h2>转发主题笔记</h2></div>
              <button className="sheet-close" onClick={() => setShareId(null)}><X size={18} /></button>
            </header>

            <div className="share-preview">
              <NotebookPen size={17} color="#9a4f3c" />
              <div>
                <b>{shareTheme.title} · 主题笔记</b>
                <p>{shareTheme.note || '这个主题还没有笔记。'}</p>
              </div>
            </div>

            <div className="share-options">
              <button onClick={() => shareNote('微信')}><span className="share-icon wechat"><MessageCircle size={21} /></span><b>微信</b></button>
              <button onClick={() => shareNote('钉钉')}><span className="share-icon dingtalk"><Send size={20} /></span><b>钉钉</b></button>
              <button onClick={() => shareNote('系统')}><span className="share-icon system"><MoreHorizontal size={21} /></span><b>系统</b></button>
              <button onClick={() => shareNote('复制')}><span className="share-icon copy"><Copy size={19} /></span><b>复制</b></button>
            </div>

            <p className="share-explain">
              微信 / 钉钉会复制完整笔记，粘贴到聊天框即可发送；系统分享可调用手机原生分享面板
            </p>
          </section>
        </div>
      )}

      {toast && (
        <div className="toast">
          <Check size={14} />
          <span>{toast}</span>
        </div>
      )}

      <input
        ref={fileInputRef}
        className="hidden-input"
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        onChange={onImportFiles}
      />
      <input
        ref={draftInputRef}
        className="hidden-input"
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        onChange={onDraftFiles}
      />
    </div>
  );
}
