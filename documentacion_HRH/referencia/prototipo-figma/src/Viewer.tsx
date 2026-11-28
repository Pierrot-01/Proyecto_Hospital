import {
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import type { DiagnosticResult } from "./results"

import { applyGamma, createSimulatedXray } from "./simulatedXray"

const LINK_TTL_SECONDS = 15 * 60

const MIN_ZOOM = 1

const MAX_ZOOM = 3

const ZOOM_STEP = 0.25

const PAN_STEP = 60

type View = { zoom: number; x: number; y: number; rotation: number }

const initialView: View = { zoom: 1, x: 0, y: 0, rotation: 0 }

type Adjustments = { brightness: number; contrast: number; gamma: number }

const initialAdjustments: Adjustments = {
  brightness: 1,

  contrast: 1,

  gamma: 1,
}

type DownloadLink = {
  kind: "image" | "pdf"

  label: string

  expiresAt: number
}

function formatDate(value: string) {
  const [year, month, day] = value.split("-")

  return `${day}/${month}/${year}`
}

function levelText(value: number, min: number, max: number) {
  const ratio = (value - min) / (max - min)

  if (ratio < 0.2) return "muy bajo"

  if (ratio < 0.4) return "bajo"

  if (ratio <= 0.6) return "medio"

  if (ratio <= 0.8) return "alto"

  return "muy alto"
}

function useCountdown(expiresAt?: number) {
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!expiresAt) return

    const timer = window.setInterval(() => setNow(Date.now()), 1000)

    return () => window.clearInterval(timer)
  }, [expiresAt])

  return expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0
}

export default function Viewer({
  result,

  patientName,

  onBack,
}: {
  result: DiagnosticResult

  patientName: string

  onBack: () => void
}) {
  const images = result.images ?? []

  const [activeIndex, setActiveIndex] = useState(0)

  const activeImage = images[activeIndex]

  const [adjustments, setAdjustments] =
    useState<Adjustments>(initialAdjustments)

  const [inverted, setInverted] = useState(false)

  const [panMode, setPanMode] = useState(true)

  const [dragging, setDragging] = useState(false)

  // Mirrors the animated target so labels stay in sync.

  const [viewLabel, setViewLabel] = useState(initialView)

  const [generating, setGenerating] = useState<"image" | "pdf" | null>(null)

  const [link, setLink] = useState<DownloadLink | null>(null)

  const remaining = useCountdown(link?.expiresAt)

  const canvasRef = useRef<HTMLCanvasElement>(null)

  const stageRef = useRef<HTMLDivElement>(null)

  const toolbarRef = useRef<HTMLDivElement>(null)

  const target = useRef<View>({ ...initialView })

  const current = useRef<View>({ ...initialView })

  const velocity = useRef({ x: 0, y: 0 })

  const drag = useRef<{ x: number; y: number; t: number } | null>(null)

  const renderState = useRef({
    source: null as HTMLCanvasElement | null,

    filter: "none",

    dirty: true,
  })

  const baseSources = useMemo(
    () => images.map((image) => createSimulatedXray(image.view)),

    // Images of a given study never change during the session.

    // eslint-disable-next-line react-hooks/exhaustive-deps

    [result.id],
  )

  const [loaded, setLoaded] = useState<Record<string, HTMLCanvasElement>>({})

  useEffect(() => {
    let alive = true

    const urls: string[] = []

    for (const image of result.images ?? []) {
      if (!image.file) continue

      const url = URL.createObjectURL(image.file)
      urls.push(url)

      const picture = new Image()

      picture.onload = () => {
        if (!alive) return
        const c = document.createElement("canvas")
        const factor = Math.min(
          1,
          1400 / Math.max(picture.width, picture.height),
        )
        c.width = picture.width * factor
        c.height = picture.height * factor
        c.getContext("2d")?.drawImage(picture, 0, 0, c.width, c.height)
        setLoaded((old) => ({ ...old, [image.id]: c }))
      }

      picture.src = url
    }

    return () => {
      alive = false
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [result.images])

  const sources = useMemo(
    () => images.map((im, i) => (im.file ? loaded[im.id] : baseSources[i])),
    [result.images, loaded, baseSources],
  )

  // Gamma needs a pixel pass, so it is baked into the drawn source.

  useEffect(() => {
    const source = sources[activeIndex]

    if (!source) return

    const frame = requestAnimationFrame(() => {
      renderState.current.source =
        adjustments.gamma === 1 ? source : applyGamma(source, adjustments.gamma)

      renderState.current.dirty = true
    })

    return () => cancelAnimationFrame(frame)
  }, [sources, activeIndex, adjustments.gamma])

  useEffect(() => {
    renderState.current.filter = `brightness(${adjustments.brightness}) contrast(${adjustments.contrast})${
      inverted ? " invert(1)" : ""
    }`

    renderState.current.dirty = true
  }, [adjustments.brightness, adjustments.contrast, inverted])

  const clampPan = useCallback((view: View) => {
    const stage = stageRef.current

    if (!stage) return view

    const limitX = (stage.clientWidth * (view.zoom - 1)) / 2 + 120

    const limitY = (stage.clientHeight * (view.zoom - 1)) / 2 + 120

    return {
      ...view,

      x: Math.max(-limitX, Math.min(limitX, view.x)),

      y: Math.max(-limitY, Math.min(limitY, view.y)),
    }
  }, [])

  const updateTarget = useCallback(
    (next: Partial<View>) => {
      target.current = clampPan({ ...target.current, ...next })

      setViewLabel(target.current)
    },

    [clampPan],
  )

  // Render loop: eases toward the target and applies inertia after dragging.

  useEffect(() => {
    let frame = 0

    const tick = () => {
      const canvas = canvasRef.current

      const stage = stageRef.current

      const state = renderState.current

      if (canvas && stage) {
        const dpr = window.devicePixelRatio || 1

        const width = stage.clientWidth

        const height = stage.clientHeight

        if (
          canvas.width !== Math.round(width * dpr) ||
          canvas.height !== Math.round(height * dpr)
        ) {
          canvas.width = Math.round(width * dpr)

          canvas.height = Math.round(height * dpr)

          state.dirty = true
        }

        if (!drag.current) {
          const speed = Math.hypot(velocity.current.x, velocity.current.y)

          if (speed > 0.05) {
            target.current = clampPan({
              ...target.current,

              x: target.current.x + velocity.current.x * 16,

              y: target.current.y + velocity.current.y * 16,
            })

            velocity.current.x *= 0.9

            velocity.current.y *= 0.9
          } else {
            velocity.current = { x: 0, y: 0 }
          }
        }

        const view = current.current

        const goal = target.current

        const ease = 0.22

        let moved = false

        for (const key of ["zoom", "x", "y", "rotation"] as const) {
          const delta = goal[key] - view[key]

          if (Math.abs(delta) > 0.001) {
            view[key] += delta * ease

            moved = true
          } else view[key] = goal[key]
        }

        const ctx = canvas.getContext("2d")

        if (ctx && state.source && (moved || state.dirty)) {
          state.dirty = false

          ctx.setTransform(1, 0, 0, 1, 0, 0)

          ctx.fillStyle = "#020c12"

          ctx.fillRect(0, 0, canvas.width, canvas.height)

          const fit = Math.min(width, height) * 0.92

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

          ctx.translate(width / 2 + view.x, height / 2 + view.y)

          ctx.rotate((view.rotation * Math.PI) / 180)

          ctx.scale(view.zoom, view.zoom)

          ctx.filter = state.filter

          ctx.imageSmoothingQuality = "high"

          const scale = fit / Math.max(state.source.width, state.source.height)
          const w = state.source.width * scale,
            h = state.source.height * scale
          ctx.drawImage(state.source, -w / 2, -h / 2, w, h)

          ctx.filter = "none"
        }
      }

      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)

    return () => cancelAnimationFrame(frame)
  }, [clampPan])

  const zoomBy = useCallback(
    (delta: number) => {
      const zoom = Math.max(
        MIN_ZOOM,

        Math.min(MAX_ZOOM, target.current.zoom + delta),
      )

      updateTarget({ zoom })
    },

    [updateTarget],
  )

  const resetView = useCallback(() => {
    velocity.current = { x: 0, y: 0 }

    // Keep the rotation continuous so the reset animates the short way.

    const rotation = Math.round(target.current.rotation / 360) * 360

    updateTarget({ zoom: 1, x: 0, y: 0, rotation })

    setAdjustments(initialAdjustments)

    setInverted(false)
  }, [updateTarget])

  // Global zoom shortcuts (+ / −), ignored while typing in text fields.

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const element = event.target as HTMLElement

      if (
        element.tagName === "TEXTAREA" ||
        (element.tagName === "INPUT" &&
          (element as HTMLInputElement).type !== "range")
      )
        return

      if (event.metaKey || event.ctrlKey || event.altKey) return

      if (event.key === "+" || event.key === "=") {
        event.preventDefault()

        zoomBy(ZOOM_STEP)
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault()

        zoomBy(-ZOOM_STEP)
      }
    }

    window.addEventListener("keydown", onKey)

    return () => window.removeEventListener("keydown", onKey)
  }, [zoomBy])

  // Wheel zoom needs a non-passive listener to prevent page scrolling.

  useEffect(() => {
    const stage = stageRef.current

    if (!stage) return

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()

      zoomBy(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP)
    }

    stage.addEventListener("wheel", onWheel, { passive: false })

    return () => stage.removeEventListener("wheel", onWheel)
  }, [zoomBy])

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!panMode || event.button !== 0) return

    event.currentTarget.setPointerCapture(event.pointerId)

    drag.current = { x: event.clientX, y: event.clientY, t: performance.now() }

    velocity.current = { x: 0, y: 0 }

    setDragging(true)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const last = drag.current

    if (!last) return

    const now = performance.now()

    const dx = event.clientX - last.x

    const dy = event.clientY - last.y

    const dt = Math.max(1, now - last.t)

    velocity.current = { x: dx / dt, y: dy / dt }

    target.current = clampPan({
      ...target.current,

      x: target.current.x + dx,

      y: target.current.y + dy,
    })

    // Follow the cursor directly while dragging.

    current.current.x = target.current.x

    current.current.y = target.current.y

    renderState.current.dirty = true

    drag.current = { x: event.clientX, y: event.clientY, t: now }
  }

  function onPointerUp() {
    if (!drag.current) return

    if (performance.now() - drag.current.t > 80)
      velocity.current = { x: 0, y: 0 }

    drag.current = null

    setDragging(false)

    setViewLabel(target.current)
  }

  function onStageKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [PAN_STEP, 0],

      ArrowRight: [-PAN_STEP, 0],

      ArrowUp: [0, PAN_STEP],

      ArrowDown: [0, -PAN_STEP],
    }

    const move = moves[event.key]

    if (!move) return

    event.preventDefault()

    updateTarget({
      x: target.current.x + move[0],

      y: target.current.y + move[1],
    })
  }

  // ARIA toolbar pattern: arrow keys move focus between tools.

  function onToolbarKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return

    const buttons = Array.from(
      toolbarRef.current?.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      ) ?? [],
    )

    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)

    if (index < 0) return

    event.preventDefault()

    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) %
            buttons.length

    buttons.forEach((button, position) =>
      button.setAttribute("tabindex", position === next ? "0" : "-1"),
    )

    buttons[next].focus()
  }

  function selectImage(index: number) {
    if (index === activeIndex) return

    setActiveIndex(index)

    velocity.current = { x: 0, y: 0 }

    target.current = { ...initialView }

    current.current = { ...initialView }

    setViewLabel(initialView)
  }

  async function requestDownload(kind: "image" | "pdf") {
    setGenerating(kind)

    // Simulates the signed, single-use download endpoint (expiresInSeconds: 900).

    await new Promise((resolve) => setTimeout(resolve, 900))

    setGenerating(null)

    setLink({
      kind,

      label:
        kind === "image"
          ? `${activeImage.fileName} · ${activeImage.fileSize}`
          : `Informe firmado · ${result.details?.fileSize ?? ""}`,

      expiresAt: Date.now() + LINK_TTL_SECONDS * 1000,
    })
  }

  const details = result.details

  const rotationLabel = ((Math.round(viewLabel.rotation) % 360) + 360) % 360

  const zoomLabel = viewLabel.zoom.toLocaleString("es-PE", {
    maximumFractionDigits: 2,
  })

  const minutes = String(Math.floor(remaining / 60)).padStart(2, "0")

  const seconds = String(remaining % 60).padStart(2, "0")

  const sliders: {
    key: keyof Adjustments

    label: string

    min: number

    max: number

    step: number
  }[] = [
    { key: "brightness", label: "Brillo", min: 0.4, max: 1.6, step: 0.05 },

    { key: "contrast", label: "Contraste", min: 0.4, max: 2, step: 0.05 },

    { key: "gamma", label: "Gamma", min: 0.4, max: 2.2, step: 0.05 },
  ]

  const tools: {
    label: string

    shortcut?: string

    icon: ReactNode

    onClick: () => void

    pressed?: boolean

    disabled?: boolean
  }[] = [
    {
      label: "Alejar",

      shortcut: "−",

      icon: <ZoomOutIcon />,

      onClick: () => zoomBy(-ZOOM_STEP),

      disabled: viewLabel.zoom <= MIN_ZOOM,
    },

    {
      label: "Acercar",

      shortcut: "+",

      icon: <ZoomInIcon />,

      onClick: () => zoomBy(ZOOM_STEP),

      disabled: viewLabel.zoom >= MAX_ZOOM,
    },

    {
      label: "Mover imagen",

      icon: <HandIcon />,

      onClick: () => setPanMode((value) => !value),

      pressed: panMode,
    },

    {
      label: "Rotar 90°",

      icon: <RotateIcon />,

      onClick: () => updateTarget({ rotation: target.current.rotation + 90 }),
    },

    {
      label: "Invertir contraste",

      icon: <InvertIcon />,

      onClick: () => setInverted((value) => !value),

      pressed: inverted,
    },

    {
      label: "Restablecer vista",

      icon: <ResetIcon />,

      onClick: resetView,
    },
  ]

  if (!activeImage || !details) return null

  return (
    <div className="flex h-screen min-h-[720px] flex-col bg-[#051923] text-[#E2EEF2]">
      <header className="flex h-16 shrink-0 items-center gap-6 border-b border-white/10 px-6">
        <button
          className="viewer-button inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold"
          onClick={onBack}
          type="button"
        >
          <BackIcon />
          Volver a mis resultados
        </button>
        <div className="h-8 w-px bg-white/10" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] font-semibold tracking-[-0.01em] text-white">
            {details.testType}
            <span className="font-normal text-[#8FB3BE]"> · {patientName}</span>
          </h1>
          <p className="truncate text-[13px] text-[#8FB3BE]">
            {formatDate(result.date)} · {details.area} · Firmado por{" "}
            {details.signer} ({details.signerCmp})
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-[#F5B942]/40 bg-[#F5B942]/10 px-3 py-1 text-xs font-semibold text-[#F8CF7A]">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-[#F5B942]"
          />
          Imagen de demostración
        </span>
      </header>

      <div className="flex min-h-0 flex-1">
        <section
          aria-label="Visor de imágenes"
          className="relative flex min-w-0 flex-1 flex-col"
        >
          <div
            aria-label="Herramientas del visor"
            className="absolute left-1/2 top-4 z-10 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-white/10 bg-[#0B2A38]/90 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur"
            onKeyDown={onToolbarKeyDown}
            ref={toolbarRef}
            role="toolbar"
          >
            {tools.map((tool, index) => (
              <span className="contents" key={tool.label}>
                {index === 2 || index === 3 ? (
                  <span
                    aria-hidden="true"
                    className="mx-1 h-6 w-px bg-white/10"
                  />
                ) : null}
                <button
                  aria-label={tool.label}
                  aria-pressed={tool.pressed}
                  aria-keyshortcuts={
                    tool.shortcut === "+"
                      ? "+"
                      : tool.shortcut === "−"
                        ? "-"
                        : undefined
                  }
                  className="viewer-tool group relative"
                  disabled={tool.disabled}
                  onClick={tool.onClick}
                  tabIndex={index === 0 ? 0 : -1}
                  title={
                    tool.shortcut
                      ? `${tool.label} (${tool.shortcut})`
                      : tool.label
                  }
                  type="button"
                >
                  {tool.icon}
                </button>
                {index === 1 ? (
                  <span
                    aria-live="polite"
                    className="min-w-12 text-center text-xs font-semibold tabular-nums text-[#B9D3DB]"
                  >
                    {zoomLabel}×
                  </span>
                ) : null}
              </span>
            ))}
          </div>

          <div
            aria-describedby="viewer-help"
            aria-label={`${activeImage.label} de ${details.testType}. Imagen de demostración. Zoom ${zoomLabel} aumentos, rotación ${rotationLabel} grados${
              inverted ? ", contraste invertido" : ""
            }.`}
            className={`viewer-stage relative min-h-0 flex-1 overflow-hidden ${
              panMode ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
            }`}
            onKeyDown={onStageKeyDown}
            onPointerCancel={onPointerUp}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            ref={stageRef}
            role="application"
            tabIndex={0}
          >
            <canvas
              aria-hidden="true"
              className="absolute inset-0 size-full touch-none"
              ref={canvasRef}
            />
          </div>

          <p
            className="pointer-events-none absolute bottom-[132px] left-6 text-xs text-[#6F97A3]"
            id="viewer-help"
          >
            Atajos: + / − para zoom · flechas para mover con la imagen enfocada
            · rueda del mouse para zoom
          </p>

          <nav
            aria-label="Imágenes del estudio"
            className="flex h-[120px] shrink-0 items-center gap-3 border-t border-white/10 bg-[#04141C] px-6"
          >
            {images.map((image, index) => (
              <button
                aria-current={index === activeIndex ? "true" : undefined}
                aria-label={`${image.label}, imagen de demostración`}
                className={`viewer-thumb ${
                  index === activeIndex ? "viewer-thumb--active" : ""
                }`}
                key={image.id}
                onClick={() => selectImage(index)}
                type="button"
              >
                <Thumbnail source={sources[index]} />
                <span className="min-w-0 text-left">
                  <span className="block truncate text-[13px] font-semibold text-white">
                    {image.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#F8CF7A]">
                    Imagen de demostración
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#6F97A3]">
                    {index + 1} de {images.length}
                  </span>
                </span>
              </button>
            ))}
          </nav>
        </section>

        <aside className="flex w-[320px] shrink-0 flex-col gap-6 overflow-y-auto border-l border-white/10 bg-[#071F2A] p-6">
          <section aria-labelledby="adjust-title">
            <div className="flex items-center justify-between">
              <h2
                className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#8FB3BE]"
                id="adjust-title"
              >
                Ajustes de imagen
              </h2>
              <button
                className="viewer-link text-xs font-semibold"
                onClick={() => setAdjustments(initialAdjustments)}
                type="button"
              >
                Restablecer
              </button>
            </div>
            <div className="mt-5 space-y-5">
              {sliders.map((slider) => {
                const value = adjustments[slider.key]

                const level = levelText(value, slider.min, slider.max)

                return (
                  <label className="block" key={slider.key}>
                    <span className="flex items-center justify-between text-sm font-medium text-white">
                      {slider.label}
                      <span className="text-xs font-normal capitalize text-[#6F97A3]">
                        {level}
                      </span>
                    </span>
                    <input
                      aria-valuetext={`${slider.label} ${level}`}
                      className="viewer-range mt-2.5"
                      max={slider.max}
                      min={slider.min}
                      onChange={(event) =>
                        setAdjustments((previous) => ({
                          ...previous,

                          [slider.key]: Number(event.target.value),
                        }))
                      }
                      step={slider.step}
                      style={{
                        ["--fill" as string]: `${((value - slider.min) / (slider.max - slider.min)) * 100}%`,
                      }}
                      type="range"
                      value={value}
                    />
                  </label>
                )
              })}
            </div>
          </section>

          <div className="h-px bg-white/10" />

          <section aria-labelledby="download-title">
            <h2
              className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#8FB3BE]"
              id="download-title"
            >
              Descargas
            </h2>
            <div className="mt-4 space-y-3">
              <button
                aria-busy={generating === "image"}
                className="viewer-button viewer-button--primary flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold"
                disabled={generating !== null}
                onClick={() => requestDownload("image")}
                type="button"
              >
                {generating === "image" ? (
                  <span aria-hidden="true" className="spinner" />
                ) : (
                  <DownloadIcon />
                )}
                {generating === "image"
                  ? "Generando enlace…"
                  : "Descargar imagen"}
              </button>
              <button
                aria-busy={generating === "pdf"}
                className="viewer-button flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-white/15 text-sm font-semibold"
                disabled={generating !== null}
                onClick={() => requestDownload("pdf")}
                type="button"
              >
                {generating === "pdf" ? (
                  <span aria-hidden="true" className="spinner" />
                ) : (
                  <FileIcon />
                )}
                {generating === "pdf"
                  ? "Generando enlace…"
                  : "Descargar informe PDF"}
              </button>
              <p className="text-xs leading-5 text-[#6F97A3]">
                La imagen se descarga en PNG ({activeImage.label.toLowerCase()}
                ). Los enlaces vencen en 15 minutos.
              </p>
            </div>

            <div aria-live="polite" role="status">
              {link ? (
                <div className="mt-4 rounded-xl border border-[#5EC8D6]/30 bg-[#5EC8D6]/10 p-4">
                  <p className="text-sm font-semibold text-white">
                    {link.kind === "image"
                      ? "Enlace de imagen listo"
                      : "Enlace del informe listo"}
                  </p>
                  <p className="mt-1 text-xs text-[#B9D3DB]">{link.label}</p>
                  {remaining > 0 ? (
                    <p className="mt-3 text-xs text-[#8FB3BE]">
                      Vence en{" "}
                      <span className="font-semibold tabular-nums text-white">
                        {minutes}:{seconds}
                      </span>{" "}
                      · descarga simulada
                    </p>
                  ) : (
                    <p className="mt-3 text-xs text-[#F8CF7A]">
                      El enlace venció. Genera uno nuevo.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          </section>

          <div className="h-px bg-white/10" />

          <section aria-labelledby="study-title" className="text-sm">
            <h2
              className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#8FB3BE]"
              id="study-title"
            >
              Datos del estudio
            </h2>
            <dl className="mt-4 space-y-3">
              {[
                ["Paciente", patientName],

                ["Código", result.id],

                ["Fecha", formatDate(result.date)],

                ["Firmado por", `${details.signer} · ${details.signerCmp}`],
              ].map(([term, value]) => (
                <div key={term}>
                  <dt className="text-xs text-[#6F97A3]">{term}</dt>
                  <dd className="mt-0.5 font-medium text-[#E2EEF2]">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  )
}

function Thumbnail({ source }: { source?: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext("2d")

    if (ctx && source) ctx.drawImage(source, 0, 0, 152, 152)
  }, [source])

  return (
    <canvas
      aria-hidden="true"
      className="size-[76px] shrink-0 rounded-md bg-black"
      height={152}
      ref={ref}
      width={152}
    />
  )
}

const Svg = ({ children }: { children: ReactNode }) => (
  <svg
    aria-hidden="true"
    className="size-[18px] shrink-0"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.8"
    viewBox="0 0 24 24"
  >
    {children}
  </svg>
)

const BackIcon = () => (
  <Svg>
    <path d="M15 18l-6-6 6-6" />
  </Svg>
)

const ZoomInIcon = () => (
  <Svg>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5" />
  </Svg>
)

const ZoomOutIcon = () => (
  <Svg>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5M8.5 11h5" />
  </Svg>
)

const HandIcon = () => (
  <Svg>
    <path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5v-6a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v6.5M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-4.6-2.2L4 15.5a1.5 1.5 0 0 1 2.3-2L8 15V12" />
  </Svg>
)

const RotateIcon = () => (
  <Svg>
    <path d="M20 11a8 8 0 1 0-2.3 5.7" />
    <path d="M20 4.5V11h-6.5" />
  </Svg>
)

const InvertIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" />
  </Svg>
)

const ResetIcon = () => (
  <Svg>
    <path d="M4 12a8 8 0 1 0 2.3-5.7" />
    <path d="M4 4.5V10h5.5" />
  </Svg>
)

const DownloadIcon = () => (
  <Svg>
    <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14" />
  </Svg>
)

const FileIcon = () => (
  <Svg>
    <path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z" />
    <path d="M14 3.5v5h5M9 13h6M9 16.5h4" />
  </Svg>
)
