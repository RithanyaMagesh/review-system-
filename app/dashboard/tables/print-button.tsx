"use client";

export function PrintButton() {
  return (
    <button type="button" className="d-btn" onClick={() => window.print()}>
      Print QR cards
    </button>
  );
}
