-- Migration for HAZ-231: D1 query optimization
-- Add partial covering index for visa_eligibility existence checks
-- This index supports queries checking for visa_free/on_arrival status

CREATE INDEX IF NOT EXISTS idx_visa_eligibility_destination_status_active
ON visa_eligibility (destination_code, eligibility_status, is_active, deleted_at)
WHERE eligibility_status IN ('visa_free', 'on_arrival') AND is_active = 1 AND deleted_at IS NULL;