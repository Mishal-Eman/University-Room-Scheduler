import { request } from "./api";

export type DeviceStatus = "ONLINE" | "DEGRADED" | "OFFLINE";
export type Situation = "ACTIVE_SESSION" | "BOOKED_BUT_EMPTY" | "WALK_IN" | "IDLE" | "UNKNOWN";

export interface AutomationSettings {
  automation_enabled: boolean;
  auto_light_enabled: boolean;
  auto_ac_enabled: boolean;
  inactivity_timeout_sec: number;
  manual_override_active: boolean;
  override_light_state: "ON" | "OFF" | null;
  override_ac_state: "ON" | "OFF" | null;
  override_expires_at: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface LiveRoom {
  classroomId: string;
  name: string;
  buildingName: string;
  floor: number;
  capacity: number;
  hasAC: boolean;
  booking: { status: "BOOKED" | "PENDING" | "UNBOOKED"; current: { id: string; start: string; end: string; purpose: string; by: string } | null };
  occupancy: {
    known: boolean; occupied: boolean; lastPresenceAt: string | null; emptySince: string | null;
    emptyForSec: number | null; shutdownInSec: number | null; movingDistanceCm: number | null; stationaryDistanceCm: number | null;
  };
  situation: Situation;
  device: {
    id: string; label: string; status: DeviceStatus; radar: "CONNECTED" | "DISCONNECTED" | "UNKNOWN";
    lightState: "ON" | "OFF"; lightPhysicalConfirmed: boolean; acState: string; lastHeartbeat: string | null;
    secondsSinceHeartbeat: number | null; uptimeSec: number | null; wifiRssi: number | null; firmware: string | null;
  } | null;
  automation: AutomationSettings | null;
  activeFaults: { id: number; component: string; errorCode: string; severity: string; message: string; createdAt: string }[];
}

export interface DeviceRow {
  id: string; label: string; classroomId: string; roomName: string; status: DeviceStatus;
  radar: string; lightState: string; lightPhysicalConfirmed: boolean; acState: string;
  lastHeartbeat: string | null; secondsSinceHeartbeat: number | null; uptimeSec: number | null;
  wifiRssi: number | null; firmware: string | null; openFaults: number; createdAt: string;
}

export interface FaultRow {
  id: number; roomId: string; roomName: string; deviceId: string; component: string; errorCode: string;
  severity: string; message: string; resolved: boolean; createdAt: string; resolvedAt: string | null;
}

export interface LogRow {
  id: number; roomId: string | null; roomName: string | null; eventType: string; actor: string; details: string; createdAt: string;
}

export const smartApi = {
  live: () => request<LiveRoom[]>("GET", "/rooms/live"),
  saveAutomation: (room: string, body: Partial<AutomationSettings> & { override_duration_min?: number }) =>
    request("PUT", `/rooms/${room}/automation`, body),
  setLighting: (room: string, light_state: "ON" | "OFF" | "AUTO", duration_min?: number) =>
    request("PATCH", `/rooms/${room}/lighting`, { light_state, duration_min }),
  setAc: (room: string, ac_state: "ON" | "OFF" | "AUTO", duration_min?: number) =>
    request("PATCH", `/rooms/${room}/ac`, { ac_state, duration_min }),
  devices: () => request<DeviceRow[]>("GET", "/devices"),
  addDevice: (body: { deviceId: string; classroomId: string; label?: string }) =>
    request<DeviceRow & { apiKey: string }>("POST", "/devices", body),
  rotateKey: (id: string) => request<{ id: string; apiKey: string }>("POST", `/devices/${id}/rotate-key`),
  removeDevice: (id: string) => request("DELETE", `/devices/${id}`),
  faults: (resolved?: boolean) => request<FaultRow[]>("GET", `/faults${resolved === undefined ? "" : `?resolved=${resolved}`}`),
  resolveFault: (id: number) => request("POST", `/faults/${id}/resolve`),
  logs: (q: { room?: string; type?: string; from?: string; to?: string; limit: number; offset: number }) => {
    const p = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => v !== undefined && v !== "" && p.set(k, String(v)));
    return request<{ total: number; items: LogRow[]; eventTypes: string[] }>("GET", `/logs?${p.toString()}`);
  },
};
