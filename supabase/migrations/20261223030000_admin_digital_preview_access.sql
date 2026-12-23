-- Administrators can preview all Luxuriosa Digital content without a paid entitlement.
-- The role is read from the protected user_permissions table (never user-editable metadata).
CREATE OR REPLACE FUNCTION public.has_digital_access(p_product_code text DEFAULT NULL::text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT
    EXISTS (
      SELECT 1
      FROM public.user_permissions up
      WHERE up.user_id = (SELECT auth.uid())
        AND up.role = 'admin'
    )
    OR EXISTS (
      SELECT 1
      FROM public.digital_entitlements e
      WHERE e.user_id = (SELECT auth.uid())
        AND e.revoked_at IS NULL
        AND e.starts_at <= now()
        AND (e.expires_at IS NULL OR e.expires_at > now())
        AND (
          e.access_scope = 'all'
          OR (
            e.access_scope = 'collection'
            AND p_product_code IS NOT NULL
            AND e.product_code = p_product_code
          )
        )
    );
$function$;
