-- ACP-1 (automated catalog publication): the audit action for a publication decided by the
-- automated publication policy, never by a person. Added in its own migration, before the
-- functions that record it (a new enum value can't be used in the transaction that adds it).
alter type private.audit_action add value if not exists 'catalog_record_auto_published';
