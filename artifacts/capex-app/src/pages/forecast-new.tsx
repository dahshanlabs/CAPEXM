import { useListCapexItems, useListUsers, useCreateForecast, getListForecastsQueryKey } from "@workspace/api-client-react";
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
  capexId: z.number().int().positive("Select a CAPEX line"),
  year: z.number().int(),
  quarter: z.number().int().min(1).max(4),
  month1: z.number().min(0),
  month2: z.number().min(0),
  month3: z.number().min(0),
  submittedById: z.number().int().positive("Select submitter"),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const currentQ = Math.ceil((new Date().getMonth() + 1) / 3);

export default function ForecastNew() {
  const { data: capexItems } = useListCapexItems({});
  const { data: users } = useListUsers();
  const createForecast = useCreateForecast();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { year: new Date().getFullYear(), quarter: currentQ, month1: 0, month2: 0, month3: 0 },
  });

  const watchVals = form.watch(["month1", "month2", "month3"]);
  const total = (watchVals[0] || 0) + (watchVals[1] || 0) + (watchVals[2] || 0);

  async function onSubmit(values: FormValues) {
    await createForecast.mutateAsync({ data: values });
    await queryClient.invalidateQueries({ queryKey: getListForecastsQueryKey() });
    toast({ title: "Forecast submitted" });
    navigate("/forecasts");
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Submit Forecast"
        subtitle="Quarterly forecast — monthly breakdown"
        actions={<Link href="/forecasts"><Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button></Link>}
      />
      <div className="p-8 max-w-2xl">
        <Card>
          <CardContent className="p-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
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
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="year" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Year</FormLabel>
                      <FormControl><Input type="number" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="quarter" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Quarter</FormLabel>
                      <Select onValueChange={(v) => field.onChange(Number(v))} defaultValue={String(field.value)}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="1">Q1 (Jan–Mar)</SelectItem>
                          <SelectItem value="2">Q2 (Apr–Jun)</SelectItem>
                          <SelectItem value="3">Q3 (Jul–Sep)</SelectItem>
                          <SelectItem value="4">Q4 (Oct–Dec)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <div className="p-4 bg-muted/30 rounded-lg space-y-3">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Monthly Forecast ($)</p>
                  <div className="grid grid-cols-3 gap-4">
                    {(["month1", "month2", "month3"] as const).map((key, i) => (
                      <FormField key={key} control={form.control} name={key} render={({ field }) => (
                        <FormItem>
                          <FormLabel>Month {i + 1}</FormLabel>
                          <FormControl><Input type="number" step="0.01" {...field} onChange={(e) => field.onChange(Number(e.target.value))} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    ))}
                  </div>
                  <div className="flex justify-end">
                    <p className="text-sm font-semibold">Total: <span className="font-mono">${total.toLocaleString()}</span></p>
                  </div>
                </div>

                <FormField control={form.control} name="submittedById" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Submitted By</FormLabel>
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
                  <Button type="submit" disabled={createForecast.isPending}>
                    {createForecast.isPending ? "Submitting..." : "Submit Forecast"}
                  </Button>
                  <Link href="/forecasts"><Button type="button" variant="outline">Cancel</Button></Link>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
