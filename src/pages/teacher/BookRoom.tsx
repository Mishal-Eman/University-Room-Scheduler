
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Card, 
  CardContent, 
  CardDescription,
  CardFooter,
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Page, PageHeader, Section, EmptyState } from "@/components/common/kit";
import { cn } from "@/lib/utils";
import { durationLabel } from "@/lib/booking";
import { useBuildings } from "@/hooks/useBuildings";
import { useBookings } from "@/hooks/useBookings";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/layout/Layout";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { Building, Classroom, TimeSlot } from "@/utils/types";
import { format } from "date-fns";
import { CalendarIcon, Clock, Check, MapPin, Users, Projector, Snowflake, Monitor, Info, Hourglass } from "lucide-react";

// Form validation schema
const bookingSchema = z.object({
  buildingId: z.string({
    required_error: "Please select a building",
  }),
  classroomId: z.string({
    required_error: "Please select a classroom",
  }),
  date: z.date({
    required_error: "Please select a date",
  }),
  startTime: z.string({
    required_error: "Please select a start time",
  }),
  endTime: z.string({
    required_error: "Please select an end time",
  }),
  purpose: z.string({
    required_error: "Please enter a purpose for this booking",
  }).min(3, { message: "Purpose must be at least 3 characters" }),
});

type BookingFormValues = z.infer<typeof bookingSchema>;

const Step: React.FC<{ n: number; title: string; hint?: string; children: React.ReactNode }> = ({ n, title, hint, children }) => (
  <section className="rounded-2xl border border-border/70 bg-white p-5 shadow-soft">
    <div className="mb-4 flex items-center gap-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-umgreen font-heading text-sm font-semibold text-white">{n}</span>
      <div><h2 className="font-heading text-base font-semibold leading-tight">{title}</h2>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>
    </div>
    {children}
  </section>
);

const BookRoom: React.FC = () => {
  const { buildings, classrooms, loading: buildingsLoading, fetchBuildings, fetchClassrooms } = useBuildings();
  const { checkAvailability, createBooking, loading: bookingsLoading } = useBookings();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedClassroom, setSelectedClassroom] = useState<Classroom | null>(null);
  const [availabilityData, setAvailabilityData] = useState<TimeSlot[]>([]);
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [booking, setBooking] = useState<BookingFormValues | null>(null);

  const form = useForm<BookingFormValues>({
    resolver: zodResolver(bookingSchema),
    defaultValues: { buildingId: "", classroomId: "", date: new Date(), startTime: "", endTime: "", purpose: "" },
  });

  const buildingId = form.watch("buildingId");
  const classroomId = form.watch("classroomId");
  const date = form.watch("date");
  const startTime = form.watch("startTime");
  const endTime = form.watch("endTime");

  useEffect(() => { fetchBuildings(); }, []);

  // Auto-select when only one building exists
  useEffect(() => {
    if (buildings.length === 1 && !buildingId) form.setValue("buildingId", buildings[0].id);
  }, [buildings]);

  useEffect(() => { if (buildingId) fetchClassrooms(buildingId); }, [buildingId]);

  useEffect(() => {
    if (classroomId && date) {
      form.setValue("startTime", ""); form.setValue("endTime", "");
      loadAvailability(classroomId, format(date, "yyyy-MM-dd"));
    }
  }, [classroomId, date?.toDateString()]);

  const loadAvailability = async (cid: string, d: string) => {
    try {
      setIsCheckingAvailability(true);
      const data = await checkAvailability(cid, d);
      setAvailabilityData(data.timeSlots);
      setSelectedClassroom(data.classroom);
    } catch (error) {
      console.error("Error checking availability:", error);
    } finally {
      setIsCheckingAvailability(false);
    }
  };

  const isPastSlot = (slot: TimeSlot) => {
    if (!date || format(date, "yyyy-MM-dd") !== format(new Date(), "yyyy-MM-dd")) return false;
    const now = format(new Date(), "HH:mm");
    return slot.start < now;
  };
  const slotFree = (s: TimeSlot) => s.isAvailable && !isPastSlot(s);

  /** Tap a slot to start, tap a later slot to extend, tap the only selected slot again to clear. */
  const handleSlot = (slot: TimeSlot) => {
    if (!slotFree(slot)) return;
    const set = (st: string, en: string) => {
      form.setValue("startTime", st, { shouldValidate: true });
      form.setValue("endTime", en, { shouldValidate: true });
      form.clearErrors(["startTime", "endTime"]);
    };
    if (startTime && endTime && slot.start === startTime && slot.end === endTime) { set("", ""); return; }
    if (!startTime || slot.start < startTime) { set(slot.start, slot.end); return; }
    const range = availabilityData.filter((s) => s.start >= startTime && s.end <= slot.end);
    if (range.length && range.every(slotFree)) set(startTime, slot.end);
    else set(slot.start, slot.end);
  };
  const inRange = (s: TimeSlot) => !!startTime && !!endTime && s.start >= startTime && s.end <= endTime;

  const onSubmit = (values: BookingFormValues) => {
    if (values.startTime >= values.endTime) {
      form.setError("endTime", { type: "manual", message: "End time must be after start time" });
      return;
    }
    setBooking(values);
    setConfirmDialogOpen(true);
  };

  const handleConfirmBooking = async () => {
    if (!booking || !user) return;
    try {
      const newBooking = await createBooking({
        classroomId: booking.classroomId,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        date: format(booking.date, "yyyy-MM-dd"),
        startTime: booking.startTime,
        endTime: booking.endTime,
        purpose: booking.purpose,
      });
      toast.success(newBooking?.status === "confirmed" ? "Room booked successfully!" : "Booking request sent. An admin will confirm it.");
      setConfirmDialogOpen(false);
      navigate("/my-bookings");
    } catch (error: any) {
      toast.error(error.message || "Failed to book room");
      setConfirmDialogOpen(false);
    }
  };

  const loading = buildingsLoading || bookingsLoading;
  const room = selectedClassroom ?? classrooms.find((c) => c.id === classroomId) ?? null;
  const buildingName = buildings.find((b) => b.id === buildingId)?.name;
  const freeCount = availabilityData.filter(slotFree).length;
  const missing = !classroomId ? "Choose a room" : !startTime ? "Pick a time" : form.watch("purpose").trim().length < 3 ? "Add a purpose" : "";

  return (
    <Layout>
      <Page wide>
        <PageHeader eyebrow="New booking" title="Book a classroom" description="Choose a room, tap the times you need, and send your request. An admin confirms it shortly after." />

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="space-y-6">
              <Step n={1} title="Room" hint="Where do you need to teach?">
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField control={form.control} name="buildingId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Building</FormLabel>
                      <Select disabled={loading} value={field.value} onValueChange={(v) => { field.onChange(v); form.setValue("classroomId", ""); setAvailabilityData([]); setSelectedClassroom(null); }}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select building" /></SelectTrigger></FormControl>
                        <SelectContent>{buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="classroomId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Classroom</FormLabel>
                      <Select disabled={loading || !buildingId} value={field.value} onValueChange={field.onChange}>
                        <FormControl><SelectTrigger><SelectValue placeholder={buildingId ? "Select classroom" : "Choose a building first"} /></SelectTrigger></FormControl>
                        <SelectContent>{classrooms.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} ({c.capacity} seats)</SelectItem>)}</SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                {room && (
                  <div className="mt-4 flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-umgreen-50 px-2.5 py-1 text-umgreen-dark"><Users className="h-3.5 w-3.5" />{room.capacity} seats</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-umgreen-50 px-2.5 py-1 text-umgreen-dark"><MapPin className="h-3.5 w-3.5" />Floor {room.floor}</span>
                    {room.hasProjector && <span className="inline-flex items-center gap-1 rounded-full bg-umgreen-50 px-2.5 py-1 text-umgreen-dark"><Projector className="h-3.5 w-3.5" />Projector</span>}
                    {room.hasAC && <span className="inline-flex items-center gap-1 rounded-full bg-umgreen-50 px-2.5 py-1 text-umgreen-dark"><Snowflake className="h-3.5 w-3.5" />Air conditioning</span>}
                    {room.isComputerLab && <span className="inline-flex items-center gap-1 rounded-full bg-umgreen-50 px-2.5 py-1 text-umgreen-dark"><Monitor className="h-3.5 w-3.5" />Computer lab</span>}
                  </div>
                )}
              </Step>

              <Step n={2} title="Date and time" hint="Tap a start slot, then tap a later slot to extend">
                <div className="grid gap-6 md:grid-cols-[auto_1fr]">
                  <FormField control={form.control} name="date" render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <div className="rounded-xl border border-border/70 p-2">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={(d) => { if (d) field.onChange(d); }}
                          disabled={(d) => { const t = new Date(); t.setHours(0, 0, 0, 0); return d < t; }}
                        />
                      </div>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium">{date ? format(date, "EEEE, d MMMM") : "Pick a date"}</p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm border border-umgreen/40 bg-white" />Free</span>
                        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-umgreen" />Selected</span>
                        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-slate-200" />Taken</span>
                      </div>
                    </div>
                    {!classroomId ? (
                      <EmptyState icon={Clock} title="Choose a room first" description="Available times appear here." className="py-8" />
                    ) : isCheckingAvailability ? (
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-11 animate-pulse rounded-lg bg-muted" />)}</div>
                    ) : availabilityData.length === 0 ? (
                      <EmptyState icon={Clock} title="No time slots found" className="py-8" />
                    ) : (
                      <>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label="Time slots">
                          {availabilityData.map((slot) => {
                            const free = slotFree(slot);
                            const sel = inRange(slot);
                            return (
                              <button
                                type="button"
                                key={slot.start}
                                data-slot={slot.start}
                                disabled={!free}
                                aria-pressed={sel}
                                onClick={() => handleSlot(slot)}
                                title={free ? `${slot.start} to ${slot.end}` : slot.booking ? "Already booked" : "Not available"}
                                className={cn(
                                  "h-11 rounded-lg border text-sm font-medium transition-all",
                                  sel ? "border-umgreen bg-umgreen text-white shadow-soft"
                                    : free ? "border-umgreen/30 bg-white text-foreground hover:border-umgreen hover:bg-umgreen-50"
                                    : "cursor-not-allowed border-transparent bg-slate-100 text-slate-400 line-through decoration-slate-300"
                                )}
                              >
                                {slot.start}
                              </button>
                            );
                          })}
                        </div>
                        <p className="mt-3 text-xs text-muted-foreground">{freeCount} of {availabilityData.length} half-hour slots are free on this day.</p>
                      </>
                    )}
                    {(form.formState.errors.startTime || form.formState.errors.endTime) && classroomId && !startTime && (
                      <p className="mt-2 text-sm font-medium text-destructive">Please select a start and end time</p>
                    )}
                    {form.formState.errors.endTime?.type === "manual" && <p className="mt-2 text-sm font-medium text-destructive">{form.formState.errors.endTime.message}</p>}
                  </div>
                </div>
              </Step>

              <Step n={3} title="Purpose" hint="What will the room be used for?">
                <FormField control={form.control} name="purpose" render={({ field }) => (
                  <FormItem>
                    <FormControl><Textarea placeholder="For example: Algorithms lecture, class 3B" className="resize-none" rows={3} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </Step>
            </div>

            {/* Summary */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-2xl border border-border/70 bg-white shadow-card">
                <div className="rounded-t-2xl bg-gradient-to-r from-umgreen-dark to-umgreen px-5 py-4 text-white">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-umgold-light">Your booking</p>
                  <p className="font-heading text-lg font-semibold">{room ? room.name : "No room selected"}</p>
                  {buildingName && <p className="text-sm text-white/80">{buildingName}</p>}
                </div>
                <dl className="space-y-3 p-5 text-sm">
                  <div className="flex items-start gap-3"><CalendarIcon className="mt-0.5 h-4 w-4 text-umgreen" /><div><dt className="text-xs text-muted-foreground">Date</dt><dd className="font-medium">{date ? format(date, "EEE, d MMM yyyy") : "-"}</dd></div></div>
                  <div className="flex items-start gap-3"><Clock className="mt-0.5 h-4 w-4 text-umgreen" /><div><dt className="text-xs text-muted-foreground">Time</dt><dd className="font-medium">{startTime && endTime ? `${startTime} to ${endTime} (${durationLabel(startTime, endTime)})` : "Not selected"}</dd></div></div>
                  <div className="flex items-start gap-3"><Info className="mt-0.5 h-4 w-4 text-umgreen" /><div><dt className="text-xs text-muted-foreground">Purpose</dt><dd className="font-medium">{form.watch("purpose") || "-"}</dd></div></div>
                </dl>
                <div className="space-y-3 border-t border-border/60 p-5">
                  <div className="flex gap-2 rounded-lg bg-umgold/10 p-3 text-xs text-umgreen-dark"><Hourglass className="mt-0.5 h-4 w-4 shrink-0" />Requests start as awaiting approval until an admin confirms.</div>
                  <Button type="submit" className="w-full bg-umgreen hover:bg-umgreen-dark" disabled={loading || isCheckingAvailability}>
                    {loading ? <LoadingSpinner size="sm" /> : "Book Room"}
                  </Button>
                  {missing && <p className="text-center text-xs text-muted-foreground">{missing} to continue</p>}
                </div>
              </div>
            </aside>
          </form>
        </Form>

        <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm Booking</DialogTitle>
              <DialogDescription>Please review your booking details before confirming.</DialogDescription>
            </DialogHeader>
            {booking && (
              <dl className="grid grid-cols-[90px_1fr] gap-x-3 gap-y-2 rounded-xl bg-umgreen-50/60 p-4 text-sm">
                <dt className="text-muted-foreground">Room</dt><dd className="font-medium">{room?.name}{buildingName ? `, ${buildingName}` : ""}</dd>
                <dt className="text-muted-foreground">Date</dt><dd className="font-medium">{format(booking.date, "EEEE, MMMM d, yyyy")}</dd>
                <dt className="text-muted-foreground">Time</dt><dd className="font-medium">{`${booking.startTime} - ${booking.endTime}`} ({durationLabel(booking.startTime, booking.endTime)})</dd>
                <dt className="text-muted-foreground">Purpose</dt><dd className="font-medium">{booking.purpose}</dd>
              </dl>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmDialogOpen(false)}>Cancel</Button>
              <Button className="bg-umgreen hover:bg-umgreen-dark" onClick={handleConfirmBooking} disabled={loading}>
                {loading ? <LoadingSpinner size="sm" /> : "Confirm Booking"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Page>
    </Layout>
  );
};

export default BookRoom;
