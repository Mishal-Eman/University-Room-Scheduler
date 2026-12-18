import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Clock, Edit, Trash2, Search, Plus, FileText, Building, CalendarDays, Eye } from "lucide-react";
import Layout from "@/components/layout/Layout";
import { useBookings } from "@/hooks/useBookings";
import { useAuth } from "@/hooks/useAuth";
import { useBuildings } from "@/hooks/useBuildings";
import { Booking } from "@/utils/types";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { Page, PageHeader, EmptyState, BookingStatusBadge, DateChip, ListSkeleton } from "@/components/common/kit";
import { cn } from "@/lib/utils";
import { durationLabel, isPast, isUpcoming, relativeDay, startOf } from "@/lib/booking";

type Tab = "upcoming" | "past" | "cancelled" | "all";

const MyBookings: React.FC = () => {
  const { bookings, loading, fetchBookings, deleteBooking } = useBookings();
  const { buildings, fetchBuildings, fetchClassrooms } = useBuildings();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>("upcoming");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bookingToDelete, setBookingToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [filterBuilding, setFilterBuilding] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => { if (user) fetchBookings(user.id); }, [user?.id]);
  useEffect(() => { fetchBuildings(); fetchClassrooms(); }, []);

  const counts = useMemo(() => {
    const now = new Date();
    return {
      upcoming: bookings.filter((b) => isUpcoming(b, now)).length,
      past: bookings.filter((b) => isPast(b, now)).length,
      cancelled: bookings.filter((b) => b.status === "cancelled").length,
      all: bookings.length,
    };
  }, [bookings]);

  const filtered = useMemo(() => {
    const now = new Date();
    const q = searchQuery.trim().toLowerCase();
    let list = bookings.filter((b) =>
      tab === "all" ? true : tab === "upcoming" ? isUpcoming(b, now) : tab === "past" ? isPast(b, now) : b.status === "cancelled"
    );
    if (filterBuilding !== "all") {
      const name = buildings.find((x) => x.id === filterBuilding)?.name;
      list = list.filter((b) => b.buildingName === name);
    }
    if (q) list = list.filter((b) => b.purpose.toLowerCase().includes(q) || b.roomName.toLowerCase().includes(q));
    const dir = tab === "past" || tab === "all" ? -1 : 1;
    return list.sort((a, b) => dir * (startOf(a).getTime() - startOf(b).getTime()));
  }, [bookings, tab, filterBuilding, searchQuery, buildings]);

  const handleConfirmDelete = async () => {
    if (!bookingToDelete) return;
    try {
      setIsDeleting(true);
      await deleteBooking(bookingToDelete);
      setDialogOpen(false);
      setBookingToDelete(null);
    } catch (error) {
      console.error("Error deleting booking:", error);
    } finally {
      setIsDeleting(false);
    }
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "upcoming", label: "Upcoming" },
    { id: "past", label: "Past" },
    { id: "cancelled", label: "Cancelled" },
    { id: "all", label: "All" },
  ];
  const filtering = !!searchQuery || filterBuilding !== "all";

  return (
    <Layout>
      <Page>
        <PageHeader
          eyebrow="Schedule"
          title="My bookings"
          description="Everything you have reserved, in one place."
          actions={<Button onClick={() => navigate("/book")} className="bg-umgreen hover:bg-umgreen-dark"><Plus className="mr-2 h-4 w-4" />New booking</Button>}
        />

        <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="tablist" className="inline-flex w-full gap-1 rounded-xl bg-muted p-1 md:w-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all md:flex-none",
                  tab === t.id ? "bg-white text-umgreen-dark shadow-soft" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t.label}
                <span className={cn("rounded-full px-1.5 text-xs", tab === t.id ? "bg-umgreen-50 text-umgreen" : "bg-black/5")}>{counts[t.id]}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search purpose or room" className="pl-9 bg-white" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
            </div>
            <Select value={filterBuilding} onValueChange={setFilterBuilding}>
              <SelectTrigger className="w-40 bg-white"><SelectValue placeholder="Building" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All buildings</SelectItem>
                {buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading && bookings.length === 0 ? (
          <ListSkeleton rows={4} />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-white/60">
            <EmptyState
              icon={filtering ? Search : CalendarDays}
              title={filtering ? "No matching bookings" : tab === "upcoming" ? "Nothing coming up" : "No bookings here"}
              description={filtering ? "Try a different search or clear the building filter." : "When you book a room it will show up here."}
              action={filtering
                ? <Button variant="outline" onClick={() => { setSearchQuery(""); setFilterBuilding("all"); }}>Clear filters</Button>
                : <Button className="bg-umgreen hover:bg-umgreen-dark" onClick={() => navigate("/book")}>Book a classroom</Button>}
            />
          </div>
        ) : (
          <ul className="space-y-3">
            {filtered.map((b: Booking) => {
              const done = isPast(b) || b.status === "cancelled";
              return (
                <li key={b.id} className={cn("group flex flex-col gap-4 rounded-2xl border border-border/70 bg-white p-4 shadow-soft transition-all hover:shadow-card sm:flex-row sm:items-center", done && "opacity-75")}>
                  <DateChip date={b.date} className={done ? "bg-slate-100 text-slate-500" : ""} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-heading text-base font-semibold">{b.purpose}</h3>
                      <BookingStatusBadge status={b.status} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5"><Building className="h-4 w-4" />{b.roomName}, {b.buildingName}</span>
                      <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" />{relativeDay(b.date)}, {b.startTime} to {b.endTime} ({durationLabel(b.startTime, b.endTime)})</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 sm:opacity-70 sm:transition-opacity sm:group-hover:opacity-100">
                    <Button variant="outline" size="sm" onClick={() => navigate(`/booking/${b.id}`)}><Eye className="mr-1.5 h-4 w-4" />View</Button>
                    <Button variant="outline" size="icon" aria-label="Edit booking" onClick={() => navigate(`/edit-booking/${b.id}`)} disabled={done}><Edit className="h-4 w-4" /></Button>
                    <Button variant="outline" size="icon" aria-label="Cancel booking" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => { setBookingToDelete(b.id); setDialogOpen(true); }} disabled={done}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancel Booking</DialogTitle>
              <DialogDescription>Are you sure you want to cancel this booking? The time slot will be released for others.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={isDeleting}>Keep booking</Button>
              <Button variant="destructive" onClick={handleConfirmDelete} disabled={isDeleting}>
                {isDeleting ? <LoadingSpinner size="sm" /> : "Yes, Cancel Booking"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Page>
    </Layout>
  );
};

export default MyBookings;
