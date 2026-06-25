"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Loader2 } from "lucide-react"

interface TextModerationTabProps {
  onSubmit: (text: string) => void
  loading: boolean
}

export default function TextModerationTab({ onSubmit, loading }: TextModerationTabProps) {
  const [text, setText] = useState("")

  const handleSubmit = () => {
    if (text.trim()) {
      onSubmit(text)
    }
  }

  const isDisabled = loading || !text.trim()

  return (
    <div className="space-y-4">
      <Textarea
        placeholder="Enter text to moderate..."
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="min-h-48 resize-none bg-input border-border"
        disabled={loading}
      />
      <Button
        onClick={handleSubmit}
        disabled={isDisabled}
        className="w-full bg-primary hover:bg-primary/90 text-primary-foreground"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Analyzing...
          </>
        ) : (
          "Analyze Text"
        )}
      </Button>
    </div>
  )
}
