"use client";
import { useEffect, useState, useRef } from "react";
import {
  Volume2,
  VolumeX,
  Settings,
  ChevronsRight,
  Crosshair,
  Users,
  X,
  CircleHelp,
  Drone,
  Scan,
  MonitorPlay,
  ArrowRight,
  Copy,
  Check,
} from "lucide-react";
import Arena from "./arena";
export type Mode = "waves" | "camera" | "practice" | "room";
export type Room = {
  code: string;
  players: { mine: boolean; score: number; down: number; ready: boolean }[];
};
export type Options = { sound: boolean; haptics: boolean; gyro: boolean };
type Permission = { requestPermission?: () => Promise<string> };
export default function Home() {
  const [panel, set] = useState(""),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [code, input] = useState(""),
    [room, sync] = useState<Room>(),
    [copied, copy] = useState(false);
  const [game, start] = useState<{ mode: Mode; stream?: MediaStream }>();
  const [options, change] = useState<Options>({
    sound: true,
    haptics: true,
    gyro: true,
  });
  const id = useRef(""),
    audio = useRef<AudioContext | null>(null),
    lock = useRef(false),
    pending = useRef(false),
    react = useRef(0),
    key = useRef("");
  useEffect(() => {
    id.current = crypto.randomUUID();
    try {
      const s = localStorage.getItem("vector");
      if (s) change(JSON.parse(s));
    } catch {}
  }, []);
  function toggle(k: keyof Options) {
    const next = { ...options, [k]: !options[k] };
    change(next);
    try {
      localStorage.setItem("vector", JSON.stringify(next));
    } catch {}
  }
  function tone(hit = false) {
    if (!options.sound) return;
    try {
      const a = (audio.current ??= new AudioContext());
      void a.resume();
      const o = a.createOscillator(),
        g = a.createGain(),
        t = a.currentTime;
      o.type = "triangle";
      o.frequency.setValueAtTime(hit ? 1100 : 390, t);
      o.frequency.exponentialRampToValueAtTime(hit ? 540 : 36, t + 0.13);
      g.gain.setValueAtTime(0.34, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g).connect(a.destination);
      o.start();
      o.stop(t + 0.21);
    } catch {}
  }
  function open(name: string) {
    set(name);
    err("");
    tone();
  }
  function leave() {
    const old = key.current;
    key.current = "";
    if (old)
      void fetch("/api/room", {
        method: "POST",
        body: JSON.stringify({ action: "leave", code: old, id: id.current }),
        keepalive: true,
      }).catch(() => {});
    sync(undefined);
    start(undefined);
    set("");
    err("");
    pending.current = false;
    react.current = 0;
  }
  async function request(action: string, ready = false) {
    if (lock.current) return;
    lock.current = true;
    const entering = action !== "poll",
      old = key.current;
    if (entering) {
      wait(true);
      err("");
    }
    const shot = pending.current;
    pending.current = false;
    try {
      const res = await fetch("/api/room", {
        method: "POST",
        body: JSON.stringify({
          action,
          id: id.current,
          code: old || code,
          ready,
          react: Date.now() - react.current < 500,
          shot,
        }),
        signal: AbortSignal.timeout(5000),
      });
      const result = await res.json();
      if (old !== key.current) return;
      if (result.error) {
        if (!entering) {
          leave();
          set("Multiplayer");
        }
        err(result.error);
        return;
      }
      key.current = result.code;
      sync(result);
      err("");
      if (entering) set("Squad lobby");
    } catch {
      if (old === key.current) err("Connection interrupted. Try again.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const active = game?.mode === "room";
  const roomCode = room?.code;
  useEffect(() => {
    if (!roomCode) return;
    const i = setInterval(
      () => void request("poll", active),
      active ? 320 : 1100,
    );
    return () => clearInterval(i);
  }, [roomCode, active]);
  async function deploy(mode: Mode) {
    wait(true);
    tone();
    err("");
    try {
      if (options.gyro) {
        for (const sensor of [
          window.DeviceOrientationEvent,
          window.DeviceMotionEvent,
        ] as Permission[]) {
          try {
            void sensor?.requestPermission?.().catch(() => {});
          } catch {}
        }
      }
      if (mode === "practice") start({ mode });
      else {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
          },
          audio: false,
        });
        start({ mode, stream });
      }
    } catch {
      err(
        "Camera unavailable. Allow camera access in your browser on HTTPS, or try Practice.",
      );
    } finally {
      wait(false);
    }
  }
  if (game)
    return (
      <Arena
        {...game}
        options={options}
        room={room}
        error={error}
        leave={leave}
        tone={tone}
        signal={(fire) => {
          if (fire) pending.current = true;
          else react.current = Date.now();
        }}
      />
    );
  return (
    <main
      className="home"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) leave();
      }}
    >
      <div className="land" />
      <div className="shade" />
      <header>
        <div className="brand">
          <svg width="56" height="40" viewBox="0 0 56 40" fill="currentColor">
            <path d="M0 2h12l16 25L44 2h12L33 38H23Z" />
            <path d="M18 2h20L28 18Z" />
          </svg>
          <span />
          <small>
            <i />
            SYSTEM ONLINE
          </small>
        </div>
        <nav>
          <button
            className="square"
            aria-label="Toggle sound"
            onClick={() => {
              if (options.sound) tone();
              toggle("sound");
            }}
          >
            {options.sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            className="square"
            aria-label="Settings"
            onClick={() => open("Settings")}
          >
            <Settings />
          </button>
        </nav>
      </header>
      <section className="menu">
        <h1>
          VECTOR<b>STRIKE</b>
        </h1>
        <div className="actions">
          <button className="primary" onClick={() => open("Solo play")}>
            <Crosshair />
            Solo play
            <ChevronsRight />
          </button>
          <button onClick={() => open("Multiplayer")}>
            <Users />
            Multiplayer
            <ChevronsRight />
          </button>
        </div>
      </section>
      <footer>
        <button onClick={() => open("How to play")}>
          <CircleHelp />
          How to play
        </button>
        <small>
          V.1.0.0 <em />
        </small>
      </footer>
      {panel && (
        <div
          className="overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) leave();
          }}
        >
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label={panel}
          >
            <div className="row">
              <h2>{panel}</h2>
              <button
                className="square"
                aria-label="Close"
                disabled={busy}
                onClick={leave}
              >
                <X />
              </button>
            </div>
            {panel === "Settings" &&
              (["sound", "haptics", "gyro"] as const).map((k, i) => (
                <button
                  key={k}
                  className="setting"
                  role="switch"
                  aria-checked={options[k]}
                  onClick={() => toggle(k)}
                >
                  {["Sound effects", "Vibration", "Gyroscope"][i]}
                  <span />
                </button>
              ))}
            {panel === "How to play" && (
              <>
                <p>
                  <strong>01 / AIM</strong>Allow camera and motion access. Hold
                  your phone upright and turn or tilt to aim. Stand still in a
                  clear space. Play only with consenting friends.
                </p>
                <p>
                  <strong>02 / FIRE</strong>Tap anywhere or press Space to
                  shoot. In drone waves, follow the direction indicator and
                  clear each wave before time runs out. Drag to aim without a
                  gyro.
                </p>
                <p>
                  <strong>03 / MULTIPLAYER</strong>Share your room code. Aim at
                  a player and fire when the reticle turns orange. A tag
                  requires another phone to detect a person or a sudden
                  movement. First to five wins.
                </p>
              </>
            )}
            {panel === "Solo play" && (
              <>
                <p>
                  Camera and motion access enable live play. Video stays on your
                  device.
                </p>
                <div className="actions">
                  <button
                    disabled={busy}
                    className="primary"
                    onClick={() => deploy("waves")}
                  >
                    <Drone />
                    Drone waves
                    <ArrowRight />
                  </button>
                  <button disabled={busy} onClick={() => deploy("camera")}>
                    <Scan />
                    Camera only
                    <ArrowRight />
                  </button>
                  <button disabled={busy} onClick={() => deploy("practice")}>
                    <MonitorPlay />
                    Practice
                    <ArrowRight />
                  </button>
                </div>
                <p>
                  Camera only: aim at everyday objects without virtual targets.
                  Practice: drone waves without a camera.
                </p>
              </>
            )}
            {panel === "Multiplayer" && (
              <>
                <p>Local camera tag for 2–6 players. First to 5 tags wins.</p>
                <div className="actions">
                  <button
                    disabled={busy}
                    className="primary"
                    onClick={() => request("create")}
                  >
                    <Users />
                    Create room
                    <ArrowRight />
                  </button>
                  <input
                    aria-label="Room code"
                    value={code}
                    placeholder="ROOM CODE"
                    onChange={(e) =>
                      input(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z]/g, "")
                          .slice(0, 4),
                      )
                    }
                  />
                  <button
                    disabled={busy || code.length !== 4}
                    onClick={() => request("join")}
                  >
                    Join room
                    <ArrowRight />
                  </button>
                </div>
              </>
            )}
            {panel === "Squad lobby" && room && (
              <>
                <p>Share this code with nearby friends.</p>
                <button
                  className="code"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(room.code);
                      copy(true);
                      setTimeout(() => copy(false), 1300);
                    } catch {
                      err("Copy the four letters manually.");
                    }
                  }}
                >
                  {room.code}
                  {copied ? <Check /> : <Copy />}
                </button>
                <p>
                  {room.players.length} / 6 players connected ·{" "}
                  {room.players.filter((p) => p.ready).length} deployed
                </p>
                <div className="actions">
                  <button
                    disabled={busy || room.players.length < 2}
                    className="primary"
                    onClick={() => deploy("room")}
                  >
                    {room.players.length < 2 ? "Waiting for players" : "Deploy"}
                    <ArrowRight />
                  </button>
                </div>
                <p>
                  Play facing one another. Tags are estimated from person
                  detection and movement, not player identity.
                </p>
              </>
            )}
            {busy && <p>Connecting…</p>}
            {error && <p className="warn">{error}</p>}
          </section>
        </div>
      )}
    </main>
  );
}
