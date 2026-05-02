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
import { ArrowLeft, CalendarDays } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/format";

// ── Helpers ───────────────────────────────────────────────────────────────────

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function quarterMonths(quarter: number): [string, string, string] {
  const base = (quarter - 1) * 3; // 0-indexed
  return [MONTH_NAMES[base], MONTH_NAMES[base + 1], MONTH_NAMES[base + 2]];
}

function quarterLabel(quarter: number, year: number) {
  const [m1, , m3] = quarterMonths(quarter);
  return `Q${quarter} ${year} (${m1.slice(0, 3)}–${m3.slice(0, 3)})`;
}

// Remaining quarters from today
function remainingQuarters(year: number): number[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentQ = Math.ceil((now.getMonth() + 1) / 3);
  if (year > currentYear) return [1, 2, 3, 4];
  if (year < currentYear) return [];
  return [1, 2, 3, 4].filter((q) => q >= currentQ);
}

// ── Schema ────────────────────────────────────────────────────────────────────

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

const now = new Date();
const currentYear = now.getFullYear();
const currentQ = Math.ceil((now.getMonth() + 1) / 3);

// ── Component ─────────────────────────────────────────────────────────────────

export default function ForecastNew() {
  const { data: capexItems } = useListCapexItems({});
  const { data: users } = useListUsers();
  const createForecast = useCreateForecast();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { year: currentYear, quarter: currentQ, month1: 0, month2: 0, month3: 0 },
  });

  const watchYear = form.watch("year");
  const watchQuarter = form.watch("quarter");
  const watchVals = form.watch(["month1", "month2", "month3"]);
  const total = (watchVals[0] || 0) + (watchVals[1] || 0) + (watchVals[2] || 0);
  const [mName1, mName2, mName3] = quarterMonths(watchQuarter);

  const years = [currentYear - 1, currentYear, currentYear + 1];
  const quarters = remainingQuarters(watchYear).length > 0
    ? remainingQuarters(watchYear)
    : [1, 2, 3, 4];

  async function onSubmit(values: FormValues) {
    await createForecast.mutateAsync({ data: values });
    await queryClient.invalidateQueries({ queryKey: getListForecastsQueryKey() });
    toast({ title: "Forecast submitted successfully" });
    navigate("/forecasts");
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Submit Forecast"
        subtitle="Forecast expected spend for the remaining months of the year"
        actions={
          <Link href="/forecasts">
            <Button variant="outline" size="sm" className="gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back</Button>
          </Link>
        }
      />
      <div className="p-8 max-w-2xl space-y-4">

        {/* Current quarter context */}
        <div className="flex items-center gap-2 p-3 bg-primary/5 border border-primary/20 rounded-lg">
          <CalendarDays className="w-4 h-4 text-primary" />
          <p className="text-sm text-muted-foreground">
            Today is <span className="font-medium text-foreground">{now.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
            {" · "}Current quarter: <span className="font-medium text-foreground">Q{currentQ} {currentYear}</span>
          </p>
        </div>

        <Card>
          <CardContent className="p-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

                {/* CAPEX line */}
                <FormField control={form.control} name="capexId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>CAPEX Line</FormLabel>
                    <Select onValueChange={(v) => field.onChange(Number(v))}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Select CAPEX line..." /></SelectTrigger></FormControl>
                      <SelectContent>
                        {capexItems?.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>{c.capexCode} — {c.description}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />

                {/* Year + Quarter */}
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="year" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Year</FormLabel>
                      <Select
                        value={String(field.value)}
                        onValueChange={(v) => {
                          field.onChange(Number(v));
                          const qs = remainingQuarters(Number(v));
                          if (qs.length > 0 && !qs.includes(form.getValues("quarter"))) {
                            form.setValue("quarter", qs[0]);
                          }
                        }}
                      >
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          {years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="quarter" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Quarter</FormLabel>
                      <Select
                        value={String(field.value)}
                        onValueChange={(v) => field.onChange(Number(v))}
                      >
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          {quarters.map((q) => (
                            <SelectItem key={q} value={String(q)}>{quarterLabel(q, watchYear)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                {/* Monthly amounts — labeled with actual month names */}
                <div className="p-4 bg-muted/30 rounded-lg space-y-3 border border-border">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Expected Spend — {quarterLabel(watchQuarter, watchYear)}
                  </p>
                  <div className="grid grid-cols-3 gap-4">
                    {([
                      ["month1", mName1],
                      ["month2", mName2],
                      ["month3", mName3],
                    ] as const).map(([key, label]) => (
                      <FormField key={key} control={form.control} name={key} render={({ field }) => (
                        <FormItem>
                          <FormLabel>{label}</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              step="1000"
                              placeholder="0"
                              {...field}
                              onChange={(e) => field.onChange(Number(e.target.value))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    ))}
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-border">
                    <p className="text-xs text-muted-foreground">Quarter total</p>
                    <p className="text-sm font-bold font-mono">{formatCurrency(total)}</p>
                  </div>
                </div>

                {/* Submitted by */}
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
                    <FormControl><Textarea rows={2} placeholder="Any context or assumptions..." {...field} /></FormControl>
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
