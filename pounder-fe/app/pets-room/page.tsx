"use client";

import { useEffect, useRef, useState } from "react";
import type { Rive } from "@rive-app/webgl2";
import { useAuth } from "@/components/auth-provider";
import { apiClient } from "@/lib/api";
import { Button } from "@/components/ui/button";

const visited = new Set<string>();
type Species = "dog" | "cat";

type Avatar = { id: string; species: Species; sceneUrl: string; version: number };

export default function PetsRoom() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <p role="status">Opening Pets Room...</p>;
  return <RoomPage key={user?.id ?? "guest"} owner={String(user?.id ?? "guest")} />;
}

function RoomPage({ owner }: { owner: string }) {
  const [species, select] = useState<Species>("dog");
  const [attempt, retry] = useState(0);
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState("");
  const [avatar, setAvatar] = useState<Avatar>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const profile = "pets-room:" + owner + ":" + species + (avatar ? ":" + avatar.id : "");

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function generate() {
    if (!photo || pending) return;
    if (owner === "guest") {
      setError("Sign in to generate an avatar. You can still visit a demo pet.");
      return;
    }
    if (photo.size > 10 * 1024 * 1024) {
      setError("Choose a photo under 10 MB.");
      return;
    }
    const form = new FormData();
    form.append("species", species);
    form.append("photo", photo);
    setPending(true);
    setError("");
    try {
      const { data } = await apiClient.postFormData<Avatar>("/pets-room/avatars/", form, { timeout: 180000 });
      if (!data.id || data.species !== species || data.version !== 33 || !data.sceneUrl?.startsWith("https://")) {
        setError("The server returned an incompatible room. Try again.");
        return;
      }
      setAvatar(data);
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      const messages: Record<number, string> = {
        401: "Sign in again to generate an avatar.",
        403: "Sign in to generate an avatar.",
        413: "Choose a photo under 10 MB.",
        422: "Choose a clearer photo of one pet and check the species.",
        429: "Generation is busy or the limit was reached. Try again later.",
        504: "Generation took too long. Please retry.",
      };
      setError(messages[status ?? 0] ?? "Avatar generation is unavailable. Try again or visit a demo pet.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-5 py-6 text-[#34234f]">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Pets Room</h1>
        <div className="flex gap-2">
          {(["dog", "cat"] as const).map(kind => (
            <Button key={kind} variant={species === kind ? "default" : "outline"}
              disabled={pending} aria-pressed={species === kind}
              onClick={() => { select(kind); setAvatar(undefined); setError(""); }}>
              {kind === "dog" ? "Dog" : "Cat"}
            </Button>
          ))}
        </div>
      </header>
      <details open className="rounded-2xl border bg-white p-5">
        <summary className="cursor-pointer font-semibold">Create an avatar from a photo</summary>
        <form className="mt-4 flex flex-wrap items-end gap-4" onSubmit={event => { event.preventDefault(); void generate(); }}>
          {photo && preview && <img src={preview} alt="Source pet" className="h-20 w-20 rounded-xl object-cover" />}
          <label className="grid min-w-0 flex-1 gap-2 text-sm font-medium">Pet photo
            <input type="file" accept="image/*,.heic,.heif" disabled={pending}
              className="w-full min-w-0 rounded-xl border p-2 file:mr-3 file:rounded-lg file:border-0 file:bg-purple-50 file:px-3 file:py-1"
              onChange={event => { setPhoto(event.target.files?.[0]); setError(""); }} />
          </label>
          <Button type="submit" disabled={!photo || pending} className="h-12 rounded-xl">
            {pending ? "Generating..." : "Generate avatar"}
          </Button>
        </form>
        {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
      </details>
      <Scene key={profile + ":" + attempt} profile={profile} species={species} src={avatar?.sceneUrl}
        onRetry={() => retry(value => value + 1)} />
    </main>
  );
}

function Scene({ profile, species, src, onRetry }: {
  profile: string; species: Species; src?: string; onRetry: () => void;
}) {
  const [stats, setStats] = useState<Record<string, string>>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [controls, setControls] = useState({ visible: false, busy: true });
  const active = useRef<Rive | null>(null);
  const [warning, warn] = useState("");

  useEffect(() => {
    const surface = canvas.current!;
    let player: Rive | undefined;
    let disposed = false;
    const observer = new ResizeObserver(() => player?.resizeDrawingSurfaceToCanvas());
    const fail = () => { if (!disposed) setStatus("failed"); };
    const read = (key: string) => {
      try { return localStorage.getItem(profile + key); }
      catch { warn("Storage unavailable. Progress lasts for this visit."); return null; }
    };
    const save = (key: string, value: string) => {
      if (disposed) return;
      try { localStorage.setItem(profile + key, value); }
      catch { warn("Could not save progress on this device."); }
    };

    async function open() {
      const { Rive, RuntimeLoader } = await import("@rive-app/webgl2");
      if (disposed) return;
      RuntimeLoader.setWasmUrl("/pets-room/runtime/rive.wasm");
      RuntimeLoader.setWasmFallbackUrl("/pets-room/runtime/rive_fallback.wasm");
      player = new Rive({
        src: src ?? "/pets-room/" + species + ".riv",
        canvas: surface, artboard: "Pets Room", stateMachine: "Pets Room interactions",
        autoplay: true, autoBind: true, onLoadError: fail,
        onLoad() {
          if (disposed) return;
          const model = player?.viewModelInstance;
          if (!model) return fail();
          const command = model.string("command")!;
          active.current = player!;
          for (const key of ["happyText", "fullText", "energyText", "level", "xpText", "feedback", "streak", "balance"]) {
            const field = model.string(key);
            if (!field) continue;
            const refresh = () => setStats(previous => ({ ...previous, [key]: field.value }));
            field.on(refresh);
            refresh();
          }
          const panels = ["progressY", "rewardsY", "happyY"].map(key => model.number(key)!);
          const lock = model.number("propY")!;
          const motion = model.string("motion")!;
          const updateControls = () => {
            if (!disposed) setControls({
              visible: panels.every(panel => panel.value !== 0),
              busy: lock.value > 0 || !!motion.value || !!command.value,
            });
          };
          for (const field of [...panels, lock, motion, command]) field.on(updateControls);
          updateControls();
          const care = model.string("careSnapshot")!;
          const saved = read(":care");
          if (saved && /^\d+( \d+){9}$/.test(saved)) command.value = "restore " + saved;
          care.on(() => {
            if (/^\d+( \d+){9}$/.test(care.value)) save(":care", care.value);
          });
          const points = model.number("bondPoints")!;
          points.value = Number(read(":bond")) || 0;
          model.string("bondSession")!.value = Date.now().toString(36);
          const award = model.string("bondAward")!;
          let last = "";
          award.on(() => {
            if (!award.value || award.value === last) return;
            last = award.value;
            points.value += 5;
            save(":bond", String(points.value));
          });
          const item = model.number("furnishingState")!;
          item.value = Number(read(":item")) || 0;
          model.number("furnishingReady")!.value = 1;
          const request = model.string("furnishingRequest")!;
          request.on(() => {
            if (!request.value) return;
            const [action, level] = request.value.split(" ");
            if (action === "unlock" && !item.value && Number(level) >= 4) item.value = 1;
            if (action === "equip" && item.value === 1) item.value = 2;
            if (action === "unequip" && item.value === 2) item.value = 1;
            save(":item", String(item.value));
            request.value = "";
          });
          model.number("welcomeVisit")!.value = visited.has(profile) ? 1 : 2;
          visited.add(profile);
          observer.observe(surface);
          player?.resizeDrawingSurfaceToCanvas();
          setStatus("ready");
        },
      });
    }
    open().catch(fail);
    return () => {
      disposed = true;
      active.current = null;
      observer.disconnect();
      player?.cleanup();
    };
  }, [profile, species, src]);

  function send(action: string) {
    const model = active.current?.viewModelInstance;
    if (!model || model.number("propY")!.value > 0) return;
    const command = model.string("command")!;
    if (!command.value) command.value = action;
  }

  return (
    <section className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <h2 className="mb-3 text-lg font-semibold">{src ? "Your pet" : "Demo " + species}</h2>
        {status === "loading" && <p role="status">Opening room...</p>}
        {status === "failed" && <Button onClick={onRetry}>Retry opening room</Button>}
        {warning && <p role="alert">{warning}</p>}
        <div className="relative mx-auto overflow-hidden rounded-2xl border bg-white"
          style={controls.visible ? { aspectRatio: "342 / 361", maxWidth: 510 } : { aspectRatio: "390 / 844", maxWidth: 350 }}>
          <canvas ref={canvas} width={390} height={844} aria-label={species + " Pets Room"}
            data-status={status} className="absolute max-w-none touch-none"
            style={controls.visible ? { width: "114.0351%", height: "233.795%", top: "-29.36%", left: "-7.0175%" }
              : { width: "100%", height: "100%" }} />
        </div>
      </div>
      <aside className="grid gap-5 rounded-2xl border bg-white p-5 md:mt-10">
        <div className="flex justify-between text-sm font-semibold"><span>{stats.streak}</span><span>{stats.balance}</span></div>
        {Object.entries({ happyText: "Happiness", fullText: "Fullness", energyText: "Energy" }).map(([key, label]) => (
          <label className="grid gap-1 text-sm" key={key}>
            <span className="flex justify-between">{label}<strong>{stats[key]}</strong></span>
            <progress className="h-2 w-full appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-purple-100 [&::-webkit-progress-value]:bg-teal-600 [&::-moz-progress-bar]:bg-teal-600" max={100} value={parseInt(stats[key]) || 0} />
          </label>
        ))}
        <div className="grid grid-cols-2 gap-3">
          {["Feed", "Play", "Walk", "Care"].map(label => (
            <Button key={label} disabled={!controls.visible || controls.busy} className="h-12 rounded-xl"
              onClick={() => send(label.toLowerCase())}>{label}</Button>
          ))}
        </div>
        <p className="text-sm" role="status">{stats.feedback}</p>
        <Button variant="outline" disabled={controls.busy || !controls.visible} onClick={() => send("progress")}>
          {stats.level} &middot; {stats.xpText}
        </Button>
        <Button variant="outline" disabled={controls.busy || !controls.visible} onClick={() => send("rewards")}>Rewards</Button>
        {!controls.visible && status === "ready" && <Button onClick={() => send("close")}>Back to room</Button>}
      </aside>
    </section>
  );
}
