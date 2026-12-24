-- Independent proposal; execute only after staging, approval and project recovery.
-- Business configuration only. Never publish private loyalty rows, coupon data, terms or identities.
CREATE OR REPLACE FUNCTION public.signal_public_loyalty_revision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE sid uuid;
BEGIN
 IF TG_OP='UPDATE' AND OLD.enabled IS NOT DISTINCT FROM NEW.enabled
 AND OLD.terms IS NOT DISTINCT FROM NEW.terms AND OLD.store_id IS NOT DISTINCT FROM NEW.store_id THEN RETURN NEW; END IF;
 sid:=CASE WHEN TG_OP='DELETE' THEN OLD.store_id ELSE NEW.store_id END;
 IF EXISTS(SELECT 1 FROM public.menus WHERE store_id=sid) AND EXISTS(SELECT 1 FROM public.stores WHERE id=sid) THEN
  INSERT INTO public.store_web_revisions(store_id,revision,promotions_revision)
  VALUES(sid,1,1)
  ON CONFLICT(store_id) DO UPDATE SET revision=store_web_revisions.revision+1,
  promotions_revision=store_web_revisions.promotions_revision+1,updated_at=clock_timestamp();
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.signal_public_loyalty_revision() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS sahten_public_loyalty_revision ON sahten_private.loyalty_programs;
CREATE TRIGGER sahten_public_loyalty_revision AFTER INSERT OR UPDATE OR DELETE ON sahten_private.loyalty_programs
FOR EACH ROW EXECUTE FUNCTION public.signal_public_loyalty_revision();
