import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Enhanced question count calculator with better scaling
function calculateOptimalQuestionCount(content: string): number {
  const wordCount = content.trim().split(/\s+/).length;
  const paragraphCount = content.split(/\n\s*\n/).filter(p => p.trim().length > 0).length;
  const conceptIndicators = (content.match(/\b(define|concept|principle|theory|method|process|formula|law|rule|technique|approach|strategy|framework)\b/gi) || []).length;
  const listItems = (content.match(/[\n\r]\s*[-•*]\s/g) || []).length;
  const headings = (content.match(/^#+\s+.+$/gm) || []).length;
  const codeBlocks = (content.match(/```[\s\S]*?```/g) || []).length;

  // Base calculation: Target 20-25 questions for typical content
  // Start with a higher base count (1 question per ~40-50 words for 20-25 questions)
  let questionCount = Math.max(20, Math.floor(wordCount / 50));

  // Bonus for rich content
  if (conceptIndicators > 3) questionCount += Math.floor(conceptIndicators / 2);
  if (listItems > 3) questionCount += Math.floor(listItems / 2);
  if (headings > 2) questionCount += headings;
  if (codeBlocks > 0) questionCount += codeBlocks * 2;
  if (paragraphCount > 5) questionCount += Math.floor(paragraphCount / 2);

  // Scale based on content length with smoother progression
  if (wordCount > 500) questionCount = Math.floor(questionCount * 1.1);
  if (wordCount > 1000) questionCount = Math.floor(questionCount * 1.15);
  if (wordCount > 2000) questionCount = Math.floor(questionCount * 1.2);
  if (wordCount > 3000) questionCount = Math.floor(questionCount * 1.25);

  // Cap between 20 and 30 questions (target range: 20-25)
  return Math.min(30, Math.max(20, Math.round(questionCount)));
}

// Improved JSON extraction with multiple fallback strategies
function extractJSON(text: string): any[] {
  // Strategy 1: Remove markdown code fences
  let cleaned = text.replace(/```(?:json)?\n?/g, '').trim();
  
  // Strategy 2: Extract array if embedded in text
  const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    cleaned = arrayMatch[0];
  }
  
  // Strategy 3: Try to parse
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (e) {
    // Strategy 4: Try to fix common JSON issues
    cleaned = cleaned
      .replace(/,(\s*[}\]])/g, '$1') // Remove trailing commas
      .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?:/g, '"$2":') // Quote unquoted keys
      .replace(/\n/g, ' '); // Remove newlines
    
    return JSON.parse(cleaned);
  }
}

// Validate question structure
function validateQuestions(questions: any[]): boolean {
  return questions.every(q => 
    q.question && 
    Array.isArray(q.options) && 
    q.options.length >= 3 && 
    typeof q.answer_index === 'number' &&
    q.answer_index >= 0 &&
    q.answer_index < q.options.length
  );
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { noteId, content, title } = await req.json();
    
    // Validate input
    if (!content || content.trim().length < 50) {
      throw new Error('Content is too short to generate meaningful questions (minimum 50 characters)');
    }

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      throw new Error('API key not configured');
    }

    // Calculate optimal question count
    const questionCount = calculateOptimalQuestionCount(content);
    console.log(`Generating ${questionCount} questions for ${content.length} characters`);

    // Enhanced prompt with better instructions
    const prompt = `Generate EXACTLY ${questionCount} high-quality multiple-choice questions from the content below. You MUST generate ${questionCount} questions - no more, no less.

REQUIREMENTS:
- Generate EXACTLY ${questionCount} questions (this is mandatory)
- Each question should test understanding, not just memorization
- Provide 4 options (A, B, C, D) for each question
- Mix difficulty levels: easy, medium, and hard
- Include brief explanations for correct answers
- Ensure distractors (wrong answers) are plausible but clearly incorrect
- Return ONLY valid JSON, no additional text

OUTPUT FORMAT (strict JSON array):
[
  {
    "question": "Clear, specific question text?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "answer_index": 0,
    "explanation_short": "Why this answer is correct",
    "difficulty": "easy"
  }
]

CONTENT TO ANALYZE:
${content.slice(0, 8000)}
`;

    // Make API request with timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { 
            role: 'system', 
            content: 'You are an expert educational assessment creator. Generate diverse, thoughtful multiple-choice questions. Always generate the EXACT number of questions requested. Return ONLY valid JSON arrays, no markdown or additional text.' 
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 8192,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`AI API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const questionsText = data.choices?.[0]?.message?.content;

    if (!questionsText) {
      throw new Error('No content received from AI');
    }

    // Parse and validate questions
    const questions = extractJSON(questionsText);

    if (!Array.isArray(questions) || questions.length === 0) {
      throw new Error('AI did not return valid questions array');
    }

    if (!validateQuestions(questions)) {
      throw new Error('Generated questions failed validation');
    }

    // Ensure we got the expected number (allow 20% variance)
    if (questions.length < questionCount * 0.8) {
      console.warn(`Generated fewer questions than expected: ${questions.length} vs ${questionCount}`);
    }

    // Store in database
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('Authorization header missing');
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      throw new Error('Authentication failed');
    }

    // Calculate difficulty distribution
    const difficultyDist = questions.reduce((acc, q) => {
      acc[q.difficulty] = (acc[q.difficulty] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const { data: quiz, error: dbError } = await supabase
      .from('quizzes')
      .insert({
        user_id: user.id,
        note_id: noteId,
        title: `Quiz: ${title}`,
        questions,
        metadata: {
          generated_count: questions.length,
          requested_count: questionCount,
          generation_date: new Date().toISOString(),
          content_length: content.length,
          difficulty_distribution: difficultyDist,
        },
      })
      .select()
      .single();

    if (dbError) throw dbError;

    console.log(`Successfully generated quiz ${quiz.id} with ${questions.length} questions`);

    return new Response(JSON.stringify({
      success: true,
      quizId: quiz.id,
      questionCount: questions.length,
      difficultyDistribution: difficultyDist,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    console.error('Quiz generation error:', message, error);
    
    return new Response(JSON.stringify({ 
      success: false,
      error: message,
      timestamp: new Date().toISOString(),
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});