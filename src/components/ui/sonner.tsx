"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"

/** Toasts follow Figma `Feedback / Notice`: selected-plum surface, 1px tone border, tone-coloured heading. */
const Toaster = ({ ...props }: ToasterProps) => {

  return (
    <Sonner
      theme="dark"
      className="toaster group"
      containerAriaLabel="通知"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Spinner className="size-4 text-primary" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--selected)",
          "--normal-text": "#ffffff",
          "--normal-border": "var(--panel)",
          "--success-bg": "var(--selected)",
          "--success-text": "#ffffff",
          "--success-border": "var(--grinote-teal)",
          "--warning-bg": "var(--selected)",
          "--warning-text": "#ffffff",
          "--warning-border": "var(--grinote-amber)",
          "--error-bg": "var(--selected)",
          "--error-text": "#ffffff",
          "--error-border": "var(--grinote-danger)",
          "--info-bg": "var(--panel)",
          "--info-text": "#ffffff",
          "--info-border": "#ffffff",
          "--border-radius": "8px",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
          title: "font-semibold",
          success: "[&_[data-title]]:text-primary",
          warning: "[&_[data-title]]:text-highlight",
          error: "[&_[data-title]]:text-destructive",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
