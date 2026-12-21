-- 0022: names for the visa types the verification pass added.
--
-- GB eta and RU evisa exist as visa_types rows with no visa_types_i18n entry, so
-- the site had no name to show for them in any locale. Every locale below keeps
-- the English term in brackets, because the local rendering of "ETA" and "evisa"
-- is a translation choice, not a fact, and a reader who meets the term elsewhere
-- should be able to match it.
--
-- Any later batch that adds a visa type owes the same eight rows.

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'en', 'Electronic Travel Authorisation (ETA)', 'An electronic permission to travel, required before boarding. Not a visa.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'GB' AND type = 'eta'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'en', 'Unified e-Visa (evisa)', 'A single-entry electronic visa applied for online before travel.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'RU' AND type = 'evisa'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'ar', 'تصريح السفر الإلكتروني (ETA)', 'إذن إلكتروني بالسفر يُطلب قبل الصعود إلى الطائرة، وليس تأشيرة.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'GB' AND type = 'eta'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'ar', 'التأشيرة الإلكترونية الموحدة (evisa)', 'تأشيرة إلكترونية لمرة واحدة تُطلب عبر الإنترنت قبل السفر.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'RU' AND type = 'evisa'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'de', 'Elektronische Reisegenehmigung (ETA)', 'Eine elektronische Reiseerlaubnis, die vor dem Einsteigen beantragt wird. Kein Visum.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'GB' AND type = 'eta'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'de', 'Einheitliches E-Visum (evisa)', 'Ein elektronisches Visum für eine einmalige Einreise, online vor der Reise beantragt.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'RU' AND type = 'evisa'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'es', 'Autorización Electrónica de Viaje (ETA)', 'Un permiso electrónico para viajar que se solicita antes de embarcar. No es un visado.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'GB' AND type = 'eta'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'es', 'Visado electrónico unificado (evisa)', 'Un visado electrónico de entrada única que se solicita en línea antes de viajar.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'RU' AND type = 'evisa'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'fr', 'Autorisation Électronique de Voyage (ETA)', 'Une autorisation de voyage électronique, à demander avant l’embarquement. Ce n’est pas un visa.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'GB' AND type = 'eta'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'fr', 'Visa électronique unifié (evisa)', 'Un visa électronique à entrée unique, demandé en ligne avant le voyage.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'RU' AND type = 'evisa'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'it', 'Autorizzazione Elettronica al Viaggio (ETA)', 'Un’autorizzazione elettronica al viaggio da richiedere prima dell’imbarco. Non è un visto.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'GB' AND type = 'eta'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'it', 'Visto elettronico unificato (evisa)', 'Un visto elettronico a ingresso singolo, richiesto online prima del viaggio.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'RU' AND type = 'evisa'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'pt', 'Autorização Eletrónica de Viagem (ETA)', 'Uma autorização eletrónica de viagem, pedida antes do embarque. Não é um visto.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'GB' AND type = 'eta'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'pt', 'Visto eletrónico unificado (evisa)', 'Um visto eletrónico de entrada única, pedido online antes da viagem.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'RU' AND type = 'evisa'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'ru', 'Электронное разрешение на въезд (ETA)', 'Электронное разрешение на поездку, которое запрашивают до посадки. Это не виза.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'GB' AND type = 'eta'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');

INSERT INTO visa_types_i18n (visa_type_id, locale, name, description, created_at, updated_at)
SELECT id, 'ru', 'Единая электронная виза (evisa)', 'Электронная виза на одно посещение, оформляется онлайн до поездки.', strftime('%s','now'), strftime('%s','now') FROM visa_types WHERE destination_code = 'RU' AND type = 'evisa'
ON CONFLICT (visa_type_id, locale) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = strftime('%s','now');
