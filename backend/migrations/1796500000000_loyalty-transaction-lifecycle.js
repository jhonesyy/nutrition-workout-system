/* eslint-disable */
// Phase 6A.8 — loyalty transaction & QR lifecycle (node-pg-migrate)
const TX = { schema: 'loyalty', name: 'loyalty_transactions' };

exports.up = async (pgm) => {
  // 1) additive nullable columns
  pgm.addColumn(TX, {
    status: { type: 'varchar', length: 32 },
    redeemed_at: { type: 'timestamptz' },
    cancelled_at: { type: 'timestamptz' },
    expires_at: { type: 'timestamptz' }
  }, { ifNotExists: true });

  // 2) backfill status (no deletes; unclassifiable legacy -> 'unknown'; no fabricated exact redemption time)
  pgm.sql(`UPDATE loyalty.loyalty_transactions SET status='completed' WHERE type='earn' AND status IS NULL;`);
  pgm.sql(`UPDATE loyalty.loyalty_transactions SET status='pending' WHERE type='redeem' AND status IS NULL AND description='QR generated - pending scan';`);
  pgm.sql(`UPDATE loyalty.loyalty_transactions SET status='completed' WHERE type='redeem' AND status IS NULL AND description='QR redeemed successfully';`);
  pgm.sql(`UPDATE loyalty.loyalty_transactions SET status='completed' WHERE type='redeem' AND status IS NULL AND description ILIKE 'Reward claimed:%';`);
  pgm.sql(`UPDATE loyalty.loyalty_transactions SET status='unknown' WHERE status IS NULL;`);

  // backfill redeemed_at for completed redeem only; created_at is NOT asserted to be exact historical redemption time
  pgm.sql(`UPDATE loyalty.loyalty_transactions SET redeemed_at=created_at WHERE type='redeem' AND status='completed' AND redeemed_at IS NULL;`);

  // pending old-flow QR expiration (JWT 15 min); only pending rows
  pgm.sql(`UPDATE loyalty.loyalty_transactions SET expires_at=created_at + INTERVAL '15 minutes' WHERE type='redeem' AND status='pending' AND description='QR generated - pending scan' AND expires_at IS NULL;`);

  // 3) NOT NULL + CHECK
  pgm.alterColumn(TX, 'status', { notNull: true });
  pgm.sql(`ALTER TABLE loyalty.loyalty_transactions ALTER COLUMN status SET DEFAULT 'completed';`);
  pgm.addConstraint(TX, 'loyalty_transactions_status_check',
    `CHECK (status IN ('pending','completed','cancelled','expired','unknown'))`, { ifNotExists: true });

  // 4) partial unique reference_id (no silent dedupe; operator must pre-check duplicates)
  pgm.sql(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM loyalty.loyalty_transactions WHERE reference_id IS NOT NULL GROUP BY reference_id HAVING COUNT(*) > 1) THEN RAISE EXCEPTION 'duplicate reference_id exists; refuse unique index'; END IF; END $$;`);
  pgm.dropIndex(TX, ['reference_id'], { name: 'idx_loyalty_tx_reference', ifExists: true });
  pgm.createIndex(TX, ['reference_id'], { name: 'uq_loyalty_tx_reference_nonnull', unique: true, where: 'reference_id IS NOT NULL', ifNotExists: true });

  // 5) supporting indexes (no duplicates)
  pgm.createIndex(TX, ['status', 'type', 'created_at'], { name: 'idx_loyalty_tx_status_type_created', ifNotExists: true });
  pgm.createIndex(TX, ['type', 'status', 'redeemed_at'], { name: 'idx_loyalty_tx_type_status_redeemed', ifNotExists: true });
  pgm.createIndex(TX, ['status', 'expires_at'], { name: 'idx_loyalty_tx_status_expires', ifNotExists: true });
  pgm.createIndex(TX, ['user_id', 'created_at'], { name: 'idx_loyalty_tx_user_created', ifNotExists: true });
};

exports.down = async (pgm) => {
  pgm.dropIndex(TX, ['user_id', 'created_at'], { name: 'idx_loyalty_tx_user_created', ifExists: true });
  pgm.dropIndex(TX, ['status', 'expires_at'], { name: 'idx_loyalty_tx_status_expires', ifExists: true });
  pgm.dropIndex(TX, ['type', 'status', 'redeemed_at'], { name: 'idx_loyalty_tx_type_status_redeemed', ifExists: true });
  pgm.dropIndex(TX, ['status', 'type', 'created_at'], { name: 'idx_loyalty_tx_status_type_created', ifExists: true });
  pgm.dropIndex(TX, ['reference_id'], { name: 'uq_loyalty_tx_reference_nonnull', ifExists: true });
  pgm.createIndex(TX, ['reference_id'], { name: 'idx_loyalty_tx_reference', ifNotExists: true });
  pgm.dropConstraint(TX, 'loyalty_transactions_status_check', { ifExists: true });
  pgm.dropColumn(TX, 'expires_at', { ifExists: true });
  pgm.dropColumn(TX, 'cancelled_at', { ifExists: true });
  pgm.dropColumn(TX, 'redeemed_at', { ifExists: true });
  pgm.dropColumn(TX, 'status', { ifExists: true });
};
