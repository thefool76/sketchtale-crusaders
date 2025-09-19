import React from 'react';
import { Button } from './retroui/Button';
import { cn } from '../lib/utils';
import { PenLine, Eraser, Square, Circle, Triangle, PaintBucket } from 'lucide-react';

type Tool = 'pen' | 'eraser' | 'rect' | 'circle' | 'triangle' | 'fill';

interface DrawingCanvasProps {
  prompt?: string;
  width?: number;
  height?: number;
  onSave?: (dataUrl: string) => void | Promise<void>;
}

const TOOL_OPTIONS: Array<{
  id: Tool;
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}> = [
  { id: 'pen', label: 'Pencil', icon: PenLine },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'triangle', label: 'Triangle', icon: Triangle },
  { id: 'fill', label: 'Fill', icon: PaintBucket },
];

const COLOR_PALETTE = [
  '#111827',
  '#f97316',
  '#f59e0b',
  '#22d3ee',
  '#0ea5e9',
  '#8b5cf6',
  '#ec4899',
  '#10b981',
  '#84cc16',
  '#ffffff',
  '#000000',
];

const DEFAULT_BACKGROUND = '#ffffff';

const hexToRgba = (hex: string): [number, number, number, number] => {
  const normalized = hex.replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((char) => char + char)
          .join('')
      : normalized;
  const value = parseInt(full, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return [r, g, b, 255];
};

const colorMatches = (
  data: Uint8ClampedArray,
  index: number,
  target: readonly [number, number, number, number]
) => {
  const r = data[index] ?? 0;
  const g = data[index + 1] ?? 0;
  const b = data[index + 2] ?? 0;
  const a = data[index + 3] ?? 0;

  return r === target[0] && g === target[1] && b === target[2] && a === target[3];
};

const setPixel = (
  data: Uint8ClampedArray,
  index: number,
  color: readonly [number, number, number, number]
) => {
  const [r, g, b, a] = color;
  data[index] = r;
  data[index + 1] = g;
  data[index + 2] = b;
  data[index + 3] = a;
};

const DEFAULT_CANVAS_SIZE = 640;

export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  prompt,
  width = DEFAULT_CANVAS_SIZE,
  height = DEFAULT_CANVAS_SIZE,
  onSave,
}) => {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const ctxRef = React.useRef<CanvasRenderingContext2D | null>(null);
  const isDrawingRef = React.useRef(false);
  const prevPointRef = React.useRef<{ x: number; y: number } | null>(null);
  const startPointRef = React.useRef<{ x: number; y: number } | null>(null);
  const snapshotRef = React.useRef<ImageData | null>(null);

  const [tool, setTool] = React.useState<Tool>('pen');
  const [color, setColor] = React.useState<string>('#111827');
  const [brushSize, setBrushSize] = React.useState<number>(5);
  const [isDirty, setIsDirty] = React.useState<boolean>(false);
  const [saveState, setSaveState] = React.useState<'idle' | 'saving' | 'saved'>('idle');
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d', {
      willReadFrequently: true,
    }) as CanvasRenderingContext2D | null;
    if (!context) return;

    ctxRef.current = context;
    context.lineCap = 'round';
    context.lineJoin = 'round';

    context.fillStyle = DEFAULT_BACKGROUND;
    context.fillRect(0, 0, width, height);
  }, [width, height]);

  React.useEffect(() => {
    if (saveState !== 'saved') return;
    const timeout = window.setTimeout(() => setSaveState('idle'), 2000);
    return () => window.clearTimeout(timeout);
  }, [saveState]);

  const getContext = React.useCallback(() => {
    return ctxRef.current;
  }, []);

  const getPointerPosition = (
    event: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: Math.round((event.clientX - rect.left) * scaleX),
      y: Math.round((event.clientY - rect.top) * scaleY),
    };
  };

  const drawShape = (
    ctx: CanvasRenderingContext2D,
    start: { x: number; y: number },
    end: { x: number; y: number }
  ) => {
    ctx.lineWidth = brushSize;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;

    if (tool === 'rect') {
      const w = end.x - start.x;
      const h = end.y - start.y;
      ctx.strokeRect(start.x, start.y, w, h);
      return;
    }

    if (tool === 'circle') {
      const radius = Math.sqrt((end.x - start.x) ** 2 + (end.y - start.y) ** 2);
      ctx.beginPath();
      ctx.arc(start.x, start.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    if (tool === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(start.x, end.y);
      ctx.lineTo((start.x + end.x) / 2, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.closePath();
      ctx.stroke();
    }
  };

  const floodFill = (ctx: CanvasRenderingContext2D, startX: number, startY: number) => {
    const { width: canvasWidth, height: canvasHeight } = ctx.canvas;
    const imageData = ctx.getImageData(0, 0, canvasWidth, canvasHeight);
    const data = imageData.data;
    const startIndex = (startY * canvasWidth + startX) * 4;

    const targetColor: [number, number, number, number] = [
      data[startIndex] ?? 0,
      data[startIndex + 1] ?? 0,
      data[startIndex + 2] ?? 0,
      data[startIndex + 3] ?? 0,
    ];
    const fillColor = hexToRgba(color);

    if (colorMatches(data, startIndex, fillColor)) {
      return;
    }

    const stack: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];

    while (stack.length > 0) {
      const { x, y } = stack.pop()!;
      const idx = (y * canvasWidth + x) * 4;

      if (!colorMatches(data, idx, targetColor)) {
        continue;
      }

      setPixel(data, idx, fillColor);

      if (x > 0) stack.push({ x: x - 1, y });
      if (x < canvasWidth - 1) stack.push({ x: x + 1, y });
      if (y > 0) stack.push({ x, y: y - 1 });
      if (y < canvasHeight - 1) stack.push({ x, y: y + 1 });
    }

    ctx.putImageData(imageData, 0, 0);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const ctx = getContext();
    if (!ctx) return;

    const { x, y } = getPointerPosition(event);

    if (tool === 'fill') {
      floodFill(ctx, x, y);
      setIsDirty(true);
      return;
    }

    isDrawingRef.current = true;
    prevPointRef.current = { x, y };
    startPointRef.current = { x, y };
    snapshotRef.current = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);

    if (tool === 'pen' || tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(x, y);
    }

    (event.target as HTMLCanvasElement).setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = getContext();
    if (!ctx || !isDrawingRef.current) return;

    const current = getPointerPosition(event);

    if (tool === 'pen' || tool === 'eraser') {
      ctx.lineWidth = tool === 'pen' ? brushSize : brushSize * 2;
      ctx.strokeStyle = tool === 'pen' ? color : DEFAULT_BACKGROUND;
      ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';

      ctx.lineTo(current.x, current.y);
      ctx.stroke();
      prevPointRef.current = current;
      setIsDirty(true);
      return;
    }

    if (!startPointRef.current || !snapshotRef.current) return;

    ctx.globalCompositeOperation = 'source-over';
    ctx.putImageData(snapshotRef.current, 0, 0);
    drawShape(ctx, startPointRef.current, current);
    prevPointRef.current = current;
  };

  const finishDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = getContext();
    if (!ctx) return;

    if (tool === 'pen' || tool === 'eraser') {
      ctx.closePath();
      ctx.globalCompositeOperation = 'source-over';
    } else if (tool !== 'fill' && startPointRef.current) {
      const endPoint = prevPointRef.current ?? startPointRef.current;
      drawShape(ctx, startPointRef.current, endPoint);
      setIsDirty(true);
    }

    isDrawingRef.current = false;
    prevPointRef.current = null;
    startPointRef.current = null;
    snapshotRef.current = null;

    try {
      (event.target as HTMLCanvasElement).releasePointerCapture(event.pointerId);
    } catch (error) {
      // no-op: pointer capture may already be released
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    finishDrawing(event);
  };

  const handlePointerLeave = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    finishDrawing(event);
  };

  const clearCanvas = () => {
    const ctx = getContext();
    if (!ctx) return;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = DEFAULT_BACKGROUND;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    setIsDirty(false);
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !onSave) return;

    const dataUrl = canvas.toDataURL('image/png');
    setIsSaving(true);
    setSaveState('saving');
    try {
      await Promise.resolve(onSave(dataUrl));
      setSaveState('saved');
      setIsDirty(false);
    } catch (error) {
      console.error('Failed to save drawing', error);
      setSaveState('idle');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="font-sans text-xs uppercase tracking-wide text-zinc-600">Prompt</p>
        <div className="rounded-md border border-black/20 bg-white/80 p-3 text-sm font-medium text-zinc-900">
          {prompt || 'Prompt will appear soon.'}
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,250px)_1fr] lg:items-start">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {TOOL_OPTIONS.map(({ id, label, icon: Icon }) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={tool === id ? 'default' : 'secondary'}
                className="gap-2"
                onClick={() => setTool(id)}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="font-sans text-xs uppercase tracking-wide text-zinc-600">
              Brush size
            </span>
            <input
              type="range"
              min={1}
              max={20}
              value={brushSize}
              onChange={(event) => setBrushSize(Number(event.target.value))}
              className="w-full max-w-xs accent-orange-500"
            />
            <span className="font-mono text-sm text-zinc-700">{brushSize}px</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {COLOR_PALETTE.map((paletteColor) => (
              <button
                key={paletteColor}
                type="button"
                title={paletteColor}
                onClick={() => setColor(paletteColor)}
                className={cn(
                  'h-9 w-9 rounded-full border-2 border-black/20 transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black',
                  tool === 'eraser' && paletteColor === DEFAULT_BACKGROUND
                    ? 'ring-2 ring-black'
                    : color === paletteColor
                      ? 'ring-2 ring-black'
                      : ''
                )}
                style={{ backgroundColor: paletteColor }}
              />
            ))}
          </div>
        </div>

        <div className="rounded-md border-2 border-black bg-white p-2 shadow-inner">
          <div
            className="relative mx-auto w-full max-w-full aspect-square"
            style={{ maxHeight: '70vh' }}
          >
            <canvas
              ref={canvasRef}
              width={width}
              height={height}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerLeave}
              onPointerCancel={handlePointerUp}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" size="sm" variant="secondary" onClick={clearCanvas}>
          Clear canvas
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={handleSave}
          disabled={!isDirty || isSaving}
          className="min-w-[140px]"
          loading={isSaving}
          loadingText="Saving…"
        >
          {saveState === 'saved' ? 'Saved!' : 'Save drawing'}
        </Button>
      </div>
    </div>
  );
};
