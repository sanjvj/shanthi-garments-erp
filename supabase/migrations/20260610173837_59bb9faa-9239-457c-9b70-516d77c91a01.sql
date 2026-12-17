REVOKE EXECUTE ON FUNCTION public.dispatch_commit(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.dispatch_revert(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_commit(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.dispatch_revert(uuid) TO authenticated, service_role;