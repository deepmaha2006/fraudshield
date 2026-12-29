-- reset-data.sql
-- ⚠️  DESTRUCTIVE: removes ALL users, sessions, detections and verification records.
-- Run this in the Supabase SQL editor (https://supabase.com/dashboard → SQL Editor).
-- The schema tables themselves are kept; only the data rows are deleted.
--
-- Usage:
--   1. Open your Supabase project → SQL Editor
--   2. Paste this entire file and click Run
--   3. Re-deploy the app (or restart) so it starts fresh

SET search_path TO fraudshield;

-- Truncate in dependency order (child tables first) and restart identity sequences.
TRUNCATE TABLE
    avatars,
    devices,
    gmail_accounts,
    support_tickets,
    identity_verifications,
    detections,
    email_verifications,
    password_resets,
    sessions,
    user_credentials,
    users
RESTART IDENTITY CASCADE;

-- Confirm
SELECT
    'users'               AS tbl, COUNT(*) AS rows FROM fraudshield.users
UNION ALL SELECT 'sessions',              COUNT(*) FROM fraudshield.sessions
UNION ALL SELECT 'detections',            COUNT(*) FROM fraudshield.detections
UNION ALL SELECT 'email_verifications',   COUNT(*) FROM fraudshield.email_verifications
ORDER BY tbl;
