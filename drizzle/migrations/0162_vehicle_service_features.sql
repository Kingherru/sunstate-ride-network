ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS service_features text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.vehicles ADD CONSTRAINT vehicles_service_features_check CHECK (service_features <@ ARRAY['oxygen_tank'::text,'dual_drivers'::text]);
COMMENT ON COLUMN public.vehicles.service_features IS 'Additional vehicle service capabilities beyond mobility level: oxygen_tank, dual_drivers.';