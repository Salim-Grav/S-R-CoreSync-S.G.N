-- 0018_user_permission_manage_membership_cards.sql
-- صلاحية مستقلة لإدارة بطاقات العضوية (عرض / إصدار / تعديل / إيقاف)
-- لموظفي المكتب المالي دون منحهم صلاحيات إعدادات النظام أو إدارة أعضاء الأقسام.

ALTER TABLE "UserPermission" ADD COLUMN "canManageMembershipCards" BOOLEAN NOT NULL DEFAULT false;
