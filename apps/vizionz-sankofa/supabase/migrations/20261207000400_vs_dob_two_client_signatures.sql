-- Duplication of benefits: the landlord and BOTH clients must sign, matching
-- the paper form, which has two Client Signature lines with their own dates.
-- Only the template row changes. Existing forms and signatures are untouched.
UPDATE public.vs_housing_form_templates
   SET signature_slots = '["landlord","client","client_2"]'::jsonb,
       optional_slots = '[]'::jsonb
 WHERE form_key = 'duplication_of_benefits';
