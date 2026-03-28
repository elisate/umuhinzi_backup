-- Add GPS coordinates to crops table
ALTER TABLE crops ADD COLUMN IF NOT EXISTS latitude DECIMAL(10, 8);
ALTER TABLE crops ADD COLUMN IF NOT EXISTS longitude DECIMAL(11, 8);

-- Add index for geospatial queries (future proofing)
CREATE INDEX IF NOT EXISTS idx_crops_location_coords ON crops(latitude, longitude);
