-- New accounts receive the user role. Only a privileged database operator grants admin.
CREATE FUNCTION public.assign_default_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_default_role() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER assign_default_role AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.assign_default_role();

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'user' FROM auth.users
ON CONFLICT (user_id, role) DO NOTHING;

REVOKE ALL ON public.user_roles FROM anon, authenticated;

CREATE TABLE public.modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  storage_path text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.modules FROM anon, authenticated;
GRANT SELECT, INSERT ON public.modules TO authenticated;
GRANT SELECT ON public.portfolio_items TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.portfolio_items TO authenticated;

CREATE POLICY "Admins can read modules" ON public.modules
FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can add modules" ON public.modules
FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('modules', 'modules', false, 52428800, ARRAY['text/html']);

CREATE POLICY "Admins can access module files" ON storage.objects
FOR ALL TO authenticated
USING (bucket_id = 'modules' AND public.has_role(auth.uid(), 'admin'))
WITH CHECK (bucket_id = 'modules' AND public.has_role(auth.uid(), 'admin'));
