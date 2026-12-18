
import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Layout from "@/components/layout/Layout";
import { useAuth } from "@/hooks/useAuth";
import { CalendarRange, Building, BookOpen, Search, Radar, Gauge, Zap, Lightbulb, Users, ArrowRight } from "lucide-react";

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
      <section className="relative overflow-hidden bg-umgreen-dark text-white">
        {/* background: layered gradient, soft grid and the university seal as a watermark */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#073d22] via-umgreen to-[#1a9a5a]" />
        <div
          className="absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.35) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "linear-gradient(to bottom, black, transparent 85%)",
            WebkitMaskImage: "linear-gradient(to bottom, black, transparent 85%)",
          }}
        />
        <img src="/logo-mark.png" alt="" aria-hidden className="pointer-events-none absolute -right-20 top-1/2 hidden h-[620px] w-[620px] -translate-y-1/2 opacity-[0.09] lg:block" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/25 to-transparent" />

        <div className="container relative mx-auto px-6 pb-36 pt-16 md:pb-44 md:pt-24">
          <div className="max-w-3xl">
            <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-sm font-medium text-white/90 backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-umgold" />
              Universitas Muhammadiyah Surabaya
            </span>
            <h1 className="font-heading text-4xl font-bold leading-[1.1] md:text-6xl">
              Book a classroom.
              <br />
              <span className="text-umgold">Save the energy.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/85 md:text-xl">
              One place to reserve rooms for your classes, where the lights and air conditioning follow who is really in the room.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link to="/login">
                <Button size="lg" className="w-full bg-umgold font-semibold text-umgreen-dark shadow-glow hover:bg-umgold-light sm:w-auto">
                  Log in <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/register">
                <Button size="lg" variant="outline" className="w-full border-white/60 bg-transparent text-white hover:bg-white hover:text-umgreen sm:w-auto">
                  Create lecturer account
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Action tiles overlapping the hero, like the UMSURA home page */}
      <section className="relative z-10 -mt-24 md:-mt-28">
        <div className="container mx-auto px-6">
          <div className="grid overflow-hidden rounded-2xl bg-umgreen shadow-card ring-1 ring-black/5 md:grid-cols-3">
            {[
              { to: "/login", icon: CalendarRange, title: "Book a room", text: "Choose a building, room and time slot in a few taps." },
              { to: "/register", icon: Users, title: "New lecturer", text: "Create an account and start booking right away." },
              { to: "/login", icon: Radar, title: "Smart room control", text: "Admins monitor presence, lighting and devices live." },
            ].map(({ to, icon: Icon, title, text }, i) => (
              <Link
                key={title}
                to={to}
                className={`group relative flex flex-col gap-2 p-6 text-white transition-colors hover:bg-umgreen-dark ${i > 0 ? "md:border-l border-t md:border-t-0 border-white/15" : ""}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <h3 className="font-heading text-xl font-semibold leading-snug">{title}</h3>
                  <Icon className="h-9 w-9 shrink-0 text-umgold" />
                </div>
                <p className="text-sm text-white/80">{text}</p>
                <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-umgold">
                  Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
            <div className="col-span-full h-1.5 bg-umgold" />
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="mt-14 py-16 md:py-24 bg-umgreen-50">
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
