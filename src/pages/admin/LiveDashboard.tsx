import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/layout/Layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { Activity, AlertTriangle, DoorOpen, Lightbulb, Radio, Settings2, Snowflake, Users, Wifi } from "lucide-react";
import { smartApi, LiveRoom } from "@/utils/smartApi";
import { DeviceStatusPill, Pill, POLL_MS, acLabel, fmtAgo, fmtDuration, fmtTime, situationText, useTick } from "@/components/smart/common";

const Row = ({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-3 text-sm py-1.5 border-b last:border-0">
    <span className="flex items-center gap-2 text-muted-foreground shrink-0">{icon}{label}</span>
    <span className="text-right font-medium">{children}</span>
  </div>
);

const RoomCard = ({ room, fetchedAt }: { room: LiveRoom; fetchedAt: number }) => {
  const drift = Math.round((Date.now() - fetchedAt) / 1000); // keeps timers ticking between polls
  const o = room.occupancy, d = room.device, a = room.automation;
  const sit = situationText[room.situation];
  const emptyFor = o.emptyForSec === null ? null : o.emptyForSec + drift;
  const shutdownIn = o.shutdownInSec === null ? null : Math.max(0, o.shutdownInSec - drift);
  const hbAge = d && d.secondsSinceHeartbeat !== null ? d.secondsSinceHeartbeat + drift : null;

  return (
    <Card className={room.activeFaults.length ? "border-red-300" : ""}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-2xl">Room {room.name}</CardTitle>
            <CardDescription>{room.buildingName}, floor {room.floor}, capacity {room.capacity}</CardDescription>
          </div>
          <DeviceStatusPill status={d?.status} />
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          {!o.known ? <Pill tone="gray">OCCUPANCY UNKNOWN</Pill> : o.occupied ? <Pill tone="green">OCCUPIED</Pill> : <Pill tone="gray">EMPTY</Pill>}
          <Pill tone={room.booking.status === "BOOKED" ? "blue" : room.booking.status === "PENDING" ? "amber" : "gray"}>{room.booking.status}</Pill>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-md bg-muted/50 p-3 text-sm">
          <p className="font-semibold">{sit.label}</p>
          <p className="text-muted-foreground">{sit.text}</p>
          {room.booking.current && (
            <p className="mt-1 text-xs text-muted-foreground">Current booking: {room.booking.current.start} to {room.booking.current.end}, {room.booking.current.by}{room.booking.current.purpose ? `, ${room.booking.current.purpose}` : ""}</p>
          )}
        </div>

        {a?.manual_override_active && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Manual override active:
            {a.override_light_state && ` lights ${a.override_light_state}`}
            {a.override_ac_state && ` AC ${a.override_ac_state}`}
            {a.override_expires_at ? `, returns to AUTO at ${new Date(a.override_expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ", no expiry"}
          </div>
        )}

        <div>
          <Row icon={<Users className="h-4 w-4" />} label="Last presence">{o.occupied ? "Now" : fmtTime(o.lastPresenceAt)}</Row>
          <Row icon={<DoorOpen className="h-4 w-4" />} label="Empty for">{o.occupied ? "-" : fmtDuration(emptyFor)}</Row>
          <Row icon={<Activity className="h-4 w-4" />} label="Auto shutdown in">
            {o.occupied || !o.known ? "-" : shutdownIn === null ? (d?.lightState === "OFF" ? "Lights already off" : "-") : fmtDuration(shutdownIn)}
          </Row>
          <Row icon={<Radio className="h-4 w-4" />} label="Radar">
            {d ? <Pill tone={d.radar === "CONNECTED" ? "green" : d.radar === "DISCONNECTED" ? "red" : "gray"}>{d.radar}</Pill> : "-"}
            {o.occupied && o.movingDistanceCm !== null && <span className="block text-xs text-muted-foreground font-normal">moving {o.movingDistanceCm} cm, still {o.stationaryDistanceCm ?? "-"} cm</span>}
          </Row>
          <Row icon={<Lightbulb className="h-4 w-4" />} label="Lighting">
            {d ? d.lightState : "-"}
            {d && !d.lightPhysicalConfirmed && <span className="block text-xs text-amber-700 font-normal">logical state, physical output not confirmed</span>}
          </Row>
          <Row icon={<Snowflake className="h-4 w-4" />} label="AC">{d ? acLabel(d.acState) : "-"}</Row>
          <Row icon={<Wifi className="h-4 w-4" />} label="Heartbeat">
            {d ? fmtAgo(hbAge) : "-"}
            {d && <span className="block text-xs text-muted-foreground font-normal">{d.wifiRssi !== null ? `${d.wifiRssi} dBm` : "RSSI n/a"}, uptime {d.uptimeSec !== null ? fmtDuration(d.uptimeSec) : "n/a"}</span>}
          </Row>
        </div>

        {room.activeFaults.length > 0 && (
          <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900 space-y-1">
            <p className="flex items-center gap-1 font-semibold"><AlertTriangle className="h-4 w-4" /> Unresolved faults</p>
            {room.activeFaults.map((f) => <p key={f.id}>{f.component}: {f.errorCode} ({f.severity}). {f.message}</p>)}
          </div>
        )}

        <Link to={`/admin/automation?room=${room.name}`}>
          <Button variant="outline" className="w-full"><Settings2 className="h-4 w-4 mr-2" />Automation settings</Button>
        </Link>
      </CardContent>
    </Card>
  );
};

const LiveDashboard: React.FC = () => {
  const { data, isLoading, error, dataUpdatedAt } = useQuery({ queryKey: ["live"], queryFn: smartApi.live, refetchInterval: POLL_MS });
  useTick();

  const rooms = data ?? [];
  const occupied = rooms.filter((r) => r.occupancy.occupied).length;
  const online = rooms.filter((r) => r.device?.status === "ONLINE").length;
  const faults = rooms.reduce((n, r) => n + r.activeFaults.length, 0);

  return (
    <Layout>
      <div className="container mx-auto py-8 px-4">
        <div className="flex flex-wrap items-end justify-between gap-2 mb-6">
          <div>
            <h1 className="text-3xl font-bold">Smart Rooms: Live</h1>
            <p className="text-muted-foreground">Physical occupancy from the radar, shown separately from booking status. Refreshes every {POLL_MS / 1000} seconds.</p>
          </div>
          {dataUpdatedAt > 0 && <p className="text-xs text-muted-foreground">Updated {new Date(dataUpdatedAt).toLocaleTimeString()}</p>}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {[["Rooms", rooms.length], ["Occupied now", occupied], ["Devices online", `${online}/${rooms.length}`], ["Open faults", faults]].map(([l, v]) => (
            <Card key={String(l)}><CardContent className="pt-4"><p className="text-sm text-muted-foreground">{l}</p><p className="text-2xl font-bold">{v}</p></CardContent></Card>
          ))}
        </div>

        {isLoading ? <LoadingSpinner /> : error ? (
          <p className="text-red-600">Could not load live data: {(error as Error).message}</p>
        ) : rooms.length === 0 ? (
          <p className="text-muted-foreground">No smart rooms yet. Register a device on the Devices page.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rooms.map((r) => <RoomCard key={r.classroomId} room={r} fetchedAt={dataUpdatedAt} />)}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default LiveDashboard;
