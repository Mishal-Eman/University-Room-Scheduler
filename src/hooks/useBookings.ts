import { useState, useEffect } from "react";
import { Booking, AvailabilityResponse } from "@/utils/types";
import realApi from "@/utils/api";
import { toast } from "sonner";
import { useAuth } from "./useAuth";

// Real API adapter (talks to the Express/SQLite backend)
const api = {
  getBookings: (userId?: string) => realApi.bookings.getAll(userId),
  createBooking: (d: Partial<Booking>) => realApi.bookings.create(d),
  updateBooking: (id: string, d: Partial<Booking>) => realApi.bookings.update(id, d),
  deleteBooking: (id: string) => realApi.bookings.delete(id),
  checkAvailability: (classroomId: string, date: string): Promise<AvailabilityResponse> => realApi.bookings.checkAvailability(classroomId, date),
};

export function useBookings() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();

  const fetchBookings = async (userId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getBookings(userId);
      
      const enhancedBookings = data; // the server already includes buildingName and roomName
      
      setBookings(enhancedBookings);
      return enhancedBookings;
    } catch (err) {
      setError("Failed to fetch bookings");
      toast.error("Failed to fetch bookings");
      console.error(err);
      return [];
    } finally {
      setLoading(false);
    }
  };

  const createBooking = async (bookingData: Partial<Booking>) => {
    try {
      setLoading(true);
      setError(null);
      
      if (user && !bookingData.userId) {
        bookingData.userId = user.id;
        bookingData.userName = user.name;
        bookingData.userEmail = user.email;
      }
      
      const newBooking = await api.createBooking(bookingData);
      setBookings((prev) => [...prev, newBooking]);
      toast.success("Booking created successfully");
      return newBooking;
    } catch (err: any) {
      setError(err.message || "Failed to create booking");
      toast.error(err.message || "Failed to create booking");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateBooking = async (id: string, bookingData: Partial<Booking>) => {
    try {
      setLoading(true);
      setError(null);
      const updatedBooking = await api.updateBooking(id, bookingData);
      setBookings((prev) =>
        prev.map((booking) => (booking.id === id ? updatedBooking : booking))
      );
      toast.success("Booking updated successfully");
      return updatedBooking;
    } catch (err: any) {
      setError(err.message || "Failed to update booking");
      toast.error(err.message || "Failed to update booking");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateBookingStatus = async (id: string, status: string) => {
    try {
      setLoading(true);
      setError(null);
      const updatedBooking = await api.updateBooking(id, { status: status as "pending" | "confirmed" | "cancelled" | "blocked" });
      setBookings((prev) =>
        prev.map((booking) => (booking.id === id ? updatedBooking : booking))
      );
      toast.success(`Booking status updated to ${status}`);
      return updatedBooking;
    } catch (err: any) {
      setError(err.message || "Failed to update booking status");
      toast.error(err.message || "Failed to update booking status");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const deleteBooking = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      await api.deleteBooking(id);
      setBookings((prev) => prev.map((booking) => (booking.id === id ? { ...booking, status: "cancelled" } : booking)));
      toast.success("Booking cancelled successfully");
    } catch (err: any) {
      setError(err.message || "Failed to cancel booking");
      toast.error(err.message || "Failed to cancel booking");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const checkAvailability = async (classroomId: string, date: string) => {
    try {
      setLoading(true);
      setError(null);
      return await api.checkAvailability(classroomId, date);
    } catch (err: any) {
      setError(err.message || "Failed to check availability");
      toast.error(err.message || "Failed to check availability");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchBookings(user.role === "admin" ? undefined : user.id);
    }
  }, [user]);

  return {
    bookings,
    loading,
    error,
    fetchBookings,
    createBooking,
    updateBooking,
    updateBookingStatus,
    deleteBooking,
    checkAvailability,
  };
}
