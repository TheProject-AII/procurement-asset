import { useEffect, useRef, useState } from "react";
import { searchEmployees } from "../api/master";
import type { Employee } from "../api/master";

interface Props {
  value: string;
  employeeId: number | null;
  onChange: (text: string, employeeId: number | null) => void;
}

export default function PicField({ value, employeeId, onChange }: Props) {
  const [options, setOptions] = useState<Employee[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!open || employeeId !== null) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      searchEmployees(value)
        .then(setOptions)
        .catch(() => setOptions([]));
    }, 250);
    return () => window.clearTimeout(timer.current);
  }, [value, open, employeeId]);

  return (
    <div className="form-field pic-field">
      <span>PIC</span>
      <input
        aria-label="PIC"
        maxLength={100}
        value={value}
        placeholder="Ketik nama karyawan..."
        onChange={(e) => {
          onChange(e.target.value, null);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
      />
      {employeeId !== null && (
        <span className="pic-hint">Terhubung ke karyawan HRIS</span>
      )}
      {open && employeeId === null && options.length > 0 && (
        <ul className="pic-list">
          {options.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(o.name, o.id);
                  setOpen(false);
                }}
              >
                {o.name}
                <span>
                  {o.department ?? ""}
                  {o.position ? " - " + o.position : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
