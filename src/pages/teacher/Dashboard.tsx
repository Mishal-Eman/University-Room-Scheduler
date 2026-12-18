import React, { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Layout from "@/components/layout/Layout";
import { useAuth } from "@/hooks/useAuth";
import { useBookings } from "@/hooks/useBookings";
import { CalendarCheck, CalendarClock, CalendarPlus, Building, ClipboardList, Hourglass, MapPin, Clock, ArrowRight, History } from "lucide-react";
import { Page, StatCard, Section, EmptyState, BookingStatusBadge, DateChip, ListSkeleton } from "@/components/common/kit";
import { countdown, durationLabel, endOf, greeting, isPast, isUpcoming, relativeDay, startOf } from "@/lib/booking";

const TeacherDashboard: React.FC = () => {
  const { user } = useAuth();
  const { bookings, loading, fetchBookings } = useBookings();

  useEffect(() => {
    if (user) fetchBookings(user.id);
  }, [user?.id]);

  const { upcoming, next, pendingCount, doneCount, thisWeek } = useMemo(() => {
    const now = new Date();
    const weekEnd = new Date(now.getTime() + 7 * 86400000);
    const up = bookings.filter((b) => isUpcoming(b, now)).sort((a, b) => startOf(a).getTime() - startOf(b).getTime());
    return {
      upcoming: up,
      next: up.find((b) => b.status === "confirmed") ?? up[0],
      pendingCount: bookings.filter((b) => b.status === "pending").length,
      doneCount: bookings.filter((b) => b.status === "confirmed" && isPast(b, now)).length,
      thisWeek: up.filter((b) => startOf(b) <= weekEnd).length,
    };
  }, [bookings]);

  const firstName = user?.name?.split(" ")[0] ?? "";

  return (
    <Layout>
      <Page>
        {/* Hero */}
        <div className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-umgreen-dark via-umgreen to-umgreen-light p-6 text-white shadow-card md:p-8">
          <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-umgold/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 right-24 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <div className="relative grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-center">
            <div>
              <p className="text-sm font-medium text-umgold-light">{greeting()}</p>
              <h1 className="mt-1 font-heading text-2xl font-semibold md:text-3xl">{firstName ? `Welcome back, ${firstName}` : "Welcome back"}</h1>
              <p className="mt-2 max-w-md text-sm text-white/80 md:text-base">
                Reserve a classroom in a few taps and keep track of your requests in one place.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button asChild className="bg-umgold text-umgreen-dark hover:bg-umgold-light shadow-soft">
                  <Link to="/book"><CalendarPlus className="mr-2 h-4 w-4" />Book a room</Link>
                </Button>
                <Button asChild variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                  <Link to="/my-bookings">My bookings</Link>
                </Button>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 p-5 ring-1 ring-white/20 backdrop-blur">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-umgold-light">Your next class</p>
              {loading ? (
                <div className="mt-3 space-y-2"><div className="h-5 w-40 animate-pulse rounded bg-white/20" /><div className="h-4 w-28 animate-pulse rounded bg-white/20" /></div>
              ) : next ? (
                <Link to={`/booking/${next.id}`} className="mt-2 block group">
                  <p className="font-heading text-lg font-semibold group-hover:underline">{next.purpose}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-white/85"><MapPin className="h-4 w-4" />{next.roomName}, {next.buildingName}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-white/85"><Clock className="h-4 w-4" />{relativeDay(next.date)}, {next.startTime} to {next.endTime}</p>
                  <span className="mt-3 inline-flex rounded-full bg-umgold px-3 py-1 text-xs font-semibold text-umgreen-dark">{countdown(next)}</span>
                </Link>
              ) : (
                <p className="mt-2 text-sm text-white/85">Nothing scheduled yet. Book your first room to see it here.</p>
              )}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Upcoming" value={upcoming.length} icon={CalendarClock} tone="green" hint={`${thisWeek} in the next 7 days`} loading={loading} to="/my-bookings" />
          <StatCard label="Awaiting approval" value={pendingCount} icon={Hourglass} tone="amber" hint="Admin will confirm" loading={loading} to="/my-bookings" />
          <StatCard label="Classes held" value={doneCount} icon={CalendarCheck} tone="blue" hint="Confirmed and finished" loading={loading} />
          <StatCard label="All requests" value={bookings.length} icon={ClipboardList} tone="slate" hint="Since you joined" loading={loading} />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Section
            className="lg:col-span-2"
            title="Upcoming bookings"
            description="Your next scheduled sessions"
            action={<Button asChild variant="ghost" size="sm" className="text-umgreen"><Link to="/my-bookings">View all<ArrowRight className="ml-1 h-4 w-4" /></Link></Button>}
            padded={false}
          >
            {loading ? (
              <div className="p-5"><ListSkeleton rows={3} /></div>
            ) : upcoming.length === 0 ? (
              <EmptyState
                icon={CalendarPlus}
                title="No upcoming bookings"
                description="Pick a building, choose a free time slot and send your request."
                action={<Button asChild className="bg-umgreen hover:bg-umgreen-dark"><Link to="/book">Book a room</Link></Button>}
              />
            ) : (
              <ul className="divide-y divide-border/60">
                {upcoming.slice(0, 5).map((b) => (
                  <li key={b.id}>
                    <Link to={`/booking/${b.id}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-umgreen-50/60">
                      <DateChip date={b.date} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{b.purpose}</p>
                        <p className="truncate text-sm text-muted-foreground">{b.roomName}, {b.buildingName}</p>
                        <p className="text-xs text-muted-foreground">{relativeDay(b.date)}, {b.startTime} to {b.endTime} ({durationLabel(b.startTime, b.endTime)})</p>
                      </div>
                      <BookingStatusBadge status={b.status} className="hidden sm:inline-flex" />
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <div className="space-y-4">
            <Section title="Quick actions">
              <div className="grid gap-2">
                {[
                  { to: "/book", icon: CalendarPlus, label: "Book a room", sub: "Check availability and reserve" },
                  { to: "/my-bookings", icon: History, label: "My bookings", sub: "Edit, cancel or review" },
                  { to: "/buildings", icon: Building, label: "Browse rooms", sub: "Capacity and facilities" },
                ].map(({ to, icon: Icon, label, sub }) => (
                  <Link key={to} to={to} className="group flex items-center gap-3 rounded-xl border border-border/70 p-3 transition-all hover:border-umgreen/40 hover:bg-umgreen-50/60">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-umgreen-50 text-umgreen group-hover:bg-umgreen group-hover:text-white transition-colors"><Icon className="h-5 w-5" /></span>
                    <span className="min-w-0"><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-muted-foreground">{sub}</span></span>
                  </Link>
                ))}
              </div>
            </Section>
            <div className="rounded-2xl border border-umgold/40 bg-umgold/10 p-4 text-sm text-umgreen-dark">
              <p className="font-semibold">How approval works</p>
              <p className="mt-1 text-umgreen-dark/80">New requests start as awaiting approval. Once an admin confirms, the room is locked in for you and the smart room system prepares it.</p>
            </div>
          </div>
        </div>
      </Page>
    </Layout>
  );
};

export default TeacherDashboard;
