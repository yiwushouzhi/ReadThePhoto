import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  Copy,
  Download,
  FileText,
  ImagePlus,
  Images,
  Maximize2,
  MessageCircle,
  Minus,
  MoreHorizontal,
  MoveVertical,
  NotebookPen,
  Plus,
  RotateCcw,
  RotateCw,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';

const photoUrl = (prompt, size = 'portrait_4_3') =>
  `https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=${encodeURIComponent(prompt)}&image_size=${size}`;

const initialThemes = [
  {
    id: 'mountain-letters',
    title: '山野来信',
    subtitle: '在海拔四千米，收集风的形状',
    date: '2026.11',
    color: '#9a4f3c',
    note: '风穿过垭口的时候，经幡响得像一封被拆开的信。\n\n我们沿着湖走了很久，谁也没有说话。山不回答，却把云推到了我们面前。下次再来，要带上那本没读完的书。',
    noteUpdated: '11月28日 21:06',
    photos: [
      { id: 'm1', orientation: 'landscape', src: photoUrl('cinematic landscape photograph, misty mountains in western Sichuan at dawn, layered blue ridges, lone hiker in dark jacket, soft natural light, editorial travel photography, no text', 'landscape_4_3') },
      { id: 'm2', orientation: 'portrait', src: photoUrl('cinematic travel photograph, narrow alpine lake surrounded by pine trees, overcast morning, deep teal water, minimalist vertical composition, no text') },
      { id: 'm3', orientation: 'landscape', src: photoUrl('film photograph, vast grassland and distant snow mountain, one small white tent, warm afternoon sunlight, poetic quiet atmosphere, no text', 'landscape_4_3') },
      { id: 'm4', orientation: 'portrait', src: photoUrl('close-up photograph of wild grasses blowing in mountain wind, shallow depth of field, muted olive and silver tones, fine art photography, no text') },
    ],
  },
  {
    id: 'city-fragments',
    title: '城市切片',
    subtitle: '霓虹熄灭前，路过一千种生活',
    date: '2026.10',
    color: '#335c5a',
    note: '雨把街道变成了另一座城市。红色招牌落在积水里，行人踩着碎光回家。\n\n理发店已经打烊，椅子还朝着门的方向，像是在等最后一位客人。',
    noteUpdated: '10月19日 23:42',
    photos: [
      { id: 'c1', orientation: 'portrait', src: photoUrl('night street photography in Shanghai, rain wet pavement reflecting red neon, person with transparent umbrella, cinematic realistic film grain, no legible text') },
      { id: 'c2', orientation: 'landscape', src: photoUrl('minimalist architectural photography, concrete apartment facade with geometric shadows, single red window frame, late afternoon light, no text', 'landscape_4_3') },
      { id: 'c3', orientation: 'portrait', src: photoUrl('film street photograph, empty vintage barber shop interior, mint green chairs, sunlight through blinds, quiet cinematic mood, no text') },
    ],
  },
  {
    id: 'sea-days',
    title: '海的日常',
    subtitle: '把漫长的夏天，折进蓝色里',
    date: '2026.08',
    color: '#526c86',
    note: '海边的时间没有刻度。潮水来过又走，只留下贝壳和杯底的一圈水痕。\n\n记录一个普通的下午：风很轻，白衬衫鼓起来，我们决定再坐十分钟。',
    noteUpdated: '8月7日 18:20',
    photos: [
      { id: 's1', orientation: 'landscape', src: photoUrl('aerial photograph of quiet coastline, clear blue sea meeting pale sand, one small white boat, minimalist fine art travel photography, no text', 'landscape_4_3') },
      { id: 's2', orientation: 'portrait', src: photoUrl('realistic film photograph of a woman in white linen shirt standing by the sea seen from behind, wind in fabric, soft morning light, no text') },
      { id: 's3', orientation: 'landscape', src: photoUrl('minimal still life photograph on seaside table, open blank notebook, ceramic cup and small shell, warm sunlight, editorial style, no readable text', 'landscape_4_3') },
    ],
  },
];

const palette = ['#9a4f3c', '#335c5a', '#526c86', '#9a7b38', '#6c554c'];
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function App() {
  const [themes, setThemes] = useState(initialThemes);
  const [viewerThemeId, setViewerThemeId] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [zoomMap, setZoomMap] = useState({});
  const [viewerNoteOpen, setViewerNoteOpen] = useState(false);
  const [libraryNoteId, setLibraryNoteId] = useState(null);
  const [libraryNoteMode, setLibraryNoteMode] = useState('view');
  const [shareThemeId, setShareThemeId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftColor, setDraftColor] = useState(palette[0]);
  const [draftPhotos, setDraftPhotos] = useState([]);
  const [importTarget, setImportTarget] = useState(null);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState('');
  const [time, setTime] = useState('09:41');

  const importInputRef = useRef(null);
  const createInputRef = useRef(null);
  const viewerScrollRef = useRef(null);
  const pinchRef = useRef(null);
  const lastTapRef = useRef({});
  const scrollFrameRef = useRef(null);

  const activeTheme = themes.find((theme) => theme.id === viewerThemeId);
  const libraryNoteTheme = themes.find((theme) => theme.id === libraryNoteId);
  const shareTheme = themes.find((theme) => theme.id === shareThemeId);
  const currentPhoto = activeTheme?.photos[currentIndex];
  const currentScale = currentPhoto ? zoomMap[currentPhoto.id] || 1 : 1;
  const totalPhotos = useMemo(() => themes.reduce((sum, theme) => sum + theme.photos.length, 0), [themes]);

  useEffect(() => {
    const updateTime = () => setTime(new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()));
    updateTime();
    const timer = setInterval(updateTime, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!viewerThemeId || !viewerScrollRef.current) return;
    viewerScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
  }, [viewerThemeId]);

  useEffect(() => {
    if (!viewerScrollRef.current) return;
    const timer = setTimeout(() => {
      const scroller = viewerScrollRef.current;
      scroller?.scrollTo({ top: currentIndex * scroller.clientHeight, behavior: 'auto' });
    }, 60);
    return () => clearTimeout(timer);
  }, [viewerNoteOpen]);

  const notify = (message) => {
    setToast('');
    requestAnimationFrame(() => setToast(message));
  };

  const updateTheme = (themeId, updater) => {
    setThemes((items) => items.map((theme) => (theme.id === themeId ? updater(theme) : theme)));
  };

  const updateNote = (themeId, note) => {
    updateTheme(themeId, (theme) => ({ ...theme, note, noteUpdated: '刚刚' }));
  };

  const fileToPhoto = (file) => new Promise((resolve) => {
    const src = URL.createObjectURL(file);
    const image = new Image();
    const finish = (orientation = 'portrait') => resolve({
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      src,
      name: file.name,
      orientation,
    });
    image.onload = () => finish(image.naturalWidth > image.naturalHeight ? 'landscape' : 'portrait');
    image.onerror = () => finish();
    image.src = src;
  });

  const openImport = (themeId) => {
    setImportTarget(themeId);
    importInputRef.current?.click();
  };

  const handleImport = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length || !importTarget) return;
    setImporting(true);
    const photos = await Promise.all(files.map(fileToPhoto));
    updateTheme(importTarget, (theme) => ({ ...theme, photos: [...theme.photos, ...photos] }));
    setImporting(false);
    notify(`已导入 ${photos.length} 张照片`);
  };

  const handleDraftPhotos = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    setImporting(true);
    const photos = await Promise.all(files.map(fileToPhoto));
    setDraftPhotos((items) => [...items, ...photos]);
    setImporting(false);
  };

  const openCreate = () => {
    setDraftTitle('');
    setDraftColor(palette[0]);
    setDraftPhotos([]);
    setCreateOpen(true);
  };

  const createTheme = () => {
    const title = draftTitle.trim() || '未命名主题';
    const theme = {
      id: `theme-${Date.now()}`,
      title,
      subtitle: draftPhotos.length ? '一段新故事，正在显影' : '导入照片，开始一段新故事',
      date: new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit' }).format(new Date()).replace('/', '.'),
      color: draftColor,
      note: '',
      noteUpdated: '',
      photos: draftPhotos,
    };
    setThemes((items) => [theme, ...items]);
    setCreateOpen(false);
    notify(`主题「${title}」已创建`);
  };

  const openViewer = (themeId) => {
    const theme = themes.find((item) => item.id === themeId);
    if (!theme?.photos.length) {
      notify('先为这个主题导入一些照片');
      openImport(themeId);
      return;
    }
    setCurrentIndex(0);
    setZoomMap({});
    setViewerNoteOpen(false);
    setViewerThemeId(themeId);
  };

  const closeViewer = () => {
    setViewerThemeId(null);
    setViewerNoteOpen(false);
    setZoomMap({});
  };

  const setPhotoZoom = (photoId, value) => {
    setZoomMap((items) => ({ ...items, [photoId]: clamp(value, 1, 4) }));
  };

  const resetZoom = (photoId = currentPhoto?.id, showToast = true) => {
    if (!photoId) return;
    setPhotoZoom(photoId, 1);
    if (showToast) notify('照片已复位 · 100%');
  };

  const adjustZoom = (amount) => {
    if (!currentPhoto) return;
    setPhotoZoom(currentPhoto.id, currentScale + amount);
  };

  const handleViewerScroll = () => {
    if (scrollFrameRef.current) return;
    scrollFrameRef.current = requestAnimationFrame(() => {
      const scroller = viewerScrollRef.current;
      if (scroller && scroller.clientHeight) {
        const nextIndex = clamp(Math.round(scroller.scrollTop / scroller.clientHeight), 0, (activeTheme?.photos.length || 1) - 1);
        setCurrentIndex((index) => (index === nextIndex ? index : nextIndex));
      }
      scrollFrameRef.current = null;
    });
  };

  const scrollToIndex = (index) => {
    const scroller = viewerScrollRef.current;
    if (!scroller) return;
    scroller.scrollTo({ top: index * scroller.clientHeight, behavior: 'smooth' });
  };

  const toggleOrientation = () => {
    if (!activeTheme || !currentPhoto) return;
    updateTheme(activeTheme.id, (theme) => ({
      ...theme,
      photos: theme.photos.map((photo, index) => index === currentIndex
        ? { ...photo, orientation: photo.orientation === 'portrait' ? 'landscape' : 'portrait' }
        : photo),
    }));
    resetZoom(currentPhoto.id, false);
  };

  const handleTouchStart = (event, photo) => {
    if (event.touches.length === 1 && (zoomMap[photo.id] || 1) > 1) {
      const now = Date.now();
      const lastTap = lastTapRef.current[photo.id] || 0;
      if (now - lastTap < 300) {
        resetZoom(photo.id);
        lastTapRef.current[photo.id] = 0;
      } else {
        lastTapRef.current[photo.id] = now;
      }
    }
    if (event.touches.length === 2) {
      const [a, b] = event.touches;
      pinchRef.current = {
        photoId: photo.id,
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        scale: zoomMap[photo.id] || 1,
      };
    }
  };

  const handleTouchMove = (event) => {
    if (event.touches.length !== 2 || !pinchRef.current) return;
    event.preventDefault();
    const [a, b] = event.touches;
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    setPhotoZoom(pinchRef.current.photoId, pinchRef.current.scale * (distance / pinchRef.current.distance));
  };

  const noteText = (theme) => `${theme.title}\n${theme.subtitle}\n\n${theme.note || '这个主题还没有笔记。'}\n\n—— 来自「观片」`;

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
  };

  const exportNote = (theme) => {
    const blob = new Blob([noteText(theme)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${theme.title}-主题笔记.txt`;
    link.click();
    URL.revokeObjectURL(url);
    notify('笔记已导出为 TXT');
  };

  const shareNote = async (channel) => {
    if (!shareTheme) return;
    if (channel === '系统分享' && navigator.share) {
      try {
        await navigator.share({ title: `${shareTheme.title} · 主题笔记`, text: noteText(shareTheme) });
        setShareThemeId(null);
        notify('已调起系统分享');
      } catch (error) {
        if (error.name !== 'AbortError') notify('暂时无法调起系统分享');
      }
      return;
    }
    await copyText(noteText(shareTheme));
    setShareThemeId(null);
    notify(channel === '复制' ? '笔记已复制到剪贴板' : `笔记已复制，可粘贴转发到${channel}`);
  };

  const openLibraryNote = (themeId) => {
    setLibraryNoteMode('view');
    setLibraryNoteId(themeId);
  };

  return (
    <div className="workspace">
      <aside className="desktop-rail">
        <div className="desktop-brand">
          <span className="brand-seal">观</span>
          <div><strong>观片</strong><small>READ THE PHOTO</small></div>
        </div>
        <div className="desktop-editorial">
          <span className="editorial-kicker">A QUIET PLACE FOR YOUR PHOTOGRAPHS</span>
          <h1>每一张照片，<br />都值得被<em>认真阅读。</em></h1>
          <p>不只是存放影像。用主题整理片段，用笔记留下当时的感受，让每一次回看都有迹可循。</p>
          <div className="feature-line">
            <span><MoveVertical size={16} /> 竖滑阅读</span>
            <span><Maximize2 size={15} /> 双指缩放</span>
            <span><NotebookPen size={15} /> 随拍随记</span>
          </div>
        </div>
        <div className="desktop-footnote">
          <div className="gesture-demo"><Smartphone size={22} /><span><b>为手机而生</b><small>点击右侧原型，开始阅读</small></span><ArrowDown size={18} /></div>
          <p>PHOTOGRAPHS BECOME STORIES<br />WHEN WE TAKE TIME TO READ THEM.</p>
        </div>
      </aside>

      <main className="device-column">
        <div className="device-shell">
          <div className="app-screen">
            <div className="status-bar">
              <span>{time}</span>
              <div className="status-island" />
              <div className="status-icons"><span className="signal">▮▮▮</span><span className="wifi">⌁</span><span className="battery" /></div>
            </div>

            <section className="library-view">
              <header className="library-header">
                <div className="mobile-brand"><span className="brand-seal">观</span><div><strong>观片</strong><small>READ THE PHOTO</small></div></div>
                <button className="round-button light" onClick={openCreate} aria-label="新建主题"><Plus size={21} /></button>
              </header>

              <div className="library-scroll">
                <section className="library-intro">
                  <span className="section-kicker">MY PHOTO JOURNAL</span>
                  <h1>照片有序，<br /><em>故事有声。</em></h1>
                  <div className="library-summary"><span>{String(themes.length).padStart(2, '0')} 个主题</span><i /><span>{String(totalPhotos).padStart(2, '0')} 张照片</span><i /><span>留住了一些时刻</span></div>
                </section>

                <div className="section-title"><div><span>主题集</span><small>COLLECTIONS</small></div><button onClick={openCreate}>新建主题 <Plus size={15} /></button></div>

                <div className="theme-list">
                  {themes.map((theme, index) => (
                    <article className="theme-card" key={theme.id} style={{ '--theme-color': theme.color, '--delay': `${index * 70}ms` }}>
                      <div className="theme-cover" onClick={() => openViewer(theme.id)} role="button" tabIndex={0} onKeyDown={(event) => event.key === 'Enter' && openViewer(theme.id)}>
                        {theme.photos[0] ? <img src={theme.photos[0].src} alt={theme.title} /> : <div className="empty-cover"><span>{theme.title.slice(0, 1)}</span><small>等待第一张照片</small></div>}
                        <div className="cover-gradient" />
                        <span className="theme-index">{String(index + 1).padStart(2, '0')}</span>
                        <button className="cover-note-button" onClick={(event) => { event.stopPropagation(); openLibraryNote(theme.id); }}><NotebookPen size={15} /><span>主题笔记</span>{theme.note && <i />}</button>
                        <div className="cover-copy"><span>PHOTO ESSAY</span><h2>{theme.title}</h2><p>{theme.subtitle}</p></div>
                        <div className="cover-arrow"><ArrowUpRight size={21} /></div>
                      </div>
                      <div className="theme-card-footer">
                        <div className="theme-stats"><b>{String(theme.photos.length).padStart(2, '0')}</b><span>张照片<small>{theme.date}</small></span></div>
                        <button className="import-button" onClick={() => openImport(theme.id)} disabled={importing}><ImagePlus size={16} /><span>批量导入</span></button>
                      </div>
                    </article>
                  ))}
                </div>

                <button className="new-theme-card" onClick={openCreate}><span><Plus size={20} /></span><div><b>收藏下一段故事</b><small>创建主题，并一次导入多张照片</small></div><ArrowUpRight size={18} /></button>
                <footer className="library-footer"><span className="brand-seal small">观</span><p>让照片停留在眼里，<br />也让感受停留在字里。</p><small>READ SLOWLY · REMEMBER DEEPLY</small></footer>
              </div>
            </section>

            {activeTheme && (
              <section className={`viewer ${viewerNoteOpen ? 'note-is-open' : ''}`}>
                <header className="viewer-header">
                  <button className="round-button dark" onClick={closeViewer} aria-label="返回主题集"><ChevronLeft size={23} /></button>
                  <div><strong>{activeTheme.title}</strong><span>{String(currentIndex + 1).padStart(2, '0')} <i>/</i> {String(activeTheme.photos.length).padStart(2, '0')}</span></div>
                  <button className="round-button dark" onClick={() => openImport(activeTheme.id)} aria-label="向当前主题导入照片"><ImagePlus size={19} /></button>
                </header>

                <div className="viewer-stage">
                  <div
                    className="viewer-scroll"
                    ref={viewerScrollRef}
                    onScroll={handleViewerScroll}
                    onTouchEnd={() => { pinchRef.current = null; }}
                  >
                    {activeTheme.photos.map((photo, index) => {
                      const scale = zoomMap[photo.id] || 1;
                      return (
                        <div className="photo-slide" key={photo.id}>
                          <div
                            className={`photo-frame ${photo.orientation} ${scale > 1 ? 'is-zoomed' : ''}`}
                            onDoubleClick={() => resetZoom(photo.id)}
                            onTouchStart={(event) => handleTouchStart(event, photo)}
                            onTouchMove={handleTouchMove}
                            onWheel={(event) => {
                              if (event.ctrlKey || event.metaKey) {
                                event.preventDefault();
                                setPhotoZoom(photo.id, scale - event.deltaY * 0.006);
                              }
                            }}
                          >
                            <img src={photo.src} alt={`${activeTheme.title} 第 ${index + 1} 张照片`} draggable="false" style={{ transform: `scale(${scale})` }} />
                            {scale > 1 && <span className="zoom-hint" onDoubleClick={() => resetZoom(photo.id)}>双击复位 · {Math.round(scale * 100)}%</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="photo-progress" aria-label="照片进度">
                    {activeTheme.photos.map((photo, index) => <button key={photo.id} className={index === currentIndex ? 'active' : ''} onClick={() => scrollToIndex(index)} aria-label={`查看第 ${index + 1} 张`} />)}
                  </div>

                  {!viewerNoteOpen && (
                    <button className="photo-note-fab" onClick={() => setViewerNoteOpen(true)}><NotebookPen size={17} /><span>笔记</span>{activeTheme.note && <i />}</button>
                  )}

                  {currentIndex < activeTheme.photos.length - 1 && currentScale === 1 && !viewerNoteOpen && <div className="swipe-tip"><MoveVertical size={14} /><span>上滑看下一张</span></div>}
                </div>

                {viewerNoteOpen && (
                  <section className="viewer-note-dock">
                    <div className="note-dock-header">
                      <div><span className="note-dot" /><b>主题笔记</b><small>自动保存</small></div>
                      <div>
                        <button onClick={() => exportNote(activeTheme)} aria-label="导出笔记"><Download size={17} /></button>
                        <button onClick={() => setShareThemeId(activeTheme.id)} aria-label="分享笔记"><Share2 size={17} /></button>
                        <button onClick={() => setViewerNoteOpen(false)} aria-label="收起笔记"><X size={18} /></button>
                      </div>
                    </div>
                    <textarea
                      value={activeTheme.note}
                      onChange={(event) => updateNote(activeTheme.id, event.target.value)}
                      placeholder="记录这一组照片背后的故事……"
                      aria-label="编辑主题笔记"
                    />
                    <div className="note-dock-footer"><span><ShieldCheck size={12} /> 图片区域已缩小，输入不会遮挡照片</span><button onClick={() => setViewerNoteOpen(false)}>完成</button></div>
                  </section>
                )}

                <footer className="viewer-toolbar">
                  <button onClick={toggleOrientation}><RotateCw size={18} /><span>{currentPhoto?.orientation === 'portrait' ? '竖屏' : '横屏'}</span></button>
                  <div className="zoom-controls">
                    <button onClick={() => adjustZoom(-0.25)} disabled={currentScale <= 1} aria-label="缩小"><Minus size={18} /></button>
                    <button className="zoom-value" onClick={() => resetZoom()} aria-label="复位缩放">{Math.round(currentScale * 100)}<small>%</small></button>
                    <button onClick={() => adjustZoom(0.25)} disabled={currentScale >= 4} aria-label="放大"><Plus size={18} /></button>
                  </div>
                  <button onClick={() => resetZoom()}><RotateCcw size={17} /><span>复位</span></button>
                </footer>
              </section>
            )}

            {createOpen && (
              <div className="sheet-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setCreateOpen(false)}>
                <section className="bottom-sheet create-sheet">
                  <div className="sheet-handle" />
                  <header className="sheet-header"><div><span>NEW COLLECTION</span><h2>创建一个新主题</h2></div><button className="round-button light" onClick={() => setCreateOpen(false)}><X size={19} /></button></header>
                  <label className="field-label">主题名称</label>
                  <input className="title-input" value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder="例如：周末去海边" maxLength={18} autoFocus />
                  <div className="field-label color-label">主题气质 <small>选择一枚主题色</small></div>
                  <div className="color-picker">{palette.map((color) => <button key={color} style={{ background: color }} className={draftColor === color ? 'selected' : ''} onClick={() => setDraftColor(color)} aria-label={`选择主题色 ${color}`}>{draftColor === color && <Check size={15} />}</button>)}</div>
                  <button className="batch-picker" onClick={() => createInputRef.current?.click()}>
                    <span><Images size={23} /></span><div><b>{draftPhotos.length ? `已选择 ${draftPhotos.length} 张照片` : '批量导入照片'}</b><small>{draftPhotos.length ? '还可以继续添加' : '支持 JPG、PNG、HEIC 等格式'}</small></div><Plus size={18} />
                  </button>
                  {draftPhotos.length > 0 && <div className="draft-thumbnails">{draftPhotos.slice(0, 6).map((photo) => <img key={photo.id} src={photo.src} alt="待导入照片" />)}{draftPhotos.length > 6 && <span>+{draftPhotos.length - 6}</span>}</div>}
                  <button className="primary-button" onClick={createTheme} disabled={importing}>{importing ? '正在读取照片…' : '创建主题'}<ArrowUpRight size={18} /></button>
                </section>
              </div>
            )}

            {libraryNoteTheme && (
              <div className="sheet-backdrop note-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setLibraryNoteId(null)}>
                <section className="bottom-sheet library-note-sheet">
                  <div className="sheet-handle" />
                  <header className="note-sheet-heading"><div><span>THEME NOTE</span><h2>{libraryNoteTheme.title}</h2><p>{libraryNoteTheme.noteUpdated ? `最后编辑于 ${libraryNoteTheme.noteUpdated}` : '为这个主题留下一点文字'}</p></div><button className="round-button light" onClick={() => setLibraryNoteId(null)}><X size={19} /></button></header>
                  {libraryNoteMode === 'view' ? (
                    <div className={`note-reading ${!libraryNoteTheme.note ? 'empty' : ''}`} onClick={() => setLibraryNoteMode('edit')}>
                      {libraryNoteTheme.note ? libraryNoteTheme.note.split('\n').map((line, index) => <p key={index}>{line || '\u00a0'}</p>) : <><NotebookPen size={27} /><p>还没有主题笔记。<br />轻点这里，写下照片背后的故事。</p></>}
                    </div>
                  ) : (
                    <textarea className="library-note-editor" value={libraryNoteTheme.note} onChange={(event) => updateNote(libraryNoteTheme.id, event.target.value)} placeholder="写下这一组照片背后的故事……" autoFocus />
                  )}
                  <div className="note-sheet-actions"><button onClick={() => exportNote(libraryNoteTheme)}><Download size={17} />导出</button><button onClick={() => setShareThemeId(libraryNoteTheme.id)}><Share2 size={17} />转发</button><button className="edit-note-button" onClick={() => setLibraryNoteMode((mode) => mode === 'view' ? 'edit' : 'view')}>{libraryNoteMode === 'view' ? <NotebookPen size={17} /> : <Check size={17} />}{libraryNoteMode === 'view' ? '编辑笔记' : '完成'}</button></div>
                </section>
              </div>
            )}

            {shareTheme && (
              <div className="sheet-backdrop share-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setShareThemeId(null)}>
                <section className="bottom-sheet share-sheet">
                  <div className="sheet-handle" />
                  <header className="sheet-header"><div><span>SHARE THE STORY</span><h2>转发主题笔记</h2></div><button className="round-button light" onClick={() => setShareThemeId(null)}><X size={19} /></button></header>
                  <div className="share-preview"><FileText size={21} /><div><b>{shareTheme.title} · 主题笔记</b><p>{shareTheme.note || '这个主题还没有笔记。'}</p></div></div>
                  <div className="share-options">
                    <button onClick={() => shareNote('微信')}><span className="share-icon wechat"><MessageCircle size={24} /></span><b>微信</b></button>
                    <button onClick={() => shareNote('钉钉')}><span className="share-icon dingtalk"><Send size={23} /></span><b>钉钉</b></button>
                    <button onClick={() => shareNote('系统分享')}><span className="share-icon system"><MoreHorizontal size={25} /></span><b>系统分享</b></button>
                    <button onClick={() => shareNote('复制')}><span className="share-icon copy"><Copy size={22} /></span><b>复制</b></button>
                  </div>
                  <p className="share-explain">微信 / 钉钉将复制完整笔记，打开应用后粘贴即可转发</p>
                </section>
              </div>
            )}

            {toast && <div className="toast"><Check size={15} /><span>{toast}</span></div>}

            <input ref={importInputRef} className="hidden-input" type="file" accept="image/*,.heic,.heif" multiple onChange={handleImport} />
            <input ref={createInputRef} className="hidden-input" type="file" accept="image/*,.heic,.heif" multiple onChange={handleDraftPhotos} />
          </div>
        </div>
        <div className="device-caption"><ShieldCheck size={13} /><span>本地读取 · 安心收藏每一个瞬间</span></div>
      </main>
    </div>
  );
}

export default App;
