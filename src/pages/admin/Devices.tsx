import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Layout from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import api from "@/utils/api";
import { smartApi } from "@/utils/smartApi";
import { DeviceStatusPill, Pill, POLL_MS, acLabel, fmtAgo, fmtDuration, fmtTime, useTick } from "@/components/smart/common";

const Devices: React.FC = () => {
  const qc = useQueryClient();
  const devices = useQuery({ queryKey: ["devices"], queryFn: smartApi.devices, refetchInterval: POLL_MS });
  const faults = useQuery({ queryKey: ["faults"], queryFn: () => smartApi.faults(), refetchInterval: POLL_MS * 2 });
  const rooms = useQuery({ queryKey: ["classrooms"], queryFn: () => api.classrooms.getAll() });
  const [showResolved, setShowResolved] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ deviceId: "", classroomId: "", label: "" });
  const [secret, setSecret] = useState<{ id: string; key: string } | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  useTick();

  const refresh = () => { qc.invalidateQueries({ queryKey: ["devices"] }); qc.invalidateQueries({ queryKey: ["live"] }); qc.invalidateQueries({ queryKey: ["faults"] }); };
  const fail = (e: Error) => toast.error(e.message);
  const add = useMutation({
    mutationFn: () => smartApi.addDevice({ deviceId: form.deviceId.trim(), classroomId: form.classroomId, label: form.label.trim() }),
    onSuccess: (d) => { setAddOpen(false); setSecret({ id: d.id, key: d.apiKey }); setForm({ deviceId: "", classroomId: "", label: "" }); refresh(); }, onError: fail,
  });
  const rotate = useMutation({ mutationFn: (id: string) => smartApi.rotateKey(id), onSuccess: (r) => { setSecret({ id: r.id, key: r.apiKey }); refresh(); }, onError: fail });
  const remove = useMutation({ mutationFn: (id: string) => smartApi.removeDevice(id), onSuccess: () => { toast.success("Device removed"); refresh(); }, onError: fail });
  const resolve = useMutation({ mutationFn: (id: number) => smartApi.resolveFault(id), onSuccess: refresh, onError: fail });

  const taken = new Set((devices.data ?? []).map((d) => d.classroomId));
  const free = (rooms.data ?? []).filter((r) => !taken.has(r.id));
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shownFaults = (faults.data ?? []).filter((f) => showResolved || !f.resolved);

  return (
    <Layout>
      <div className="container mx-auto py-8 px-4 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-3xl font-bold">Devices</h1><p className="text-muted-foreground">ESP32 controllers. A device is OFFLINE after 60 seconds without a heartbeat.</p></div>
          <Button onClick={() => setAddOpen(true)} className="bg-umgreen hover:bg-umgreen-light"><Plus className="h-4 w-4 mr-2" />Register device</Button>
        </div>

        <Card>
          <CardContent className="pt-6 overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Room</TableHead><TableHead>Device</TableHead><TableHead>Status</TableHead><TableHead>Radar</TableHead>
                <TableHead>Light</TableHead><TableHead>AC</TableHead><TableHead>Heartbeat</TableHead><TableHead>Wi-Fi / uptime</TableHead><TableHead>Faults</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {(devices.data ?? []).map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.roomName}</TableCell>
                    <TableCell><div>{d.id}</div>{d.firmware && <div className="text-xs text-muted-foreground">fw {d.firmware}</div>}</TableCell>
                    <TableCell><DeviceStatusPill status={d.status} /></TableCell>
                    <TableCell><Pill tone={d.radar === "CONNECTED" ? "green" : d.radar === "DISCONNECTED" ? "red" : "gray"}>{d.radar}</Pill></TableCell>
                    <TableCell>{d.lightState}{!d.lightPhysicalConfirmed && <div className="text-xs text-amber-700">not confirmed</div>}</TableCell>
                    <TableCell className="text-sm">{acLabel(d.acState)}</TableCell>
                    <TableCell className="text-sm">{fmtAgo(d.secondsSinceHeartbeat === null ? null : d.secondsSinceHeartbeat + Math.round((Date.now() - (devices.dataUpdatedAt || Date.now())) / 1000))}</TableCell>
                    <TableCell className="text-sm">{d.wifiRssi !== null ? `${d.wifiRssi} dBm` : "n/a"}<div className="text-xs text-muted-foreground">{d.uptimeSec !== null ? fmtDuration(d.uptimeSec) : "n/a"}</div></TableCell>
                    <TableCell>{d.openFaults > 0 ? <Pill tone="red">{d.openFaults}</Pill> : <span className="text-muted-foreground">0</span>}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button size="sm" variant="outline" onClick={() => rotate.mutate(d.id)} title="Generate a new key"><KeyRound className="h-4 w-4 mr-1" />New key</Button>
                      <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setRemoveId(d.id)} title="Remove device"><Trash2 className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
                {devices.data?.length === 0 && <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-8">No devices registered.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div><CardTitle>Hardware faults</CardTitle><CardDescription>Reported by the devices. Radar faults clear by themselves when the radar reconnects.</CardDescription></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />Show resolved</label>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Time</TableHead><TableHead>Room</TableHead><TableHead>Component</TableHead><TableHead>Error</TableHead><TableHead>Severity</TableHead><TableHead>Message</TableHead><TableHead className="text-right"> </TableHead></TableRow></TableHeader>
              <TableBody>
                {shownFaults.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="text-sm whitespace-nowrap">{fmtTime(f.createdAt)}</TableCell><TableCell>{f.roomName}</TableCell><TableCell>{f.component}</TableCell><TableCell>{f.errorCode}</TableCell>
                    <TableCell><Pill tone={f.severity === "CRITICAL" ? "red" : f.severity === "WARNING" ? "amber" : "gray"}>{f.severity}</Pill></TableCell>
                    <TableCell className="text-sm">{f.message}</TableCell>
                    <TableCell className="text-right">{f.resolved ? <span className="text-xs text-muted-foreground">resolved {fmtTime(f.resolvedAt)}</span> : <Button size="sm" variant="outline" onClick={() => resolve.mutate(f.id)}>Mark resolved</Button>}</TableCell>
                  </TableRow>
                ))}
                {shownFaults.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">No faults.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Connecting an ESP32</CardTitle><CardDescription>Send JSON with the header <code>X-Device-Key</code>. Use this server's address that the ESP32 can reach on the network (not localhost).</CardDescription></CardHeader>
          <CardContent className="text-sm space-y-1 font-mono">
            <p>POST {origin}/api/iot/heartbeat <span className="text-muted-foreground font-sans">every 30 s, response contains the settings</span></p>
            <p>POST {origin}/api/iot/occupancy <span className="text-muted-foreground font-sans">on every presence change and on auto shutdown</span></p>
            <p>POST {origin}/api/iot/faults <span className="text-muted-foreground font-sans">hardware faults</span></p>
            <p>GET&nbsp; {origin}/api/rooms/404/automation <span className="text-muted-foreground font-sans">current settings</span></p>
          </CardContent>
        </Card>
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Register device</DialogTitle><DialogDescription>Each classroom can have one device. A key is generated and shown once.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2"><Label>Classroom</Label>
              <Select value={form.classroomId} onValueChange={(v) => setForm({ ...form, classroomId: v })}>
                <SelectTrigger><SelectValue placeholder={free.length ? "Choose a classroom" : "Every classroom already has a device"} /></SelectTrigger>
                <SelectContent>{free.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="space-y-2"><Label>Device id</Label><Input placeholder="esp32-room-401" value={form.deviceId} onChange={(e) => setForm({ ...form, deviceId: e.target.value })} /></div>
            <div className="space-y-2"><Label>Label (optional)</Label><Input placeholder="ESP32 Room 401" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button><Button disabled={!form.classroomId || !form.deviceId || add.isPending} onClick={() => add.mutate()} className="bg-umgreen hover:bg-umgreen-light">Register</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!secret} onOpenChange={(o) => !o && setSecret(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Device key for {secret?.id}</DialogTitle><DialogDescription>Copy it into the ESP32 firmware now. It is stored hashed and cannot be shown again.</DialogDescription></DialogHeader>
          <div className="flex gap-2"><Input readOnly value={secret?.key ?? ""} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
            <Button variant="outline" onClick={() => { navigator.clipboard?.writeText(secret?.key ?? ""); toast.success("Copied"); }}><Copy className="h-4 w-4" /></Button></div>
          <DialogFooter><Button onClick={() => setSecret(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removeId} onOpenChange={(o) => !o && setRemoveId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove {removeId}?</AlertDialogTitle><AlertDialogDescription>The device will stop being accepted. History and logs are kept.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => { if (removeId) remove.mutate(removeId); setRemoveId(null); }}>Remove</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
};

export default Devices;
