-- Pin the search path of the two functions created without one (001, 004).
-- A mutable search_path lets objects in other schemas shadow the names these
-- functions use; it matters most for SECURITY DEFINER is_admin_or_editor().
-- Both bodies already use schema-qualified names or pg_catalog built-ins.
BEGIN;
ALTER FUNCTION public.is_admin_or_editor() SET search_path = '';
ALTER FUNCTION public.set_editorial_board_updated_at() SET search_path = '';
COMMIT;
