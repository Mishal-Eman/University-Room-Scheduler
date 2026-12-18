
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { Menu, X, LogOut, User, Settings, ChevronDown } from "lucide-react";
import Logo from "./Logo";

const Navbar: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Active link gets a gold underline, like the Cybercampus portal accents
  const navCls = (to: string) =>
    `py-1 border-b-2 transition-colors ${pathname === to || pathname.startsWith(to + "/") ? "border-umgold text-umgreen font-semibold" : "border-transparent text-umgreen/80 hover:text-umgreen"}`;

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <header className="sticky top-0 w-full bg-white/95 backdrop-blur-md shadow-soft z-50">
      <div className="h-1 bg-gradient-to-r from-umgreen via-umgreen-light to-umgold" />
      <div className="container mx-auto px-4 py-2 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3">
          <Logo className="h-11" />
          <span className="hidden lg:flex items-center gap-3">
            <span className="h-8 w-px bg-border" />
            <span className="leading-tight">
              <span className="block font-heading font-semibold text-umgreen">Room Scheduler</span>
              <span className="block text-xs text-muted-foreground">Smart Classroom System</span>
            </span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6">
          {user && (
            <>
              {user.role === "admin" ? (
                <>
                  <Link to="/admin/dashboard" className={navCls("/admin/dashboard")}>
                    Dashboard
                  </Link>
                  <Link to="/admin/buildings" className={navCls("/admin/buildings")}>
                    Buildings
                  </Link>
                  <Link to="/admin/bookings" className={navCls("/admin/bookings")}>
                    All Bookings
                  </Link>
                  <Link to="/admin/users" className={navCls("/admin/users")}>
                    Users
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger className={`flex items-center gap-1 outline-none py-1 border-b-2 transition-colors ${["/admin/live", "/admin/automation", "/admin/devices", "/admin/logs"].some((x) => pathname.startsWith(x)) ? "border-umgold text-umgreen font-semibold" : "border-transparent text-umgreen/80 hover:text-umgreen"}`}>
                      Smart Rooms <ChevronDown className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem onClick={() => navigate("/admin/live")}>Live dashboard</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate("/admin/automation")}>Automation</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate("/admin/devices")}>Devices and faults</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate("/admin/logs")}>Activity logs</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              ) : (
                <>
                  <Link to="/dashboard" className={navCls("/dashboard")}>
                    Dashboard
                  </Link>
                  <Link to="/book" className={navCls("/book")}>
                    Book Room
                  </Link>
                  <Link to="/my-bookings" className={navCls("/my-bookings")}>
                    My Bookings
                  </Link>
                </>
              )}
            </>
          )}
        </nav>

        <div className="flex items-center gap-4">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Avatar className="cursor-pointer ring-2 ring-umgold/60 ring-offset-2 transition-shadow hover:ring-umgold">
                  <AvatarImage src={user.avatar} />
                  <AvatarFallback className="bg-umgreen text-white">
                    {user.name.substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 mt-2" align="end">
                <DropdownMenuLabel>
                  <div>
                    <p className="font-medium">{user.name}</p>
                    <p className="text-sm text-muted-foreground">{user.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-umgreen-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-umgreen">{user.role === "admin" ? "Administrator" : "Lecturer"}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/profile")}>
                  <User className="mr-2 h-4 w-4" />
                  <span>Profile</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/settings")}>
                  <Settings className="mr-2 h-4 w-4" />
                  <span>Settings</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-red-500 focus:bg-red-50">
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link to="/login">
                <Button variant="outline" className="btn-hover">Log in</Button>
              </Link>
              <Link to="/register">
                <Button className="bg-umgreen hover:bg-umgreen-light btn-hover">Register</Button>
              </Link>
            </div>
          )}

          {/* Mobile menu button */}
          <Button 
            variant="ghost" 
            size="icon" 
            className="md:hidden" 
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <X size={24} /> : <Menu size={24} />}
          </Button>
        </div>
      </div>

      {/* Mobile menu */}
      {isOpen && (
        <div className="md:hidden py-4 px-6 bg-white border-b border-border">
          <nav className="flex flex-col gap-4">
            {user ? (
              <>
                {user.role === "admin" ? (
                  <>
                    <Link 
                      to="/admin/dashboard" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Dashboard
                    </Link>
                    <Link 
                      to="/admin/buildings" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Buildings
                    </Link>
                    <Link 
                      to="/admin/bookings" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      All Bookings
                    </Link>
                    <Link 
                      to="/admin/users" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Users
                    </Link>
                    <Link 
                      to="/admin/live" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Smart Rooms: Live
                    </Link>
                    <Link 
                      to="/admin/automation" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Automation
                    </Link>
                    <Link 
                      to="/admin/devices" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Devices and faults
                    </Link>
                    <Link 
                      to="/admin/logs" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Activity logs
                    </Link>
                  </>
                ) : (
                  <>
                    <Link 
                      to="/dashboard" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Dashboard
                    </Link>
                    <Link 
                      to="/book" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Book Room
                    </Link>
                    <Link 
                      to="/my-bookings" 
                      className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      My Bookings
                    </Link>
                  </>
                )}
                <button
                  onClick={() => {
                    handleLogout();
                    setIsOpen(false);
                  }}
                  className="py-2 px-3 text-left rounded-md text-red-500 hover:bg-red-50 transition-colors"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link 
                  to="/login" 
                  className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                  onClick={() => setIsOpen(false)}
                >
                  Log in
                </Link>
                <Link 
                  to="/register" 
                  className="py-2 px-3 rounded-md hover:bg-muted transition-colors"
                  onClick={() => setIsOpen(false)}
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};

export default Navbar;
