-- Bloque 10: Tocador de cuidado personal (campos opcionales en self_care_entries).
-- Mantiene intactas las columnas existentes y distingue apertura (opened_at) de inicio de uso (entry_date).
ALTER TABLE public.self_care_entries
  ADD COLUMN IF NOT EXISTS brand text NOT NULL DEFAULT ''
    CHECK (length(brand) <= 80),
  ADD COLUMN IF NOT EXISTS opened_at date,
  ADD COLUMN IF NOT EXISTS expires_at date,
  ADD COLUMN IF NOT EXISTS frequency text NOT NULL DEFAULT ''
    CHECK (length(frequency) <= 40),
  ADD COLUMN IF NOT EXISTS remaining_amount text NOT NULL DEFAULT ''
    CHECK (remaining_amount IN ('', 'full', 'medium', 'low', 'empty')),
  ADD COLUMN IF NOT EXISTS rating smallint
    CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  ADD COLUMN IF NOT EXISTS custom_icon text NOT NULL DEFAULT ''
    CHECK (length(custom_icon) <= 40);
