import { Badge } from "@/components/ui/badge";

type Status = 
  | "pending" 
  | "approved" 
  | "rejected" 
  | "committed" 
  | "paid" 
  | "draft" 
  | "cancelled"
  | "active"
  | "on_hold"
  | "completed"
  | "closed"
  | "partially_paid"
  | "sent"
  | "submitted";

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase() as Status;
  
  const variants: Record<string, { className: string; label: string }> = {
    pending: { className: "bg-yellow-500/10 text-yellow-500 hover:bg-yellow-500/20 border-yellow-500/20", label: "Pending" },
    submitted: { className: "bg-yellow-500/10 text-yellow-500 hover:bg-yellow-500/20 border-yellow-500/20", label: "Submitted" },
    approved: { className: "bg-green-500/10 text-green-500 hover:bg-green-500/20 border-green-500/20", label: "Approved" },
    rejected: { className: "bg-red-500/10 text-red-500 hover:bg-red-500/20 border-red-500/20", label: "Rejected" },
    committed: { className: "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 border-blue-500/20", label: "Committed" },
    paid: { className: "bg-green-500/10 text-green-500 hover:bg-green-500/20 border-green-500/20", label: "Paid" },
    partially_paid: { className: "bg-teal-500/10 text-teal-500 hover:bg-teal-500/20 border-teal-500/20", label: "Partially Paid" },
    draft: { className: "bg-gray-500/10 text-gray-400 hover:bg-gray-500/20 border-gray-500/20", label: "Draft" },
    cancelled: { className: "bg-gray-500/10 text-gray-400 hover:bg-gray-500/20 border-gray-500/20", label: "Cancelled" },
    active: { className: "bg-green-500/10 text-green-500 hover:bg-green-500/20 border-green-500/20", label: "Active" },
    on_hold: { className: "bg-yellow-500/10 text-yellow-500 hover:bg-yellow-500/20 border-yellow-500/20", label: "On Hold" },
    completed: { className: "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 border-blue-500/20", label: "Completed" },
    closed: { className: "bg-gray-500/10 text-gray-400 hover:bg-gray-500/20 border-gray-500/20", label: "Closed" },
    sent: { className: "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 border-blue-500/20", label: "Sent" },
  };

  const config = variants[normalized] || { className: "bg-gray-500/10 text-gray-500", label: status };

  return (
    <Badge variant="outline" className={config.className}>
      {config.label}
    </Badge>
  );
}
