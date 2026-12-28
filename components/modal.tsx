"use client";
import { useEffect, useRef, type ReactNode, type CSSProperties } from "react";

/** Native dialog contains keyboard focus and restores the opener on dismissal. */
export function Modal({
  children,
  className,
  label,
  onClose,
  style,
}: {
  children: ReactNode;
  className: string;
  label: string;
  onClose(): void;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current,
      previous = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      style={style}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}
