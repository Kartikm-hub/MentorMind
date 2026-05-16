// @ts-nocheck
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { GlassCard, GlassCardContent, GlassCardHeader, GlassCardTitle } from "@/components/ui/glass-card";
import { 
  Layers, 
  Plus, 
  Search, 
  RotateCcw, 
  Clock, 
  Target, 
  Zap, 
  BookOpen, 
  TrendingUp,
  Filter,
  Play
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

const Flashcards = () => {
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "recent" | "needs-review" | "mastered">("all");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const navigate = useNavigate();
  const { toast } = useToast();

  // Query flashcard sets grouped by source note
  const { data: flashcardSets, refetch } = useQuery({
    queryKey: ["flashcard-sets"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Get flashcards grouped by note_id
      const { data: flashcards, error } = await supabase
        .from("flashcards")
        .select(`
          *,
          notes!inner(id, title)
        `)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Group flashcards by note
      const grouped = flashcards.reduce((acc, card) => {
        const noteId = card.notes.id;
        if (!acc[noteId]) {
          acc[noteId] = {
            id: noteId,
            title: card.notes.title,
            cards: [],
            totalCards: 0,
            masteredCards: 0,
            needsReview: 0,
            lastStudied: null,
          };
        }
        acc[noteId].cards.push(card);
        acc[noteId].totalCards++;
        
        // Calculate stats
        if (card.repetitions >= 3 && card.ease_factor >= 2.0) {
          acc[noteId].masteredCards++;
        }
        
        const nextReview = new Date(card.next_review);
        const now = new Date();
        if (nextReview <= now) {
          acc[noteId].needsReview++;
        }
        
        const cardDate = new Date(card.updated_at || card.created_at);
        if (!acc[noteId].lastStudied || cardDate > acc[noteId].lastStudied) {
          acc[noteId].lastStudied = cardDate;
        }
        
        return acc;
      }, {});

      return Object.values(grouped);
    },
  });

  // Filter and search flashcard sets
  const filteredSets = useMemo(() => {
    if (!flashcardSets) return [];
    
    let filtered = flashcardSets.filter((set: any) => {
      // Search filter
      if (searchQuery && !set.title.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      
      // Category filter
      if (filter === "recent") {
        const threeDaysAgo = new Date();
        threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
        return set.lastStudied && set.lastStudied > threeDaysAgo;
      }
      
      if (filter === "needs-review") {
        return set.needsReview > 0;
      }
      
      if (filter === "mastered") {
        return set.masteredCards === set.totalCards && set.totalCards > 0;
      }
      
      return true;
    });
    
    return filtered;
  }, [flashcardSets, searchQuery, filter]);

  const createFlashcardSet = useMutation({
    mutationFn: async ({ title, description }: { title: string; description: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Create a note first, then user can generate flashcards
      const { data: note, error: noteError } = await supabase
        .from("notes")
        .insert({
          user_id: user.id,
          title,
          content: description,
        })
        .select()
        .single();

      if (noteError) throw noteError;
      return note;
    },
    onSuccess: (note) => {
      toast({
        title: "Note created!",
        description: "Visit your note to generate flashcards from it.",
      });
      setTitle("");
      setDescription("");
      setIsCreating(false);
      refetch();
      navigate(`/notes/${note.id}`);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleCreate = () => {
    if (!title || !description) {
      toast({
        title: "Missing fields",
        description: "Please fill in both title and description",
        variant: "destructive",
      });
      return;
    }
    createFlashcardSet.mutate({ title, description });
  };

  const getProgressColor = (percentage: number) => {
    if (percentage >= 80) return "bg-gradient-to-r from-emerald-500 to-teal-500";
    if (percentage >= 60) return "bg-gradient-to-r from-green-500 to-emerald-500";
    if (percentage >= 30) return "bg-gradient-to-r from-teal-500 to-green-500";
    return "bg-gradient-to-r from-emerald-400 to-teal-500";
  };

  const getFilterCount = (filterType: string) => {
    if (!flashcardSets) return 0;
    
    switch (filterType) {
      case "recent":
        const threeDaysAgo = new Date();
        threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
        return flashcardSets.filter((set: any) => 
          set.lastStudied && set.lastStudied > threeDaysAgo
        ).length;
      case "needs-review":
        return flashcardSets.filter((set: any) => set.needsReview > 0).length;
      case "mastered":
        return flashcardSets.filter((set: any) => 
          set.masteredCards === set.totalCards && set.totalCards > 0
        ).length;
      default:
        return flashcardSets.length;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 md:space-y-8 p-4 md:p-6 animate-fade-in-up">
        {/* Header Section with Emerald/Teal Theme */}
        <div className="relative">
          <div className="absolute -inset-4 bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-emerald-500/20 blur-3xl opacity-30 animate-pulse-glow" />
          <div className="relative space-y-2">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 md:gap-6">
              <div className="space-y-2">
                <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold flex items-center gap-2 md:gap-3 lg:gap-4 bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">
                  <Layers className="w-8 h-8 md:w-10 md:h-10 lg:w-12 lg:h-12 text-emerald-500 animate-float" />
                  Flashcard Sets
                </h1>
                <p className="text-muted-foreground text-sm md:text-base lg:text-lg">
                  Master concepts with spaced repetition learning
                </p>
              </div>

              <Dialog open={isCreating} onOpenChange={setIsCreating}>
                <DialogTrigger asChild>
                  <Button size="lg" className="gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-glow hover:shadow-emerald-500/50 hover:scale-105 transition-all duration-300 text-white text-sm md:text-base border-0">
                    <Plus className="w-4 h-4 md:w-5 md:h-5" />
                    Create Set
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Create New Flashcard Set</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label htmlFor="title">Set Title</Label>
                      <Input
                        id="title"
                        placeholder="Biology Chapter 5: Cell Structure"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="description">Content to Convert</Label>
                      <Textarea
                        id="description"
                        placeholder="Enter the content you want to turn into flashcards..."
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={8}
                        className="resize-none"
                      />
                    </div>

                    <Button 
                      onClick={handleCreate} 
                      className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-glow hover:shadow-emerald-500/50"
                      disabled={createFlashcardSet.isPending}
                    >
                      {createFlashcardSet.isPending ? "Creating..." : "Create Note & Generate Flashcards"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>

        {/* Search and Filter Section with Emerald/Teal Theme */}
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-4 md:gap-6">
            {/* Search Bar */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search flashcard sets..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 glass border-border/50 focus:border-emerald-500/50 focus:ring-emerald-500/50"
              />
            </div>

            {/* Sort/Filter Button */}
            <Button
              variant="outline"
              className="gap-2 glass border-border/50 hover:border-emerald-500/50 hover:bg-emerald-500/10 min-w-fit"
            >
              <Filter className="w-4 h-4" />
              <span className="hidden sm:inline">Filter</span>
            </Button>
          </div>

          {/* Filter Tags with Emerald/Teal Theme */}
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-hide">
            {[
              { key: "all", label: "All Sets", icon: Layers },
              { key: "recent", label: "Recent", icon: Clock },
              { key: "needs-review", label: "Needs Review", icon: RotateCcw },
              { key: "mastered", label: "Mastered", icon: Target },
            ].map(({ key, label, icon: Icon }) => (
              <Badge
                key={key}
                variant={filter === key ? "default" : "outline"}
                className={cn(
                  "cursor-pointer transition-all duration-300 hover:scale-105 px-4 py-2 text-sm gap-2",
                  filter === key && "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-glow shadow-emerald-500/50 animate-pulse-glow text-white border-transparent",
                  filter !== key && "hover:border-emerald-500/50 hover:bg-emerald-500/10"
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

        {/* Flashcard Sets Grid with Emerald/Teal Theme */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-fade-in">
          {filteredSets?.map((set: any, index: number) => {
            const masteryPercentage = set.totalCards > 0 ? (set.masteredCards / set.totalCards) * 100 : 0;
            
            return (
              <GlassCard
                key={set.id}
                className={cn(
                  "group cursor-pointer relative overflow-hidden",
                  "border border-border/50 backdrop-blur-xl bg-card/50",
                  "hover:shadow-glow hover:shadow-emerald-500/50 hover:border-emerald-500/50",
                  "transition-all duration-500 hover:scale-[1.02]",
                  "hover:-translate-y-1"
                )}
                style={{
                  animationDelay: `${index * 100}ms`,
                }}
                onClick={() => navigate(`/notes/${set.id}`)}
              >
                {/* Emerald/Teal Gradient Overlay */}
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 via-transparent to-teal-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                
                {/* Glow Effect */}
                <div className="absolute -inset-[1px] bg-gradient-to-r from-emerald-500/20 to-teal-500/20 rounded-lg opacity-0 group-hover:opacity-100 blur-sm transition-opacity duration-500 -z-10" />
                
                <GlassCardHeader className="relative z-10">
                  <GlassCardTitle className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 group-hover:text-emerald-500 transition-colors duration-300">
                      {set.title}
                    </span>
                    <RotateCcw className="w-5 h-5 text-emerald-400 opacity-0 group-hover:opacity-100 transition-all duration-300 animate-spin group-hover:animate-spin" />
                  </GlassCardTitle>
                </GlassCardHeader>
                
                <GlassCardContent className="space-y-4 relative z-10">
                  {/* Stats Row */}
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-md bg-emerald-500/10 group-hover:bg-emerald-500/20 transition-colors duration-300">
                        <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      </div>
                      <span className="font-medium">{set.totalCards} cards</span>
                    </div>
                    
                    {set.needsReview > 0 && (
                      <div className="flex items-center gap-1.5 text-teal-600">
                        <Clock className="w-3.5 h-3.5" />
                        <span className="text-xs font-medium">{set.needsReview} due</span>
                      </div>
                    )}
                  </div>

                  {/* Mastery Progress with Green/Teal Theme */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Mastery Progress</span>
                      <span className="font-medium">{Math.round(masteryPercentage)}%</span>
                    </div>
                    <div className="h-2 bg-secondary/50 rounded-full overflow-hidden">
                      <div 
                        className={cn(
                          "h-full transition-all duration-500",
                          getProgressColor(masteryPercentage)
                        )}
                        style={{ width: `${masteryPercentage}%` }}
                      />
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-3 border-t border-border/50">
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {set.lastStudied ? 
                        formatDistanceToNow(new Date(set.lastStudied), { addSuffix: true }) :
                        "Never studied"
                      }
                    </span>
                    
                    <Button 
                      size="sm" 
                      className="gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-lg hover:shadow-emerald-500/50 text-white transition-all duration-300 hover:scale-105 text-xs h-7 px-3"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/flashcards/study/${set.id}`);
                      }}
                    >
                      <Play className="w-3 h-3" />
                      Study
                    </Button>
                  </div>
                </GlassCardContent>
              </GlassCard>
            );
          })}

          {/* Empty State with Emerald/Teal Theme */}
          {(!filteredSets || filteredSets.length === 0) && (
            <div className="col-span-full flex flex-col items-center justify-center py-12 md:py-16 lg:py-24 text-center px-4">
              <div className="relative w-full">
                <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 blur-3xl animate-pulse-glow" />
                <GlassCard className="relative p-6 md:p-8 lg:p-12 max-w-lg mx-auto">
                  <div className="space-y-4 md:space-y-6">
                    <div className="relative inline-block">
                      <Layers className="w-16 h-16 md:w-20 md:h-20 text-emerald-500 mx-auto animate-pulse" />
                      <RotateCcw className="w-6 h-6 md:w-8 md:h-8 text-teal-400 absolute -top-1 -right-1 md:-top-2 md:-right-2 animate-spin" />
                    </div>
                    <div className="space-y-2 md:space-y-3">
                      <h3 className="text-xl md:text-2xl font-bold bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">
                        {filter === "all" ? "No flashcard sets yet" : "No sets found"}
                      </h3>
                      <p className="text-muted-foreground text-sm md:text-base">
                        {filter === "all" 
                          ? "Create your first flashcard set to start learning with spaced repetition!" 
                          : "Try adjusting your filter or create a new flashcard set."}
                      </p>
                    </div>
                    {filter === "all" && (
                      <Button 
                        onClick={() => setIsCreating(true)} 
                        className="gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-lg hover:shadow-emerald-500/50 text-white mt-2 md:mt-4"
                        size="lg"
                      >
                        <Plus className="w-4 h-4 md:w-5 md:h-5" />
                        Create Set
                      </Button>
                    )}
                  </div>
                </GlassCard>
              </div>
            </div>
          )}
        </div>

        {/* Quick Stats Bar with Emerald/Teal Theme */}
        {flashcardSets && flashcardSets.length > 0 && (
          <GlassCard className="border-border/20 transition-all duration-300">
            <GlassCardContent className="pt-4 sm:pt-6">
              <div className="flex items-center gap-2.5 sm:gap-3 mb-3 sm:mb-4">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-500/30">
                  <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-foreground">Study Overview</h3>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4">
                <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-emerald-500/5 border border-emerald-500/20 transition-all duration-300 hover:bg-emerald-500/10 hover:border-emerald-500/30">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">Total Sets</p>
                  <p className="text-xl sm:text-2xl font-bold text-emerald-600">{flashcardSets.length}</p>
                </div>
                <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-teal-500/5 border border-teal-500/20 transition-all duration-300 hover:bg-teal-500/10 hover:border-teal-500/30">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">Total Cards</p>
                  <p className="text-xl sm:text-2xl font-bold text-teal-600">
                    {flashcardSets.reduce((sum: number, set: any) => sum + set.totalCards, 0)}
                  </p>
                </div>
                <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-green-500/5 border border-green-500/20 transition-all duration-300 hover:bg-green-500/10 hover:border-green-500/30">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">Mastered</p>
                  <p className="text-xl sm:text-2xl font-bold text-green-600">
                    {flashcardSets.reduce((sum: number, set: any) => sum + set.masteredCards, 0)}
                  </p>
                </div>
                <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-emerald-400/5 border border-emerald-400/20 transition-all duration-300 hover:bg-emerald-400/10 hover:border-emerald-400/30">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">Due Today</p>
                  <p className="text-xl sm:text-2xl font-bold text-emerald-500">
                    {flashcardSets.reduce((sum: number, set: any) => sum + set.needsReview, 0)}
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

export default Flashcards;
