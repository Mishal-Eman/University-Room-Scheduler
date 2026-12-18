import React, { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Layout from "@/components/layout/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import api from "@/utils/api";
import { smartApi } from "@/utils/smartApi";
import { Pill, Tone, fmtTime } from "@/components/smart/common";

const PAGE = 25;
const ALL = "__all__";

const toneFor = (t: string): Tone =>
  /FAULT|OFFLINE|SHUTDOWN/.test(t) ? (t === "AUTO_SHUTDOWN" ? "blue" : "red")
  : /RECOVERED|ONLINE|OCCUPIED/.test(t) && t !== "SENSOR_FAULT" ? "green"
  : /OVERRIDE|SETTINGS/.test(t) ? "amber" : "gray";

const ActivityLogs: React.FC = () => {
  const [room, setRoom] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const rooms = useQuery({ queryKey: ["classrooms"], queryFn: () => api.classrooms.getAll() });
  const logs = useQuery({
    queryKey: ["logs", room, type, from, to, page],
    queryFn: () => smartApi.logs({ room: room === ALL ? undefined : room, type: type === ALL ? undefined : type, from, to, limit: PAGE, offset: page * PAGE }),
    placeholderData: keepPreviousData,
    refetchInterval: page === 0 ? 10000 : false,
  });
  const total = logs.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(0); };

  return (
    <Layout>
      <div className="container mx-auto py-8 px-4 space-y-6">
        <div><h1 className="text-3xl font-bold">Activity logs</h1><p className="text-muted-foreground">Occupancy changes, light and AC changes, automatic shutdowns, device status, faults, overrides and bookings.</p></div>
        <Card><CardContent className="pt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1"><Label>Room</Label>
            <Select value={room} onValueChange={reset(setRoom)}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value={ALL}>All rooms</SelectItem>{(rooms.data ?? []).map((r) => <SelectItem key={r.id} value={r.id}>Room {r.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label>Event type</Label>
            <Select value={type} onValueChange={reset(setType)}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value={ALL}>All events</SelectItem>{(logs.data?.eventTypes ?? []).map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label>From</Label><Input type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} /></div>
          <div className="space-y-1"><Label>To</Label><Input type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} /></div>
        </CardContent></Card>

        <Card><CardContent className="pt-6 overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Time</TableHead><TableHead>Room</TableHead><TableHead>Event</TableHead><TableHead>Actor</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
            <TableBody>
              {(logs.data?.items ?? []).map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-sm">{fmtTime(l.createdAt)}</TableCell>
                  <TableCell>{l.roomName ?? "-"}</TableCell>
                  <TableCell><Pill tone={toneFor(l.eventType)}>{l.eventType}</Pill></TableCell>
                  <TableCell className="text-sm">{l.actor}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{l.details}</TableCell>
                </TableRow>
              ))}
              {logs.data && logs.data.items.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No log entries match.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between pt-4">
            <p className="text-sm text-muted-foreground">{total} entries, page {page + 1} of {pages}</p>
            <div className="flex gap-2"><Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button></div>
          </div>
        </CardContent></Card>
      </div>
    </Layout>
  );
};

export default ActivityLogs;
