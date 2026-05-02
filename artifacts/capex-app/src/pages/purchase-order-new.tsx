import { useListCapexItems, useListUsers, useCreatePurchaseOrder, getListPurchaseOrdersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation } from "wouter";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const schema = z.object({
  poNumber: z.string().min(1, "Required"),
  capexId: z.number().int().positive("Select a CAPEX line"),
  vendorName: z.string().min(1, "Required"),
  vendorEmail: z.string().email().optional().or(z.literal("")),
  description: z.string().min(1, "Required"),
  amount: z.number().positive("Enter a valid amount"),
  poDate: z.string().min(1, "Required"),
  expectedDelivery: z.string().optional(),
  createdById: z.number().int().positive("Select a user"),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

export default function PurchaseOrderNew() {
  const { data: capexItems } = useListCapexItems({});
  const { data: users } = useListUsers();
  const createPO = useCreatePurchaseOrder();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: 0, poDate: new Date().toISOString().split("T")[0] },
  });

  async function onSubmit(values: FormValues) {
    const result = await createPO.mutateAsync({ data: values });
    await queryClient.invalidateQueries({ queryKey: getListPurchaseOrdersQueryKey() });
    toast({ title: "Purchase order created" });
    navigate(`/purchase-orders/${result.id}`);
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="New Purchase Order"
        subtitle="Create a committed PO against a CAPEX line"
        actions={<Link href="/purchase-orders"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>}
      />
      <div className="p-8 max-w-2xl">
        <Card>
          <CardContent className="p-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="poNumber" render={({ field }) => (
                    <FormItem>
                      <FormLabel>PO Number</FormLabel>
                      <FormControl><Input placeholder="PO-2025-001" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="capexId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>CAPEX Line</FormLabel>
                      <Select onValueChange={(v) => field.onChange(Number(v))}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select CAPEX..." /></SelectTrigger></FormControl>
                        <SelectContent>
                          {capexItems?.map((c) => (
                            <SelectItem key={c.id} value={String(c.id)}>{c.capexCode} — {c.description}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="vendorName" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Vendor Name</FormLabel>
                      <FormControl><Input placeholder="e.g. Acme Corp" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="vendorEmail" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Vendor Email (optional)</FormLabel>
                      <FormControl><Input placeholder="vendor@example.com" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="description" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl><Textarea placeholder="What is this PO for?" rows={2} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-3 gap-4">
                  <FormField control={form.control} name="amount" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount ($)</FormLabel>
                      <FormControl><Input type="number" step="0.01" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="poDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>PO Date</FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="expectedDelivery" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Expected Delivery</FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="createdById" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Created By</FormLabel>
                    <Select onValueChange={(v) => field.onChange(Number(v))}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Select user..." /></SelectTrigger></FormControl>
                      <SelectContent>
                        {users?.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="notes" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notes (optional)</FormLabel>
                    <FormControl><Textarea rows={2} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="flex gap-3">
                  <Button type="submit" disabled={createPO.isPending}>
                    {createPO.isPending ? "Creating..." : "Create Purchase Order"}
                  </Button>
                  <Link href="/purchase-orders"><Button type="button" variant="outline">Cancel</Button></Link>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
