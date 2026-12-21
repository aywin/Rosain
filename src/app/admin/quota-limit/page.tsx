"use client";
import ProtectSuperAdminRoute from "@/components/auth/ProtectSuperAdminRoute";
import QuotaLimit from "@/components/admin/QuotaLimit";

export default function QuotaLimitPage() {
    return (
        <ProtectSuperAdminRoute>
            <div className="min-h-[calc(100dvh-4rem)] bg-gradient-to-br from-leaf-50 to-brand-50 py-8">
                <div className="max-w-7xl mx-auto px-4">
                    <QuotaLimit />
                </div>
            </div>
        </ProtectSuperAdminRoute>
    );
}