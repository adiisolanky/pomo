import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pencil,
  Eraser,
  Undo2,
  Trash2,
  Maximize2,
  Minimize2,
  Minus,
  PenTool,
} from 'lucide-react';
import {
  fetchBoardStrokes,
  persistBoardStroke,
  deletePersistedBoardStroke,
  clearPersistedBoardStrokes,
} from '../supabase/db';
import { useAuth } from '../hooks/useAuth';
import { useRoom } from '../hooks/useRoom';

const BRUSH_COLORS = ['#B8A5FF', '#F4B8CC', '#F4F1F8', '#9EE6C8', '#9AC7FF', '#F5CE8F'];
const BATCH_INTERVAL_MS = 90;

function drawSingleStroke(ctx, stroke, width, height) {
  const pts = stroke?.points;
  if (!pts || pts.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const scaledSize = Math.max(1.5, (stroke.size || 3) * (width / 460));
  ctx.lineWidth = stroke.tool === 'eraser' ? scaledSize * 3.2 : scaledSize;

  if (stroke.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.fillStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = stroke.color || '#B8A5FF';
    ctx.fillStyle = stroke.color || '#B8A5FF';
  }

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x * width, pts[0].y * height, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x * width, pts[0].y * height);

  for (let i = 1; i < pts.length - 1; i++) {
    const midX = ((pts[i].x + pts[i + 1].x) / 2) * width;
    const midY = ((pts[i].y + pts[i + 1].y) / 2) * height;
    ctx.quadraticCurveTo(pts[i].x * width, pts[i].y * height, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x * width, last.y * height);
  ctx.stroke();
  ctx.restore();
}

export default function DrawingBoard() {
  const { user } = useAuth();
  const {
    roomId,
    realtimeReady,
    registerBoardHandlers,
    broadcastBoardStroke,
    broadcastBoardUndo,
    broadcastBoardClear,
  } = useRoom();

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [tool, setTool] = useState('pencil');
  const [color, setColor] = useState('#B8A5FF');
  const [brushSize, setBrushSize] = useState(3);
  const [strokeCount, setStrokeCount] = useState(0);
  const [myUndoCount, setMyUndoCount] = useState(0);
  const [hasUnread, setHasUnread] = useState(false);

  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const strokesRef = useRef({});
  const myStrokeIdsRef = useRef([]);
  const activeStrokeRef = useRef(null);
  const isDrawingRef = useRef(false);
  const batchTimerRef = useRef(null);
  const dirtyRef = useRef(false);
  const openRef = useRef(open);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    if (!width || !height) return;

    ctx.clearRect(0, 0, width, height);

    const ordered = Object.values(strokesRef.current).sort(
      (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
    );
    for (const stroke of ordered) {
      drawSingleStroke(ctx, stroke, width, height);
    }
    if (activeStrokeRef.current) {
      drawSingleStroke(ctx, activeStrokeRef.current, width, height);
    }
  }, []);

  const updateCounts = useCallback(() => {
    setStrokeCount(Object.keys(strokesRef.current).length);
    myStrokeIdsRef.current = myStrokeIdsRef.current.filter((id) => Boolean(strokesRef.current[id]));
    setMyUndoCount(myStrokeIdsRef.current.length);
  }, []);

  const syncCanvasResolution = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    if (!width || !height) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawAll();
  }, [redrawAll]);

  // Hydrate persisted strokes once when entering a room
  useEffect(() => {
    if (!roomId) {
      strokesRef.current = {};
      myStrokeIdsRef.current = [];
      setStrokeCount(0);
      setMyUndoCount(0);
      return () => {};
    }

    let cancelled = false;
    fetchBoardStrokes(roomId)
      .then((initialMap) => {
        if (cancelled) return;
        strokesRef.current = { ...(initialMap || {}) };
        myStrokeIdsRef.current = Object.entries(strokesRef.current)
          .filter(([, s]) => s?.uid === user?.uid)
          .sort((a, b) => (a[1]?.createdAt || 0) - (b[1]?.createdAt || 0))
          .map(([id]) => id);
        updateCounts();
        redrawAll();
      })
      .catch((err) => console.warn('Could not load saved strokes:', err));

    return () => {
      cancelled = true;
    };
  }, [roomId, user?.uid, updateCounts, redrawAll]);

  // Register live Supabase Realtime Broadcast handlers for instant partner sync
  useEffect(() => {
    registerBoardHandlers({
      onStroke: (stroke) => {
        if (!stroke?.id) return;
        strokesRef.current[stroke.id] = stroke;
        if (stroke.uid !== user?.uid && !openRef.current) {
          setHasUnread(true);
        }
        updateCounts();
        redrawAll();
      },
      onUndo: (strokeId) => {
        delete strokesRef.current[strokeId];
        updateCounts();
        redrawAll();
      },
      onClear: () => {
        strokesRef.current = {};
        myStrokeIdsRef.current = [];
        updateCounts();
        redrawAll();
      },
    });

    return () => {
      registerBoardHandlers({ onStroke: null, onUndo: null, onClear: null });
      if (batchTimerRef.current) {
        window.clearInterval(batchTimerRef.current);
        batchTimerRef.current = null;
      }
    };
  }, [registerBoardHandlers, user?.uid, updateCounts, redrawAll]);

  // Resize canvas whenever opened, expanded, or window resizes
  useEffect(() => {
    if (!open) return () => {};
    const raf = window.requestAnimationFrame(syncCanvasResolution);
    const observer = new ResizeObserver(() => syncCanvasResolution());
    if (wrapRef.current) observer.observe(wrapRef.current);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [open, expanded, syncCanvasResolution]);

  // Stream live updates via Realtime Broadcast (zero DB cost) & persist once on stroke end!
  const emitActiveStroke = useCallback(
    (persist = false) => {
      const stroke = activeStrokeRef.current;
      if (!stroke || !roomId) return;
      if (!persist && !dirtyRef.current) return;
      dirtyRef.current = false;

      const payload = {
        id: stroke.id,
        uid: stroke.uid,
        tool: stroke.tool,
        color: stroke.color,
        size: stroke.size,
        points: stroke.points,
        createdAt: stroke.createdAt,
      };
      strokesRef.current[stroke.id] = payload;
      broadcastBoardStroke(payload);

      if (persist) {
        persistBoardStroke(roomId, payload).catch((err) => {
          console.warn('Could not persist stroke:', err);
        });
      }
    },
    [roomId, broadcastBoardStroke]
  );

  const getNormalizedPoint = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return {
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
    };
  };

  const handlePointerDown = (e) => {
    if (!roomId || !user) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);

    const pt = getNormalizedPoint(e);
    if (!pt) return;

    const strokeId = `${Date.now()}_${user.uid.slice(0, 6)}_${Math.random().toString(36).slice(2, 5)}`;
    const stroke = {
      id: strokeId,
      uid: user.uid,
      tool,
      color,
      size: brushSize,
      points: [pt],
      createdAt: Date.now(),
    };
    activeStrokeRef.current = stroke;
    isDrawingRef.current = true;
    dirtyRef.current = true;
    redrawAll();

    if (batchTimerRef.current) window.clearInterval(batchTimerRef.current);
    batchTimerRef.current = window.setInterval(() => {
      emitActiveStroke(false);
    }, BATCH_INTERVAL_MS);
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.004) return;

    pts.push(pt);
    dirtyRef.current = true;
    redrawAll();
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (batchTimerRef.current) {
      window.clearInterval(batchTimerRef.current);
      batchTimerRef.current = null;
    }

    const stroke = activeStrokeRef.current;
    if (stroke) {
      if (!myStrokeIdsRef.current.includes(stroke.id)) {
        myStrokeIdsRef.current.push(stroke.id);
      }
      emitActiveStroke(true);
      activeStrokeRef.current = null;
      updateCounts();
      redrawAll();
    }
  };

  const handleUndo = async () => {
    if (!roomId || myStrokeIdsRef.current.length === 0) return;
    const lastId = myStrokeIdsRef.current.pop();
    delete strokesRef.current[lastId];
    updateCounts();
    redrawAll();
    broadcastBoardUndo(lastId);
    try {
      await deletePersistedBoardStroke(roomId, lastId);
    } catch (err) {
      console.warn('Undo failed:', err);
    }
  };

  const handleClear = async () => {
    if (!roomId || strokeCount === 0) return;
    strokesRef.current = {};
    myStrokeIdsRef.current = [];
    updateCounts();
    redrawAll();
    broadcastBoardClear();
    try {
      await clearPersistedBoardStrokes(roomId);
    } catch (err) {
      console.warn('Clear canvas failed:', err);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className="board-fab"
        onClick={() => {
          setHasUnread(false);
          setOpen(true);
        }}
        aria-label="Open shared drawing board"
      >
        <PenTool size={16} color="#B8A5FF" />
        <span>Shared Board</span>
        {hasUnread && <span className="board-fab-dot" aria-label="New strokes from partner" />}
      </button>
    );
  }

  return (
    <aside
      className={`board-dock ${expanded ? 'expanded' : ''}`}
      aria-label="Shared drawing board"
    >
      <div className="board-header">
        <div className="board-title-group">
          <PenTool size={15} color="#B8A5FF" />
          <span>Shared Board</span>
          <span className="badge badge-muted">{realtimeReady ? 'Live' : 'Connecting'}</span>
        </div>

        <div className="board-header-actions">
          <button
            type="button"
            className="board-tool-btn"
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? 'Compact board' : 'Expand board'}
            aria-label={expanded ? 'Compact board' : 'Expand board'}
          >
            {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <button
            type="button"
            className="board-tool-btn"
            onClick={() => setOpen(false)}
            title="Minimize board"
            aria-label="Minimize board"
          >
            <Minus size={16} />
          </button>
        </div>
      </div>

      <div
        ref={wrapRef}
        className={`board-canvas-wrap ${tool === 'eraser' ? 'eraser' : ''}`}
      >
        <canvas
          ref={canvasRef}
          className="board-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={finishStroke}
        />
        {strokeCount === 0 && (
          <div className="board-empty-hint">Sketch notes, diagrams, or encouragement together</div>
        )}
      </div>

      <div className="board-toolbar">
        <div className="board-tool-group">
          <button
            type="button"
            className={`board-tool-btn ${tool === 'pencil' ? 'active' : ''}`}
            onClick={() => setTool('pencil')}
            title="Pencil"
            aria-label="Pencil tool"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className={`board-tool-btn ${tool === 'eraser' ? 'active' : ''}`}
            onClick={() => setTool('eraser')}
            title="Eraser"
            aria-label="Eraser tool"
          >
            <Eraser size={15} />
          </button>
        </div>

        <div className="board-tool-group" role="group" aria-label="Brush color">
          {BRUSH_COLORS.map((swatch) => (
            <button
              key={swatch}
              type="button"
              className={`board-color-dot ${color === swatch && tool === 'pencil' ? 'active' : ''}`}
              style={{ backgroundColor: swatch }}
              onClick={() => {
                setColor(swatch);
                setTool('pencil');
              }}
              aria-label={`Color ${swatch}`}
            />
          ))}
        </div>

        <div className="board-tool-group">
          <input
            type="range"
            min={1.5}
            max={12}
            step={0.5}
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="board-size-slider"
            title={`Brush size: ${brushSize}`}
            aria-label="Brush size"
          />
          <button
            type="button"
            className="board-tool-btn"
            onClick={handleUndo}
            disabled={myUndoCount === 0}
            title="Undo your last stroke"
            aria-label="Undo"
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="board-tool-btn"
            onClick={handleClear}
            disabled={strokeCount === 0}
            title="Clear canvas"
            aria-label="Clear canvas"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
