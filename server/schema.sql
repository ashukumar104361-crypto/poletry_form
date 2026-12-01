CREATE TABLE IF NOT EXISTS admins (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS site_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name_en TEXT NOT NULL DEFAULT 'Janpath', name_hi TEXT NOT NULL DEFAULT 'जनपथ',
  tagline_en TEXT NOT NULL DEFAULT 'A path forward, together', tagline_hi TEXT NOT NULL DEFAULT 'साथ मिलकर आगे बढ़ें',
  description_en TEXT NOT NULL DEFAULT '', description_hi TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '', primary_color TEXT NOT NULL DEFAULT '#F07835',
  secondary_color TEXT NOT NULL DEFAULT '#102944', accent_color TEXT NOT NULL DEFAULT '#3F8666',
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb, contact_email TEXT NOT NULL DEFAULT 'hello@example.org',
  contact_phone TEXT NOT NULL DEFAULT '+91 00000 00000', contact_address TEXT NOT NULL DEFAULT 'New Delhi, India',
  hero_title_en TEXT NOT NULL DEFAULT '', hero_title_hi TEXT NOT NULL DEFAULT '',
  hero_subtitle_en TEXT NOT NULL DEFAULT '', hero_subtitle_hi TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO site_settings (id, description_en, description_hi, hero_title_en, hero_title_hi, hero_subtitle_en, hero_subtitle_hi)
VALUES (1, 'Janpath is a fictional civic organization created as a website template. Customize this introduction to reflect your organization.', 'जनपथ एक काल्पनिक नागरिक संगठन है, जिसे वेबसाइट टेम्पलेट के रूप में बनाया गया है। अपने संगठन के अनुसार इस परिचय को बदलें।', 'A path forward, together.', 'साथ मिलकर आगे बढ़ें।', 'A more thoughtful future starts when we listen, learn, and work side by side.', 'एक बेहतर भविष्य तब शुरू होता है जब हम सुनते, सीखते और साथ मिलकर काम करते हैं।') ON CONFLICT (id) DO NOTHING;
CREATE TABLE IF NOT EXISTS leaders (
  id BIGSERIAL PRIMARY KEY, name_en TEXT NOT NULL, name_hi TEXT NOT NULL DEFAULT '',
  title_en TEXT NOT NULL DEFAULT '', title_hi TEXT NOT NULL DEFAULT '',
  bio_en TEXT NOT NULL DEFAULT '', bio_hi TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '',
  social_url TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS news (
  id BIGSERIAL PRIMARY KEY, title_en TEXT NOT NULL, title_hi TEXT NOT NULL DEFAULT '',
  summary_en TEXT NOT NULL DEFAULT '', summary_hi TEXT NOT NULL DEFAULT '', content_en TEXT NOT NULL DEFAULT '', content_hi TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'Update',
  published BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS events (
  id BIGSERIAL PRIMARY KEY, title_en TEXT NOT NULL, title_hi TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '', description_hi TEXT NOT NULL DEFAULT '',
  location_en TEXT NOT NULL DEFAULT '', location_hi TEXT NOT NULL DEFAULT '',
  starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ, image_url TEXT NOT NULL DEFAULT '',
  published BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS gallery (
  id BIGSERIAL PRIMARY KEY, title_en TEXT NOT NULL, title_hi TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '', description_hi TEXT NOT NULL DEFAULT '',
  media_type TEXT NOT NULL CHECK (media_type IN ('photo','video')),
  media_url TEXT NOT NULL, thumbnail_url TEXT NOT NULL DEFAULT '',
  published BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS members (
  id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
  phone TEXT NOT NULL, city TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '', consent BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','approved','declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS volunteers (
  id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
  phone TEXT NOT NULL, city TEXT NOT NULL DEFAULT '', availability TEXT NOT NULL DEFAULT '',
  interests TEXT NOT NULL DEFAULT '', message TEXT NOT NULL DEFAULT '', consent BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','approved','declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS contact_messages (
  id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '', message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','read','replied','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS news_created_idx ON news(created_at DESC);
CREATE INDEX IF NOT EXISTS events_start_idx ON events(starts_at ASC);
CREATE INDEX IF NOT EXISTS members_created_idx ON members(created_at DESC);
CREATE INDEX IF NOT EXISTS volunteers_created_idx ON volunteers(created_at DESC);
