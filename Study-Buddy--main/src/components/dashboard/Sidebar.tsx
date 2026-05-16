import { NavLink } from "react-router-dom";
import { BookOpen, FileText, Layers, LayoutDashboard, LogOut, User, Moon, Sun, Sparkles } from "lucide-react";
import LogoMark from "@/components/ui/logo-mark";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useTheme } from "next-themes";
import { useState, useEffect } from "react";

export const Sidebar = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    toast({
      title: "Signed out",
      description: "You've been successfully signed out.",
    });
    navigate("/auth");
  };

  const navItems = [
    { 
      to: "/dashboard", 
      icon: LayoutDashboard, 
      label: "Dashboard",
      gradient: "from-indigo-500 to-violet-500",
      hoverColor: "hover:bg-indigo-500/10 hover:border-indigo-500/30"
    },
    { 
      to: "/notes", 
      icon: BookOpen, 
      label: "Notes",
      gradient: "from-blue-500 to-cyan-500",
      hoverColor: "hover:bg-blue-500/10 hover:border-blue-500/30"
    },
    { 
      to: "/quizzes", 
      icon: FileText, 
      label: "Quizzes",
      gradient: "from-purple-500 to-pink-500",
      hoverColor: "hover:bg-purple-500/10 hover:border-purple-500/30"
    },
    { 
      to: "/flashcards", 
      icon: Layers, 
      label: "Flashcards",
      gradient: "from-emerald-500 to-teal-500",
      hoverColor: "hover:bg-emerald-500/10 hover:border-emerald-500/30"
    },
    { 
      to: "/profile", 
      icon: User, 
      label: "Profile",
      gradient: "from-orange-500 to-amber-500",
      hoverColor: "hover:bg-orange-500/10 hover:border-orange-500/30"
    },
  ];

  if (!mounted) {
    return null;
  }

  return (
    <aside className="w-64 glass border-r border-border/20 flex flex-col bg-card/95 backdrop-blur-xl shrink-0 relative overflow-hidden">
      {/* Animated Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-transparent to-accent/5 opacity-50" />
      <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-br from-primary/10 to-transparent blur-3xl animate-pulse-glow" />
      
      {/* Header */}
      <div className="p-6 border-b border-border/20 relative z-10">
        <div className="flex items-center gap-3">
          {/* Enhanced Logo with Animation */}
          <div className="relative">
            <div className="w-12 h-12 rounded-xl gradient-primary flex items-center justify-center shadow-glow relative overflow-hidden group">
              <LogoMark className="w-7 h-7 text-white animate-pulse group-hover:animate-bounce transition-transform duration-300" />
              {/* Sparkle effect */}
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                <Sparkles className="w-3 h-3 text-white/80 absolute top-1 right-1 animate-ping" />
                <Sparkles className="w-2 h-2 text-white/60 absolute bottom-1 left-1 animate-ping" style={{ animationDelay: "0.5s" }} />
              </div>
            </div>
            {/* Glow ring */}
            <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-primary to-accent opacity-20 animate-pulse-glow blur-sm -z-10" />
          </div>
          <div>
            <h2 className="font-bold text-lg text-foreground bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
              MentorMind
            </h2>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <LogoMark className="w-3 h-3" />
              Learn smarter
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-2 relative z-10">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-300 group relative overflow-hidden ${
                isActive
                  ? `bg-gradient-to-r ${item.gradient} text-white shadow-glow-primary border border-white/20`
                  : `text-foreground/70 ${item.hoverColor} border border-transparent hover:text-foreground hover:shadow-lg hover:scale-[1.02] hover:-translate-y-0.5`
              }`
            }
          >
            {({ isActive }) => (
              <>
                {/* Background glow effect */}
                {!isActive && (
                  <div className="absolute inset-0 bg-gradient-to-r from-primary/5 to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-lg" />
                )}
                
                {/* Icon container */}
                <div className={`relative z-10 p-1 rounded-md transition-all duration-300 ${
                  isActive 
                    ? "bg-white/20 shadow-inner" 
                    : "group-hover:bg-white/10"
                }`}>
                  <item.icon className={`w-5 h-5 transition-transform duration-300 ${
                    isActive ? "scale-110" : "group-hover:scale-110"
                  }`} />
                </div>
                
                <span className="font-medium relative z-10 transition-all duration-300">
                  {item.label}
                </span>

                {/* Active indicator */}
                {isActive && (
                  <div className="absolute right-2 w-2 h-2 bg-white rounded-full animate-pulse" />
                )}
                
                {/* Hover shine effect */}
                {!isActive && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 -translate-x-full group-hover:translate-x-full transform" 
                       style={{ animation: "shine 1s ease-in-out" }} />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer Actions */}
      <div className="p-4 border-t border-border/20 space-y-2 relative z-10">
        {/* Theme Toggle */}
        <Button
          variant="outline"
          className="w-full justify-start gap-3 border-border/50 hover:bg-secondary/50 text-foreground transition-all duration-300 hover:scale-[1.02] hover:shadow-lg group relative overflow-hidden"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-amber-500/10 to-orange-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-lg" />
          <div className="relative z-10 flex items-center gap-3">
            <div className="p-1 rounded-md bg-amber-500/10 group-hover:bg-amber-500/20 transition-colors duration-300">
              {theme === "dark" ? 
                <Sun className="w-5 h-5 text-amber-500 group-hover:animate-spin" /> : 
                <Moon className="w-5 h-5 text-amber-600 group-hover:animate-pulse" />
              }
            </div>
            <span className="font-medium">{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
          </div>
        </Button>
        
        {/* Logout */}
        <Button
          variant="outline"
          className="w-full justify-start gap-3 border-border/50 hover:bg-destructive/10 hover:border-destructive/30 text-foreground hover:text-destructive transition-all duration-300 hover:scale-[1.02] hover:shadow-lg group relative overflow-hidden"
          onClick={handleLogout}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-red-500/10 to-pink-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-lg" />
          <div className="relative z-10 flex items-center gap-3">
            <div className="p-1 rounded-md bg-red-500/10 group-hover:bg-red-500/20 transition-colors duration-300">
              <LogOut className="w-5 h-5 text-red-500 group-hover:animate-pulse" />
            </div>
            <span className="font-medium">Sign Out</span>
          </div>
        </Button>
      </div>

      {/* Bottom accent line */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-accent to-primary animate-gradient opacity-50" />
    </aside>
  );
};
