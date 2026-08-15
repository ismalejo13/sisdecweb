export function ScalePicker({
  opciones,
  value,
  onChange,
  name,
}: {
  opciones: { v: number; l: string }[]
  value: number | undefined
  onChange: (v: number) => void
  name: string
}) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {opciones.map((o) => (
        <label
          key={o.v}
          className={`flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2.5 text-center text-[0.7rem] transition-colors ${
            value === o.v
              ? "border-foreground bg-foreground text-background"
              : "border-border bg-card text-muted-foreground hover:border-brand"
          }`}
        >
          <input
            type="radio"
            name={name}
            value={o.v}
            checked={value === o.v}
            onChange={() => onChange(o.v)}
            className="sr-only"
          />
          <span className="text-sm font-bold">{o.v}</span>
          <span className="leading-tight">{o.l}</span>
        </label>
      ))}
    </div>
  )
}
