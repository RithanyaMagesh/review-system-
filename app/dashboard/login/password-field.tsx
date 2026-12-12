"use client";

import { useState } from "react";

export function PasswordField() {
  const [show, setShow] = useState(false);
  return (
    <div className="si-row">
      <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required autoFocus />
      <button type="button" className="si-show" aria-pressed={show} onClick={() => setShow(!show)}>
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}
