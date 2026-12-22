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
  v_current_unit text;
  v_applied_delta numeric(10, 3);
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

    v_item_id := NULL; v_current_qty := NULL; v_current_unit := NULL; v_new_qty := NULL;
    SELECT id, numeric_qty, unit INTO v_item_id, v_current_qty, v_current_unit
    FROM public.pantry_items
    WHERE user_id = v_uid AND lower(name) = lower(v_name)
    LIMIT 1 FOR UPDATE;

    IF v_item_id IS NOT NULL AND v_current_qty IS NOT NULL AND v_unit IS NOT NULL AND v_current_unit IS NOT NULL AND v_unit <> v_current_unit THEN
      IF v_unit = 'g' AND v_current_unit = 'kg' THEN v_delta := v_delta / 1000;
      ELSIF v_unit = 'kg' AND v_current_unit = 'g' THEN v_delta := v_delta * 1000;
      ELSIF v_unit = 'ml' AND v_current_unit = 'l' THEN v_delta := v_delta / 1000;
      ELSIF v_unit = 'l' AND v_current_unit = 'ml' THEN v_delta := v_delta * 1000;
      ELSIF v_unit IN ('u', 'unit') AND v_current_unit IN ('u', 'unit') THEN NULL;
      ELSE RAISE EXCEPTION 'Incompatible inventory units: % and %', v_current_unit, v_unit;
      END IF;
      v_unit := v_current_unit;
    END IF;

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

    v_applied_delta := CASE WHEN v_new_qty IS NULL THEN 0 WHEN v_current_qty IS NULL THEN CASE WHEN v_delta > 0 THEN v_new_qty ELSE 0 END ELSE v_new_qty - v_current_qty END;
    v_applied := v_applied || jsonb_build_array(
      jsonb_build_object(
        'name', v_name,
        'itemKey', COALESCE(v_entry->>'itemKey', lower(v_name)),
        'pantryItemId', v_item_id,
        'deltaQty', v_applied_delta,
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
