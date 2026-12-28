-- Only one active hold or confirmed booking may occupy a slot.
CREATE UNIQUE INDEX holds_one_active_slot
  ON holds (slot_id)
  WHERE status IN ('active', 'confirmed');

CREATE UNIQUE INDEX bookings_one_per_hold ON bookings (hold_id);
