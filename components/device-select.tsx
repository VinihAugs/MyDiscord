"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
type Option = { value: string; label: string };
/** App-drawn listbox, with keyboard navigation and native button focus. */
export function DeviceSelect({
  id,
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Option[];
  disabled?: boolean;
  onChange(value: string): void;
}) {
  const listId = useId(),
    root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(0);
  const search = useRef(""),
    lastKey = useRef(0);
  const selected = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  // Reset during the prop transition so a disabled selector cannot retain an open list.
  const [wasDisabled, setWasDisabled] = useState(disabled);
  if (wasDisabled !== disabled) {
    setWasDisabled(disabled);
    if (disabled) setOpen(false);
  }
  useEffect(() => {
    if (open)
      document
        .getElementById(`${listId}-${active}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, active, listId]);
  const choose = (index: number) => {
    const option = options[index];
    if (option) {
      onChange(option.value);
      setOpen(false);
      trigger.current?.focus();
    }
  };
  return (
    <div
      className="device-select"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setOpen(false);
      }}
    >
      <button
        id={id}
        ref={trigger}
        type="button"
        className="device-select-trigger"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        disabled={disabled}
        onClick={() => {
          setActive(selected);
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            return;
          }
          if (event.key === "Tab") {
            setOpen(false);
            return;
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const direction = event.key === "ArrowDown" ? 1 : -1;
            setActive(
              open
                ? Math.max(0, Math.min(options.length - 1, active + direction))
                : selected,
            );
            setOpen(true);
            return;
          }
          if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            setActive(event.key === "Home" ? 0 : options.length - 1);
            setOpen(true);
            return;
          }
          if ((event.key === "Enter" || event.key === " ") && open) {
            event.preventDefault();
            choose(active);
            return;
          }
          if (
            event.key.length === 1 &&
            !event.ctrlKey &&
            !event.metaKey &&
            event.key !== " "
          ) {
            const now = Date.now();
            search.current =
              (now - lastKey.current > 700 ? "" : search.current) +
              event.key.toLocaleLowerCase();
            lastKey.current = now;
            const found = options.findIndex((option) =>
              option.label.toLocaleLowerCase().startsWith(search.current),
            );
            if (found >= 0) {
              setActive(found);
              setOpen(true);
            }
          }
        }}
      >
        <span className="device-select-indicator" />
        <span className="device-select-value">
          {options[selected]?.label || "Padrão do sistema"}
        </span>
        <ChevronDown size={17} className={open ? "rotated" : ""} />
      </button>
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={label}
          className="device-select-options"
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === value}
              className={
                "device-select-option " +
                (active === index ? "highlighted" : "")
              }
              onPointerMove={() => setActive(index)}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
            >
              <span>{option.label}</span>
              {option.value === value && <Check size={16} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
