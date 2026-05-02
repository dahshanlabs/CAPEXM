import { useState, useRef, useCallback } from "react";
import { useListProjects } from "@workspace/api-client-react";
import { PageHeader } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, X, RotateCcw, ChevronRight } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

interface Preview {
  sheetNames: string[];
  headers: string[];
  headerRow: number;
  sample: Record<string, any>[];
  detected: Record<string, string>;
  totalRows: number;
}

interface ImportResult {
  success: boolean;
  year: number;
  imported: number;
  updated: number;
  skipped: number;
  errors: string[];
  detectedColumns: Record<string, string>;
  totalRows: number;
}

export default function ImportBudget() {
  const [file, setFile] = useState<File | null>(null);
  const [year, setYear] = useState(String(CURRENT_YEAR));
  const [projectId, setProjectId] = useState<string>("__auto__");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { data: projects } = useListProjects();

  const handleFile = useCallback(async (f: File) => {
    setFile(f);
    setResult(null);
    setPreview(null);
    const fd = new FormData();
    fd.append("file", f);
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/import/capex-budget/preview`, { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok) setPreview(data);
      else toast({ title: "Preview failed", description: data.error, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, [handleFile]);

  async function doImport() {
    if (!file) return;
    setLoading(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("year", year);
    if (projectId && projectId !== "__auto__") fd.append("projectId", projectId);
    try {
      const res = await fetch(`${BASE}/api/import/capex-budget`, { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok) {
        setResult(data);
        toast({ title: `Import complete — ${data.imported} new, ${data.updated} updated` });
      } else {
        toast({ title: "Import failed", description: data.error, variant: "destructive" });
      }
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const COL_LABELS: Record<string, string> = {
    capex_code: "CAPEX Code",
    description: "Description",
    category: "Asset Type",
    segment: "Segment",
    strategic_direct: "Strategic/Direct",
    operational_type: "Operational Type",
    cost_center_code: "Cost Center",
    approved_budget: "Budget",
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Import Budget Sheet"
        subtitle="Upload the annual CAPEX budget Excel file to import all lines for a specific year"
      />

      <div className="p-8 space-y-6 max-w-4xl">

        {/* Year & Project */}
        <Card>
          <CardHeader><CardTitle className="text-sm">Import Settings</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Fiscal Year</label>
                <Select value={year} onValueChange={setYear}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {YEARS.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Assign to Project (optional)</label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger><SelectValue placeholder="Auto-assign (first project)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__auto__">Auto-assign (first project)</SelectItem>
                    {projects?.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>{p.projectCode} — {p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* File upload */}
        {!result && (
          <Card>
            <CardHeader><CardTitle className="text-sm">Excel File</CardTitle></CardHeader>
            <CardContent>
              <div
                className={`border-2 border-dashed rounded-lg p-10 text-center transition-colors cursor-pointer
                  ${dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/20"}`}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                onClick={() => inputRef.current?.click()}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
                />
                {file ? (
                  <div className="flex items-center justify-center gap-3">
                    <FileSpreadsheet className="w-8 h-8 text-green-600" />
                    <div className="text-left">
                      <p className="font-medium text-sm">{file.name}</p>
                      <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</p>
                    </div>
                    <Button variant="ghost" size="icon" className="ml-2" onClick={(e) => { e.stopPropagation(); reset(); }}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <Upload className="w-10 h-10 mx-auto mb-3 text-muted-foreground/40" />
                    <p className="text-sm font-medium">Drag & drop your Excel file here</p>
                    <p className="text-xs text-muted-foreground mt-1">or click to browse — .xlsx, .xls, .csv supported</p>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Loading */}
        {loading && (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}
          </div>
        )}

        {/* Preview */}
        {preview && !loading && !result && (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  Column Detection
                  <Badge variant="secondary">{preview.totalRows} data rows</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                  {Object.entries(COL_LABELS).map(([key, label]) => (
                    <div key={key} className="flex items-center gap-2">
                      {preview.detected[key] ? (
                        <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      )}
                      <span className="text-muted-foreground w-36 shrink-0">{label}</span>
                      {preview.detected[key] ? (
                        <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded truncate">{preview.detected[key]}</span>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">not detected</span>
                      )}
                    </div>
                  ))}
                </div>
                {!preview.detected.capex_code && (
                  <div className="mt-4 p-3 bg-destructive/10 border border-destructive/30 rounded text-sm text-destructive">
                    <strong>Required column missing:</strong> Could not detect CAPEX Code/ID column. Please ensure the sheet has a column named "Capex ID" or "CAPEX Code".
                  </div>
                )}
              </CardContent>
            </Card>

            {preview.sample.length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm">Data Preview (first {preview.sample.length} rows)</CardTitle></CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-xs border border-border rounded">
                    <thead className="bg-muted/40">
                      <tr>
                        {preview.headers.slice(0, 8).map((h, i) => (
                          <th key={i} className="px-3 py-2 text-left font-medium text-muted-foreground border-b border-border whitespace-nowrap max-w-32 truncate">{h || `Col ${i+1}`}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {preview.sample.map((row, i) => (
                        <tr key={i} className="hover:bg-muted/20">
                          {preview.headers.slice(0, 8).map((h, j) => (
                            <td key={j} className="px-3 py-1.5 max-w-32 truncate">{String(row[h] ?? "")}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            <div className="flex gap-3">
              <Button onClick={doImport} disabled={!preview.detected.capex_code || loading} className="gap-1.5">
                <Upload className="w-4 h-4" />
                Import {preview.totalRows} rows for {year}
              </Button>
              <Button variant="outline" onClick={reset} className="gap-1.5">
                <RotateCcw className="w-4 h-4" /> Start over
              </Button>
            </div>
          </>
        )}

        {/* Result */}
        {result && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="w-5 h-5 text-green-500" />
                Import Complete — FY{result.year}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-4 gap-4">
                {[
                  { label: "New Lines", value: result.imported, color: "text-green-600" },
                  { label: "Updated", value: result.updated, color: "text-blue-600" },
                  { label: "Skipped", value: result.skipped, color: "text-muted-foreground" },
                  { label: "Errors", value: result.errors.length, color: result.errors.length > 0 ? "text-destructive" : "text-muted-foreground" },
                ].map(({ label, value, color }) => (
                  <div key={label} className="text-center p-4 bg-muted/20 rounded-lg">
                    <p className={`text-2xl font-bold ${color}`}>{value}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
                  </div>
                ))}
              </div>
              {result.errors.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-destructive">Errors:</p>
                  {result.errors.map((e, i) => (
                    <p key={i} className="text-xs text-destructive bg-destructive/10 px-2 py-1 rounded">{e}</p>
                  ))}
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <Button variant="outline" onClick={reset} className="gap-1.5">
                  <RotateCcw className="w-4 h-4" /> Import another file
                </Button>
                <Button variant="outline" asChild className="gap-1.5">
                  <a href={`${import.meta.env.BASE_URL}capex`}>
                    View CAPEX Items <ChevronRight className="w-4 h-4" />
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Instructions */}
        <Card className="bg-muted/20">
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Expected Column Names</CardTitle></CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-1">
            <p><strong>Required:</strong> "Capex ID" or "CAPEX Code" — unique identifier for each line</p>
            <p><strong>Recommended:</strong> "Description", "Asset Type" or "Asset class Name", budget column (e.g. "Total 2026 FY Original Budget")</p>
            <p><strong>Optional:</strong> "Segment", "Strategic/Direct", "Operational/Non-Operational", "Cost Center"</p>
            <p className="pt-1 text-muted-foreground/70">The importer auto-detects headers. Existing CAPEX codes will be updated; new codes will be inserted.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
