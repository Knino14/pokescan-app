ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS auto_hd boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS holo_default boolean NOT NULL DEFAULT true;