import { useRoute, Link } from "wouter";
import { useGetProject, useGetProjectCapexItems, useCreateCapexItem, getGetProjectCapexItemsQueryKey, getGetProjectQueryKey, useListCapexItems, getListCapexItemsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/status-badge";
import { BudgetBar } from "@/components/budget-bar";
import { formatCurrency, formatCompactCurrency, formatPercent } from "@/lib/format";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Plus, ArrowLeft, ExternalLink } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const capexSchema = z.object({
  capexCode: z.string().min(1, "Required"),
  description: z.string().min(1, "Required"),
  category: z.string().optional(),
  approvedBudget: z.number().min(0),
  year: z.number().int(),
  parentCapexId: z.number().optional(),
});
type CapexFormValues = z.infer<typeof capexSchema>;

export default function ProjectDetail() {
  const [, params] = useRoute("/projects/:id");
  const id = Number(params?.id);
  const { data: project, isLoading: loadingProject } = useGetProject(id, { query: { enabled: !!id } });
  const { data: capexItems, isLoading: loadingCapex } = useGetProjectCapexItems(id, { query: { enabled: !!id } });
  const createCapexItem = useCreateCapexItem();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);

  const form = useForm<CapexFormValues>({
    resolver: zodResolver(capexSchema),
    defaultValues: { year: project?.year ?? new Date().getFullYear(), approvedBudget: 0 },
  });

  async function onSubmit(values: CapexFormValues) {
    await createCapexItem.mutateAsync({ data: { ...values, projectId: id } });
    await queryClient.invalidateQueries({ queryKey: getGetProjectCapexItemsQueryKey(id) });
    toast({ title: "CAPEX item created" });
    setOpen(false);
    form.reset();
  }

  const roots = capexItems?.filter((c) => !c.parentCapexId) ?? [];
  const children = (parentId: number) => capexItems?.filter((c) => c.parentCapexId === parentId) ?? [];

  const totalBudget = capexItems?.reduce((s, c) => s + c.approvedBudget, 0) ?? 0;
  const totalCommitted = capexItems?.reduce((s, c) => s + c.committedAmount, 0) ?? 0;
  const totalPaid = capexItems?.reduce((s, c) => s + c.paidAmount, 0) ?? 0;

  if (loadingProject) return <div className="p-8"><Skeleton className="h-64" /></div>;
  if (!project) return <div className="p-8 text-muted-foreground">Project not found</div>;

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title={project.name}
        subtitle={`${project.projectCode} · ${project.department ?? "No Department"} · FY${project.year}`}
        actions={
          <div className="flex items-center gap-2">
            <Link href="/projects"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>
            <Button size="sm" onClick={() => setOpen(true)} className="gap-1.5"><Plus className="w-3.5 h-3.5" /> Add CAPEX Line</Button>
          </div>
        }
      />

      <div className="p-8 space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-4 gap-4">
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Status</p>
            <StatusBadge status={project.status} />
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Approved Budget</p>
            <p className="text-lg font-bold font-mono">{formatCompactCurrency(totalBudget)}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Committed</p>
            <p className="text-lg font-bold font-mono">{formatCompactCurrency(totalCommitted)}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Remaining</p>
            <p className="text-lg font-bold font-mono">{formatCompactCurrency(totalBudget - totalCommitted)}</p>
          </CardContent></Card>
        </div>

        {/* CAPEX Items */}
        <Card>
          <CardHeader><CardTitle className="text-sm">CAPEX Lines</CardTitle></CardHeader>
          <CardContent className="p-0">
            {loadingCapex ? (
              <div className="p-4 space-y-2">{Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : roots.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">No CAPEX lines yet</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 border-b border-border">
                  <tr>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Code</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Budget</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Committed</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">Remaining</th>
                    <th className="px-4 py-3 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {roots.map((c) => (
                    <>
                      <tr key={c.id} className="hover:bg-muted/30 transition-colors font-medium">
                        <td className="px-4 py-3 font-mono text-xs">{c.capexCode}</td>
                        <td className="px-4 py-3">{c.description}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.approvedBudget)}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.committedAmount)}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(c.remainingBudget)}</td>
                        <td className="px-4 py-3">
                          <Link href={`/capex/${c.id}`}>
                            <Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button>
                          </Link>
                        </td>
                      </tr>
                      {children(c.id).map((child) => (
                        <tr key={child.id} className="hover:bg-muted/20 transition-colors bg-muted/10">
                          <td className="px-4 py-2.5 pl-10 font-mono text-xs text-muted-foreground">↳ {child.capexCode}</td>
                          <td className="px-4 py-2.5 text-muted-foreground text-xs">{child.description}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(child.approvedBudget)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(child.committedAmount)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(child.remainingBudget)}</td>
                          <td className="px-4 py-2.5">
                            <Link href={`/capex/${child.id}`}>
                              <Button variant="ghost" size="icon" className="w-7 h-7"><ExternalLink className="w-3 h-3" /></Button>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add CAPEX Line</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="capexCode" render={({ field }) => (
                  <FormItem>
                    <FormLabel>CAPEX Code</FormLabel>
                    <FormControl><Input placeholder="CAP-001" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="category" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <FormControl><Input placeholder="e.g. Equipment" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl><Input placeholder="What is this for?" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="approvedBudget" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Approved Budget ($)</FormLabel>
                    <FormControl><Input type="number" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="year" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Year</FormLabel>
                    <FormControl><Input type="number" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createCapexItem.isPending}>
                  {createCapexItem.isPending ? "Creating..." : "Add CAPEX Line"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
