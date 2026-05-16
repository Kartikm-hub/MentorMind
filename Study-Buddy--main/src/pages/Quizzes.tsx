// @ts-nocheck
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { GlassCard, GlassCardContent, GlassCardHeader, GlassCardTitle } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { 
  FileText, 
  Play, 
  ArrowRight, 
  Sparkles, 
  Clock, 
  Search,
  Filter,
  Trophy,
  Target,
  TrendingUp,
  Zap
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

const Quizzes = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "recent" | "completed" | "not-started">("all");

  const { data: quizzes } = useQuery({
    queryKey: ["quizzes"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("quizzes")
        .select("*, notes(title)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  // Fetch quiz attempts for each quiz
  const { data: quizAttempts } = useQuery({
    queryKey: ["quiz-attempts"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("quiz_attempts")
        .select("*")
        .eq("user_id", user.id)
        .order("completed_at", { ascending: false });

      if (error) throw error;
      return data;
    },
    enabled: !!quizzes,
  });

  // Enhanced quiz data with stats
  const quizzesWithStats = useMemo(() => {
    if (!quizzes || !quizAttempts) return [];
    
    return quizzes.map((quiz) => {
      const attempts = quizAttempts.filter((attempt) => attempt.quiz_id === quiz.id);
      const bestScore = attempts.length > 0 
        ? Math.max(...attempts.map(a => Math.round((a.score / a.total_questions) * 100)))
        : null;
      const attemptsCount = attempts.length;
      const lastAttempt = attempts.length > 0 
        ? attempts[0].completed_at 
        : null;
      const averageScore = attempts.length > 0
        ? Math.round(attempts.reduce((sum, a) => sum + (a.score / a.total_questions) * 100, 0) / attempts.length)
        : null;

      return {
        ...quiz,
        attemptsCount,
        bestScore,
        lastAttempt,
        averageScore,
        hasAttempts: attemptsCount > 0,
      };
    });
  }, [quizzes, quizAttempts]);

  // Filter and search quizzes
  const filteredQuizzes = useMemo(() => {
    if (!quizzesWithStats) return [];
    
    let filtered = quizzesWithStats.filter((quiz) => {
      // Search filter
      if (searchQuery && !quiz.title.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      
      // Category filter
      if (filter === "recent") {
        const threeDaysAgo = new Date();
        threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
        return new Date(quiz.created_at) > threeDaysAgo;
      }
      
      if (filter === "completed") {
        return quiz.hasAttempts;
      }
      
      if (filter === "not-started") {
        return !quiz.hasAttempts;
      }
      
      return true;
    });
    
    return filtered;
  }, [quizzesWithStats, searchQuery, filter]);

  const getFilterCount = (filterType: string) => {
    if (!quizzesWithStats) return 0;
    
    switch (filterType) {
      case "recent":
        const threeDaysAgo = new Date();
        threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
        return quizzesWithStats.filter((quiz) => 
          new Date(quiz.created_at) > threeDaysAgo
        ).length;
      case "completed":
        return quizzesWithStats.filter((quiz) => quiz.hasAttempts).length;
      case "not-started":
        return quizzesWithStats.filter((quiz) => !quiz.hasAttempts).length;
      default:
        return quizzesWithStats.length;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 md:space-y-8 p-4 md:p-6 animate-fade-in-up">
        {/* Header Section */}
        <div className="relative">
          <div className="absolute -inset-4 bg-gradient-to-r from-purple-500/20 via-purple-600/20 to-pink-500/20 blur-3xl opacity-30 animate-pulse-glow" />
          <div className="relative space-y-2">
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold flex items-center gap-2 md:gap-3 lg:gap-4 bg-gradient-to-r from-purple-500 via-purple-600 to-pink-500 bg-clip-text text-transparent">
              <FileText className="w-8 h-8 md:w-10 md:h-10 lg:w-12 lg:h-12 text-purple-500 animate-float" />
              My Quizzes
            </h1>
            <p className="text-muted-foreground text-sm md:text-base lg:text-lg">
              Test your knowledge with AI-generated quizzes
            </p>
          </div>
        </div>

        {/* Search and Filter Section */}
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-4 md:gap-6">
            {/* Search Bar */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search quizzes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 glass border-border/50 focus:border-purple-500/50 focus:ring-purple-500/50"
              />
            </div>

            {/* Sort/Filter Button */}
            <Button
              variant="outline"
              className="gap-2 glass border-border/50 hover:border-purple-500/50 hover:bg-purple-500/10 min-w-fit"
            >
              <Filter className="w-4 h-4" />
              <span className="hidden sm:inline">Filter</span>
            </Button>
          </div>

          {/* Filter Tags */}
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-hide">
            {[
              { key: "all", label: "All Quizzes", icon: FileText },
              { key: "recent", label: "Recent", icon: Clock },
              { key: "completed", label: "Completed", icon: Trophy },
              { key: "not-started", label: "Not Started", icon: Target },
            ].map(({ key, label, icon: Icon }) => (
              <Badge
                key={key}
                variant={filter === key ? "default" : "outline"}
                className={cn(
                  "cursor-pointer transition-all duration-300 hover:scale-105 px-4 py-2 text-sm gap-2",
                  filter === key && "bg-gradient-to-r from-purple-500 to-pink-500 shadow-glow shadow-purple-500/50 animate-pulse-glow text-white border-transparent",
                  filter !== key && "hover:border-purple-500/50 hover:bg-purple-500/10"
                )}
                onClick={() => setFilter(key as any)}
              >
                <Icon className="w-4 h-4" />
                {label}
                {getFilterCount(key) > 0 && (
                  <span className="ml-1 text-xs bg-white/20 px-1.5 py-0.5 rounded-full">
                    {getFilterCount(key)}
                  </span>
                )}
              </Badge>
            ))}
          </div>
        </div>

        {/* Quizzes Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-fade-in">
          {filteredQuizzes?.map((quiz, index) => {
            const questionCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
            return (
              <GlassCard
                key={quiz.id}
                className={cn(
                  "group cursor-pointer relative overflow-hidden",
                  "border border-border/50 backdrop-blur-xl bg-card/50",
                  "hover:shadow-glow hover:shadow-purple-500/50 hover:border-purple-500/50",
                  "transition-all duration-500 hover:scale-[1.02]",
                  "hover:-translate-y-1"
                )}
                style={{
                  animationDelay: `${index * 100}ms`,
                }}
                onClick={() => navigate(`/quizzes/${quiz.id}`)}
              >
                {/* Purple/Pink Gradient Overlay */}
                <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 via-transparent to-pink-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                
                {/* Glow Effect */}
                <div className="absolute -inset-[1px] bg-gradient-to-r from-purple-500/20 to-pink-500/20 rounded-lg opacity-0 group-hover:opacity-100 blur-sm transition-opacity duration-500 -z-10" />
                
                <GlassCardHeader className="relative z-10 p-4 md:p-8">
                  <GlassCardTitle className="flex items-start gap-2 md:gap-3 text-lg md:text-2xl">
                    <Sparkles className="w-4 h-4 md:w-5 md:h-5 text-purple-500 shrink-0 mt-1 group-hover:animate-pulse" />
                    <span className="line-clamp-2 text-foreground group-hover:text-purple-500 transition-colors duration-300">
                      {quiz.title}
                    </span>
                  </GlassCardTitle>
                </GlassCardHeader>
                
                <GlassCardContent className="space-y-4 relative z-10 p-4 md:p-8 pt-0">
                  {/* Stats Row */}
                  <div className="flex items-center justify-between text-sm">
                    <div className="inline-flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 rounded-full bg-purple-500/10 border border-purple-500/20">
                      <FileText className="w-3.5 h-3.5 md:w-4 md:h-4 text-purple-500" />
                      <span className="text-xs md:text-sm font-medium text-purple-600">
                        {questionCount} {questionCount === 1 ? 'Question' : 'Questions'}
                      </span>
                    </div>
                    
                    {quiz.hasAttempts && (
                      <div className="flex items-center gap-1.5 text-pink-600">
                        <Trophy className="w-3.5 h-3.5" />
                        <span className="text-xs font-medium">{quiz.attemptsCount} {quiz.attemptsCount === 1 ? 'attempt' : 'attempts'}</span>
                      </div>
                    )}
                  </div>

                  {/* Performance Stats */}
                  {quiz.hasAttempts && (
                    <div className="space-y-2 pt-2 border-t border-border/50">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Best Score</span>
                        <span className="font-bold text-purple-600">{quiz.bestScore}%</span>
                      </div>
                      {quiz.averageScore !== null && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Average</span>
                          <span className="font-medium text-pink-600">{quiz.averageScore}%</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-3 md:pt-4 border-t border-border/50">
                    <div className="flex items-center gap-1.5 md:gap-2 text-xs text-muted-foreground">
                      <Clock className="w-3 h-3 md:w-3.5 md:h-3.5" />
                      <span className="hidden sm:inline">
                        {quiz.lastAttempt 
                          ? formatDistanceToNow(new Date(quiz.lastAttempt), { addSuffix: true })
                          : formatDistanceToNow(new Date(quiz.created_at), { addSuffix: true })
                        }
                      </span>
                      <span className="sm:hidden">
                        {quiz.lastAttempt 
                          ? formatDistanceToNow(new Date(quiz.lastAttempt))
                          : formatDistanceToNow(new Date(quiz.created_at))
                        }
                      </span>
                    </div>
                    <Button 
                      size="sm" 
                      className="gap-1.5 md:gap-2 bg-gradient-to-r from-purple-500 to-pink-500 hover:shadow-lg hover:shadow-purple-500/50 text-white transition-all duration-300 hover:scale-105 text-xs md:text-sm h-8 md:h-9 px-3 md:px-4"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/quizzes/${quiz.id}`);
                      }}
                    >
                      <Play className="w-3 h-3 md:w-3.5 md:h-3.5" />
                      {quiz.hasAttempts ? "Retry" : "Start"}
                    </Button>
                  </div>
                </GlassCardContent>
              </GlassCard>
            );
          })}

          {/* Empty State */}
          {(!filteredQuizzes || filteredQuizzes.length === 0) && (
            <div className="col-span-full flex flex-col items-center justify-center py-12 md:py-16 lg:py-24 text-center px-4">
              <div className="relative w-full">
                <div className="absolute inset-0 bg-gradient-to-r from-purple-500/20 to-pink-500/20 blur-3xl animate-pulse-glow" />
                <GlassCard className="relative p-6 md:p-8 lg:p-12 max-w-lg mx-auto">
                  <div className="space-y-4 md:space-y-6">
                    <div className="relative inline-block">
                      <FileText className="w-16 h-16 md:w-20 md:h-20 text-purple-500 mx-auto animate-pulse" />
                      <Sparkles className="w-6 h-6 md:w-8 md:h-8 text-pink-400 absolute -top-1 -right-1 md:-top-2 md:-right-2 animate-pulse" />
                    </div>
                    <div className="space-y-2 md:space-y-3">
                      <h3 className="text-xl md:text-2xl font-bold bg-gradient-to-r from-purple-500 to-pink-500 bg-clip-text text-transparent">
                        {filter === "all" ? "No quizzes yet" : "No quizzes found"}
                      </h3>
                      <p className="text-muted-foreground text-sm md:text-base">
                        {filter === "all" 
                          ? "Create a note and generate a quiz from it to start testing your knowledge!" 
                          : "Try adjusting your filter or create a new quiz."}
                      </p>
                    </div>
                    {filter === "all" && (
                      <Button 
                        onClick={() => navigate("/notes")} 
                        className="gap-2 bg-gradient-to-r from-purple-500 to-pink-500 hover:shadow-lg hover:shadow-purple-500/50 text-white mt-2 md:mt-4"
                        size="lg"
                      >
                        <ArrowRight className="w-4 h-4 md:w-5 md:h-5" />
                        Go to Notes
                      </Button>
                    )}
                  </div>
                </GlassCard>
              </div>
            </div>
          )}
        </div>

        {/* Stats Overview Section */}
        {quizzesWithStats && quizzesWithStats.length > 0 && (
          <GlassCard className="border-border/20 transition-all duration-300">
            <GlassCardContent className="pt-4 sm:pt-6">
              <div className="flex items-center gap-2.5 sm:gap-3 mb-3 sm:mb-4">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/30">
                  <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-foreground">Quiz Overview</h3>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4">
                <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-purple-500/5 border border-purple-500/20 transition-all duration-300 hover:bg-purple-500/10 hover:border-purple-500/30">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">Total Quizzes</p>
                  <p className="text-xl sm:text-2xl font-bold text-purple-600">{quizzesWithStats.length}</p>
                </div>
                <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-pink-500/5 border border-pink-500/20 transition-all duration-300 hover:bg-pink-500/10 hover:border-pink-500/30">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">Total Questions</p>
                  <p className="text-xl sm:text-2xl font-bold text-pink-600">
                    {quizzesWithStats.reduce((sum, quiz) => {
                      const count = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
                      return sum + count;
                    }, 0)}
                  </p>
                </div>
                <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-violet-500/5 border border-violet-500/20 transition-all duration-300 hover:bg-violet-500/10 hover:border-violet-500/30">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">Total Attempts</p>
                  <p className="text-xl sm:text-2xl font-bold text-violet-600">
                    {quizzesWithStats.reduce((sum, quiz) => sum + quiz.attemptsCount, 0)}
                  </p>
                </div>
                <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-fuchsia-500/5 border border-fuchsia-500/20 transition-all duration-300 hover:bg-fuchsia-500/10 hover:border-fuchsia-500/30">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">Completed</p>
                  <p className="text-xl sm:text-2xl font-bold text-fuchsia-600">
                    {quizzesWithStats.filter((quiz) => quiz.hasAttempts).length}
                  </p>
                </div>
              </div>
            </GlassCardContent>
          </GlassCard>
        )}
      </div>
    </DashboardLayout>
  );
};

export default Quizzes;
