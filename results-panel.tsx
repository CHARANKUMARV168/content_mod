"use client"

import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { AlertCircle, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react"

interface ResultsPanelProps {
  result: any
  loading: boolean
  contentType: string
}

export default function ResultsPanel({ result, loading, contentType }: ResultsPanelProps) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-3" />
        <p className="text-muted-foreground">Analyzing content...</p>
      </div>
    )
  }

  if (!result) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="w-12 h-12 rounded-full bg-secondary/50 flex items-center justify-center mb-3">
          <FileIcon className="w-6 h-6 text-muted-foreground" />
        </div>
        <p className="text-muted-foreground text-center">
          {contentType === "text"
            ? "Enter text and click analyze to see results"
            : "Upload an image and click analyze to see results"}
        </p>
      </div>
    )
  }

  if (result.error) {
    return (
      <Card className="bg-destructive/5 border-destructive/20 p-4">
        <div className="flex gap-3">
          <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-destructive">Error</p>
            <p className="text-sm text-muted-foreground">{result.error}</p>
          </div>
        </div>
      </Card>
    )
  }

  const verdict = result.verdict || "unknown"
  const isImage = contentType === "image"

  const getVerdictColor = () => {
    switch (verdict) {
      case "safe":
        return { bg: "bg-success/10", border: "border-success/20", text: "text-success", icon: CheckCircle2 }
      case "unsafe":
        return { bg: "bg-destructive/10", border: "border-destructive/20", text: "text-destructive", icon: AlertCircle }
      case "review":
        return { bg: "bg-warning/10", border: "border-warning/20", text: "text-warning", icon: AlertTriangle }
      default:
        return { bg: "bg-muted/10", border: "border-muted/20", text: "text-muted-foreground", icon: AlertCircle }
    }
  }

  const verdictConfig = getVerdictColor()
  const VerdictIcon = verdictConfig.icon

  return (
    <div className="space-y-6">
      {/* Blurred Image for Image Moderation */}
      {isImage && result.blurred_image && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">Blurred Preview</p>
          <img
            src={`data:image/png;base64,${result.blurred_image}`}
            alt="Blurred"
            className="w-full h-auto max-h-48 object-contain rounded-lg border border-border"
          />
        </div>
      )}

      {/* Verdict Card */}
      <Card className={`${verdictConfig.bg} border ${verdictConfig.border} p-4`}>
        <div className="flex items-start gap-3">
          <VerdictIcon className={`w-6 h-6 ${verdictConfig.text} flex-shrink-0 mt-0.5`} />
          <div>
            <div className="flex items-center gap-2">
              <p className="font-semibold text-foreground">Content Verdict</p>
              <Badge variant="secondary" className={`${verdictConfig.text} capitalize`}>
                {verdict}
              </Badge>
            </div>
            {result.reason && <p className="text-sm text-muted-foreground mt-1">{result.reason}</p>}
          </div>
        </div>
      </Card>

      {/* Scores */}
      {result.safe_score !== undefined && (
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <p className="text-sm font-medium text-foreground">Safety Score</p>
            <span className="text-sm font-semibold text-primary">{result.safe_score.toFixed(1)}/100</span>
          </div>
          <div className="w-full bg-secondary rounded-full h-2 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-success via-warning to-destructive transition-all duration-500"
              style={{ width: `${result.safe_score}%` }}
            />
          </div>
        </div>
      )}

      {/* Details */}
      {result.details && Object.keys(result.details).length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Analysis Details</p>
          <div className="space-y-2">
            {Object.entries(result.details).map(([key, value]) => (
              <div key={key} className="flex justify-between items-start gap-2 p-3 rounded-lg bg-secondary/30">
                <p className="text-sm text-muted-foreground capitalize">{key.replace(/_/g, " ")}</p>
                <p className="text-sm font-medium text-foreground text-right">
                  {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value).substring(0, 30)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function FileIcon(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  )
}
