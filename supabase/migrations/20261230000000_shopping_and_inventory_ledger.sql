-- Shopping list manual/recipe lines and idempotent inventory movements ledger.
-- Keeps existing grocery_checks and pantry_items intact.

CREATE TABLE IF NOT EXISTS public.shopping_list_items (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id        uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  week_start     date NOT NULL,
  item_key       text NOT NULL,
  label          text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  source         text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'recipe', 'restock')),
  quantity       numeric(10, 3) CHECK (quantity IS NULL OR quantity > 0),
  unit           text CHECK (unit IS NULL OR char_length(unit) BETWEEN 1 AND 24),
  department     text CHECK (department IS NULL OR char_length(department) BETWEEN 1 AND 40),
  checked        boolean NOT NULL DEFAULT false,
  is_private     boolean NOT NULL DEFAULT false,
  extra_purchase boolean NOT NULL DEFAULT false,
  recipe_ref     text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shopping_list_items_user_week_idx
  ON public.shopping_list_items (user_id, week_start);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id                   uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id              uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  operation_id         text NOT NULL CHECK (char_length(operation_id) BETWEEN 1 AND 120),
  kind                 text NOT NULL CHECK (kind IN ('purchase_confirm', 'cook_recipe', 'undo', 'manual_adjust')),
  week_start           date,
  title                text,
  entries              jsonb NOT NULL DEFAULT '[]'::jsonb,
  receipt              jsonb NOT NULL DEFAULT '{}'::jsonb,
  reverted_movement_id uuid REFERENCES public.inventory_movements(id) ON DELETE SET NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, operation_id)
);

CREATE INDEX IF NOT EXISTS inventory_movements_user_created_idx
  ON public.inventory_movements (user_id, created_at DESC);

ALTER TABLE public.shopping_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own shopping list items" ON public.shopping_list_items;
CREATE POLICY "Users manage own shopping list items"
  ON public.shopping_list_items FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own inventory movements" ON public.inventory_movements;
CREATE POLICY "Users manage own inventory movements"
  ON public.inventory_movements FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Atomic, idempotent inventory operation: applies stock deltas and records receipt once per operation_id.
CREATE OR REPLACE FUNCTION public.apply_inventory_operation(
  p_operation_id text,
  p_kind text,
  p_week_start date DEFAULT NULL,
  p_title text DEFAULT NULL,
  p_entries jsonb DEFAULT '[]'::jsonb,
  p_reverted_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing jsonb;
  v_entry jsonb;
  v_name text;
  v_delta numeric(10, 3);
  v_unit text;
  v_location text;
  v_item_id uuid;
  v_current_qty numeric(10, 3);
  v_new_qty numeric(10, 3);
  v_applied jsonb := '[]'::jsonb;
  v_receipt jsonb;
  v_mov_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_kind NOT IN ('purchase_confirm', 'cook_recipe', 'undo', 'manual_adjust') THEN
    RAISE EXCEPTION 'Invalid operation kind: %', p_kind;
  END IF;

  -- Idempotency check: return existing receipt if this operation was already applied.
  SELECT m.receipt INTO v_existing
  FROM public.inventory_movements m
  WHERE m.user_id = v_uid AND m.operation_id = p_operation_id;

  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(COALESCE(p_entries, '[]'::jsonb))
  LOOP
    v_name := trim(COALESCE(v_entry->>'name', ''));
    IF v_name = '' THEN
      CONTINUE;
    END IF;
    v_delta := COALESCE((v_entry->>'deltaQty')::numeric, 0);
    v_unit := NULLIF(trim(COALESCE(v_entry->>'unit', '')), '');
    v_location := NULLIF(trim(COALESCE(v_entry->>'location', '')), '');
    IF v_location IS NOT NULL AND v_location NOT IN ('fridge', 'freezer', 'pantry') THEN
      v_location := NULL;
    END IF;

    SELECT id, numeric_qty INTO v_item_id, v_current_qty
    FROM public.pantry_items
    WHERE user_id = v_uid AND lower(name) = lower(v_name)
    LIMIT 1;

    IF v_item_id IS NULL THEN
      IF v_delta >= 0 THEN
        v_new_qty := GREATEST(0, v_delta);
        INSERT INTO public.pantry_items (user_id, name, numeric_qty, unit, location, stock_status, updated_at)
        VALUES (
          v_uid,
          left(v_name, 60),
          CASE WHEN v_entry->>'deltaQty' IS NULL THEN NULL ELSE v_new_qty END,
          v_unit,
          v_location,
          CASE WHEN v_new_qty > 0 THEN 'in_stock' ELSE 'out' END,
          now()
        )
        RETURNING id INTO v_item_id;
      ELSE
        v_new_qty := 0;
      END IF;
    ELSE
      IF v_current_qty IS NULL THEN
        -- Unknown quantity: only set numeric_qty on positive restock; never auto-deduct unknown.
        IF v_delta > 0 THEN
          v_new_qty := v_delta;
          UPDATE public.pantry_items
          SET numeric_qty = v_new_qty,
              unit = COALESCE(v_unit, unit),
              location = COALESCE(v_location, location),
              stock_status = 'in_stock',
              updated_at = now()
          WHERE id = v_item_id AND user_id = v_uid;
        ELSE
          v_new_qty := NULL;
        END IF;
      ELSE
        v_new_qty := GREATEST(0, v_current_qty + v_delta);
        UPDATE public.pantry_items
        SET numeric_qty = v_new_qty,
            unit = COALESCE(v_unit, unit),
            location = COALESCE(v_location, location),
            stock_status = CASE WHEN v_new_qty <= 0 THEN 'out' ELSE 'in_stock' END,
            updated_at = now()
        WHERE id = v_item_id AND user_id = v_uid;
      END IF;
    END IF;

    v_applied := v_applied || jsonb_build_array(
      jsonb_build_object(
        'name', v_name,
        'itemKey', COALESCE(v_entry->>'itemKey', lower(v_name)),
        'pantryItemId', v_item_id,
        'deltaQty', v_delta,
        'unit', v_unit,
        'location', v_location,
        'previousQty', v_current_qty,
        'newQty', v_new_qty
      )
    );
  END LOOP;

  v_receipt := jsonb_build_object(
    'operationId', p_operation_id,
    'kind', p_kind,
    'weekStart', p_week_start,
    'title', p_title,
    'applied', v_applied,
    'revertedMovementId', p_reverted_id,
    'createdAt', now()
  );

  INSERT INTO public.inventory_movements (
    user_id, operation_id, kind, week_start, title, entries, receipt, reverted_movement_id
  ) VALUES (
    v_uid, p_operation_id, p_kind, p_week_start, p_title, p_entries, v_receipt, p_reverted_id
  )
  RETURNING id INTO v_mov_id;

  v_receipt := v_receipt || jsonb_build_object('movementId', v_mov_id);
  UPDATE public.inventory_movements SET receipt = v_receipt WHERE id = v_mov_id;

  RETURN v_receipt;
END;
$$;

GRANT EXECUTE ON FUNCTION public.apply_inventory_operation(text, text, date, text, jsonb, uuid) TO authenticated;
