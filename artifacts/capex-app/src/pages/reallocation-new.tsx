import { useListCapexItems, useListUsers, useCreateReallocation, getListReallocationsQueryKey } from "@workspace/api-client-react";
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
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const schema = z.object({
  fromCapexId: z.number().int().positive("Select source CAPEX"),
  toCapexId: z.number().int().positive("Select destination CAPEX"),
  amount: z.number().positive("Enter a valid amount"),
  reason: z.string().min(5, "Provide a reason"),
  requestedById: z.number().int().positive("Select requester"),
  childCapexId: z.number().int().positive().optional(),
});
type FormValues = z.infer<typeof schema>;

export default function ReallocationNew() {
  const { data: capexItems } = useListCapexItems({});
  const { data: users } = useListUsers();
  const fromCapexId = (id: number | undefined) =>
    capexItems?.filter((c) => c.parentCapexId === id) ?? [];
  const createReallocation = useCreateReallocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: 0 },
  });

  async function onSubmit(values: FormValues) {
    const result = await createReallocation.mutateAsync({ data: values });
    await queryClient.invalidateQueries({ queryKey: getListReallocationsQueryKey() });
    toast({ title: "Reallocation request submitted" });
    navigate(`/reallocations/${result.id}`);
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="New Reallocation"
        subtitle="Transfer budget between CAPEX lines"
        actions={<Link href="/reallocations"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>}
      />
      <div className="p-8 max-w-2xl">
        <Card>
          <CardContent className="p-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                <div className="grid grid-cols-2 gap-4 items-start">
                  <FormField control={form.control} name="fromCapexId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>From CAPEX</FormLabel>
                      <Select onValueChange={(v) => field.onChange(Number(v))}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Source CAPEX..." /></SelectTrigger></FormControl>
                        <SelectContent>
                          {capexItems?.map((c) => (
                            <SelectItem key={c.id} value={String(c.id)}>{c.capexCode} ({c.description})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="toCapexId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>To CAPEX</FormLabel>
                      <Select onValueChange={(v) => field.onChange(Number(v))}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Destination CAPEX..." /></SelectTrigger></FormControl>
                        <SelectContent>
                          {capexItems?.map((c) => (
                            <SelectItem key={c.id} value={String(c.id)}>{c.capexCode} ({c.description})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="amount" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount ($)</FormLabel>
                      <FormControl><Input type="number" step="0.01" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="requestedById" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Requested By</FormLabel>
                      <Select onValueChange={(v) => field.onChange(Number(v))}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select user..." /></SelectTrigger></FormControl>
                        <SelectContent>
                          {users?.map((u) => (
                            <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="reason" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Reason</FormLabel>
                    <FormControl><Textarea placeholder="Why is this reallocation needed?" rows={3} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                {form.watch("fromCapexId") && fromCapexId(form.watch("fromCapexId")).length > 0 && (
                  <FormField control={form.control} name="childCapexId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Child CAPEX <span className="text-muted-foreground font-normal">(optional)</span></FormLabel>
                      <Select onValueChange={(v) => field.onChange(v === "_none" ? undefined : Number(v))} value={field.value ? String(field.value) : "_none"}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select child CAPEX..." /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="_none">— None —</SelectItem>
                          {fromCapexId(form.watch("fromCapexId")).map((c) => (
                            <SelectItem key={c.id} value={String(c.id)}>{c.capexCode} ({c.description})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                )}
                <div className="flex gap-3">
                  <Button type="submit" disabled={createReallocation.isPending}>
                    {createReallocation.isPending ? "Submitting..." : "Submit Reallocation"}
                  </Button>
                  <Link href="/reallocations"><Button type="button" variant="outline">Cancel</Button></Link>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
