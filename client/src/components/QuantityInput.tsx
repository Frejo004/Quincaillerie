import { useEffect, useState } from "react";

const parse = (text: string) => /^\d*[.,]?\d{0,3}$/.test(text) ? Number(text.replace(",", ".")) : NaN;
const format = (value: number) => String(value).replace(".", ",");

/** Laisse taper « 0,5 » ou « 0.5 » : seule une quantité valide est transmise. */
export default function QuantityInput({ value, label, onChange }: { value: number; label: string; onChange: (value: number) => void }) {
  const [text, setText] = useState(format(value));
  useEffect(() => { setText(current => parse(current) === value ? current : format(value)); }, [value]);
  return <input type="text" inputMode="decimal" aria-label={label} value={text}
    onFocus={event => event.target.select()}
    onBlur={() => setText(format(value))}
    onChange={event => {
      const next = parse(event.target.value);
      if (Number.isNaN(next)) return;
      setText(event.target.value);
      if (next > 0) onChange(next);
    }} />;
}
