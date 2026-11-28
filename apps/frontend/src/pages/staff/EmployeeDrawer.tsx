// src/pages/staff/EmployeeDrawer.tsx — the employee profile in a big pop-up with tabs (Pay & loan, Attendance, Details).
import { DetailDialog } from "@/components/shared/DetailDialog";
import { monthKey, useStaff } from "@/lib/staff/staffStore";
import EmployeeProfile from "./EmployeeProfile";

interface Props {
    employeeId: string | null;
    month: Date;
    onClose: () => void;
    onEdit: (id: string) => void;
}

export default function EmployeeDrawer({ employeeId, month, onClose, onEdit }: Props) {
    const { employees, advances, attendance, payments, loanBook } = useStaff(month);
    const emp = employees.find((e) => e.id === employeeId) ?? null;

    return (
        <DetailDialog open={Boolean(emp)} onClose={onClose} title={emp?.name ?? "Employee"} description="Pay, loan, attendance and personal details">
            {emp && (
                <EmployeeProfile
                    key={emp.id}
                    emp={emp}
                    month={month}
                    advances={advances}
                    loanBook={loanBook}
                    attendance={attendance}
                    payment={payments[`${emp.id}|${monthKey(month)}`]}
                    variant="dialog"
                    onEdit={() => onEdit(emp.id)}
                    onClose={onClose}
                />
            )}
        </DetailDialog>
    );
}
