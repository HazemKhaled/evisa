-- Index the eligibility lookup the destinations catalog runs once per country.
--
-- country-service's catalog query filters countries with an EXISTS subquery on
-- visa_eligibility (destination_code + eligibility_status in visa_free/on_arrival
-- + is_active). The existing index is passport-first, so that probe could not
-- seek on destination_code. Schema only, no data change.
CREATE INDEX `idx_visa_eligibility_destination_status` ON `visa_eligibility` (`destination_code`,`eligibility_status`,`is_active`);--> statement-breakpoint
