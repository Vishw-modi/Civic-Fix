-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Create profiles table
CREATE TABLE profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  full_name TEXT,
  avatar_url TEXT,
  is_admin BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Create issues table
CREATE TABLE issues (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  image_url TEXT,
  status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Resolved', 'Rejected')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Create issue_votes table
CREATE TABLE issue_votes (
  issue_id UUID REFERENCES issues(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (issue_id, user_id)
);

-- 4. Create issue_updates table
CREATE TABLE issue_updates (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  issue_id UUID REFERENCES issues(id) ON DELETE CASCADE,
  admin_id UUID REFERENCES auth.users(id),
  old_status TEXT,
  new_status TEXT,
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE issue_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE issue_updates ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can read all profiles, but only update their own
CREATE POLICY "Public profiles are viewable by everyone." ON profiles FOR SELECT USING (true);
CREATE POLICY "Users can update own profile." ON profiles FOR UPDATE USING (auth.uid() = id);

-- Issues: Anyone can read, only authenticated can insert, only author or admin can update
CREATE POLICY "Issues are viewable by everyone." ON issues FOR SELECT USING (true);
CREATE POLICY "Authenticated users can create issues." ON issues FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Users can update own issues." ON issues FOR UPDATE USING (auth.uid() = user_id);

-- Issue Votes: Anyone can read, only authenticated can vote
CREATE POLICY "Votes are viewable by everyone." ON issue_votes FOR SELECT USING (true);
CREATE POLICY "Authenticated users can vote." ON issue_votes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can remove own vote." ON issue_votes FOR DELETE USING (auth.uid() = user_id);

-- Issue Updates: Anyone can read, only admins can insert
CREATE POLICY "Updates are viewable by everyone." ON issue_updates FOR SELECT USING (true);

-- ==========================================
-- STORAGE BUCKET: issue-images
-- ==========================================
INSERT INTO storage.buckets (id, name, public) VALUES ('issue-images', 'issue-images', true) ON CONFLICT DO NOTHING;

CREATE POLICY "Public Issue Images" ON storage.objects FOR SELECT USING (bucket_id = 'issue-images');
CREATE POLICY "Authenticated users can upload issue images" ON storage.objects FOR INSERT WITH CHECK (
  bucket_id = 'issue-images' AND auth.role() = 'authenticated'
);

-- ==========================================
-- TRIGGERS: AUTO PROFILE CREATION
-- ==========================================

-- Function to automatically create a profile for new users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url, is_admin)
  VALUES (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url', false);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger wrapper
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
