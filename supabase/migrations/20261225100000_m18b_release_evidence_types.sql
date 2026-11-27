-- M18b Phase 4B-1b: audit actions for release physical evidence. Enum values are added in their
-- own migration, committed before 20261225100100_m18b_release_evidence uses them (a value added
-- in a transaction can't be used in that transaction).
alter type private.audit_action add value if not exists 'catalog_evidence_recorded';
alter type private.audit_action add value if not exists 'catalog_evidence_accepted';
alter type private.audit_action add value if not exists 'catalog_evidence_rejected';
alter type private.audit_action add value if not exists 'catalog_evidence_withdrawn';
