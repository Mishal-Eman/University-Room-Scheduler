import React, { useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import Layout from "@/components/layout/Layout";
import { useAuth } from "@/hooks/useAuth";
import { useBookings } from "@/hooks/useBookings";
import { useBuildings } from "@/hooks/useBuildings";
import { Building2, CalendarDays, DoorOpen, Hourglass, Radio, ArrowRight, Users, Ban, Cpu, Zap, AlertTriangle } from "lucide-react";
import { Page, PageHeader, StatCard, Section, EmptyState, BookingStatusBadge, ListSkeleton } from "@/components/common/kit";
import { smartApi, LiveRoom } from "@/utils/smartApi";
import { DeviceStatusPill, Pill, situationText, POLL_MS } from "@/components/smart/common";
import { relativeDay, startOf, toDateStr } from "@/lib/booking";

const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { bookings, loading: bookingsLoading, fetchBookings } = useBookings();
  const { buildings, classrooms, fetchBuildings, fetchClassrooms } = useBuildings();

  useEffect(() => { fetchBookings(); fetchBuildings(); fetchClassrooms(); }, []);

  const live = useQuery<LiveRoom[]>({ queryKey: ["admin-live-summary"], queryFn: smartApi.live, refetchInterval: POLL_MS, retry: 1 });

  const { today, pending, upcoming } = useMemo(() => {
    const now = new Date();
    const t = toDateStr(now);
    const active = bookings.filter((b) => b.status !== "cancelled");
    return {
      today: active.filter((b) => b.date === t).sort((a, b) => a.startTime.localeCompare(b.startTime)),
      pending: bookings.filter((b) => b.status === "pending").sort((a, b) => startOf(a).getTime() - startOf(b).getTime()),
      upcoming: active.filter((b) => b.date > t).sort((a, b) => startOf(a).getTime() - startOf(b).getTime()).slice(0, 5),
    };
  }, [bookings]);

  const rooms = live.data ?? [];
  const occupied = rooms.filter((r) => r.occupancy.occupied).length;
  const offline = rooms.filter((r) => r.device && r.device.status === "OFFLINE").length;
  const faults = rooms.reduce((n, r) => n + r.activeFaults.length, 0);

  return (
    <Layout>
      <Page wide>
        <PageHeader
          eyebrow="Administration"
          title="Admin dashboard"
          description={`Welcome back, ${user?.name?.split(" ")[0] ?? "admin"}. Here is what needs your attention today.`}
          actions={<>
            <Button variant="outline" onClick={() => navigate("/admin/block-room")}><Ban className="mr-2 h-4 w-4" />Block a room</Button>
            <Button className="bg-umgreen hover:bg-umgreen-dark" onClick={() => navigate("/admin/bookings")}>Manage bookings</Button>
          </>}
        />

        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Approvals waiting" value={pending.length} icon={Hourglass} tone="amber" hint={pending.length ? "Review and confirm" : "All caught up"} loading={bookingsLoading && !bookings.length} to="/admin/bookings" />
          <StatCard label="Bookings today" value={today.length} icon={CalendarDays} tone="green" hint="Excluding cancelled" loading={bookingsLoading && !bookings.length} to="/admin/bookings" />
          <StatCard label="Classrooms" value={classrooms.length} icon={DoorOpen} tone="blue" hint={`${buildings.length} building${buildings.length === 1 ? "" : "s"}`} to="/admin/classrooms" />
          <StatCard label="Occupied now" value={live.isLoading ? "-" : `${occupied}/${rooms.length}`} icon={Users} tone={faults || offline ? "rose" : "slate"} hint={faults ? `${faults} active fault${faults === 1 ? "" : "s"}` : offline ? `${offline} device offline` : "Radar based presence"} to="/admin/live" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Section
              title="Waiting for approval"
              description="Lecturer requests that need a decision"
              action={<Button asChild variant="ghost" size="sm" className="text-umgreen"><Link to="/admin/bookings">Open<ArrowRight className="ml-1 h-4 w-4" /></Link></Button>}
              padded={false}
            >
              {bookingsLoading && !bookings.length ? <div className="p-5"><ListSkeleton rows={2} /></div> : pending.length === 0 ? (
                <EmptyState icon={Hourglass} title="No pending requests" description="New lecturer requests will appear here." className="py-8" />
              ) : (
                <ul className="divide-y divide-border/60">
                  {pending.slice(0, 5).map((b) => (
                    <li key={b.id}>
                      <Link to={`/admin/booking/${b.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-umgreen-50/60">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{b.purpose}</p>
                          <p className="truncate text-sm text-muted-foreground">{b.userName} in {b.roomName}</p>
                          <p className="text-xs text-muted-foreground">{relativeDay(b.date)}, {b.startTime} to {b.endTime}</p>
                        </div>
                        <BookingStatusBadge status={b.status} className="hidden sm:inline-flex" />
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Today's schedule" description={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} padded={false}>
              {today.length === 0 ? (
                <EmptyState icon={CalendarDays} title="No bookings today" className="py-8" />
              ) : (
                <ul className="divide-y divide-border/60">
                  {today.map((b) => (
                    <li key={b.id}>
                      <Link to={`/admin/booking/${b.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-umgreen-50/60">
                        <div className="w-24 shrink-0 font-heading text-sm font-semibold text-umgreen">{b.startTime} to {b.endTime}</div>
                        <div className="min-w-0 flex-1"><p className="truncate font-medium">{b.purpose}</p><p className="truncate text-sm text-muted-foreground">{b.roomName}, {b.userName}</p></div>
                        <BookingStatusBadge status={b.status} className="hidden sm:inline-flex" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            {upcoming.length > 0 && (
              <Section title="Coming up" padded={false}>
                <ul className="divide-y divide-border/60">
                  {upcoming.map((b) => (
                    <li key={b.id}>
                      <Link to={`/admin/booking/${b.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-umgreen-50/60">
                        <div className="w-28 shrink-0 text-sm"><p className="font-medium">{relativeDay(b.date)}</p><p className="text-xs text-muted-foreground">{b.startTime} to {b.endTime}</p></div>
                        <div className="min-w-0 flex-1"><p className="truncate font-medium">{b.purpose}</p><p className="truncate text-sm text-muted-foreground">{b.roomName}, {b.userName}</p></div>
                        <BookingStatusBadge status={b.status} className="hidden sm:inline-flex" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>

          <div className="space-y-6">
            <Section
              title="Smart rooms"
              description="Live from the room devices"
              action={<Button asChild variant="ghost" size="sm" className="text-umgreen"><Link to="/admin/live">Open<ArrowRight className="ml-1 h-4 w-4" /></Link></Button>}
              padded={false}
            >
              {live.isLoading ? <div className="p-5"><ListSkeleton rows={3} /></div> : live.isError ? (
                <EmptyState icon={AlertTriangle} title="Could not load live data" className="py-8" />
              ) : rooms.length === 0 ? (
                <EmptyState icon={Radio} title="No smart rooms yet" className="py-8" />
              ) : (
                <ul className="divide-y divide-border/60">
                  {rooms.map((r) => {
                    const s = situationText[r.situation];
                    return (
                      <li key={r.classroomId}>
                        <Link to="/admin/live" className="block px-5 py-3.5 hover:bg-umgreen-50/60">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-medium">{r.name}</p>
                            <DeviceStatusPill status={r.device?.status} />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <Pill tone={s.tone}>{s.label}</Pill>
                            {r.device && <Pill tone={r.device.lightState === "ON" ? "amber" : "gray"}><Zap className="mr-1 inline h-3 w-3" />Light {r.device.lightState}</Pill>}
                            {r.activeFaults.length > 0 && <Pill tone="red">{r.activeFaults.length} fault</Pill>}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>

            <Section title="Manage">
              <div className="grid gap-2">
                {[
                  { to: "/admin/bookings", icon: CalendarDays, label: "All bookings" },
                  { to: "/admin/classrooms", icon: DoorOpen, label: "Classrooms" },
                  { to: "/admin/buildings", icon: Building2, label: "Buildings" },
                  { to: "/admin/users", icon: Users, label: "Users" },
                  { to: "/admin/devices", icon: Cpu, label: "Devices" },
                ].map(({ to, icon: Icon, label }) => (
                  <Link key={to} to={to} className="group flex items-center gap-3 rounded-xl border border-border/70 px-3 py-2.5 text-sm font-medium transition-all hover:border-umgreen/40 hover:bg-umgreen-50/60">
                    <Icon className="h-4 w-4 text-umgreen" />{label}<ArrowRight className="ml-auto h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                ))}
              </div>
            </Section>
          </div>
        </div>
      </Page>
    </Layout>
  );
};

export default AdminDashboard;
