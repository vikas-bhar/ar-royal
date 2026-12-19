"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import type { Mode, Options, Room } from "./page";
import type { ObjectDetector } from "@mediapipe/tasks-vision";
const wrap = (n: number) => ((((n + 180) % 360) + 360) % 360) - 180;
const rad = Math.PI / 180;
type Props = {
  mode: Mode;
  stream?: MediaStream;
  room?: Room;
  error: string;
  options: Options;
  leave: () => void;
  tone: (hit: boolean) => void;
  signal: (fire: boolean) => void;
};
export default function Arena({
  mode,
  stream,
  room,
  error,
  options,
  leave,
  tone,
  signal,
}: Props) {
  const video = useRef<HTMLVideoElement>(null),
    aim = useRef({ yaw: 0, pitch: 0, live: false }),
    drag = useRef<number[]>([]),
    lock = useRef(""),
    gun = useRef<HTMLDivElement>(null);
  const bots = mode === "practice" || mode === "waves",
    multi = mode === "room";
  const [wave, next] = useState(1),
    [score, points] = useState(0),
    [time, tick] = useState(45),
    [notice, say] = useState(""),
    [label, tag] = useState(""),
    [status, info] = useState("Starting scanner…"),
    [live, setLive] = useState(false);
  const [targets, place] = useState([
    { yaw: 0, pitch: 0 },
    { yaw: 35, pitch: 7 },
    { yaw: -42, pitch: -6 },
  ]);
  const [view, render] = useState({ yaw: 0, pitch: 0, w: 1, h: 1, t: 0 });
  const me = room?.players.find((p) => p.mine),
    winner = room?.players.findIndex((p) => p.score >= 5) ?? -1;
  const end =
    bots && time <= 0
      ? "Time up"
      : winner >= 0
        ? room?.players[winner].mine
          ? "Victory"
          : `Player ${winner + 1} wins`
        : "";
  const last = useRef(0),
    message = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function flash(text: string) {
    say(text);
    clearTimeout(message.current);
    message.current = setTimeout(() => say(""), 800);
  }
  useEffect(() => {
    let stop = false,
      detector: ObjectDetector | undefined,
      scan: ReturnType<typeof setInterval> | undefined,
      frame = 0,
      origin: number | undefined,
      prev = 0;
    const v = video.current!;
    async function init() {
      if (!stream) return;
      v.srcObject = stream;
      await v.play();
      if (bots || stop) return;
      const { ObjectDetector, FilesetResolver } =
        await import("@mediapipe/tasks-vision");
      const model = await ObjectDetector.createFromOptions(
        await FilesetResolver.forVisionTasks("/wasm"),
        {
          baseOptions: { modelAssetPath: "/model.tflite" },
          runningMode: "VIDEO",
          scoreThreshold: 0.43,
          maxResults: 10,
          categoryAllowlist: multi ? ["person"] : undefined,
        },
      );
      if (stop) {
        model.close();
        return;
      }
      detector = model;
      info("");
      let previous = -1;
      scan = setInterval(() => {
        if (v.readyState < 2 || previous === v.currentTime) return;
        previous = v.currentTime;
        try {
          const results = model.detectForVideo(v, performance.now()).detections;
          let name = "";
          for (const d of results) {
            let box = d.boundingBox;
            if (!box) continue;
            const x = v.videoWidth / 2 - box.originX,
              y = v.videoHeight / 2 - box.originY;
            if (x >= 0 && x <= box.width && y >= 0 && y <= box.height) {
              name = d.categories[0].categoryName;
              break;
            }
          }
          if (multi && results.length) signal(false);
          lock.current = name;
          tag(name);
        } catch {
          clearInterval(scan);
          lock.current = "";
          tag("");
          info("Scanner unavailable");
        }
      }, 150);
    }
    init().catch(() => {
      if (!stop) info("Camera or scanner unavailable");
    });
    function rotate(e: DeviceOrientationEvent) {
      if (e.alpha == null || e.beta == null || e.gamma == null || !options.gyro)
        return;
      const a = e.alpha * rad,
        b = e.beta * rad,
        g = e.gamma * rad;
      const yaw =
        Math.atan2(
          -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g),
          -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g),
        ) / rad;
      origin ??= yaw;
      aim.current = {
        yaw: wrap(yaw - origin),
        pitch: Math.asin(-Math.cos(b) * Math.cos(g)) / rad,
        live: true,
      };
      setLive(true);
    }
    function motion(e: DeviceMotionEvent) {
      const m = e.acceleration;
      if (m && Math.hypot(m.x || 0, m.y || 0, m.z || 0) > 15) signal(false);
    }
    function loop(t: number) {
      if (t - prev >= 25) {
        prev = t;
        render({ ...aim.current, w: innerWidth, h: innerHeight, t });
      }
      frame = requestAnimationFrame(loop);
    }
    if (bots) {
      window.addEventListener("deviceorientation", rotate);
      frame = requestAnimationFrame(loop);
    }
    if (multi) window.addEventListener("devicemotion", motion);
    void init();
    return () => {
      stop = true;
      cancelAnimationFrame(frame);
      clearInterval(scan);
      clearTimeout(message.current);
      detector?.close();
      stream?.getTracks().forEach((t) => t.stop());
      window.removeEventListener("deviceorientation", rotate);
      window.removeEventListener("devicemotion", motion);
    };
  }, []);
  useEffect(() => {
    if (!bots || end) return;
    const timer = setInterval(() => tick((n) => n - 1), 1000);
    return () => clearInterval(timer);
  }, [bots, end]);
  const focal = Math.max(view.w, view.h) * 0.75,
    size = Math.min(190, Math.max(100, Math.min(view.w, view.h) * 0.24));
  const projected = targets.map(({ yaw, pitch }, i) => {
    const dx = wrap(yaw - view.yaw + Math.sin(view.t / 950 + i) * 2),
      dy = view.pitch - pitch + Math.cos(view.t / 720 + i) * 1.7,
      x = focal * Math.tan(dx * rad),
      y = focal * Math.tan(dy * rad);
    return {
      x,
      y,
      dx,
      dy,
      visible:
        Math.abs(dx) < 85 &&
        Math.abs(dy) < 85 &&
        Math.abs(x) < view.w / 2 &&
        Math.abs(y) < view.h / 2,
    };
  });
  const match = projected.findIndex(
      (p) =>
        p.visible && Math.abs(p.x) < size * 0.45 && Math.abs(p.y) < size * 0.25,
    ),
    nearest = projected.reduce((a, b) =>
      Math.hypot(a.dx, a.dy) < Math.hypot(b.dx, b.dy) ? a : b,
    );
  function fire() {
    if (end || me?.down || Date.now() - last.current < 190) return;
    last.current = Date.now();
    const hit = bots ? match >= 0 : !!lock.current;
    tone(hit);
    if (options.haptics) navigator.vibrate?.(hit ? 45 : 18);
    gun.current?.animate(
      [
        { transform: "translateY(0)" },
        { transform: "translateY(22px) scale(1.07)" },
        { transform: "translateY(0)" },
      ],
      { duration: 165 },
    );
    if (!hit) return;
    if (multi) {
      signal(true);
      flash("Tag sent");
      return;
    }
    points((n) => n + 1);
    flash(bots ? "+100" : lock.current + " +1");
    if (bots) {
      if (targets.length > 1) place(targets.filter((_, i) => i !== match));
      else {
        next(wave + 1);
        tick(45);
        flash(`Wave ${wave + 1}`);
        place(
          Array.from({ length: Math.min(wave + 3, 10) }, (_, i) => ({
            yaw: wrap(view.yaw + (i * 360) / Math.min(wave + 3, 10)),
            pitch: Math.random() * 36 - 18,
          })),
        );
      }
    }
  }
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (e.code === "Space") {
        e.preventDefault();
        fire();
      }
      if (e.key === "Escape") leave();
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });
  return (
    <div
      className="arena"
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button")) return;
        drag.current = [e.clientX, e.clientY, view.yaw, view.pitch];
        if (live || !bots) fire();
      }}
      onPointerMove={(e) => {
        if (!drag.current.length || live || !bots) return;
        const [x, y, a, b] = drag.current;
        aim.current = {
          yaw: wrap(a + (x - e.clientX) * 0.16),
          pitch: Math.max(-80, Math.min(80, b + (e.clientY - y) * 0.16)),
          live: false,
        };
      }}
      onPointerCancel={() => (drag.current = [])}
      onPointerUp={(e) => {
        const [x, y] = drag.current;
        if (!live && bots && Math.hypot(e.clientX - x, e.clientY - y) < 8)
          fire();
        drag.current = [];
      }}
    >
      {stream ? (
        <video ref={video} muted playsInline autoPlay />
      ) : (
        <div
          className="simulation"
          style={{
            backgroundPosition: `calc(50% - ${view.yaw * 10}px) ${50 + view.pitch * 0.6}%`,
          }}
        />
      )}
      {bots &&
        projected.map(
          (p, i) =>
            p.visible && (
              <div
                key={i}
                className="bot"
                style={{
                  width: size,
                  left: `calc(50% + ${p.x}px)`,
                  top: `calc(50% + ${p.y}px)`,
                }}
              />
            ),
        )}
      {bots && !projected.some((p) => p.visible) && (
        <ArrowUp
          className="guide"
          style={{
            transform: `translate(-50%,-50%) rotate(${Math.atan2(nearest.dx, -nearest.dy)}rad) translateY(-95px)`,
          }}
        />
      )}
      <div ref={gun} className="gun" />
      <div className={"aim " + ((bots ? match >= 0 : label) ? "locked" : "")}>
        +
      </div>
      <div className="hud">
        <div>
          {bots
            ? `WAVE ${wave}  /  ${time}s  /  ${score * 100} PTS`
            : multi
              ? `${room?.code}  /  ${me?.score} OF 5 TAGS`
              : `HITS  /  ${score}`}
        </div>
        <button aria-label="Exit game" className="square" onClick={leave}>
          <X />
        </button>
      </div>
      <div className="feedback">
        {error ||
          (me?.down
            ? `Respawning ${Math.ceil(me.down / 1000)}`
            : notice || (bots ? "" : status || label))}
      </div>
      <div className="hint">
        {bots && !live
          ? "Drag to aim · Tap to fire"
          : multi && room?.players.filter((p) => p.ready).length === 1
            ? "Waiting for players"
            : "Tap to fire"}
      </div>
      {end && (
        <div className="overlay">
          <section className="dialog">
            <h2>{end}</h2>
            <p>
              {bots
                ? `Wave ${wave} · ${score * 100} points`
                : `Your tags: ${me?.score}`}
            </p>
            <div className="actions">
              {bots && (
                <button
                  className="primary"
                  onClick={() => {
                    next(1);
                    points(0);
                    tick(45);
                    place([
                      { yaw: view.yaw, pitch: 0 },
                      { yaw: view.yaw + 35, pitch: 8 },
                      { yaw: view.yaw - 42, pitch: -6 },
                    ]);
                  }}
                >
                  Play again
                </button>
              )}
              <button onClick={leave}>Main menu</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
