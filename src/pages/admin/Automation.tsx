import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Layout from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { smartApi, LiveRoom } from "@/utils/smartApi";
import { Pill, POLL_MS, secondsToLabel } from "@/components/smart/common";

type Mode = "AUTO" | "ON" | "OFF";
const modeOf = (v: string | null | undefined): Mode => (v === "ON" || v === "OFF" ? v : "AUTO");

const Segmented = ({ value, onChange, disabled }: { value: Mode; onChange: (m: Mode) => void; disabled?: boolean }) => (
  <div className="inline-flex rounded-md border overflow-hidden">
    {(["AUTO", "ON", "OFF"] as Mode[]).map((m) => (
      <button key={m} type="button" disabled={disabled} onClick={() => onChange(m)}
        className={`px-4 py-1.5 text-sm ${value === m ? "bg-umgreen text-white" : "bg-white hover:bg-muted"}`}>{m === "AUTO" ? "Auto" : `Force ${m}`}</button>
    ))}
  </div>
);

const PRESETS = [{ s: 5, l: "5 sec (bench test)" }, { s: 60, l: "1 min" }, { s: 300, l: "5 min" }, { s: 600, l: "10 min (default)" }, { s: 900, l: "15 min" }, { s: 1800, l: "30 min" }];

const RoomForm = ({ room }: { room: LiveRoom }) => {
  const qc = useQueryClient();
  const a = room.automation!;
  const [master, setMaster] = useState(a.automation_enabled);
  const [autoLight, setAutoLight] = useState(a.auto_light_enabled);
  const [autoAc, setAutoAc] = useState(a.auto_ac_enabled);
  const [timeout, setTimeoutSec] = useState(String(a.inactivity_timeout_sec));
  const [duration, setDuration] = useState("60");

  // Reload the form when the saved settings change on the server
  useEffect(() => {
    setMaster(a.automation_enabled); setAutoLight(a.auto_light_enabled); setAutoAc(a.auto_ac_enabled); setTimeoutSec(String(a.inactivity_timeout_sec));
  }, [room.classroomId, a.updated_at]);

  const done = (msg: string) => () => { toast.success(msg); qc.invalidateQueries({ queryKey: ["live"] }); };
  const fail = (e: Error) => toast.error(e.message);
  const save = useMutation({
    mutationFn: () => smartApi.saveAutomation(room.name, { automation_enabled: master, auto_light_enabled: autoLight, auto_ac_enabled: autoAc, inactivity_timeout_sec: Number(timeout) }),
    onSuccess: done("Settings saved"), onError: fail,
  });
  const light = useMutation({ mutationFn: (m: Mode) => smartApi.setLighting(room.name, m, Number(duration)), onSuccess: done("Lighting command queued"), onError: fail });
  const ac = useMutation({ mutationFn: (m: Mode) => smartApi.setAc(room.name, m, Number(duration)), onSuccess: done("AC command queued"), onError: fail });
  const reset = useMutation({ mutationFn: () => smartApi.saveAutomation(room.name, { manual_override_active: false }), onSuccess: done("Back to AUTO"), onError: fail });

  const tNum = Number(timeout);
  const tValid = Number.isInteger(tNum) && tNum >= 5 && tNum <= 7200;
  const dirty = master !== a.automation_enabled || autoLight !== a.auto_light_enabled || autoAc !== a.auto_ac_enabled || tNum !== a.inactivity_timeout_sec;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Automation for Room {room.name}</CardTitle>
          <CardDescription>The ESP32 picks these up on its next heartbeat. Last changed by {a.updated_by || "system"}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between"><div><Label>Automation enabled</Label><p className="text-xs text-muted-foreground">Master switch for this room.</p></div><Switch checked={master} onCheckedChange={setMaster} /></div>
          <div className="flex items-center justify-between"><div><Label>Automatic lighting</Label><p className="text-xs text-muted-foreground">Lights follow presence and switch off after the timeout.</p></div><Switch checked={autoLight} onCheckedChange={setAutoLight} disabled={!master} /></div>
          <div className="flex items-center justify-between"><div><Label>Automatic AC</Label><p className="text-xs text-muted-foreground">Only works once an AC interface is installed on this room.</p></div><Switch checked={autoAc} onCheckedChange={setAutoAc} disabled={!master} /></div>
          <div className="space-y-2">
            <Label htmlFor="timeout">Inactivity timeout (seconds)</Label>
            <div className="flex gap-2">
              <Input id="timeout" type="number" min={5} max={7200} value={timeout} onChange={(e) => setTimeoutSec(e.target.value)} className="max-w-[140px]" />
              <Select value={PRESETS.some((p) => String(p.s) === timeout) ? timeout : ""} onValueChange={setTimeoutSec}>
                <SelectTrigger className="flex-1"><SelectValue placeholder="Presets" /></SelectTrigger>
                <SelectContent>{PRESETS.map((p) => <SelectItem key={p.s} value={String(p.s)}>{p.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <p className={`text-xs ${tValid ? "text-muted-foreground" : "text-red-600"}`}>{tValid ? `Lights switch off ${secondsToLabel(tNum)} after the room becomes empty.` : "Enter a whole number from 5 to 7200."}</p>
          </div>
          <Button onClick={() => save.mutate()} disabled={!dirty || !tValid || save.isPending} className="bg-umgreen hover:bg-umgreen-light">Save settings</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Manual override</CardTitle>
          <CardDescription>Commands are queued. The device applies them on its next heartbeat (within {30} seconds) and the dashboard shows the state it reports back.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-2">
            {a.manual_override_active ? <Pill tone="amber">OVERRIDE ACTIVE</Pill> : <Pill tone="green">AUTO</Pill>}
            {a.manual_override_active && a.override_expires_at && <span className="text-xs text-muted-foreground">until {new Date(a.override_expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
          </div>
          <div className="space-y-2"><Label>Lighting</Label><div><Segmented value={modeOf(a.override_light_state)} onChange={(m) => light.mutate(m)} disabled={light.isPending} /></div></div>
          <div className="space-y-2">
            <Label>Air conditioning</Label>
            <div><Segmented value={modeOf(a.override_ac_state)} onChange={(m) => ac.mutate(m)} disabled={ac.isPending || !room.hasAC} /></div>
            {!room.device || room.device.acState === "NOT_INSTALLED" ? <p className="text-xs text-muted-foreground">No AC interface reported by the device yet, so AC commands will have no effect until one is installed.</p> : null}
          </div>
          <div className="space-y-2">
            <Label>Override lasts</Label>
            <Select value={duration} onValueChange={setDuration}>
              <SelectTrigger className="max-w-[220px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30 minutes</SelectItem><SelectItem value="60">1 hour</SelectItem><SelectItem value="120">2 hours</SelectItem>
                <SelectItem value="480">8 hours</SelectItem><SelectItem value="0">Until I reset it</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Applies to the next override you set. When it ends the room returns to AUTO by itself.</p>
          </div>
          <Button variant="outline" onClick={() => reset.mutate()} disabled={!a.manual_override_active || reset.isPending}>Reset to AUTO now</Button>
        </CardContent>
      </Card>
    </div>
  );
};

const Automation: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { data, isLoading, error } = useQuery({ queryKey: ["live"], queryFn: smartApi.live, refetchInterval: POLL_MS });
  const rooms = useMemo(() => (data ?? []).filter((r) => r.automation), [data]);
  const selected = rooms.find((r) => r.name === params.get("room")) ?? rooms[0];

  return (
    <Layout>
      <div className="container mx-auto py-8 px-4 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-3xl font-bold">Automation</h1><p className="text-muted-foreground">Per-room lighting and AC automation, timeout and manual overrides.</p></div>
          {rooms.length > 0 && (
            <Select value={selected?.name} onValueChange={(v) => setParams({ room: v })}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="Room" /></SelectTrigger>
              <SelectContent>{rooms.map((r) => <SelectItem key={r.classroomId} value={r.name}>Room {r.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </div>
        {isLoading ? <LoadingSpinner /> : error ? <p className="text-red-600">{(error as Error).message}</p> : !selected ? <p className="text-muted-foreground">No smart rooms yet.</p> : <RoomForm key={selected.classroomId} room={selected} />}
      </div>
    </Layout>
  );
};

export default Automation;
