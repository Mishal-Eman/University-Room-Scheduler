
import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Layout from "@/components/layout/Layout";
import { useAuth } from "@/hooks/useAuth";
import Logo from "@/components/layout/Logo";
import { CalendarRange, Building, BookOpen, Search, Radar, Gauge, Zap, Lightbulb, Users } from "lucide-react";

const Index = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  // If user is logged in, redirect to the appropriate dashboard
  React.useEffect(() => {
    if (user) {
      if (user.role === "admin") {
        navigate("/admin/dashboard");
      } else {
        navigate("/dashboard");
      }
    }
  }, [user, navigate]);

  return (
    <Layout>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-umgreen-dark via-umgreen to-umgreen-light text-white py-16 md:py-24">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-umgold/20 blur-3xl" />
        <div className="absolute -left-32 bottom-0 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="container mx-auto px-6 relative grid items-center gap-12 lg:grid-cols-2">
          <div>
            <span className="mb-6 inline-block rounded-xl bg-white px-4 py-2 shadow-card">
              <Logo className="h-12" />
            </span>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold mb-4 font-heading leading-tight">
              Room Scheduler <span className="text-umgold">&amp; Smart Classrooms</span>
            </h1>
            <div className="mb-6 h-1 w-24 rounded-full bg-umgold" />
            <p className="text-lg md:text-xl mb-8 text-white/90 max-w-xl">
              Book classrooms at Universitas Muhammadiyah Surabaya and save energy: lights and AC follow who is really in the room.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link to="/login">
                <Button size="lg" className="bg-umgold text-umgreen-dark font-semibold hover:bg-umgold-light btn-hover shadow-glow">
                  Log In
                </Button>
              </Link>
              <Link to="/register">
                <Button size="lg" variant="outline" className="bg-transparent text-white border-white/70 hover:bg-white hover:text-umgreen btn-hover">
                  Register
                </Button>
              </Link>
            </div>
          </div>

          {/* Decorative preview of a smart room card */}
          <div className="hidden lg:block">
            <div className="mx-auto max-w-sm rounded-2xl bg-white p-6 text-foreground shadow-card rotate-1">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-heading text-2xl font-semibold">Room 404</p>
                  <p className="text-sm text-muted-foreground">Main Building, floor 4</p>
                </div>
                <span className="rounded-full border border-green-200 bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">ONLINE</span>
              </div>
              <div className="mt-3 flex gap-2">
                <span className="rounded-full border border-green-200 bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">OCCUPIED</span>
                <span className="rounded-full border border-blue-200 bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">BOOKED</span>
              </div>
              <div className="mt-4 divide-y text-sm">
                {[[Users, "Presence", "Detected"], [Lightbulb, "Lighting", "ON"], [Zap, "Auto shutdown", "after 10 min empty"]].map(([Icon, l, v]: any) => (
                  <div key={l} className="flex items-center justify-between py-2">
                    <span className="flex items-center gap-2 text-muted-foreground"><Icon className="h-4 w-4" />{l}</span>
                    <span className="font-medium">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 md:py-24 bg-umgreen-50">
        <div className="container mx-auto px-6">
          <h2 className="text-3xl md:text-4xl font-bold text-center mb-3 font-heading text-umgreen">
            Simplify Classroom Management
          </h2>
          <div className="mx-auto mb-12 h-1 w-20 rounded-full bg-umgold" />
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgreen/20">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <CalendarRange className="h-6 w-6 text-umgreen" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Easy Booking</h3>
              <p className="text-gray-600">
                Book classrooms with a few clicks. Select building, room, date, and time for your classes.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgreen/20">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <Search className="h-6 w-6 text-umgreen" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Availability at a Glance</h3>
              <p className="text-gray-600">
                Check room availability instantly. See what rooms are free when you need them.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgreen/20">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <Building className="h-6 w-6 text-umgreen" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Building Management</h3>
              <p className="text-gray-600">
                Administrators can manage campus buildings and classrooms with detailed customization.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgreen/20">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <BookOpen className="h-6 w-6 text-umgreen" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Booking Management</h3>
              <p className="text-gray-600">
                Teachers can view, edit and cancel their bookings anytime, anywhere.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgreen/20">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <svg className="h-6 w-6 text-umgreen" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm4.59-12.42L10 14.17l-2.59-2.58L6 13l4 4 8-8z" />
                </svg>
              </div>
              <h3 className="text-xl font-semibold mb-3">Conflict Prevention</h3>
              <p className="text-gray-600">
                System prevents double bookings, ensuring smooth classroom utilization.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgreen/20">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <svg className="h-6 w-6 text-umgreen" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z" />
                </svg>
              </div>
              <h3 className="text-xl font-semibold mb-3">Secure Access</h3>
              <p className="text-gray-600">
                Role-based access ensures teachers and administrators have appropriate permissions.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgold">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <Radar className="h-6 w-6 text-umgreen" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Smart Room Automation</h3>
              <p className="text-gray-600">
                A 24 GHz radar in the classroom detects people, even when they sit still, and switches the lights off after the room has been empty.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgold">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <Gauge className="h-6 w-6 text-umgreen" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Live Occupancy Dashboard</h3>
              <p className="text-gray-600">
                See which rooms are really occupied, separate from bookings, with empty timers and device status updating every few seconds.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-8 shadow-card card-hover border-t-4 border-umgold">
              <div className="h-12 w-12 bg-umgreen/10 rounded-lg flex items-center justify-center mb-6">
                <Zap className="h-6 w-6 text-umgreen" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Energy Saving</h3>
              <p className="text-gray-600">
                Overrides, timeouts and activity logs per room help cut power wasted on empty classrooms.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 bg-gradient-to-r from-umgreen-dark to-umgreen text-white border-t-4 border-umgold">
        <div className="container mx-auto px-6 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-6 font-heading">
            Ready to get started?
          </h2>
          <p className="text-xl mb-8 max-w-2xl mx-auto">
            Join UM Surabaya's classroom booking system today and streamline your teaching schedule.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/login">
              <Button size="lg" className="bg-umgold text-umgreen-dark font-semibold hover:bg-umgold-light btn-hover">
                Log In Now
              </Button>
            </Link>
            <Link to="/register">
              <Button size="lg" variant="outline" className="bg-transparent text-white border-white/70 hover:bg-white hover:text-umgreen btn-hover">
                Create an Account
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default Index;
