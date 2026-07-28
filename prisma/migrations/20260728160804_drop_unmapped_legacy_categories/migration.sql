-- Categories created by the pre-mapping budget implementation were named after
-- Plaid *primary* categories and have no CategoryMapping rows, so no
-- transaction can ever resolve to them. Remove the ones that are also childless
-- (a user-made parent legitimately has no mappings of its own).
DELETE FROM "Category" c
WHERE c."userId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "CategoryMapping" m WHERE m."categoryId" = c.id)
  AND NOT EXISTS (SELECT 1 FROM "Category" k WHERE k."parentId" = c.id);
