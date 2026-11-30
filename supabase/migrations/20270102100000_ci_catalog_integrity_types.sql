-- Catalog Integrity (CI-2, CI-3): the audit actions for excluding and restoring a whole game,
-- and for removing a game relation. Added in their own migration, before the functions that
-- record them (a new enum value can't be used in the transaction that adds it).
alter type private.audit_action add value if not exists 'catalog_game_excluded';
alter type private.audit_action add value if not exists 'catalog_game_exclusion_restored';
alter type private.audit_action add value if not exists 'catalog_relation_removed';
