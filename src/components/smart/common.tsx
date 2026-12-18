import React, { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { DeviceStatus, Situation } from "@/utils/smartApi";

export const POLL_MS = 4000; // dashboard refresh (the handover asks for 3 to 5 seconds)

export function fmtDuration(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "-";
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function fmtAgo(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "never";
  if (sec < 5) return "just now";
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s ago`;
  return `${Math.floor(sec / 3600)}h ago`;
}

export const fmtTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "-";

// Re-renders every second so countdowns tick between polls.
export function useTick(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

const tone = {
  green: "bg-green-100 text-green-800 border-green-200",
  red: "bg-red-100 text-red-800 border-red-200",
  amber: "bg-amber-100 text-amber-800 border-amber-200",
  blue: "bg-blue-100 text-blue-800 border-blue-200",
  gray: "bg-gray-100 text-gray-700 border-gray-200",
};
export type Tone = keyof typeof tone;

export const Pill: React.FC<{ tone: Tone; children: React.ReactNode; className?: string }> = ({ tone: t, children, className }) => (
  <Badge variant="outline" className={cn("font-medium", tone[t], className)}>{children}</Badge>
);

export const DeviceStatusPill = ({ status }: { status: DeviceStatus | undefined }) =>
  !status ? <Pill tone="gray">NO DEVICE</Pill> :
  <Pill tone={status === "ONLINE" ? "green" : status === "DEGRADED" ? "amber" : "red"}>{status}</Pill>;

export const situationText: Record<Situation, { label: string; text: string; tone: Tone }> = {
  ACTIVE_SESSION: { label: "Active session", text: "Booked and people are in the room.", tone: "green" },
  BOOKED_BUT_EMPTY: { label: "Booked but empty", text: "A booking is running but nobody is in the room (no-show, late arrival or early departure). Devices are not switched on because of the booking.", tone: "amber" },
  WALK_IN: { label: "Walk-in use", text: "People are in the room without a booking.", tone: "blue" },
  IDLE: { label: "Idle", text: "No booking and nobody in the room.", tone: "gray" },
  UNKNOWN: { label: "Waiting for device", text: "No occupancy report received from the device yet.", tone: "gray" },
};

export function acLabel(state: string): string {
  switch (state) {
    case "NOT_INSTALLED": return "Not installed";
    case "UNKNOWN": return "Unknown";
    case "COMMAND_SENT": return "Command sent (not confirmed)";
    default: return state;
  }
}

export const secondsToLabel = (s: number) =>
  s % 60 === 0 ? `${s / 60} min` : s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec`;
