-- Structured location fields (populated via reverseGeocodeStructured at upload
-- time), used for client-side chapter clustering — replaces relying on a
-- flattened geocode string.
alter table photos add column if not exists location_label text;
alter table photos add column if not exists location_city text;
alter table photos add column if not exists location_country text;

-- Quick-reference preset id (theme jsonb remains the source of truth; this is
-- just handy for debugging/analytics without parsing jsonb).
alter table albums add column if not exists theme_preset text;
