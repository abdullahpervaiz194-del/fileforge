"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser, PenTool, Type } from "lucide-react";

interface SignaturePadProps {
  onChange: (pngDataUrl: string) => void;
}

const INK_COLORS = [
  { label: "Ink Black", value: "#0f172a" },
  { label: "Royal Navy", value: "#1e3a8a" },
  { label: "Indigo", value: "#4338ca" },
];

export function SignaturePad({ onChange }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [color, setColor] = useState(INK_COLORS[0].value);
  const [typedText, setTypedText] = useState("");
  const [hasStroke, setHasStroke] = useState(false);

  const exportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange(canvas.toDataURL("image/png"));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    setTypedText("");
    onChange("");
  };

  useEffect(() => {
    if (mode !== "type") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!typedText.trim()) {
      setHasStroke(false);
      onChange("");
      return;
    }
    ctx.fillStyle = color;
    ctx.font = 'italic 600 54px "Brush Script MT", "Segoe Script", Georgia, serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(typedText.trim(), canvas.width / 2, canvas.height / 2);
    setHasStroke(true);
    onChange(canvas.toDataURL("image/png"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typedText, color, mode]);

  function getPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (mode !== "draw") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    setHasStroke(true);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || mode !== "draw") return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  function onPointerUp() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    exportPng();
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#27272a] dark:bg-[#09090b]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-[#27272a] dark:bg-[#18181b]">
          <button
            type="button"
            onClick={() => {
              clear();
              setMode("draw");
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              mode === "draw"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            Draw
          </button>
          <button
            type="button"
            onClick={() => {
              clear();
              setMode("type");
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              mode === "type"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            Type
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            {INK_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                onClick={() => setColor(c.value)}
                className={`h-5 w-5 rounded-full border-2 transition ${
                  color === c.value
                    ? "scale-110 border-indigo-500 ring-2 ring-indigo-500/30"
                    : "border-slate-300 dark:border-zinc-700"
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={clear}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-red-600 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-400 dark:hover:text-red-400"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {mode === "type" && (
        <input
          type="text"
          value={typedText}
          onChange={(e) => setTypedText(e.target.value)}
          placeholder="Type your full name (e.g. Alex Morgan)"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#18181b] dark:text-white"
        />
      )}

      <div className="relative overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white dark:border-[#3f3f46]">
        <canvas
          ref={canvasRef}
          width={600}
          height={180}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`h-40 w-full touch-none ${mode === "draw" ? "cursor-crosshair" : "cursor-default"}`}
        />
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
            {mode === "draw"
              ? "Draw your signature here with mouse or touch"
              : "Signature preview will appear here as you type"}
          </div>
        )}
      </div>
    </div>
  );
}
