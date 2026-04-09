-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Questions Table
CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  type TEXT CHECK (type IN ('MCQ', 'CODE', 'SQL')),
  options JSONB, -- For MCQs e.g., ["A", "B", "C", "D"]
  test_cases JSONB, -- For Coding/SQL e.g., [{"input": "...", "output": "...", "hidden": true}]
  schema JSONB, -- For SQL Master Schema visualization
  is_live BOOLEAN DEFAULT FALSE,
  manual_push BOOLEAN DEFAULT FALSE,
  scheduled_date DATE
);

-- Profiles Table (Extends Supabase Auth)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  department TEXT, -- Departmental Identity (e.g., CSE, IT, MECH)
  role TEXT DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  streak INTEGER DEFAULT 0,
  total_points INTEGER DEFAULT 0,
  aptitude_score INTEGER DEFAULT 0,
  coding_score INTEGER DEFAULT 0,
  sql_score INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Daily Challenges (Stores the active challenge for a given day)
CREATE TABLE public.daily_challenges (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  challenge_date DATE UNIQUE NOT NULL,
  question_ids UUID[] NOT NULL, -- Array of selected question ids
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Submissions Table
CREATE TABLE public.submissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id),
  challenge_id UUID REFERENCES public.daily_challenges(id),
  score INTEGER DEFAULT 0,
  accuracy NUMERIC DEFAULT 0,
  submitted_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(user_id, challenge_id) -- One submission per day per user
);

-- RLS Policies

-- Enable RLS
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can read their own, Admin can read all
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
-- Note: You'd typically need a secure way to define who is admin. We'll simplify and say anyone can read for leaderboard.
CREATE POLICY "Public profile read (for leaderboard)" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can edit own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Questions: Anyone can read
CREATE POLICY "Public read questions" ON public.questions FOR SELECT USING (true);

-- Daily Challenges: Anyone can read
CREATE POLICY "Public read daily challenges" ON public.daily_challenges FOR SELECT USING (true);

-- Submissions: Users can view their own, insert their own
CREATE POLICY "Users view own submissions" ON public.submissions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can submit once" ON public.submissions FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Auth Trigger to automatically create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  -- Strict Domain Validation (fail if not @sairamtap.edu.in)
  IF NEW.email NOT LIKE '%@sairamtap.edu.in' THEN
    RAISE EXCEPTION 'Unauthorized domain. You must use a @sairamtap.edu.in email.';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, department, role)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'department',
    -- Simple heuristic: if it's admin@sairamtap.edu.in, make them admin
    CASE WHEN NEW.email LIKE 'admin@%' THEN 'admin' ELSE 'student' END
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

