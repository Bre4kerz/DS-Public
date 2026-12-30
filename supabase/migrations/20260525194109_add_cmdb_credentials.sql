/*
  # Add Credentials Storage to CMDB

  ## Overview
  Adds secure credential storage fields to the cmdb_items table, allowing
  MSP technicians to store and manage access credentials for each service/device.

  ## Changes

  ### Modified Tables
  - `cmdb_items` - adds credential columns:
    - `cred_user` (text) - Primary username
    - `cred_password` (text) - Primary password (stored encrypted in production)
    - `cred_user_alt` (text) - Alternative/backup username
    - `cred_password_alt` (text) - Alternative/backup password
    - `cred_notes` (text) - Notes about credentials (e.g., MFA, reset dates)

  ### Security Notes
  - In production, passwords should be encrypted at application level
  - RLS policies ensure only authenticated users can access credentials
  - Consider adding audit logging for credential access in future
*/

-- Add credential columns
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cmdb_items' AND column_name = 'cred_user') THEN
    ALTER TABLE cmdb_items ADD COLUMN cred_user text DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cmdb_items' AND column_name = 'cred_password') THEN
    ALTER TABLE cmdb_items ADD COLUMN cred_password text DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cmdb_items' AND column_name = 'cred_user_alt') THEN
    ALTER TABLE cmdb_items ADD COLUMN cred_user_alt text DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cmdb_items' AND column_name = 'cred_password_alt') THEN
    ALTER TABLE cmdb_items ADD COLUMN cred_password_alt text DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cmdb_items' AND column_name = 'cred_notes') THEN
    ALTER TABLE cmdb_items ADD COLUMN cred_notes text DEFAULT '';
  END IF;
END $$;
