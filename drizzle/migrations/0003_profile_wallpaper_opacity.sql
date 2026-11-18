ALTER TABLE public.profiles
  ADD COLUMN wallpaper_opacity smallint NOT NULL DEFAULT 35
  CONSTRAINT profiles_wallpaper_opacity_range CHECK (wallpaper_opacity BETWEEN 10 AND 80);

COMMENT ON COLUMN public.profiles.wallpaper_opacity IS 'Wallpaper layer opacity as a percent (10-80); default 35.';