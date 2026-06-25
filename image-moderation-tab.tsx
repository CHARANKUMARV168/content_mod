"use client"

import type React from "react"

import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Loader2, Upload, X } from "lucide-react"

interface ImageModerationTabProps {
  onSubmit: (file: File) => void
  loading: boolean
}

export default function ImageModerationTab({ onSubmit, loading }: ImageModerationTabProps) {
  const [preview, setPreview] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (selectedFile) {
      setFile(selectedFile)
      const reader = new FileReader()
      reader.onload = (event) => {
        setPreview(event.target?.result as string)
      }
      reader.readAsDataURL(selectedFile)
    }
  }

  const handleSubmit = () => {
    if (file) {
      onSubmit(file)
    }
  }

  const handleRemove = () => {
    setFile(null)
    setPreview(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        disabled={loading}
      />

      {preview ? (
        <div className="space-y-4">
          <div className="relative w-full bg-muted rounded-lg overflow-hidden border border-border">
            <img src={preview || "/placeholder.svg"} alt="Preview" className="w-full h-auto max-h-64 object-contain" />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleRemove} disabled={loading} className="flex-1 bg-transparent">
              <X className="w-4 h-4 mr-2" />
              Remove
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={loading}
              className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Analyzing...
                </>
              ) : (
                "Analyze Image"
              )}
            </Button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
          className="w-full p-8 border-2 border-dashed border-border rounded-lg hover:border-primary hover:bg-primary/5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="flex flex-col items-center gap-2">
            <Upload className="w-8 h-8 text-muted-foreground" />
            <p className="font-medium text-foreground">Click to upload image</p>
            <p className="text-sm text-muted-foreground">PNG, JPG, JPEG, or WebP</p>
          </div>
        </button>
      )}
    </div>
  )
}
