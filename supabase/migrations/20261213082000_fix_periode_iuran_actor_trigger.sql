CREATE OR REPLACE FUNCTION private.set_actor_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    IF TG_TABLE_NAME <> 'periode_iuran' THEN
      NEW.updated_by := auth.uid();
    END IF;
  ELSE
    IF TG_TABLE_NAME <> 'periode_iuran' THEN
      NEW.updated_by := auth.uid();
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
