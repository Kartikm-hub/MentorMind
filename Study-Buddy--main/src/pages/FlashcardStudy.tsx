// @ts-nocheck
import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { GlassCard, GlassCardContent } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { RotateCcw, ChevronLeft, ChevronRight, Target, Zap, CheckCircle, ArrowLeft, TrendingUp, Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const FlashcardStudy = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [studyStats, setStudyStats] = useState({ easy: 0, medium: 0, hard: 0 });
  const { toast } = useToast();

  const { data: rawFlashcards, refetch } = useQuery({
    queryKey: ["flashcards-study", id],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("flashcards")
        .select("*, notes!inner(id, title)")
        .eq("notes.id", id)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  // Store shuffled flashcards in state to prevent re-shuffling during session
  const [shuffledFlashcards, setShuffledFlashcards] = useState<any[] | null>(null);
  const hasInitialized = useRef<string | null>(null);

  // Reset initialization when note ID changes
  useEffect(() => {
    hasInitialized.current = null;
    setShuffledFlashcards(null);
    setCurrentIndex(0);
  }, [id]);

  // Deduplicate flashcards and limit to 8 unique cards
  useEffect(() => {
    if (!rawFlashcards || rawFlashcards.length === 0) {
      setShuffledFlashcards(null);
      hasInitialized.current = null;
      return;
    }

    // Only initialize once per session to prevent re-shuffling
    if (hasInitialized.current === id) {
      return;
    }

    // Create a map to track unique flashcards by both ID and content
    const uniqueById = new Map();
    const uniqueByContent = new Map();
    
    for (const card of rawFlashcards) {
      // First deduplicate by ID (most reliable)
      if (!uniqueById.has(card.id)) {
        uniqueById.set(card.id, card);
      }
      
      // Also deduplicate by normalized content (in case of duplicates with different IDs)
      const normalizedFront = card.front?.trim().toLowerCase().replace(/\s+/g, ' ') || '';
      const normalizedBack = card.back?.trim().toLowerCase().replace(/\s+/g, ' ') || '';
      const contentKey = `${normalizedFront}|${normalizedBack}`;
      
      if (!uniqueByContent.has(contentKey)) {
        uniqueByContent.set(contentKey, card);
      }
    }

    // Use ID-based deduplication as primary
    const uniqueCards = Array.from(uniqueById.values());
    
    // Shuffle array using Fisher-Yates algorithm
    const cardsToShuffle = [...uniqueCards];
    for (let i = cardsToShuffle.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cardsToShuffle[i], cardsToShuffle[j]] = [cardsToShuffle[j], cardsToShuffle[i]];
    }

    // Limit to 8 cards and ensure no duplicates by both ID and content
    const limitedCards: any[] = [];
    const seenIds = new Set();
    const seenContent = new Set();
    
    for (const card of cardsToShuffle) {
      if (limitedCards.length >= 8) break;
      
      // Check both ID and content to prevent any duplicates
      const normalizedFront = card.front?.trim().toLowerCase().replace(/\s+/g, ' ') || '';
      const normalizedBack = card.back?.trim().toLowerCase().replace(/\s+/g, ' ') || '';
      const contentKey = `${normalizedFront}|${normalizedBack}`;
      
      if (!seenIds.has(card.id) && !seenContent.has(contentKey)) {
        seenIds.add(card.id);
        seenContent.add(contentKey);
        limitedCards.push(card);
      }
    }

    setShuffledFlashcards(limitedCards);
    setCurrentIndex(0); // Reset index when new cards are loaded
    hasInitialized.current = id || null;
  }, [rawFlashcards, id]);

  const flashcards = shuffledFlashcards;

  // Reset flip state when currentIndex changes
  useEffect(() => {
    setIsFlipped(false);
  }, [currentIndex]);

  // Reset index if out of bounds after deduplication
  useEffect(() => {
    if (flashcards && currentIndex >= flashcards.length && flashcards.length > 0) {
      setCurrentIndex(0);
    }
  }, [flashcards, currentIndex]);

  const updateFlashcard = useMutation({
    mutationFn: async ({ flashcardId, difficulty }: { flashcardId: string; difficulty: "easy" | "medium" | "hard" }) => {
      const card = flashcards?.find((f) => f.id === flashcardId);
      if (!card) return;

      let newInterval = card.interval_days;
      let newEaseFactor = card.ease_factor;
      let newRepetitions = card.repetitions;

      if (difficulty === "easy") {
        newInterval = Math.round(card.interval_days * card.ease_factor * 1.3);
        newEaseFactor = Math.min(card.ease_factor + 0.15, 2.5);
        newRepetitions = card.repetitions + 1;
        setStudyStats(prev => ({ ...prev, easy: prev.easy + 1 }));
      } else if (difficulty === "medium") {
        newInterval = Math.round(card.interval_days * card.ease_factor);
        newRepetitions = card.repetitions + 1;
        setStudyStats(prev => ({ ...prev, medium: prev.medium + 1 }));
      } else {
        newInterval = 1;
        newEaseFactor = Math.max(card.ease_factor - 0.2, 1.3);
        newRepetitions = 0;
        setStudyStats(prev => ({ ...prev, hard: prev.hard + 1 }));
      }

      const nextReview = new Date();
      nextReview.setDate(nextReview.getDate() + newInterval);

      const { error } = await supabase
        .from("flashcards")
        .update({
          interval_days: newInterval,
          ease_factor: newEaseFactor,
          repetitions: newRepetitions,
          next_review: nextReview.toISOString(),
        })
        .eq("id", flashcardId);

      if (error) throw error;
    },
    onSuccess: () => {
      refetch();
      handleNext();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleNext = () => {
    if (flashcards && currentIndex < flashcards.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setIsFlipped(false);
    } else {
      toast({
        title: "Study session complete!",
        description: `You've reviewed all flashcards. Great work!`,
      });
      navigate("/flashcards");
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setIsFlipped(false);
    }
  };

  const handleDifficulty = (difficulty: "easy" | "medium" | "hard") => {
    if (flashcards && flashcards[currentIndex]) {
      updateFlashcard.mutate({ flashcardId: flashcards[currentIndex].id, difficulty });
    }
  };

  if (!flashcards || flashcards.length === 0) {
    return (
      <DashboardLayout>
        <div className="space-y-6 md:space-y-8 p-4 md:p-6">
          <div className="col-span-full flex flex-col items-center justify-center py-12 md:py-16 lg:py-24 text-center px-4">
            <div className="relative w-full">
              <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 blur-3xl animate-pulse-glow" />
              <GlassCard className="relative p-6 md:p-8 lg:p-12 max-w-lg mx-auto">
                <div className="space-y-4 md:space-y-6">
                  <Zap className="w-16 h-16 md:w-20 md:h-20 text-emerald-500 mx-auto animate-pulse" />
                  <div className="space-y-2 md:space-y-3">
                    <h3 className="text-xl md:text-2xl font-bold bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">
                      No flashcards yet
                    </h3>
                    <p className="text-muted-foreground text-sm md:text-base">
                      Create a note and generate flashcards from it to start studying!
                    </p>
                  </div>
                  <Button 
                    onClick={() => navigate("/notes")} 
                    className="gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-lg hover:shadow-emerald-500/50 text-white mt-2 md:mt-4"
                    size="lg"
                  >
                    <Target className="w-4 h-4 md:w-5 md:h-5" />
                    Go to Notes
                  </Button>
                </div>
              </GlassCard>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const currentCard = flashcards[currentIndex];
  const progress = ((currentIndex + 1) / flashcards.length) * 100;
  const noteTitle = currentCard.notes?.title || "Unknown Note";

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto space-y-6 md:space-y-8 p-4 sm:p-6 animate-fade-in-up">
        {/* Header with Emerald/Teal Theme */}
        <div className="relative">
          <div className="absolute -inset-4 bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-emerald-500/20 blur-3xl opacity-30 animate-pulse-glow" />
          <div className="relative glass rounded-2xl p-4 sm:p-6 border border-border/20 transition-all duration-300 shadow-lg shadow-emerald-500/10">
            <div className="flex items-center gap-4 mb-4">
              <Button
                variant="outline"
                onClick={() => navigate("/flashcards")}
                className="gap-2 glass border-emerald-500/20 hover:border-emerald-500/40 hover:bg-emerald-500/10"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
            </div>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold flex items-center gap-2 sm:gap-3 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-500 bg-clip-text text-transparent">
                  <RotateCcw className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-emerald-500 animate-pulse" />
                  Study Session
                </h1>
                <p className="text-sm sm:text-base lg:text-lg text-muted-foreground">
                  {noteTitle}
                </p>
              </div>

              <div className="text-left sm:text-right">
                <div className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-emerald-500 to-teal-600 bg-clip-text text-transparent">
                  {currentIndex + 1}<span className="text-muted-foreground">/{flashcards.length}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">Cards completed</p>
              </div>
            </div>
          
            {/* Progress Bar with Emerald/Teal Theme */}
            <div className="space-y-2">
              <Progress 
                value={progress} 
                className="h-3 bg-secondary/50 transition-all duration-300 [&>div]:bg-gradient-to-r [&>div]:from-emerald-500 [&>div]:to-teal-600 [&>div]:shadow-lg [&>div]:shadow-emerald-500/30" 
              />
              <div className="flex justify-between text-xs sm:text-sm text-muted-foreground">
                <span>{currentIndex + 1} reviewed</span>
                <span>{flashcards.length - currentIndex - 1} remaining</span>
              </div>
            </div>
          </div>
        </div>

        {/* PREMIUM 3D Flip Card - Stable & Modern */}
        <div className="relative perspective-1000" style={{ minHeight: '500px' }}>
          <div 
            key={`card-${currentIndex}`}
            className={cn(
              "flip-card-container",
              isFlipped && "flipped"
            )}
            onClick={() => setIsFlipped(!isFlipped)}
            style={{ cursor: 'pointer' }}
          >
            {/* Front of Card (Question) - Premium Design */}
            <GlassCard 
              className={cn(
                "flip-card-face flip-card-front",
                "border-2 border-emerald-500/30",
                "shadow-2xl shadow-emerald-500/20",
                "bg-gradient-to-br from-card via-card to-emerald-500/5",
                "backdrop-blur-xl",
                "rounded-2xl",
                "overflow-hidden"
              )}
            >
              {/* Premium Background Effects */}
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 via-transparent to-teal-500/10 opacity-60" />
              <div className="absolute -inset-1 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 blur-2xl opacity-40 -z-10" />
              
              {/* Decorative Corner Accents */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-emerald-500/20 to-transparent rounded-bl-full" />
              <div className="absolute bottom-0 left-0 w-24 h-24 bg-gradient-to-tr from-teal-500/20 to-transparent rounded-tr-full" />
              
              <GlassCardContent className="pt-8 pb-8 w-full h-full flex flex-col items-center justify-center relative z-10 px-6 sm:px-8">
                <div className="text-center space-y-6 w-full">
                  {/* Premium Header Badge */}
                  <div className="flex items-center justify-center gap-2 mb-4">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 backdrop-blur-sm">
                      <Sparkles className="w-4 h-4 text-emerald-500 animate-pulse" />
                      <span className="text-xs sm:text-sm font-semibold text-emerald-600">Click to reveal answer</span>
                    </div>
                  </div>

                  {/* Question Text - Premium Typography */}
                  <div className="min-h-[200px] flex items-center justify-center">
                    <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold leading-tight text-foreground px-4">
                      {currentCard.front}
                    </h2>
                  </div>

                  {/* Premium Footer Badge */}
                  <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500/15 to-teal-500/15 border-2 border-emerald-500/30 shadow-lg shadow-emerald-500/10">
                    <Target className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500" />
                    <span className="text-sm sm:text-base font-semibold text-emerald-600">Question</span>
                  </div>
                </div>
              </GlassCardContent>
            </GlassCard>

            {/* Back of Card (Answer) - Premium Design */}
            <GlassCard 
              className={cn(
                "flip-card-face flip-card-back",
                "border-2 border-teal-500/30",
                "shadow-2xl shadow-teal-500/20",
                "bg-gradient-to-br from-card via-card to-teal-500/5",
                "backdrop-blur-xl",
                "rounded-2xl",
                "overflow-hidden"
              )}
            >
              {/* Premium Background Effects */}
              <div className="absolute inset-0 bg-gradient-to-br from-teal-500/10 via-transparent to-emerald-500/10 opacity-60" />
              <div className="absolute -inset-1 bg-gradient-to-r from-teal-500/20 to-emerald-500/20 blur-2xl opacity-40 -z-10" />
              
              {/* Decorative Corner Accents */}
              <div className="absolute top-0 left-0 w-32 h-32 bg-gradient-to-br from-teal-500/20 to-transparent rounded-br-full" />
              <div className="absolute bottom-0 right-0 w-24 h-24 bg-gradient-to-tl from-emerald-500/20 to-transparent rounded-tl-full" />
              
              <GlassCardContent className="pt-8 pb-8 w-full h-full flex flex-col items-center justify-center relative z-10 px-6 sm:px-8">
                <div className="text-center space-y-6 w-full">
                  {/* Premium Header Badge */}
                  <div className="flex items-center justify-center gap-2 mb-4">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-teal-500/20 to-emerald-500/20 border border-teal-500/30 backdrop-blur-sm">
                      <CheckCircle className="w-4 h-4 text-teal-500 animate-pulse" />
                      <span className="text-xs sm:text-sm font-semibold text-teal-600">Rate your understanding</span>
                    </div>
                  </div>

                  {/* Answer Text - Premium Typography */}
                  <div className="min-h-[200px] flex items-center justify-center">
                    <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold leading-tight text-foreground px-4">
                      {currentCard.back}
                    </h2>
                  </div>

                  {/* Premium Footer Badge */}
                  <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500/15 to-emerald-500/15 border-2 border-teal-500/30 shadow-lg shadow-teal-500/10">
                    <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-teal-500 animate-pulse" />
                    <span className="text-sm sm:text-base font-semibold text-teal-600">Answer</span>
                  </div>
                </div>
              </GlassCardContent>
            </GlassCard>
          </div>
        </div>

        {/* Difficulty Rating Buttons - Premium Design with Orange/Amber Theme */}
        {isFlipped && (
          <div className="grid grid-cols-3 gap-3 sm:gap-4 animate-fade-in">
            <Button
              onClick={() => handleDifficulty("hard")}
              variant="outline"
              size="lg"
              className="h-20 sm:h-24 flex flex-col gap-2 border-2 border-red-500/50 bg-red-500/5 hover:bg-red-500 hover:text-red-50 hover:scale-105 hover:shadow-xl hover:shadow-red-500/30 transition-all duration-300 group rounded-xl"
            >
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse shadow-lg shadow-red-500/50" />
                <span className="font-bold text-base sm:text-lg">Hard</span>
              </div>
              <span className="text-xs opacity-70 group-hover:opacity-100 font-medium">Review tomorrow</span>
            </Button>
            <Button
              onClick={() => handleDifficulty("medium")}
              variant="outline"
              size="lg"
              className="h-20 sm:h-24 flex flex-col gap-2 border-2 border-amber-500/50 bg-amber-500/5 hover:bg-amber-500 hover:text-amber-50 hover:scale-105 hover:shadow-xl hover:shadow-amber-500/30 transition-all duration-300 group rounded-xl"
            >
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-amber-500 animate-pulse shadow-lg shadow-amber-500/50" />
                <span className="font-bold text-base sm:text-lg">Medium</span>
              </div>
              <span className="text-xs opacity-70 group-hover:opacity-100 font-medium">Review in 3 days</span>
            </Button>
            <Button
              onClick={() => handleDifficulty("easy")}
              variant="outline"
              size="lg"
              className="h-20 sm:h-24 flex flex-col gap-2 border-2 border-emerald-500/50 bg-emerald-500/5 hover:bg-emerald-500 hover:text-emerald-50 hover:scale-105 hover:shadow-xl hover:shadow-emerald-500/30 transition-all duration-300 group rounded-xl"
            >
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shadow-lg shadow-emerald-500/50" />
                <span className="font-bold text-base sm:text-lg">Easy</span>
              </div>
              <span className="text-xs opacity-70 group-hover:opacity-100 font-medium">Review in a week</span>
            </Button>
          </div>
        )}

        {/* Navigation Buttons - Premium Design */}
        <div className="flex justify-between gap-3 sm:gap-4">
          <Button
            variant="outline"
            size="lg"
            onClick={handlePrevious}
            disabled={currentIndex === 0}
            className="gap-2 glass border-emerald-500/30 hover:border-emerald-500/50 hover:bg-emerald-500/10 disabled:opacity-30 transition-all duration-300 flex-1 sm:flex-initial rounded-xl shadow-lg hover:shadow-xl"
          >
            <ChevronLeft className="w-5 h-5" />
            <span className="hidden sm:inline font-semibold">Previous</span>
            <span className="sm:hidden font-semibold">Prev</span>
          </Button>

          <Button
            variant="outline"
            size="lg"
            onClick={handleNext}
            disabled={currentIndex === flashcards.length - 1}
            className="gap-2 glass border-emerald-500/30 hover:border-emerald-500/50 hover:bg-emerald-500/10 disabled:opacity-30 transition-all duration-300 flex-1 sm:flex-initial rounded-xl shadow-lg hover:shadow-xl"
          >
            <span className="hidden sm:inline font-semibold">Next</span>
            <span className="sm:hidden font-semibold">Next</span>
            <ChevronRight className="w-5 h-5" />
          </Button>
        </div>

        {/* Study Progress Stats - Premium Design with Emerald/Teal Theme */}
        <GlassCard className="border-emerald-500/20 shadow-xl transition-all duration-300 rounded-2xl">
          <GlassCardContent className="pt-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <h3 className="text-xl font-bold text-foreground">Session Progress</h3>
            </div>
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <div className="space-y-1 p-4 rounded-xl bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 border-2 border-emerald-500/20 transition-all duration-300 hover:bg-emerald-500/15 hover:border-emerald-500/30 hover:scale-105 shadow-lg">
                <p className="text-xs text-muted-foreground font-medium">Easy</p>
                <p className="text-2xl sm:text-3xl font-bold text-emerald-600">{studyStats.easy}</p>
              </div>
              <div className="space-y-1 p-4 rounded-xl bg-gradient-to-br from-amber-500/10 to-amber-500/5 border-2 border-amber-500/20 transition-all duration-300 hover:bg-amber-500/15 hover:border-amber-500/30 hover:scale-105 shadow-lg">
                <p className="text-xs text-muted-foreground font-medium">Medium</p>
                <p className="text-2xl sm:text-3xl font-bold text-amber-600">{studyStats.medium}</p>
              </div>
              <div className="space-y-1 p-4 rounded-xl bg-gradient-to-br from-red-500/10 to-red-500/5 border-2 border-red-500/20 transition-all duration-300 hover:bg-red-500/15 hover:border-red-500/30 hover:scale-105 shadow-lg">
                <p className="text-xs text-muted-foreground font-medium">Hard</p>
                <p className="text-2xl sm:text-3xl font-bold text-red-600">{studyStats.hard}</p>
              </div>
            </div>
          </GlassCardContent>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
};

export default FlashcardStudy;
