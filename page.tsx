"use client"

import { useState } from "react"
import TextModerationTab from "@/components/text-moderation-tab"
import ImageModerationTab from "@/components/image-moderation-tab"
import ResultsPanel from "@/components/results-panel"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card } from "@/components/ui/card"
import { FileText, ImageIcon } from "lucide-react"

type ModerationResult = {
  verdict?: string
  safe_score?: number
  details?: Record<string, any>
  hash_matched?: boolean
  blurred_image?: string
  error?: string
}

export default function Home() {
  const [activeTab, setActiveTab] = useState("text")
  const [result, setResult] = useState<ModerationResult | null>(null)
  const [loading, setLoading] = useState(false)

  const handleTextModeration = async (text: string) => {
    setLoading(true)
    try {
      const response = await fetch("http://localhost:8000/moderate/text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      })
      const data = await response.json()
      setResult(data)
    } catch (error) {
      console.log(error)
      setResult({ error: String(error) })
    } finally {
      setLoading(false)
    }
  }

  const handleImageModeration = async (file: File) => {
    console.log("req came")
    setLoading(true)
    try {
      const formData = new FormData()
      formData.append("image", file)
      const response = await fetch("http://localhost:8000/moderate/image", {
        method: "POST",
        body: formData,
      })
      const data = await response.json()
      setResult(data)
    } catch (error) {
      console.log(error)
      setResult({ error: String(error) })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/20">
      <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <div className="w-6 h-6 rounded bg-primary" />
            </div>
            <h1 className="text-3xl font-bold text-foreground">Content Moderation</h1>
          </div>
          <p className="text-muted-foreground">Analyze and moderate text and image content using advanced AI models</p>
        </div>

        {/* Main Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Input Section */}
          <Card className="border border-border bg-card/50 backdrop-blur-sm">
            <div className="p-6">
              <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-primary/20 flex items-center justify-center">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                </span>
                Input
              </h2>

              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-6 bg-secondary/50">
                  <TabsTrigger value="text" className="gap-2">
                    <FileText className="w-4 h-4" />
                    <span className="hidden sm:inline">Text</span>
                  </TabsTrigger>
                  <TabsTrigger value="image" className="gap-2">
                    <ImageIcon className="w-4 h-4" />
                    <span className="hidden sm:inline">Image</span>
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="text">
                  <TextModerationTab onSubmit={handleTextModeration} loading={loading} />
                </TabsContent>

                <TabsContent value="image">
                  <ImageModerationTab onSubmit={handleImageModeration} loading={loading} />
                </TabsContent>
              </Tabs>
            </div>
          </Card>

          {/* Output Section */}
          <Card className="border border-border bg-card/50 backdrop-blur-sm">
            <div className="p-6">
              <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-primary/20 flex items-center justify-center">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                </span>
                Results
              </h2>

              <ResultsPanel result={result} loading={loading} contentType={activeTab} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
